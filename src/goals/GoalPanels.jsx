/**
 * The goal card's plain-words panels (C8; GOALS_AND_PROFILES_DESIGN.md 5.3, 5.4, section 6). Presentation only: every figure
 * comes from goalPlan.js / retirement.js, which are tested on their own. Each panel says what the app assumed, why, and how to change it.
 */
import React, { useState } from "react";
import { RETURN_CHOICE_RATES, returnChoiceFor } from "../model/goalDefaults.js";
import { contributionFactor, monthlyUnder } from "./goalPlan.js";

const rupee = (n) => "₹" + Math.round(Number(n) || 0).toLocaleString("en-IN");
/** Money in the words people use: ₹8.83 crore, ₹12 lakh, ₹61,045. */
export function money(n) {
  const v = Math.round(Number(n) || 0);
  if (v >= 10000000) return "₹" + (v / 10000000).toFixed(2).replace(/\.?0+$/, "") + " crore";
  if (v >= 100000) return "₹" + (v / 100000).toFixed(2).replace(/\.?0+$/, "") + " lakh";
  return rupee(v);
}
const small = { fontSize: 11, color: "var(--ink-soft)" };
const box = { border: "1px solid var(--line)", borderRadius: 6, padding: "10px 12px", marginBottom: 10 };

export const RETURN_CHOICES = [
  { id: "safe", label: "Safe", rate: RETURN_CHOICE_RATES.safe, line: "Mostly steady, low-risk savings. Grows slowly." },
  { id: "balanced", label: "Balanced", rate: RETURN_CHOICE_RATES.balanced, line: "A mix of steady and growing investments." },
  { id: "growth", label: "Growth", rate: RETURN_CHOICE_RATES.growth, line: "Mostly shares. Can fall in a bad year, grows more over many years." },
];

/** The three plain return choices and the person's own number. `value` is the rate as a number; `onPick(rate)` is called with the rate. */
export function ReturnChoices({ value, onPick, testid = "return-choices" }) {
  const sel = returnChoiceFor(value);
  return (
    <div data-testid={testid}>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        {RETURN_CHOICES.map((c) => (
          <button key={c.id} type="button" data-testid={`return-${c.id}`} className={sel === c.id ? "bw-btn small" : "bw-btn ghost small"} onClick={() => onPick(c.rate)}>
            {c.label} {c.rate}%
          </button>
        ))}
        <span style={{ ...small, alignSelf: "center" }}>{sel === "custom" ? `Your own: ${value}%` : ""}</span>
      </div>
      <div style={{ ...small, marginTop: 6 }}>{(RETURN_CHOICES.find((c) => c.id === sel) || { line: "Your own number. Try the choices above if unsure." }).line} Not guaranteed, and after fees and taxes it can be lower.</div>
    </div>
  );
}

/** What the card assumed, with Change. Saving marks the rates as the person's own (the word "assumed" goes away). */
export function GoalAssumptions({ goal, onUpdate, note }) {
  const [editing, setEditing] = useState(false);
  const [infl, setInfl] = useState(String(goal.inflationRate));
  const [ret, setRet] = useState(Number(goal.returnRate));
  if (!(Number(goal.returnRate) > 0)) return null;
  const save = () => {
    const i = parseFloat(infl); const r = Number(ret);
    if (!(i >= 0) || !(r >= 0)) return;
    onUpdate({ inflationRate: i, returnRate: r, inflationIsSuggested: i === Number(goal.inflationRate) ? goal.inflationIsSuggested !== false : false, returnIsSuggested: r === Number(goal.returnRate) ? goal.returnIsSuggested !== false : false, returnChoice: returnChoiceFor(r) });
    setEditing(false);
  };
  return (
    <div data-testid="goal-assumptions" style={{ ...small, marginBottom: 10 }}>
      Assumes prices rise {goal.inflationRate}% a year{goal.inflationIsSuggested !== false ? " (assumed)" : ""} and your money grows {goal.returnRate}% a year{goal.returnIsSuggested !== false ? " (assumed)" : ""}. {note}{" "}
      {!editing && <button type="button" data-testid="goal-change-rates" className="bw-btn ghost small" style={{ padding: "1px 8px" }} onClick={() => setEditing(true)}>Change</button>}
      {editing && (
        <div style={{ ...box, marginTop: 8 }}>
          <div className="bw-field" style={{ maxWidth: 260 }}>
            <label>How fast do prices for this rise each year? (%)</label>
            <input data-testid="goal-edit-inflation" type="text" inputMode="decimal" value={infl} onChange={(e) => setInfl(e.target.value)} />
            <span style={small}>For things like education and houses, prices have risen about 8 to 10% a year.</span>
          </div>
          <div style={{ marginBottom: 8 }}>
            <div style={{ fontSize: 11.5, marginBottom: 4 }}>How much will your money grow each year?</div>
            <ReturnChoices value={ret} onPick={setRet} />
            <div className="bw-field" style={{ maxWidth: 200, marginTop: 8 }}>
              <label>Or your own number (%)</label>
              <input data-testid="goal-edit-return" type="text" inputMode="decimal" value={String(ret)} onChange={(e) => setRet(parseFloat(e.target.value) || 0)} />
            </div>
          </div>
          <button type="button" data-testid="goal-save-rates" className="bw-btn small" onClick={save}>Save</button>{" "}
          <button type="button" className="bw-btn ghost small" onClick={() => setEditing(false)}>Cancel</button>
        </div>
      )}
    </div>
  );
}

/** On track, behind, ahead or met, in one sentence with the fixes (G10). */
export function GoalVerdict({ verdict, hasPlan }) {
  if (!verdict) return null;
  const tone = verdict.status === "behind" ? "var(--ochre)" : "var(--teal)";
  let text;
  if (verdict.status === "met") text = "You have reached this goal.";
  else if (verdict.status === "ahead") text = `Ahead. At your current plan you should have about ${money(verdict.projected)} by the date, more than the ${money(verdict.target)} needed.`;
  else if (verdict.status === "onTrack") text = `On track. At your current plan you should have about ${money(verdict.projected)} by the date.`;
  else text = `${hasPlan ? "Behind" : "Not started"}. ${hasPlan ? "At your current plan" : "With nothing planned"} you should have about ${money(verdict.projected)} by the date, ${money(verdict.shortBy)} short of ${money(verdict.target)}.`;
  return (
    <div data-testid="goal-verdict" data-status={verdict.status} style={{ ...box, borderColor: tone }}>
      <div style={{ fontSize: 12.5, fontWeight: 600, color: tone }}>{text}</div>
      {verdict.status === "behind" && (
        <div style={{ ...small, marginTop: 4 }}>
          {verdict.addMonthly ? `To fix it, put in ${rupee(verdict.addMonthly)} more each month` : "To fix it, put in more each month"}
          {verdict.moveMonths ? `, or move the date out by ${verdict.moveMonths} month${verdict.moveMonths === 1 ? "" : "s"}.` : "."}
        </div>
      )}
    </div>
  );
}

/** The one bar under the summary: what is prices rising, what you put in, what grows (G7, G8). */
export function TargetSplit({ split, target }) {
  if (!(target > 0)) return null;
  const pct = (x) => Math.max(0, Math.min(100, (x / target) * 100));
  return (
    <div data-testid="goal-split" style={{ marginBottom: 10 }}>
      <div style={{ display: "flex", height: 8, borderRadius: 3, overflow: "hidden", border: "1px solid var(--line)" }}>
        <div style={{ width: `${pct(split.putIn)}%`, background: "var(--ink)" }} title="What you put in" />
        <div style={{ width: `${pct(split.growth)}%`, background: "var(--teal)" }} title="What it grows" />
      </div>
      <div style={{ ...small, marginTop: 4 }}>
        Of {money(target)}: about {money(split.putIn)} is what you put in and {money(split.growth)} is growth{split.pricesRising > 0 ? `. ${money(split.pricesRising)} of the cost is just prices rising` : ""}.
      </div>
    </div>
  );
}

/** Optional yearly increase of the monthly amount (D7/D8): explained in plain words, default off. */
export function YearlyIncrease({ goal, target, months, onUpdate }) {
  const on = Number(goal.sipStepUpPct) > 0;
  const [pct, setPct] = useState(String(on ? goal.sipStepUpPct : 10));
  const p = parseFloat(pct) || 0;
  const flat = monthlyUnder({ target, returnPct: goal.returnRate, months, current: 0 });
  const start = monthlyUnder({ target, returnPct: goal.returnRate, months, stepUpPct: on ? goal.sipStepUpPct : p });
  return (
    <details data-testid="goal-stepup" style={{ marginTop: 6 }}>
      <summary style={{ fontSize: 11.5, color: "var(--ink-soft)", cursor: "pointer" }}>Raise my monthly amount every year{on ? ` (on, ${goal.sipStepUpPct}%)` : " (off)"}</summary>
      <div style={{ ...box, marginTop: 8 }}>
        <div style={{ fontSize: 11.5, marginBottom: 6 }}>Most people earn more as the years go by. If you raise what you put in each month by a small share every year, you can start with less. This is optional; it is off unless you turn it on.</div>
        <div className="bw-field" style={{ maxWidth: 220 }}>
          <label>Raise it by (% each year)</label>
          <input data-testid="goal-stepup-pct" type="text" inputMode="decimal" value={pct} onChange={(e) => setPct(e.target.value)} />
        </div>
        {months > 12 && flat > 0 && p > 0 && <div style={{ ...small, marginBottom: 8 }}>For this goal: {rupee(flat)} a month every month, or start at {rupee(start)} and raise it {p}% every year.</div>}
        <button type="button" data-testid="goal-stepup-save" className="bw-btn small" onClick={() => onUpdate({ sipStepUpPct: p > 0 ? p : 0 })}>{p > 0 ? "Use this" : "Keep it off"}</button>{" "}
        {on && <button type="button" data-testid="goal-stepup-off" className="bw-btn ghost small" onClick={() => onUpdate({ sipStepUpPct: 0 })}>Turn off</button>}
      </div>
    </details>
  );
}

/** Is the amount today's price or the price on the date? (G3) */
export function AmountBasis({ goal, onUpdate }) {
  const onDate = goal.amountBasis === "onDate";
  return (
    <div data-testid="goal-basis" style={{ ...small, marginBottom: 8 }}>
      The amount, {rupee(goal.costToday)}, is {onDate ? "the price on the date, so it is not raised for rising prices" : "today's price, raised each year for rising prices"}.{" "}
      <button type="button" data-testid="goal-basis-toggle" className="bw-btn ghost small" style={{ padding: "1px 8px" }} onClick={() => onUpdate({ amountBasis: onDate ? "today" : "onDate" })}>
        {onDate ? "Use today's price instead" : "It is the price on the date"}
      </button>
    </div>
  );
}

/** State and the yearly look: mark achieved, pause, resume, confirm it is still right (reviewedOn). */
export function GoalStateControls({ goal, today, onUpdate }) {
  const state = goal.state || "active";
  // An achieved or archived goal lets go of the money it was counting (agreed 16 Dec, backlog 787), so it is free for other goals.
  const release = { assignedInstrumentKeys: [], assignedShares: undefined, manualLumpsumAllocation: 0 };
  const last = goal.reviewedOn || null;
  const stale = last && (Date.parse(today) - Date.parse(last)) / 86400000 > 365;
  return (
    <div data-testid="goal-state" style={{ ...small, marginTop: 8, display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
      {state === "achieved" && <span style={{ color: "var(--teal)", fontWeight: 600 }}>Achieved</span>}
      {state === "paused" && <span style={{ color: "var(--ochre)", fontWeight: 600 }}>Paused</span>}
      {state === "archived" && <span style={{ color: "var(--soft, var(--ochre))", fontWeight: 600 }}>Archived</span>}
      {state !== "achieved" && <button type="button" data-testid="goal-achieved" className="bw-btn ghost small" onClick={() => onUpdate({ state: "achieved", reviewedOn: today, ...release })}>Mark as achieved</button>}
      {state !== "archived" && <button type="button" data-testid="goal-archive" className="bw-btn ghost small" onClick={() => onUpdate({ state: "archived", reviewedOn: today, ...release })}>Archive</button>}
      {state === "active" && <button type="button" data-testid="goal-pause" className="bw-btn ghost small" onClick={() => onUpdate({ state: "paused", reviewedOn: today })}>Pause</button>}
      {state !== "active" && <button type="button" data-testid="goal-resume" className="bw-btn ghost small" onClick={() => onUpdate({ state: "active", reviewedOn: today })}>{state === "achieved" ? "Not achieved yet" : state === "archived" ? "Bring back" : "Resume"}</button>}
      {state === "active" && <span>Achieved or archived goals free their tagged holdings for other goals.</span>}
      <span>{last ? `Last checked ${last}.` : ""}</span>
      <button type="button" data-testid="goal-reviewed" className="bw-btn ghost small" onClick={() => onUpdate({ reviewedOn: today })}>{stale ? "It has been over a year. Still right?" : "Still right"}</button>
    </div>
  );
}

/** Try other numbers without changing the goal (G12). */
export function WhatIf({ goal, target, months }) {
  const [dInfl, setDInfl] = useState(0);
  const [dRet, setDRet] = useState(0);
  const base = monthlyUnder({ target, returnPct: goal.returnRate, months, stepUpPct: goal.sipStepUpPct });
  const infl = Number(goal.inflationRate) + dInfl, ret = Math.max(0, Number(goal.returnRate) + dRet);
  const yrs = months / 12;
  const newTarget = goal.amountBasis === "onDate" ? goal.costToday : goal.costToday * Math.pow(1 + infl / 100, yrs);
  const now = monthlyUnder({ target: newTarget, returnPct: ret, months, stepUpPct: goal.sipStepUpPct });
  const step = (set, v, d) => <span style={{ display: "inline-flex", gap: 4, alignItems: "center" }}><button type="button" className="bw-btn ghost small" style={{ padding: "0 8px" }} onClick={() => set(v - d)}>−</button><button type="button" className="bw-btn ghost small" style={{ padding: "0 8px" }} onClick={() => set(v + d)}>+</button></span>;
  return (
    <details data-testid="goal-whatif" style={{ marginTop: 6 }}>
      <summary style={{ fontSize: 11.5, color: "var(--ink-soft)", cursor: "pointer" }}>Try other numbers (not saved)</summary>
      <div style={{ ...box, marginTop: 8 }}>
        <div style={{ fontSize: 11.5, marginBottom: 4 }}>Prices rise {infl}% a year {step(setDInfl, dInfl, 1)}</div>
        <div style={{ fontSize: 11.5, marginBottom: 6 }}>Your money grows {ret}% a year {step(setDRet, dRet, 1)}</div>
        <div data-testid="goal-whatif-result" style={{ fontSize: 12, fontWeight: 600 }}>{rupee(now)} a month{dInfl || dRet ? ` (instead of ${rupee(base)})` : ""}</div>
        <div style={small}>Nothing here changes your goal. Use Change above to keep a number.</div>
      </div>
    </details>
  );
}

/** A small picture of the way there: what the plan is worth each year, against the target (G6). */
export function PathChart({ goal, target, months, current }) {
  const years = Math.max(1, Math.ceil(months / 12));
  if (!(target > 0) || months <= 0) return null;
  const sip = Number(goal.sipPlannedMonthly) || 0;
  const m = Math.pow(1 + (Number(goal.returnRate) || 0) / 100, 1 / 12) - 1;
  const pts = [];
  for (let y = 0; y <= years; y++) {
    const mo = Math.min(months, y * 12);
    const grown = (current || 0) * Math.pow(1 + (Number(goal.returnRate) || 0) / 100, mo / 12);
    pts.push(grown + sip * contributionFactor(goal.returnRate, mo, goal.sipStepUpPct));
  }
  const W = 280, H = 70, max = Math.max(target, ...pts) * 1.05;
  const x = (i) => (i / years) * W, y = (v) => H - (v / max) * H;
  const path = pts.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(" ");
  return (
    <div data-testid="goal-chart" style={{ marginBottom: 10 }}>
      <svg viewBox={`0 0 ${W} ${H + 4}`} style={{ width: "100%", maxWidth: 420, height: "auto" }} role="img" aria-label={`What your plan is worth each year, against the ${money(target)} needed`}>
        <line x1="0" x2={W} y1={y(target)} y2={y(target)} stroke="var(--ochre)" strokeDasharray="4 3" />
        <path d={path} fill="none" stroke="var(--teal)" strokeWidth="2" />
      </svg>
      <div style={small}>{sip > 0 || current > 0 ? "The line is what your money and planned monthly amount are expected to be worth each year. The dashed line is what you need." : "Nothing is planned yet, so the line stays at zero. The dashed line is what you need."}</div>
    </div>
  );
}

/** All goals together (G11): what they need each month against what a usual month leaves. `income` and `expense` are monthly averages from the statements. */
export function GoalsAffordability({ needs, income, expense }) {
  const total = Math.round(needs.reduce((s, n) => s + n.monthly, 0));
  const left = Math.round((Number(income) || 0) - (Number(expense) || 0));
  const known = Number(income) > 0 && Number(expense) > 0;
  const none = total <= 0;
  const ok = known && left >= total;
  let line;
  if (none) line = "Your goals are already on track without putting in more each month.";
  else if (!known) line = "Add a few months of statements and we can show what a usual month leaves for this.";
  else if (left <= 0) line = `Your statements show about ${rupee(income)} coming in and ${rupee(expense)} going out in a usual month, so nothing is left over for these goals. If an income account is missing, add it and this will update.`;
  else if (ok) line = `A usual month leaves about ${rupee(left)} after spending (income ${rupee(income)}, spending ${rupee(expense)}). That covers it.`;
  else line = `A usual month leaves about ${rupee(left)} after spending (income ${rupee(income)}, spending ${rupee(expense)}), which is ${rupee(total - left)} short. Moving a date out or pausing one goal would close it.`;
  return (
    <div data-testid="goals-afford" style={{ ...box, marginBottom: 14, borderColor: !none && known && !ok ? "var(--ochre)" : "var(--line)" }}>
      <div style={{ fontSize: 12.5, fontWeight: 600 }}>{none ? "Nothing more is needed each month for your goals." : `Your goals need about ${rupee(total)} a month in total${needs.length > 1 ? `, across ${needs.length} goals` : ""}.`}</div>
      <div style={{ ...small, marginTop: 4 }}>{line}</div>
    </div>
  );
}
