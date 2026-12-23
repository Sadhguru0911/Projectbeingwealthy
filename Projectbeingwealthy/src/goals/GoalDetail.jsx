/**
 * One long-term goal as its own page (GOALS_UI_SPEC.md, mockup screen 2). Every number is editable in place; a change shows the new
 * path at once and nothing is saved until "Save these numbers". The plan maths is the same code as before (goalPlan.js and the
 * helpers passed in as `h`); only the screen changed. Retirement goals keep the retirement summary inside the same page.
 */
import React, { useMemo, useState } from "react";
import { GoalsStyle, GoalChart, Seg, Slide, MoneyField, SaveBar, Pill, IN } from "./ui.jsx";
import { contributionFactor, goalVerdict, monthlyUnder, lumpsumUnder } from "./goalPlan.js";
import TaggedHoldings from "./TaggedHoldings.jsx";
import { tagsOf, tagPatch, valueOfTags } from "./tagTracking.js";
import { money, RETURN_CHOICES } from "./GoalPanels.jsx";
import { returnChoiceFor } from "../model/goalDefaults.js";

const rupee = (n) => "₹" + Math.round(Number(n) || 0).toLocaleString("en-IN");
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
/** "Dec 2036" from a date such as 2036-12-15. */
export const goalMonthYear = (iso) => { const d = new Date(String(iso).slice(0, 10) + "T00:00:00Z"); return isNaN(d) ? "" : `${MON[d.getUTCMonth()]} ${d.getUTCFullYear()}`; };
const addMonths = (iso, k) => { const d = new Date(iso + "T00:00:00Z"); d.setUTCMonth(d.getUTCMonth() + k); return d.toISOString().slice(0, 10); };

/** What is put in over `mo` months: the first year's amount, raised by stepUp% at every 12th month. */
export function paidIn(sip, stepUpPct, mo) {
  const s = 1 + (Number(stepUpPct) || 0) / 100; let t = 0;
  for (let k = 1; k <= mo; k++) t += (Number(sip) || 0) * Math.pow(s, Math.floor((k - 1) / 12));
  return t;
}
/** The yearly points of the chart: money and what was put in, from now (0) to the date. Same maths as projectedValue. */
export function pathSeries({ current, sip, stepUpPct, returnPct, months }) {
  const years = Math.max(1, Math.ceil(months / 12)), moneyPts = [], putPts = [];
  for (let i = 0; i <= years; i++) {
    const mo = Math.min(months, i * 12);
    moneyPts.push((current || 0) * Math.pow(1 + (Number(returnPct) || 0) / 100, mo / 12) + (Number(sip) || 0) * contributionFactor(returnPct, mo, stepUpPct));
    putPts.push((current || 0) + paidIn(sip, stepUpPct, mo));
  }
  return { money: moneyPts, put: putPts };
}

const draftOf = (g) => ({
  name: g.name || "", type: g.type, costToday: Number(g.costToday) || 0, amountBasis: g.amountBasis === "onDate" ? "onDate" : "today", yearsToGoal: Number(g.yearsToGoal) || 1,
  sipPlannedMonthly: Number(g.sipPlannedMonthly) || 0, sipStepUpPct: Number(g.sipStepUpPct) || 0, lumpsumPlanned: Number(g.lumpsumPlanned) || 0, tags: tagsOf(g), manualLumpsumAllocation: Number(g.manualLumpsumAllocation) || 0, inflationRate: Number(g.inflationRate) || 0, returnRate: Number(g.returnRate) || 0, state: g.state || "active",
});

export default function GoalDetail({ goal, result, holdings = [], taken = {}, asOf = "", h, today, typeOptions, onBack, onUpdate, onDelete, children }) {
  const saved = useMemo(() => draftOf(goal), [goal]);
  const [d, setD] = useState(saved);
  const [askDelete, setAskDelete] = useState(false);
  const set = (k) => (v) => setD((p) => ({ ...p, [k]: v }));
  const dirty = JSON.stringify(d) !== JSON.stringify(saved);
  const live = { ...goal, ...d };
  // A goal made with a stored target date keeps it until the years are changed here; then the date follows the years (from the day the goal was made).
  const yearsMoved = d.yearsToGoal !== saved.yearsToGoal;
  const liveForDate = yearsMoved ? { ...live, targetDate: null } : live;
  const months = h.monthsBetween(today, h.targetDateOf(liveForDate));
  const dateIso = h.targetDateOf(liveForDate), dateText = goalMonthYear(dateIso);
  const math = h.computeMath(d.costToday, d.inflationRate, d.returnRate, d.yearsToGoal, { amountBasis: d.amountBasis, stepUpPct: d.sipStepUpPct });
  const target = math.targetCorpus;
  // What the goal has today: the value of its tagged holdings (each times its share). With nothing tagged, a goal made before tagging keeps its earlier
  // estimate from the whole portfolio until holdings are tagged; a new goal has nothing. Money planned for today counts on top.
  const tagKeys = Object.keys(d.tags), usingTags = tagKeys.length > 0;
  const tagged = valueOfTags(d.tags, holdings);
  // The earlier amount is shown in the field "Money set aside the earlier way" while the goal has no tags; edited, it counts at once (the portfolio's growth applied).
  const pooled = !usingTags && result && result.source === "pooled";
  const earlier = !pooled ? 0 : d.manualLumpsumAllocation === saved.manualLumpsumAllocation ? Number(result.trackedCurrentValue) || 0
    : Math.round(((Number(d.manualLumpsumAllocation) || 0) + (Number(result.autoAbsorbed) || 0)) * (Number(result.growthMultiplier) || 1));
  const baseCurrent = usingTags ? tagged.current : earlier;
  const current = Math.max(0, baseCurrent + d.lumpsumPlanned);
  const hasPlan = d.sipPlannedMonthly > 0 || current > 0;
  const live1 = months > 0 && target > 0;
  const series = live1 ? pathSeries({ current, sip: d.sipPlannedMonthly, stepUpPct: d.sipStepUpPct, returnPct: d.returnRate, months }) : { money: [0, 0], put: [0, 0] };
  const final = series.money[series.money.length - 1], paid = series.put[series.put.length - 1];
  const verdict = live1 ? goalVerdict({ target, current, sipMonthly: d.sipPlannedMonthly, stepUpPct: d.sipStepUpPct, returnPct: d.returnRate, months }) : null;
  const behind = !!verdict && verdict.status === "behind";
  const needFlat = live1 ? Math.ceil(monthlyUnder({ target, returnPct: d.returnRate, months, stepUpPct: 0, current })) : 0;
  const needStep = live1 ? Math.ceil(monthlyUnder({ target, returnPct: d.returnRate, months, stepUpPct: 10, current })) : 0;
  const lumpAlone = live1 ? Math.ceil(lumpsumUnder({ target, returnPct: d.returnRate, months, current: baseCurrent })) : 0;
  const lumpWithSip = live1 ? Math.ceil(lumpsumUnder({ target, returnPct: d.returnRate, months, current: baseCurrent, sipMonthly: d.sipPlannedMonthly, stepUpPct: d.sipStepUpPct })) : 0;
  const needNow = d.sipStepUpPct > 0 ? Math.ceil(monthlyUnder({ target, returnPct: d.returnRate, months, stepUpPct: d.sipStepUpPct, current })) : needFlat;
  const gap = behind ? Math.max(0, target - final) : -Math.max(0, final - target), spare = !behind && -gap > target * 0.005 ? -gap : 0, paused = d.state === "paused", achieved = d.state === "achieved", archived = d.state === "archived";
  const tone = paused || archived ? "idle" : achieved || !behind ? "ok" : "warn";
  const pillText = paused ? "Paused" : archived ? "Archived" : achieved ? "Achieved" : behind ? `Behind by ${money(verdict.shortBy)}` : verdict && verdict.status === "ahead" ? "Ahead" : verdict && verdict.status === "met" ? "Goal reached" : "On track";
  const typeLabel = (typeOptions.find((o) => o.value === d.type) || { label: d.type }).label;
  const putPct = final > 0 ? Math.min(100, Math.round((paid / final) * 100)) : 0;
  const rise = d.amountBasis === "today" ? Math.max(0, target - d.costToday) : 0;
  const yrNow = Number(today.slice(0, 4)), yearAt = (i) => String(yrNow + i), dateAt = (i) => goalMonthYear(addMonths(today, Math.min(months, i * 12)));
  const maxLump = Math.max(100000, Math.ceil((lumpAlone * 1.25) / 50000) * 50000, Math.ceil(d.lumpsumPlanned / 50000) * 50000), lumpStep = maxLump > 1000000 ? 50000 : maxLump > 200000 ? 10000 : 5000;
  const maxMonthly = Math.max(50000, Math.ceil((needFlat * 2) / 5000) * 5000, Math.ceil(d.sipPlannedMonthly / 5000) * 5000);
  const stepChoices = [...new Set([0, 5, 10, 15, d.sipStepUpPct])].sort((a, b) => a - b);
  const chg = (k, fmt = (v) => v) => (d[k] !== saved[k] ? fmt(saved[k]) : null);
  const retChoice = returnChoiceFor(d.returnRate);
  const retLine = (RETURN_CHOICES.find((c) => c.id === retChoice) || { line: "Your own number." }).line;

  const save = () => {
    const patch = {};
    for (const k of Object.keys(d)) if (k !== "tags" && d[k] !== saved[k]) patch[k] = d[k];
    if (JSON.stringify(d.tags) !== JSON.stringify(saved.tags)) Object.assign(patch, tagPatch(d.tags));
    // An achieved or archived goal lets go of the money it was counting, so it is free for other goals (agreed 16 Dec).
    if ("state" in patch && (patch.state === "achieved" || patch.state === "archived") && goal.state !== patch.state) {
      Object.assign(patch, tagPatch({}), { manualLumpsumAllocation: 0 });
      setD((p) => ({ ...p, tags: {}, manualLumpsumAllocation: 0 }));
    }
    if ("yearsToGoal" in patch) patch.targetDate = h.targetDateOf({ ...goal, ...patch, targetDate: null });
    if ("inflationRate" in patch) patch.inflationIsSuggested = false;
    if ("returnRate" in patch) { patch.returnIsSuggested = false; patch.returnChoice = returnChoiceFor(d.returnRate); }
    if ("state" in patch) patch.reviewedOn = today;
    onUpdate(patch);
  };
  const fixMonthly = () => setD((p) => ({ ...p, sipPlannedMonthly: needFlat, sipStepUpPct: 0 }));
  const fixLump = () => setD((p) => ({ ...p, lumpsumPlanned: lumpAlone, sipPlannedMonthly: 0, sipStepUpPct: 0 }));
  const fixStep = () => setD((p) => ({ ...p, sipPlannedMonthly: needStep, sipStepUpPct: 10 }));
  const fixDate = () => setD((p) => ({ ...p, yearsToGoal: Math.round((p.yearsToGoal + verdict.moveMonths / 12) * 100) / 100 }));

  return (
    <div className="gx-root" data-testid="goal-card" data-state={d.state}>
      <GoalsStyle />
      <div style={{ maxWidth: 1240, margin: "0 auto", display: "flex", flexDirection: "column", gap: 18 }}>
        <div className="gx-soft" style={{ fontSize: 14, minHeight: 32, display: "flex", alignItems: "center", gap: 8 }}>
          <button type="button" className="gx-link" data-testid="goal-back" onClick={onBack}>Goals</button><span aria-hidden="true">/</span><span>{d.name || "Goal"}</span>
        </div>
        <header style={{ display: "flex", flexWrap: "wrap", gap: "12px 24px", alignItems: "flex-end", justifyContent: "space-between" }}>
          <div style={{ minWidth: 0 }}>
            <div className="gx-lbl">{typeLabel} goal</div>
            <h1 className="gx-serif" style={{ fontSize: 34, lineHeight: 1.15, marginTop: 4 }}>{d.name || "Goal"}</h1>
            <p className="gx-soft" style={{ marginTop: 6 }}>{paused ? "Paused · " : ""}{rupee(d.costToday)}{d.amountBasis === "today" ? " in today's money" : " on the date"} · needed by {dateText}{goal.costIsEstimate ? " · cost is an unverified estimate" : ""}</p>
          </div>
          <Pill tone={tone} testid="goal-pill">{pillText}</Pill>
        </header>

        <div style={{ display: "flex", flexWrap: "wrap", gap: 20, alignItems: "flex-start" }}>
          <main style={{ flex: "999 1 560px", minWidth: 0, display: "flex", flexDirection: "column", gap: 18 }}>
            <section className="gx-card" style={{ display: "flex", flexDirection: "column", gap: 16 }} data-testid="goal-verdict" data-status={verdict ? verdict.status : "none"}>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(150px,1fr))", gap: "14px 20px" }}>
                <div><div className="gx-lbl">Goal on the date</div><div className="gx-serif gx-num" style={{ fontSize: 28, marginTop: 2 }}>{money(target)}</div><div className="gx-soft" style={{ fontSize: 13 }}>{d.amountBasis === "today" && rise > 0 ? `${money(d.costToday)} today + ${money(rise)} price rise` : "price on the date"}</div></div>
                <div><div className="gx-lbl">You would have</div><div className="gx-serif gx-num" style={{ fontSize: 28, marginTop: 2, color: "var(--g-teal)" }}>{money(final)}</div><div className="gx-soft" style={{ fontSize: 13 }}>{d.sipPlannedMonthly > 0 ? `at ${rupee(d.sipPlannedMonthly)} a month` : "with nothing put in each month"}</div></div>
                <div><div className="gx-lbl">{behind ? "Short by" : spare > 0 ? "Ahead by" : "Gap"}</div><div className="gx-serif gx-num" style={{ fontSize: 28, marginTop: 2, color: behind ? "var(--g-ochre-t)" : "var(--g-teal-d)" }}>{behind ? money(gap) : spare > 0 ? money(spare) : "None"}</div><div className="gx-soft" style={{ fontSize: 13 }}>on {dateText}</div></div>
              </div>
              <div className="gx-soft" style={{ fontSize: 14 }} data-testid="goal-money-line">
                {usingTags
                  ? <>Counting {rupee(tagged.current)} from {tagKeys.length} tagged {tagKeys.length === 1 ? "holding" : "holdings"}{tagged.missing > 0 ? `, ${tagged.missing} not in your latest statement` : ""}{d.lumpsumPlanned > 0 ? `, plus ${rupee(d.lumpsumPlanned)} you plan to put in today` : ""}. <a className="gx-link" href="#gx-tags">Change what is tagged</a></>
                  : earlier > 0
                    ? <>Nothing is tagged yet, so the {rupee(earlier)} shown is an estimate from your total investments. <a className="gx-link" href="#gx-tags">Tag the holdings for this goal</a> to follow it on real money.</>
                    : <>Nothing is tagged yet{d.lumpsumPlanned > 0 ? `, so only the ${rupee(d.lumpsumPlanned)} you plan to put in today is counted` : ""}. <a className="gx-link" href="#gx-tags">Tag a holding you already have</a>, or start investing and tag it when it shows up in your next statement.</>}
              </div>
              {behind && !paused && !achieved && !archived && (
                <div style={{ background: "var(--g-warn)", borderRadius: 12, padding: "14px 16px" }}>
                  <div style={{ fontWeight: 600, color: "var(--g-warn-t)" }}>{hasPlan ? "Ways to close the gap. Pick one and the chart updates." : "Nothing is planned yet. Pick a way to start and the chart updates."}</div>
                  <div style={{ display: "flex", flexWrap: "wrap", gap: 10, marginTop: 10 }}>
                    <button type="button" className="gx-fix" data-testid="goal-fix-monthly" onClick={fixMonthly}>Put in {rupee(needFlat)} a month</button>
                    {lumpAlone > 0 && <button type="button" className="gx-fix" data-testid="goal-fix-lump" onClick={fixLump}>Put in {rupee(lumpAlone)} today, nothing monthly</button>}
                    {d.yearsToGoal > 1 && <button type="button" className="gx-fix" data-testid="goal-fix-step" onClick={fixStep}>Start at {rupee(needStep)}, raise it 10% every year</button>}
                    {verdict.moveMonths && <button type="button" className="gx-fix" data-testid="goal-fix-date" onClick={fixDate}>{d.sipPlannedMonthly > 0 ? `Keep ${rupee(d.sipPlannedMonthly)}, move` : "Move"} the date to {goalMonthYear(addMonths(dateIso, verdict.moveMonths))}</button>}
                  </div>
                </div>
              )}
              {!behind && verdict && !paused && !achieved && !archived && <div style={{ background: "var(--g-ok)", borderRadius: 12, padding: "14px 16px", color: "var(--g-teal-d)", fontWeight: 500 }}>{verdict.status === "met" ? "You have reached this goal." : `On this plan the goal is covered${spare > 0 ? ` with ${money(spare)} to spare` : ""}.`}</div>}
              {result && result.source === "pooled" && result.sipShortfall > 0 && <div style={{ background: "var(--g-warn)", color: "var(--g-warn-t)", borderRadius: 12, padding: "12px 14px", fontSize: 14 }}>This goal's monthly amount is running ahead of your real investments: {rupee(result.sipShortfall)} of its planned progress is not yet backed by money actually invested.</div>}
              {result && result.source === "pooled" && result.manualShortfall > 0 && <div style={{ background: "var(--g-warn)", color: "var(--g-warn-t)", borderRadius: 12, padding: "12px 14px", fontSize: 14 }}>{rupee(result.manualShortfall)} of the money set aside for this goal could not be counted: not enough unassigned investment value is left.</div>}
            </section>

            {live1 ? (
              <section className="gx-card">
                <GoalChart money={series.money} put={series.put} target={target} yearAt={yearAt} dateAt={dateAt} endDate={dateText} fmt={money}
                  ariaLabel={`Line chart. By ${dateText} you would have ${money(final)} against a goal of ${money(target)}.`} />
              </section>
            ) : <section className="gx-card gx-soft">There is no chart yet: this goal needs a cost and a date in the future.</section>}

            {live1 && (
              <section className="gx-card" style={{ display: "flex", flexDirection: "column", gap: 12 }} data-testid="goal-split">
                <h2 className="gx-serif" style={{ fontSize: 20 }}>Where your {money(final)} comes from</h2>
                <div style={{ display: "flex", height: 22, borderRadius: 11, overflow: "hidden", border: "1px solid var(--g-line)" }} role="img" aria-label={`You put in ${putPct} percent, growth earned ${100 - putPct} percent`}>
                  <div style={{ width: `${putPct}%`, background: "var(--g-soft)" }} /><div style={{ width: `${100 - putPct}%`, background: "var(--g-teal)" }} />
                </div>
                <div className="gx-num" style={{ display: "flex", flexWrap: "wrap", gap: "6px 24px" }}>
                  <span><i className="gx-key" style={{ borderTopColor: "var(--g-soft)" }} />You put in {money(paid)} ({putPct}%)</span>
                  <span><i className="gx-key" />Growth earned {money(Math.max(0, final - paid))} ({100 - putPct}%)</span>
                </div>
                {rise > 0 && <p className="gx-soft" style={{ fontSize: 14 }}>The goal is {money(target)} because {money(d.costToday)} today costs more each year: prices rising {d.inflationRate}% a year add {money(rise)}.</p>}
                <p className="gx-soft" style={{ fontSize: 13 }}>Worked out with {d.returnRate}% a year growth (a true yearly rate), money put in at the end of each month{d.sipStepUpPct > 0 ? `, raised ${d.sipStepUpPct}% every year` : ""}.</p>
              </section>
            )}

            <TaggedHoldings holdings={holdings} tags={d.tags} taken={taken} savedTags={saved.tags} asOf={asOf} onChange={set("tags")} />

            {children}

            <section className="gx-card" style={{ display: "flex", flexDirection: "column", gap: 16 }} data-testid="goal-state">
              <h2 className="gx-serif" style={{ fontSize: 20 }}>Goal settings</h2>
              <div><label className="gx-lbl" htmlFor="gx-name">Name</label><div className="gx-fld" style={{ marginTop: 6 }}><input id="gx-name" data-testid="goal-name" value={d.name} onChange={(e) => set("name")(e.target.value)} /></div></div>
              <div><div className="gx-lbl">Type</div><div style={{ marginTop: 6 }}><Seg options={typeOptions} value={d.type} onChange={set("type")} label="Goal type" testid="goal-type" /></div>
                <div className="gx-help">The type only changes the suggestions we start with. Your own numbers stay as they are.</div></div>
              <div><div className="gx-lbl">Status</div><div style={{ marginTop: 6 }}><Seg options={[{ value: "active", label: "Active" }, { value: "paused", label: "Paused" }, { value: "achieved", label: "Achieved" }, { value: "archived", label: "Archived" }]} value={d.state} onChange={set("state")} label="Goal status" testid="goal-status" /></div>
                <div className="gx-help">Paused: stays on your list, left out of "Can you afford all of it?". Achieved: you reached it. Archived: put away, shown under "Archived" at the bottom of Goals. Achieved and Archived keep the goal's history.</div>
                {(d.state === "achieved" || d.state === "archived") && goal.state !== d.state && (tagKeys.length > 0 || goal.manualLumpsumAllocation > 0) && <div className="gx-help" data-testid="goal-release-note" style={{ color: "var(--g-warn-t)", fontWeight: 500 }}>Saving this frees {tagKeys.length > 0 ? `the ${tagKeys.length} tagged ${tagKeys.length === 1 ? "holding" : "holdings"}` : "the money set aside"} so other goals can use {tagKeys.length === 1 ? "it" : "them"}. Your investments are not touched. To count them for this goal again, set it back to Active and tag them.</div>}
                <div className="gx-help">{goal.reviewedOn ? `Last checked ${goal.reviewedOn}. ` : ""}<button type="button" className="gx-link" data-testid="goal-reviewed" onClick={() => onUpdate({ reviewedOn: today })}>{goal.reviewedOn && (Date.parse(today) - Date.parse(goal.reviewedOn)) / 86400000 > 365 ? "It has been over a year. Confirm it is still right" : "It is still right"}</button></div></div>
              <div style={{ borderTop: "1px solid var(--g-grid)", paddingTop: 16 }}>
                {!askDelete ? (
                  <><button type="button" className="gx-btn danger" data-testid="goal-delete" onClick={() => setAskDelete(true)}>Delete this goal</button>
                    <div className="gx-help">Delete removes the goal and its plan. Money in your accounts and investments is never touched. To keep it out of sight instead, set the status to Paused, Achieved or Archived.</div></>
                ) : (
                  <div data-testid="goal-delete-confirm"><div style={{ fontWeight: 500, color: "var(--g-danger)" }}>Delete {d.name || "this goal"}?</div>
                    <div className="gx-help" style={{ fontSize: 14 }}>The plan and your numbers for this goal are removed. Your accounts and money are not touched. If you only want it out of sight, pause it instead.</div>
                    <div style={{ display: "flex", flexWrap: "wrap", gap: 10, marginTop: 10 }}>
                      <button type="button" className="gx-btn" onClick={() => setAskDelete(false)}>Keep goal</button>
                      <button type="button" className="gx-btn" data-testid="goal-delete-yes" style={{ background: "var(--g-danger)", borderColor: "var(--g-danger)", color: "#fff" }} onClick={onDelete}>Delete goal</button>
                    </div></div>
                )}
              </div>
            </section>
          </main>

          <aside className="gx-card" style={{ flex: "1 1 340px", minWidth: 0 }} data-testid="goal-plan">
            <h2 className="gx-serif" style={{ fontSize: 20 }}>Your plan</h2><div className="gx-soft" style={{ fontSize: 13, marginTop: 2 }}>Change a number and watch the path move.</div>
            <div style={{ marginTop: 16 }}>
              <div className="gx-row">
                <MoneyField id="gx-cost" testid="goal-cost" label="What it costs" value={d.costToday} onChange={set("costToday")} changedFrom={chg("costToday", rupee)} />
                <div style={{ marginTop: 8 }}><Seg options={[{ value: "today", label: "Price today" }, { value: "onDate", label: "Price on the date" }]} value={d.amountBasis} onChange={set("amountBasis")} label="Is the cost today's price" testid="goal-basis" /></div>
                <div className="gx-help">{d.amountBasis === "today" ? "We add the yearly price rise for you, so the goal grows each year." : "You have already counted the price rise. We use this amount as it is."}</div>
                {d.amountBasis !== saved.amountBasis && <div className="gx-chg">Changed from {saved.amountBasis === "today" ? "price today" : "price on the date"}</div>}
              </div>
              <div className="gx-row"><Slide id="gx-years" testid="goal-years" label="When you need it" valueText={`${d.yearsToGoal} ${d.yearsToGoal === 1 ? "year" : "years"} · ${dateText}`} min={1} max={40} step={0.5} value={d.yearsToGoal} onChange={set("yearsToGoal")} changedFrom={chg("yearsToGoal", (v) => `${v} years`)} /></div>
              <div className="gx-row"><Slide id="gx-lump" testid="goal-lump" label="Put in today (new money)" valueText={rupee(d.lumpsumPlanned)} min={0} max={maxLump} step={lumpStep} value={d.lumpsumPlanned} onChange={set("lumpsumPlanned")}
                help={live1 ? `On its own you would need ${rupee(lumpAlone)} today${d.sipPlannedMonthly > 0 ? `. With ${rupee(d.sipPlannedMonthly)} a month, ${rupee(lumpWithSip)} today` : ""}. Mix it with the monthly amount below.` : "A one-time amount you plan to put in now."} changedFrom={chg("lumpsumPlanned", rupee)} /></div>
              <div className="gx-row"><Slide id="gx-sip" testid="goal-sip" label="You put in each month" valueText={rupee(d.sipPlannedMonthly)} min={0} max={maxMonthly} step={500} value={d.sipPlannedMonthly} onChange={set("sipPlannedMonthly")}
                help={live1 ? `Needed to reach the goal: ${rupee(needNow)} a month. The slider moves in ₹500 steps.` : undefined} changedFrom={chg("sipPlannedMonthly", rupee)} />
              </div>
              <div className="gx-row" data-testid="goal-stepup"><div className="gx-lbl">Raise it every year</div>
                <div style={{ marginTop: 6 }}><Seg options={stepChoices.map((v) => ({ value: v, label: v ? `${v}%` : "No rise" }))} value={d.sipStepUpPct} onChange={set("sipStepUpPct")} label="Yearly raise" testid="goal-stepup-pick" /></div>
                <div className="gx-help">{d.sipStepUpPct ? `Your monthly amount goes up ${d.sipStepUpPct}% every year, like a salary raise.` : "The same amount every month."}</div>
                {d.sipStepUpPct !== saved.sipStepUpPct && <div className="gx-chg">Changed from {saved.sipStepUpPct ? `${saved.sipStepUpPct}% a year` : "no rise"}</div>}
              </div>
              {pooled && (
                <div className="gx-row" data-testid="goal-setaside">
                  <MoneyField id="gx-setaside" testid="goal-setaside-input" label="Money set aside the earlier way (not tagged)" value={d.manualLumpsumAllocation} onChange={set("manualLumpsumAllocation")} changedFrom={chg("manualLumpsumAllocation", rupee)}
                    help={`An amount taken from your total investments, growing as they grow. It is counted as ${rupee(Math.round(earlier))} today. Tag holdings under "Money for this goal" and this is no longer used. If your goals add up to more than you have invested, lower it here.`} />
                </div>
              )}
              <div className="gx-row" data-testid="goal-assumptions"><div className="gx-lbl">What we assume</div>
                <div style={{ marginTop: 8 }}><Slide id="gx-infl" testid="goal-infl" label="Prices rise each year" valueText={`${d.inflationRate}%`} min={0} max={15} step={0.5} value={d.inflationRate} onChange={set("inflationRate")} changedFrom={chg("inflationRate", (v) => `${v}%`)} /></div>
                <Slide id="gx-ret" testid="goal-ret" label="Your money grows each year" valueText={`${d.returnRate}%`} min={0} max={20} step={0.5} value={d.returnRate} onChange={set("returnRate")} changedFrom={chg("returnRate", (v) => `${v}%`)} />
                <div className="gx-help" style={{ marginTop: 0 }}>{retLine} Growth is a guess after fees and tax. It is not guaranteed.{goal.inflationIsSuggested !== false || goal.returnIsSuggested !== false ? " These are our suggestions for this kind of goal until you change them." : ""}</div>
              </div>
            </div>
          </aside>
        </div>
        {dirty && <SaveBar onUndo={() => setD(saved)} onSave={save} />}
      </div>
    </div>
  );
}
