/**
 * The retirement planner as its own page (GOALS_UI_SPEC.md, mockup screen 4). Money by age from now to the age you plan for, with the
 * retirement age and the age the money ends marked, the pot each cushion needs, and "retire at N instead" as a fix. Every number is
 * editable in place; a change shows at once and nothing is saved until "Save these numbers". The maths is retirement.js (pure).
 */
import React, { useMemo, useRef, useState } from "react";
import { GoalsStyle, Seg, Slide, MoneyField, SaveBar, Pill, niceTicks, axisLabel, useWidth } from "./ui.jsx";
import TaggedHoldings from "./TaggedHoldings.jsx";
import { tagsOf, tagPatch, valueOfTags } from "./tagTracking.js";
import { money } from "./GoalPanels.jsx";
import { CUSHIONS, inputFromGoal, ageNowOf, retirementView, laterRetireAge, retirementPatch, DEFAULT_PLANNING_AGE } from "./retirement.js";
import { goalMonthYear } from "./GoalDetail.jsx";
import { returnChoiceFor } from "../model/goalDefaults.js";

const rupee = (n) => "₹" + Math.round(Number(n) || 0).toLocaleString("en-IN");
const lastsText = (a) => (a >= 200 ? "100 or more" : String(a));

const draftOf = (g, today) => {
  const i = inputFromGoal(g);
  return {
    name: g.name || "", age: i.retireAge > i.age && i.monthlySpendToday > 0 ? ageNowOf(g, today) : 35, retireAge: i.retireAge > i.age && i.monthlySpendToday > 0 ? i.retireAge : 60, planAge: i.planAge || DEFAULT_PLANNING_AGE, spend: i.monthlySpendToday, saved: i.savedToday, monthly: Number(g.sipPlannedMonthly) || 0,
    stepUp: Number(g.sipStepUpPct) || 0, lump: Number(g.lumpsumPlanned) || 0, tags: tagsOf(g), manual: Number(g.manualLumpsumAllocation) || 0, inflation: i.inflationPct, before: i.returnBeforePct, after: i.returnAfterPct, cushion: i.cushion, state: g.state || "active",
  };
};

/** Age-by-age chart: your money, the saved plan when the numbers have changed, the pot needed from the retirement age, the retirement age, and where the money ends. */
function AgeChart({ v, base, d, pot, label }) {
  const wrap = useRef(null), w = useWidth(wrap), phone = w < 520;
  const VW = phone ? 380 : 720, PL = phone ? 46 : 56, PR = phone ? 372 : 690, PW = PR - PL, H = 340, BASE = 296;
  const [sel, setSel] = useState(null);
  const age0 = d.age, age1 = d.planAge, span = Math.max(1, age1 - age0);
  const X = (a) => PL + (PW * (a - age0)) / span;
  const all = [...v.points.map((p) => p.v), pot, ...(base ? base.points.map((p) => p.v) : [])];
  const top = niceTicks(Math.max(...all, 1) * 1.04, 4).top, Y = (val) => BASE - ((BASE - 20) * val) / top;
  const line = (pts) => pts.map((p, i) => `${i ? "L" : "M"}${X(p.age).toFixed(1)},${Y(p.v).toFixed(1)}`).join(" ");
  const ticks = niceTicks(top, 4).ticks, xt = [age0];
  for (let a = Math.ceil((age0 + 1) / 10) * 10; a <= age1; a += 10) xt.push(a);
  const selAge = Math.max(age0, Math.min(age1, sel == null ? d.retireAge : sel)), selPt = v.points.find((p) => p.age === selAge) || v.points[0];
  const runsOutAt = v.runsOut ? Math.max(d.retireAge, Math.min(age1, v.lasts + 1)) : null;
  const move = (e) => { const r = e.currentTarget.getBoundingClientRect(), x = ((e.clientX - r.left) / r.width) * VW; const a = Math.max(age0, Math.min(age1, Math.round(age0 + ((x - PL) / PW) * span))); if (a !== sel) setSel(a); };
  const rx = X(d.retireAge);
  return (
    <div ref={wrap} data-testid="ret-chart">
      <div style={{ display: "flex", flexWrap: "wrap", gap: "8px 20px", alignItems: "center", justifyContent: "space-between" }}>
        <h2 className="gx-serif" style={{ fontSize: 20 }}>Your money, age by age</h2>
        <div className="gx-soft" style={{ fontSize: 13, display: "flex", flexWrap: "wrap", gap: "4px 16px" }}>
          <span><i className="gx-key" />Your savings</span>
          {base && <span><i className="gx-key" style={{ borderTopColor: "var(--g-soft)", borderTopStyle: "dashed" }} />Your saved plan</span>}
          <span><i className="gx-key" style={{ borderTopColor: "var(--g-ochre)", borderTopStyle: "dashed" }} />Needed at {d.retireAge}</span>
        </div>
      </div>
      <svg viewBox={`0 0 ${VW} ${H}`} width="100%" role="img" aria-label={label} style={{ display: "block", marginTop: 8, touchAction: "pan-y" }} onPointerMove={move} onPointerDown={move}>
        {ticks.map((t) => (<g key={t}><line x1={PL} x2={PR} y1={Y(t)} y2={Y(t)} stroke="var(--g-grid)" /><text x={PL - 8} y={Y(t) + 4} textAnchor="end" fontSize="12" fill="var(--g-soft)">{axisLabel(t)}</text></g>))}
        {xt.map((a) => (<g key={a}><line x1={X(a)} x2={X(a)} y1={BASE} y2={BASE + 5} stroke="var(--g-line2)" /><text x={X(a)} y={BASE + 24} textAnchor={a === age0 ? "start" : "middle"} fontSize="12" fill="var(--g-soft)">{a === age0 ? `Now ${a}` : a}</text></g>))}
        <line x1={PL} x2={PR} y1={BASE} y2={BASE} stroke="var(--g-line2)" />
        <rect x={rx} y="20" width={Math.max(0, PR - rx)} height={BASE - 20} fill="var(--g-ochre)" fillOpacity="0.07" />
        <line x1={rx} x2={rx} y1="20" y2={BASE} stroke="var(--g-ochre)" strokeWidth="1.5" />
        <text x={Math.min(rx + 6, PR - 96)} y="34" fontSize="12.5" fontWeight="500" fill="var(--g-ochre-t)">Retire at {d.retireAge}</text>
        <path d={`${line(v.points)} L${X(v.points[v.points.length - 1].age).toFixed(1)},${BASE} L${PL},${BASE} Z`} fill="var(--g-teal)" fillOpacity="0.10" />
        {base && <path d={line(base.points)} fill="none" stroke="var(--g-soft)" strokeWidth="2.5" strokeDasharray="6 5" />}
        <path d={line(v.points)} fill="none" stroke="var(--g-teal)" strokeWidth="3.5" strokeLinejoin="round" />
        <line x1={rx} x2={PR} y1={Y(pot)} y2={Y(pot)} stroke="var(--g-ochre)" strokeWidth="2" strokeDasharray="7 5" />
        <text x={Math.min(PR - 4, rx + 8)} y={Y(pot) - 8} fontSize="12.5" fill="var(--g-ochre-t)" fontWeight="500" textAnchor={rx + 8 > PR - 120 ? "end" : "start"}>Needed {axisLabel(pot)}</text>
        {runsOutAt != null && (<g data-testid="ret-ends"><circle cx={X(runsOutAt)} cy={BASE} r="6" fill="var(--g-ochre)" stroke="var(--g-card)" strokeWidth="2" /><text x={X(runsOutAt)} y={BASE - 12} textAnchor={X(runsOutAt) > PR - 110 ? "end" : "middle"} fontSize="12.5" fontWeight="600" fill="var(--g-ochre-t)">Money ends at {runsOutAt}</text></g>)}
        <line x1={X(selAge)} x2={X(selAge)} y1="20" y2={BASE} stroke="var(--g-ink)" strokeOpacity="0.35" strokeDasharray="3 3" />
        <circle cx={X(selAge)} cy={Y(selPt.v)} r="6" fill="var(--g-teal)" stroke="var(--g-card)" strokeWidth="2" />
      </svg>
      <div style={{ marginTop: 4, background: "var(--g-read)", borderRadius: 12, padding: "12px 14px", display: "flex", flexDirection: "column", gap: 6 }}>
        <label htmlFor="rp-age" style={{ fontWeight: 500 }}>Look at an age: {selAge}</label>
        <input id="rp-age" data-testid="ret-chart-age" type="range" min={age0} max={age1} step="1" value={selAge} onChange={(e) => setSel(Number(e.target.value))} aria-label="Look at an age along the path" />
        <div className="gx-num"><span className="gx-soft" style={{ fontSize: 13 }}>Money you would have at {selAge}</span><div style={{ fontWeight: 600, color: "var(--g-teal)" }}>{money(selPt.v)}</div></div>
      </div>
    </div>
  );
}

export default function RetirementPage({ goal, result, holdings = [], taken = {}, asOf = "", today, onBack, onUpdate, onDelete }) {
  const saved = useMemo(() => draftOf(goal, today), [goal, today]);
  const [d, setD] = useState(saved);
  const [askDelete, setAskDelete] = useState(false);
  const set = (k) => (v) => setD((p) => {
    const next = { ...p, [k]: v };
    if (next.retireAge <= next.age + 1) { if (k === "age") next.retireAge = next.age + 1; else next.age = next.retireAge - 1; }
    if (next.planAge <= next.retireAge) next.planAge = next.retireAge + 1;
    return next;
  });
  const dirty = JSON.stringify(d) !== JSON.stringify(saved);
  const si = inputFromGoal(goal), hasPlan = si.retireAge > si.age && si.monthlySpendToday > 0; // older retirement goals were made with a cost and a date only
  const showPlan = d.spend > 0;
  const b = goal.retirement || {};
  const tagKeys = Object.keys(d.tags), usingTags = tagKeys.length > 0, tagged = valueOfTags(d.tags, holdings);
  // An amount set aside the earlier way (a goal made before tagging) is counted like the tile counts it, with the portfolio's growth, until holdings are tagged.
  const pooled = !!result && result.source === "pooled";
  const earlierOf = (dd) => !pooled ? 0 : dd.manual === saved.manual ? Number(result.trackedCurrentValue) || 0 : Math.round((dd.manual + (Number(result.autoAbsorbed) || 0)) * (Number(result.growthMultiplier) || 1));
  const hold = (dd) => (Object.keys(dd.tags).length > 0 ? valueOfTags(dd.tags, holdings).current : dd.saved + earlierOf(dd)) + dd.lump;
  const inputOf = (dd) => ({ ...inputFromGoal(goal), age: dd.age, retireAge: dd.retireAge, planAge: dd.planAge, monthlySpendToday: dd.spend, inflationPct: dd.inflation, returnBeforePct: dd.before, returnAfterPct: dd.after, cushion: dd.cushion, savedToday: hold(dd) });
  const input = inputOf(d), v = retirementView(input, { monthly: d.monthly, stepUp: d.stepUp });
  const base = dirty ? retirementView(inputOf(saved), { monthly: saved.monthly, stepUp: saved.stepUp }) : null;
  const later = v.short > 1 ? laterRetireAge(input, { monthly: d.monthly, stepUp: d.stepUp }) : null;
  const paused = d.state === "paused", achieved = d.state === "achieved", archived = d.state === "archived", idle = paused || archived;
  const needNow = d.stepUp > 0 ? v.needStart : v.needFlat, c = v.chosen, plan = v.plan;
  const toGo = d.retireAge - d.age, retireYear = Number(today.slice(0, 4)) + toGo;
  const cushionOf = CUSHIONS.find((x) => x.id === d.cushion) || CUSHIONS[1];
  const gapOnly = v.short > 1, spare = !gapOnly ? Math.max(0, v.have - c.pot) : 0;
  const tone = idle || !showPlan ? "idle" : achieved || !v.behind ? "ok" : "warn";
  const pillText = !showPlan ? "Not planned yet" : paused ? "Paused" : archived ? "Archived" : achieved ? "Achieved" : gapOnly ? `Short by ${money(v.short)}` : v.runsOut ? `Money ends at ${v.lasts}` : "On track";
  const maxMonthly = Math.max(150000, Math.ceil((v.needFlat * 2) / 5000) * 5000, Math.ceil(d.monthly / 5000) * 5000);
  const maxLump = Math.max(1000000, Math.ceil(d.lump / 100000) * 100000);
  const stepChoices = [...new Set([0, 5, 10, 15, d.stepUp])].sort((a, z) => a - z);
  const chg = (k, fmt = (x) => x) => (d[k] !== saved[k] ? fmt(saved[k]) : null);

  const save = () => {
    const changes = { age: d.age, retireAge: d.retireAge, planAge: d.planAge, monthlySpendToday: d.spend, inflationPct: d.inflation, returnBeforePct: d.before, returnAfterPct: d.after, cushion: d.cushion, savedToday: d.saved };
    const patch = { ...retirementPatch(goal, changes), sipPlannedMonthly: d.monthly, sipStepUpPct: d.stepUp, lumpsumPlanned: d.lump, name: d.name, state: d.state };
    if (d.manual !== saved.manual) patch.manualLumpsumAllocation = d.manual;
    patch.retirement = { ...patch.retirement, planMadeOn: today };
    if (!hasPlan || d.age !== saved.age || d.retireAge !== saved.retireAge) {
      patch.yearsToGoal = d.retireAge - d.age;
      const t = new Date(today + "T00:00:00Z"); t.setUTCMonth(t.getUTCMonth() + Math.round((d.retireAge - d.age) * 12)); patch.targetDate = t.toISOString().slice(0, 10);
    }
    if (JSON.stringify(d.tags) !== JSON.stringify(saved.tags)) Object.assign(patch, tagPatch(d.tags));
    if (d.inflation !== saved.inflation) patch.inflationIsSuggested = false;
    if (d.before !== saved.before) { patch.returnIsSuggested = false; patch.returnChoice = returnChoiceFor(d.before); }
    if (d.state !== goal.state && (d.state === "achieved" || d.state === "archived")) { Object.assign(patch, tagPatch({}), { manualLumpsumAllocation: 0 }); setD((p) => ({ ...p, tags: {}, manual: 0 })); }
    if (d.state !== (goal.state || "active")) patch.reviewedOn = today;
    onUpdate(patch);
  };
  const fixMonthly = () => setD((p) => ({ ...p, monthly: v.needFlat, stepUp: 0 }));
  const fixLater = () => setD((p) => ({ ...p, retireAge: later, planAge: Math.max(p.planAge, later + 1) }));
  const fixStep = () => setD((p) => ({ ...p, monthly: v.needStart, stepUp: p.stepUp || 10 }));
  const targetText = goal.targetDate ? goalMonthYear(goal.targetDate) : "";

  return (
    <div className="gx-root" data-testid="retirement-page" data-state={d.state}>
      <GoalsStyle />
      <div style={{ maxWidth: 1240, margin: "0 auto", display: "flex", flexDirection: "column", gap: 18 }}>
        <div className="gx-soft" style={{ fontSize: 14, minHeight: 32, display: "flex", alignItems: "center", gap: 8 }}>
          <button type="button" className="gx-link" data-testid="goal-back" onClick={onBack}>Goals</button><span aria-hidden="true">/</span><span>{d.name || "Retirement"}</span>
        </div>
        <header style={{ display: "flex", flexWrap: "wrap", gap: "12px 24px", alignItems: "flex-end", justifyContent: "space-between" }}>
          <div style={{ minWidth: 0 }}>
            <div className="gx-lbl">Retirement goal</div>
            <h1 className="gx-serif" style={{ fontSize: 34, lineHeight: 1.15, marginTop: 4 }}>{d.name || "Retirement"}{showPlan ? `: retire at ${d.retireAge}` : ""}</h1>
            <p className="gx-soft" style={{ marginTop: 6 }}>{showPlan
              ? `${paused ? "Paused · " : ""}Spending ${rupee(d.spend)} a month in today's money · planned until age ${d.planAge}${targetText ? ` · about ${targetText}` : ""}`
              : `Your earlier figure: ${money(goal.costToday || 0)}${targetText ? ` by ${targetText}` : ""}`}</p>
          </div>
          <Pill tone={tone} testid="ret-pill">{pillText}</Pill>
        </header>

        <div style={{ display: "flex", flexWrap: "wrap", gap: 20, alignItems: "flex-start" }}>
          <main style={{ flex: "999 1 560px", minWidth: 0, display: "flex", flexDirection: "column", gap: 18 }}>
            {!showPlan ? (
              <section className="gx-card" data-testid="ret-setup" style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                <h2 className="gx-serif" style={{ fontSize: 20 }}>Turn this into a retirement plan</h2>
                <p>{hasPlan ? "Add what you spend each month." : "This goal was made with only a cost and a date, so we do not know your age or what you spend."} Fill in <b>Your age now</b>, <b>Retire at</b> and <b>You spend each month</b> on the right, and we work out the money you will need, how long it lasts, and draw the chart by age.</p>
                <p className="gx-soft" style={{ fontSize: 14 }}>The ages start at 35 and 60 only so you can move them to your own. Nothing changes until you press Save. When you save, the figure above is replaced by the worked-out amount. Until then your goal stays as it is.</p>
              </section>
            ) : (<>
            <section className="gx-card" style={{ display: "flex", flexDirection: "column", gap: 16 }} data-testid="ret-verdict" data-status={gapOnly ? "behind" : v.runsOut ? "ends" : "ok"}>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(170px,1fr))", gap: "14px 20px" }}>
                <div><div className="gx-lbl">Money needed at {d.retireAge}</div><div className="gx-serif gx-num" style={{ fontSize: 28, marginTop: 2 }} data-testid="ret-pot">{money(c.pot)}</div><div className="gx-soft" style={{ fontSize: 13 }}>{cushionOf.label}: you take out {cushionOf.sharePct}% a year</div></div>
                <div><div className="gx-lbl">You would have at {d.retireAge}</div><div className="gx-serif gx-num" style={{ fontSize: 28, marginTop: 2, color: "var(--g-teal)" }} data-testid="ret-have">{money(v.have)}</div><div className="gx-soft" style={{ fontSize: 13 }}>{d.monthly > 0 ? `saving ${rupee(d.monthly)} a month` : "with nothing new put in"}</div></div>
                <div><div className="gx-lbl">Each month after {d.retireAge}</div><div className="gx-serif gx-num" style={{ fontSize: 28, marginTop: 2 }}>{rupee(plan.monthlySpendAtRetirement)}</div><div className="gx-soft" style={{ fontSize: 13 }}>{rupee(d.spend)} today, after {toGo} years of price rise</div></div>
                <div><div className="gx-lbl">Your money lasts</div><div className="gx-serif gx-num" style={{ fontSize: 28, marginTop: 2, color: v.runsOut ? "var(--g-ochre-t)" : "var(--g-teal-d)" }} data-testid="ret-lasts">{v.lasts < d.retireAge ? "Not enough" : v.runsOut ? `to age ${v.lasts}` : `past ${d.planAge}`}</div><div className="gx-soft" style={{ fontSize: 13 }}>you plan until {d.planAge}</div></div>
              </div>
              <div className="gx-soft" style={{ fontSize: 14 }} data-testid="ret-money-line">
                {usingTags
                  ? <>Counting {rupee(tagged.current)} from {tagKeys.length} tagged {tagKeys.length === 1 ? "holding" : "holdings"}{tagged.missing > 0 ? `, ${tagged.missing} not in your latest statement` : ""}{d.lump > 0 ? `, plus ${rupee(d.lump)} you plan to put in today` : ""}.</>
                  : d.saved + earlierOf(d) > 0
                    ? <>Counting {rupee(d.saved + earlierOf(d))}, the amount you told us you have set aside. <a className="gx-link" href="#gx-tags">Tag the holdings for it</a> to follow it on real money.</>
                    : <>Nothing is counted yet{d.lump > 0 ? `, so only the ${rupee(d.lump)} you plan to put in today is counted` : ""}. <a className="gx-link" href="#gx-tags">Tag the funds or deposits you keep for retirement</a>, or start saving.</>}
              </div>
              {gapOnly && !idle && !achieved && (
                <div style={{ background: "var(--g-warn)", borderRadius: 12, padding: "14px 16px" }}>
                  <div style={{ fontWeight: 600, color: "var(--g-warn-t)" }}>You are {money(v.short)} short at {d.retireAge}. Pick one and the chart updates.</div>
                  <div style={{ display: "flex", flexWrap: "wrap", gap: 10, marginTop: 10 }}>
                    <button type="button" className="gx-fix" data-testid="ret-fix-monthly" onClick={fixMonthly}>Save {rupee(v.needFlat)} a month</button>
                    {toGo > 1 && <button type="button" className="gx-fix" data-testid="ret-fix-step" onClick={fixStep}>Start at {rupee(v.needStart)}{d.stepUp ? `, raise it ${d.stepUp}% every year` : ", raise it 10% every year"}</button>}
                    {later && <button type="button" className="gx-fix" data-testid="ret-fix-later" onClick={fixLater}>{d.monthly > 0 ? `Keep ${rupee(d.monthly)}, retire` : "Retire"} at {later} instead</button>}
                  </div>
                </div>
              )}
              {!gapOnly && v.runsOut && !idle && !achieved && <div style={{ background: "var(--g-warn)", borderRadius: 12, padding: "14px 16px", color: "var(--g-warn-t)", fontWeight: 500 }} data-testid="ret-ends-note">You have enough at {d.retireAge}, but with this cushion the money ends at about {v.lasts}, before {d.planAge}. A bigger cushion below needs a bigger pot and lasts longer.</div>}
              {!gapOnly && !v.runsOut && !idle && !achieved && <div style={{ background: "var(--g-ok)", borderRadius: 12, padding: "14px 16px", color: "var(--g-teal-d)", fontWeight: 500 }} data-testid="ret-ok-note">On this plan your money lasts past {d.planAge}{spare > 0 ? `, with ${money(spare)} to spare at ${d.retireAge}` : ""}.</div>}
            </section>

            <section className="gx-card">
              <AgeChart v={v} base={base} d={d} pot={c.pot} label={`Line chart of your money by age. At ${d.retireAge} you would have ${money(v.have)} against ${money(c.pot)} needed${v.runsOut ? `; the money ends at ${v.lasts}` : ""}.`} />
            </section>

            <section className="gx-card" style={{ display: "flex", flexDirection: "column", gap: 12 }} data-testid="ret-cushions">
              <h2 className="gx-serif" style={{ fontSize: 20 }}>How much of the pot you take out each year</h2>
              <p className="gx-soft" style={{ fontSize: 14 }}>The bigger the cushion, the more you need at {d.retireAge}, and the longer the money lasts.</p>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(200px,1fr))", gap: 12 }}>
                {plan.choices.map((x) => (
                  <button key={x.id} type="button" data-testid={`ret-cushion-${x.id}`} aria-pressed={d.cushion === x.id} onClick={() => set("cushion")(x.id)}
                    style={{ textAlign: "left", borderRadius: 12, padding: 14, minHeight: 44, border: `${d.cushion === x.id ? 2 : 1}px solid ${d.cushion === x.id ? "var(--g-teal)" : "var(--g-line2)"}`, background: d.cushion === x.id ? "var(--g-ok)" : "var(--g-field)", color: "var(--g-ink)", display: "flex", flexDirection: "column", gap: 2, cursor: "pointer", font: "inherit" }}>
                    <span style={{ fontWeight: 600 }}>{x.label} · {x.sharePct}%{x.id === "medium" ? " (our suggestion)" : ""}</span>
                    <span className="gx-serif gx-num" style={{ fontSize: 22 }}>{money(x.pot)}</span>
                    <span style={{ fontSize: 13 }}>Lasts until about age {lastsText(x.lastsTo)}{x.shortOfPlan ? `, before ${d.planAge}` : ""}</span>
                    <span className="gx-soft" style={{ fontSize: 13 }}>{x.line}</span>
                  </button>
                ))}
              </div>
            </section>
            </>)}

            <TaggedHoldings holdings={holdings} tags={d.tags} taken={taken} savedTags={saved.tags} asOf={asOf} onChange={set("tags")} />

            <section className="gx-card" style={{ display: "flex", flexDirection: "column", gap: 16 }} data-testid="goal-state">
              <h2 className="gx-serif" style={{ fontSize: 20 }}>Goal settings</h2>
              <div><label className="gx-lbl" htmlFor="rp-name">Name</label><div className="gx-fld" style={{ marginTop: 6 }}><input id="rp-name" data-testid="goal-name" value={d.name} onChange={(e) => set("name")(e.target.value)} /></div></div>
              <div><div className="gx-lbl">Status</div><div style={{ marginTop: 6 }}><Seg options={[{ value: "active", label: "Active" }, { value: "paused", label: "Paused" }, { value: "achieved", label: "Achieved" }, { value: "archived", label: "Archived" }]} value={d.state} onChange={set("state")} label="Goal status" testid="goal-status" /></div>
                <div className="gx-help">Paused: stays on your list, left out of "Can you afford all of it?". Achieved: you reached it. Archived: put away, shown under "Archived" at the bottom of Goals. Achieved and Archived keep the goal's history.</div>
                {(d.state === "achieved" || d.state === "archived") && goal.state !== d.state && (tagKeys.length > 0 || goal.manualLumpsumAllocation > 0) && <div className="gx-help" data-testid="goal-release-note" style={{ color: "var(--g-warn-t)", fontWeight: 500 }}>Saving this frees {tagKeys.length > 0 ? `the ${tagKeys.length} ${tagKeys.length === 1 ? "holding" : "holdings"} tagged to it` : "the money set aside for it"}, so other goals can use {tagKeys.length === 1 ? "it" : "them"}.</div>}
              </div>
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

          <aside className="gx-card" style={{ flex: "1 1 340px", minWidth: 0 }} data-testid="ret-plan">
            <h2 className="gx-serif" style={{ fontSize: 20 }}>Your plan</h2><div className="gx-soft" style={{ fontSize: 13, marginTop: 2 }}>Change a number and watch the chart move.</div>
            <div style={{ marginTop: 16 }}>
              <div className="gx-row"><Slide id="rp-a1" testid="ret-age" label="Your age now" valueText={String(d.age)} min={18} max={70} step={1} value={d.age} onChange={set("age")} changedFrom={chg("age")} /></div>
              <div className="gx-row"><Slide id="rp-a2" testid="ret-retire" label="Retire at" valueText={`${d.retireAge} · ${toGo} years to go · ${retireYear}`} min={40} max={75} step={1} value={d.retireAge} onChange={set("retireAge")} changedFrom={chg("retireAge")} /></div>
              <div className="gx-row"><Slide id="rp-a3" testid="ret-plan-age" label="Plan for money to last until" valueText={String(d.planAge)} min={70} max={100} step={1} value={d.planAge} onChange={set("planAge")} help="Most people plan until 90, so the money does not run out if they live long." changedFrom={chg("planAge")} /></div>
              <div className="gx-row"><MoneyField id="rp-sp" testid="ret-spend" label="You spend each month, in today's money" value={d.spend} onChange={set("spend")} help="Change it if retirement will cost less or more." changedFrom={chg("spend", rupee)} /></div>
              {(saved.saved > 0 || !(pooled && goal.manualLumpsumAllocation > 0)) && ( // one amount at a time: a goal that already holds an earlier-way amount edits that one
                <div className="gx-row"><MoneyField id="rp-sv" testid="ret-saved" label="Money already set aside (not tagged)" value={d.saved} onChange={set("saved")} disabled={usingTags}
                help={usingTags ? "You have tagged holdings, so those are counted instead. Remove the tags to use a typed amount." : "Or tag the funds and deposits you keep for retirement below, and this follows them."} changedFrom={chg("saved", rupee)} /></div>
              )}
              {pooled && goal.manualLumpsumAllocation > 0 && !usingTags && (
                <div className="gx-row" data-testid="ret-setaside"><MoneyField id="rp-man" testid="ret-setaside-input" label="Money set aside the earlier way (not tagged)" value={d.manual} onChange={set("manual")}
                  help={`An amount taken from your total investments, growing as they grow. It is counted as ${rupee(earlierOf(d))} today. Tag holdings below and this is no longer used. If your goals add up to more than you have invested, lower it here.`} changedFrom={chg("manual", rupee)} /></div>
              )}
              <div className="gx-row"><Slide id="rp-lump" testid="ret-lump" label="Put in today (new money)" valueText={rupee(d.lump)} min={0} max={maxLump} step={50000} value={d.lump} onChange={set("lump")} changedFrom={chg("lump", rupee)} /></div>
              <div className="gx-row"><Slide id="rp-mo" testid="ret-sip" label="You save each month" valueText={rupee(d.monthly)} min={0} max={maxMonthly} step={1000} value={d.monthly} onChange={set("monthly")} help={`Needed to retire at ${d.retireAge}: ${rupee(needNow)} a month.`} changedFrom={chg("monthly", rupee)} /></div>
              <div className="gx-row" data-testid="ret-stepup"><div className="gx-lbl">Raise it every year</div>
                <div style={{ marginTop: 6 }}><Seg options={stepChoices.map((x) => ({ value: x, label: x ? `${x}%` : "No rise" }))} value={d.stepUp} onChange={set("stepUp")} label="Yearly raise" testid="ret-stepup-pick" /></div>
                <div className="gx-help">{d.stepUp ? `Your monthly amount goes up ${d.stepUp}% every year, like a salary raise.` : "The same amount every month."}</div>
                {d.stepUp !== saved.stepUp && <div className="gx-chg">Changed from {saved.stepUp ? `${saved.stepUp}% a year` : "no rise"}</div>}
              </div>
              <div className="gx-row" data-testid="ret-assumptions"><div className="gx-lbl">What we assume</div>
                <div style={{ marginTop: 8 }}><Slide id="rp-i1" testid="ret-infl" label="Prices rise each year" valueText={`${d.inflation}%`} min={0} max={12} step={0.5} value={Math.min(12, d.inflation)} onChange={set("inflation")} changedFrom={chg("inflation", (x) => `${x}%`)} /></div>
                <Slide id="rp-i2" testid="ret-before" label="Money grows until you retire" valueText={`${d.before}%`} min={0} max={16} step={0.5} value={Math.min(16, d.before)} onChange={set("before")} changedFrom={chg("before", (x) => `${x}%`)} />
                <Slide id="rp-i3" testid="ret-after" label="Money grows after you retire" valueText={`${d.after}%`} min={0} max={12} step={0.5} value={Math.min(12, d.after)} onChange={set("after")} changedFrom={chg("after", (x) => `${x}%`)} />
                <div className="gx-help" style={{ marginTop: 0 }}>Growth is a guess after fees and tax. After you retire we expect less, because you move to safer investments.{b.otherIncome && b.otherIncome.length ? " Your rent or pension and one-time expenses from when you made this plan are still counted." : ""}</div>
              </div>
            </div>
          </aside>
        </div>
        {dirty && <SaveBar onUndo={() => setD(saved)} onSave={save} />}
      </div>
    </div>
  );
}
