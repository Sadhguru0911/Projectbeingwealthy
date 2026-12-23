/**
 * Create goal, the long-term path in the new look (GOALS_UI_SPEC.md, mockup screen 3). Step "The numbers" asks for the cost, what goes in today,
 * the monthly amount and the two assumptions, with a live result beside it (chart and verdict) that moves as each number moves. The last step
 * tags the holdings that already belong to the goal. Nothing is saved until "Create goal"; the maths is the same code as the goal page.
 */
import React from "react";
import { GoalChart, Seg, Slide, MoneyField, Pill } from "./ui.jsx";
import { goalVerdict, monthlyUnder, lumpsumUnder } from "./goalPlan.js";
import { pathSeries, goalMonthYear } from "./GoalDetail.jsx";
import TaggedHoldings from "./TaggedHoldings.jsx";
import { valueOfTags } from "./tagTracking.js";
import { money, RETURN_CHOICES } from "./GoalPanels.jsx";
import { returnChoiceFor } from "../model/goalDefaults.js";

const rupee = (n) => "₹" + Math.round(Number(n) || 0).toLocaleString("en-IN");
const MON_ADD = (iso, k) => { const d = new Date(iso + "T00:00:00Z"); d.setUTCMonth(d.getUTCMonth() + k); return d.toISOString().slice(0, 10); };

/** Everything the live result shows, worked out from the answers so far. `h` carries computeMath and goalTargetDate from the app. */
export function wizardPlan({ cost, amountBasis, inflation, returnR, years, lump, monthly, stepUpPct, tags, holdings, todayIso, h }) {
  const months = Math.max(0, Math.round(years * 12));
  const dateIso = years > 0 ? h.goalTargetDate(todayIso, years) : todayIso;
  const live = cost > 0 && months > 0;
  const math = live ? h.computeMath(cost, inflation, returnR, years, { amountBasis, stepUpPct }) : null;
  const target = math ? math.targetCorpus : 0;
  const tagged = valueOfTags(tags || {}, holdings || []);
  const baseCurrent = tagged.current, current = baseCurrent + (lump || 0);
  if (!live) return { live, months, dateIso, target, tagged, current, baseCurrent, hasPlan: false };
  const series = pathSeries({ current, sip: monthly, stepUpPct, returnPct: returnR, months });
  const final = series.money[series.money.length - 1], paid = series.put[series.put.length - 1];
  const verdict = goalVerdict({ target, current, sipMonthly: monthly, stepUpPct, returnPct: returnR, months });
  const needFlat = Math.ceil(monthlyUnder({ target, returnPct: returnR, months, stepUpPct: 0, current }));
  const needStep = Math.ceil(monthlyUnder({ target, returnPct: returnR, months, stepUpPct: 10, current }));
  const needNow = stepUpPct > 0 ? Math.ceil(monthlyUnder({ target, returnPct: returnR, months, stepUpPct, current })) : needFlat;
  const lumpAlone = Math.ceil(lumpsumUnder({ target, returnPct: returnR, months, current: baseCurrent }));
  const lumpWithSip = Math.ceil(lumpsumUnder({ target, returnPct: returnR, months, current: baseCurrent, sipMonthly: monthly, stepUpPct }));
  const behind = verdict.status === "behind";
  return { live, months, dateIso, target, math, tagged, current, baseCurrent, hasPlan: monthly > 0 || current > 0, series, final, paid, verdict, behind, needFlat, needStep, needNow, lumpAlone, lumpWithSip,
    rise: amountBasis === "today" ? Math.max(0, target - cost) : 0, spare: !behind ? Math.max(0, final - target) : 0 };
}

/** The live result: headline, verdict, chart, and the one-tap ways to close a gap. */
export function WizardResult({ p, d, todayIso, onFix }) {
  if (!p.live) return (
    <aside className="gx-card" style={{ flex: "1 1 420px", minWidth: 0 }} data-testid="wiz-result">
      <h2 className="gx-serif" style={{ fontSize: 20 }}>What it takes</h2>
      <p className="gx-soft" style={{ marginTop: 6 }}>Fill in what it costs and when you need it, and the path to your goal shows here.</p>
    </aside>
  );
  const yrNow = Number(todayIso.slice(0, 4)), dateText = goalMonthYear(p.dateIso);
  const tone = p.behind ? "warn" : "ok";
  const pillText = p.behind ? `Behind by ${money(p.verdict.shortBy)}` : p.verdict.status === "met" ? "Goal reached" : p.hasPlan ? "On track" : "";
  return (
    <aside className="gx-card" style={{ flex: "1 1 420px", minWidth: 0, display: "flex", flexDirection: "column", gap: 14, alignSelf: "flex-start", position: "sticky", top: 16 }} data-testid="wiz-result" data-status={p.verdict.status}>
      <div>
        <div className="gx-lbl">{p.hasPlan ? "On your plan you would have" : "To reach it you need"}</div>
        {p.hasPlan
          ? <div className="gx-serif gx-num" style={{ fontSize: 38, lineHeight: 1.1, marginTop: 2, color: "var(--g-teal)" }} data-testid="wiz-headline">{money(p.final)}</div>
          : <div className="gx-serif gx-num" style={{ fontSize: 38, lineHeight: 1.1, marginTop: 2, color: "var(--g-teal)" }} data-testid="wiz-headline">{money(p.needFlat)}<span style={{ fontSize: 18, color: "var(--g-soft)" }}> a month</span></div>}
        <p className="gx-soft" style={{ marginTop: 4 }}>
          {p.hasPlan ? `by ${dateText}, against a goal of ${money(p.target)}.` : `Every month until ${dateText}, to have ${money(p.target)}. Or put in ${money(p.lumpAlone)} today and nothing monthly.`}
        </p>
        {pillText && <div style={{ marginTop: 8 }}><Pill tone={tone} testid="wiz-pill">{pillText}</Pill></div>}
      </div>
      <GoalChart testid="wiz-chart" money={p.series.money} put={p.series.put} target={p.target} yearAt={(i) => String(yrNow + i)} dateAt={(i) => goalMonthYear(MON_ADD(todayIso, Math.min(p.months, i * 12)))} endDate={dateText} fmt={money}
        ariaLabel={`Line chart. By ${dateText} you would have ${money(p.final)} against a goal of ${money(p.target)}.`} />
      <div className="gx-num" style={{ display: "grid", gridTemplateColumns: "1fr auto", gap: "6px 12px", fontSize: 14 }}>
        <span className="gx-soft">Cost today</span><b>{money(d.cost)}</b>
        {p.rise > 0 && <><span className="gx-soft">Added by prices rising {d.inflation}% a year</span><b>{money(p.rise)}</b></>}
        <span className="gx-soft">Goal on {dateText}</span><b>{money(p.target)}</b>
        <span className="gx-soft">You put in</span><b>{money(p.paid)}</b>
        <span className="gx-soft">Growth earned</span><b>{money(Math.max(0, p.final - p.paid))}</b>
      </div>
      {p.behind && (
        <div style={{ background: "var(--g-warn)", borderRadius: 12, padding: "14px 16px" }}>
          <div style={{ fontWeight: 600, color: "var(--g-warn-t)" }}>{p.hasPlan ? "Ways to close the gap. Pick one and the chart updates." : "Nothing is planned yet. Pick a way to start and the chart updates."}</div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 10, marginTop: 10 }}>
            <button type="button" className="gx-fix" data-testid="wiz-fix-monthly" onClick={() => onFix({ monthly: p.needFlat, stepUp: 0 })}>Put in {rupee(p.needFlat)} a month</button>
            {p.lumpAlone > 0 && <button type="button" className="gx-fix" data-testid="wiz-fix-lump" onClick={() => onFix({ lump: p.lumpAlone, monthly: 0, stepUp: 0 })}>Put in {rupee(p.lumpAlone)} today, nothing monthly</button>}
            {d.years > 1 && <button type="button" className="gx-fix" data-testid="wiz-fix-step" onClick={() => onFix({ monthly: p.needStep, stepUp: 10 })}>Start at {rupee(p.needStep)}, raise it 10% every year</button>}
          </div>
        </div>
      )}
      {!p.behind && p.hasPlan && <div style={{ background: "var(--g-ok)", borderRadius: 12, padding: "14px 16px", color: "var(--g-teal-d)", fontWeight: 500 }}>On this plan the goal is covered{p.spare > 0 ? ` with ${money(p.spare)} to spare` : ""}.</div>}
      <p className="gx-soft" style={{ fontSize: 13 }}>Worked out with {d.returnR}% a year growth (a true yearly rate), money put in at the end of each month{d.stepUp > 0 ? `, raised ${d.stepUp}% every year` : ""}. It is a guess, not a promise.</p>
    </aside>
  );
}

/** Step "The numbers": the form card. `estimate` is the "describe it and get a rough estimate" block, kept as it was. */
export function WizardNumbers({ d, set, p, typeLabel, estimate, checks }) {
  const dateText = p.live || d.years > 0 ? goalMonthYear(p.dateIso) : "";
  const maxLump = Math.max(100000, Math.ceil(((p.lumpAlone || 0) * 1.25) / 50000) * 50000, Math.ceil(d.lump / 50000) * 50000), lumpStep = maxLump > 1000000 ? 50000 : maxLump > 200000 ? 10000 : 5000;
  const maxMonthly = Math.max(50000, Math.ceil(((p.needFlat || 0) * 2) / 5000) * 5000, Math.ceil(d.monthly / 5000) * 5000);
  const stepChoices = [...new Set([0, 5, 10, 15, d.stepUp])].sort((a, b) => a - b);
  const retLine = (RETURN_CHOICES.find((c) => c.id === returnChoiceFor(d.returnR)) || { line: "Your own number." }).line;
  return (
    <section className="gx-card" style={{ flex: "999 1 440px", minWidth: 0, display: "flex", flexDirection: "column", gap: 0 }} data-testid="wiz-numbers">
      <div className="gx-row">
        <MoneyField id="wz-cost" testid="wiz-cost" label={`What a ${typeLabel.toLowerCase()} goal costs`} value={d.cost} onChange={(v) => set.cost(v)} />
        <div style={{ marginTop: 8 }}><Seg options={[{ value: "today", label: "Price today" }, { value: "onDate", label: "Price on the date" }]} value={d.amountBasis} onChange={set.amountBasis} label="Is the cost today's price" testid="wiz-basis" /></div>
        <div className="gx-help" data-testid="wiz-basis-help">{d.amountBasis === "today" ? "We add the yearly price rise for you, so the goal grows each year." : "You have already counted the price rise. We use this amount as it is."}</div>
        {estimate}
      </div>
      <div className="gx-row"><Slide id="wz-years" testid="wiz-years" label="When you need it" valueText={`${d.years} ${d.years === 1 ? "year" : "years"}${dateText ? " · " + dateText : ""}`} min={1} max={40} step={0.5} value={Math.min(40, Math.max(1, d.years))} onChange={set.years} /></div>
      <div className="gx-row"><Slide id="wz-lump" testid="wiz-lump" label="Put in today (new money)" valueText={rupee(d.lump)} min={0} max={maxLump} step={lumpStep} value={d.lump} onChange={set.lump}
        help={p.live ? `On its own you would need ${rupee(p.lumpAlone)} today${d.monthly > 0 ? `. With ${rupee(d.monthly)} a month, ${rupee(p.lumpWithSip)} today` : ""}. Mix it with the monthly amount below. Money you already hold is tagged in the next step.` : "A one-time amount you plan to put in now."} /></div>
      <div className="gx-row"><Slide id="wz-sip" testid="wiz-sip" label="You put in each month" valueText={rupee(d.monthly)} min={0} max={maxMonthly} step={500} value={d.monthly} onChange={set.monthly}
        help={p.live ? `Needed to reach the goal: ${rupee(p.needNow)} a month. The slider moves in ₹500 steps.` : undefined} /></div>
      <div className="gx-row" data-testid="wiz-stepup"><div className="gx-lbl">Raise it every year</div>
        <div style={{ marginTop: 6 }}><Seg options={stepChoices.map((v) => ({ value: v, label: v ? `${v}%` : "No rise" }))} value={d.stepUp} onChange={set.stepUp} label="Yearly raise" testid="wiz-stepup-pick" /></div>
        <div className="gx-help">{d.stepUp ? `Your monthly amount goes up ${d.stepUp}% every year, like a salary raise.` : "The same amount every month. Most people earn more each year, so raising it lets you start with less."}</div>
      </div>
      <div className="gx-row" data-testid="wiz-assumptions"><div className="gx-lbl">What we assume (you can change these)</div>
        <div style={{ marginTop: 8 }}><Slide id="wz-infl" testid="wiz-infl" label="Prices rise each year" valueText={`${d.inflation}%`} min={0} max={15} step={0.5} value={Math.min(15, d.inflation)} onChange={set.inflation} /></div>
        <Slide id="wz-ret" testid="wiz-ret" label="Your money grows each year" valueText={`${d.returnR}%`} min={0} max={20} step={0.5} value={Math.min(20, d.returnR)} onChange={set.returnR} />
        <div className="gx-help" style={{ marginTop: 0 }}>{retLine} Growth is a guess after fees and tax. It is not guaranteed. These are our suggestions for this kind of goal until you change them.</div>
        {checks}
      </div>
    </section>
  );
}

/** The last step: the holdings that already belong to this goal, with a share for each. */
export function WizardMoney({ holdings, tags, taken, asOf, onTags, children }) {
  return (
    <div style={{ flex: "999 1 440px", minWidth: 0, display: "flex", flexDirection: "column", gap: 18 }}>
      <TaggedHoldings holdings={holdings} tags={tags} taken={taken} savedTags={{}} asOf={asOf} onChange={onTags} />
      {children}
    </div>
  );
}
