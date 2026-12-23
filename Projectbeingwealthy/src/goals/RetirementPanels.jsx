/**
 * Retirement screens (C8; GOALS_AND_PROFILES_DESIGN.md 5.5, decisions D3 and D4). Three confirmations, then the answer in words.
 * The words "withdrawal rate" are not on the main screen (D3): the choice is the size of the cushion, with the pot and how long it lasts.
 */
import React, { useState } from "react";
import { money, ReturnChoices } from "./GoalPanels.jsx";
import { CUSHIONS, planRetirement, balanceByAge, retirementPatch, inputFromGoal, DEFAULT_PLANNING_AGE } from "./retirement.js";

const small = { fontSize: 11, color: "var(--ink-soft)" };
const box = { border: "1px solid var(--line)", borderRadius: 6, padding: "10px 12px", marginBottom: 10 };
const num = (x) => (Number.isFinite(parseFloat(x)) ? parseFloat(x) : 0);
const rupee = (n) => "₹" + Math.round(Number(n) || 0).toLocaleString("en-IN");

/** The fields the wizard keeps as text, turned into the numbers the planner reads. */
export function inputFromForm(f, years) {
  return {
    age: num(f.age), retireAge: num(f.retireAge), planAge: num(f.planAge) || DEFAULT_PLANNING_AGE, monthlySpendToday: num(f.monthlySpend), endingPaymentsMonthly: num(f.endingPayments), excludeEndingPayments: !!f.excludeEnding,
    lifestyleChangePct: num(f.lifestyle), inflationPct: num(f.inflationPct), returnBeforePct: num(f.returnBeforePct), returnAfterPct: num(f.returnAfterPct), cushion: f.cushion, savedToday: num(f.saved), stepUpPct: num(f.stepUp),
    otherIncome: f.rent && num(f.rent) > 0 ? [{ label: "Rent or pension", perYearToday: num(f.rent) * 12, fromAge: num(f.retireAge), toAge: 200 }] : [],
    oneTimeExpenses: f.onceCost && num(f.onceCost) > 0 ? [{ label: f.onceLabel || "One-time expense", costToday: num(f.onceCost), atAge: num(f.onceAge) || num(f.retireAge) + 1 }] : [],
  };
}

/** The three confirmations and the result, inside the goal wizard. `form`/`setForm` are the wizard's text fields. */
export function RetirementStep({ form, setForm, loanHint }) {
  const input = inputFromForm(form);
  const ok = input.age > 0 && input.retireAge > input.age && input.monthlySpendToday > 0;
  const plan = ok ? planRetirement(input) : null;
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });
  const pick = (k, v) => setForm({ ...form, [k]: v });
  return (
    <div data-testid="retirement-step">
      <h2 className="bw-h2">Your retirement</h2>
      <p className="bw-lead">Three quick confirmations. We have filled in what we know; change anything that is not right.</p>

      <div style={box}>
        <div style={{ fontSize: 12.5, fontWeight: 600, marginBottom: 6 }}>1. Your age, and when you want to stop working</div>
        <div className="bw-grid2">
          <div className="bw-field"><label>Your age now</label><input data-testid="ret-age" type="text" inputMode="numeric" value={form.age} onChange={set("age")} /></div>
          <div className="bw-field"><label>Stop working at</label><input data-testid="ret-retire-age" type="text" inputMode="numeric" value={form.retireAge} onChange={set("retireAge")} /></div>
        </div>
        <div className="bw-field" style={{ maxWidth: 220 }}><label>Plan for money to last until age</label><input data-testid="ret-plan-age" type="text" inputMode="numeric" value={form.planAge} onChange={set("planAge")} /></div>
        <div style={small}>Most people plan until 90 so the money does not run out if they live long.</div>
      </div>

      <div style={box}>
        <div style={{ fontSize: 12.5, fontWeight: 600, marginBottom: 6 }}>2. What you spend in a month, in today's money</div>
        <div className="bw-field" style={{ maxWidth: 280 }}><label>Monthly spending (₹)</label><input data-testid="ret-spend" type="text" inputMode="decimal" value={form.monthlySpend} onChange={set("monthlySpend")} placeholder="e.g. 60000" /></div>
        {loanHint && <div style={{ ...small, marginBottom: 6 }}>{loanHint}</div>}
        <div className="bw-field" style={{ maxWidth: 360 }}><label>Of this, payments that will have ended by then, like a loan (₹ a month, optional)</label><input data-testid="ret-ending" type="text" inputMode="decimal" value={form.endingPayments} onChange={set("endingPayments")} placeholder="0" /></div>
        {num(form.endingPayments) > 0 && (
          <label style={{ fontSize: 12 }}><input data-testid="ret-exclude" type="checkbox" checked={!!form.excludeEnding} onChange={(e) => pick("excludeEnding", e.target.checked)} /> Leave these out of retirement spending</label>
        )}
      </div>

      <div style={box}>
        <div style={{ fontSize: 12.5, fontWeight: 600, marginBottom: 6 }}>3. How big a cushion?</div>
        {plan ? plan.choices.map((c) => (
          <label key={c.id} data-testid={`cushion-${c.id}`} style={{ display: "block", border: `1px solid ${form.cushion === c.id ? "var(--teal)" : "var(--line)"}`, borderRadius: 6, padding: "8px 10px", marginBottom: 6, cursor: "pointer" }}>
            <input type="radio" name="cushion" checked={form.cushion === c.id} onChange={() => pick("cushion", c.id)} />{" "}
            <strong>{c.label}</strong> {c.id === "medium" ? <span style={small}>(our suggestion)</span> : null}
            <div style={{ fontSize: 12, marginTop: 2 }}>Needs about <strong>{money(c.pot)}</strong>. The money lasts until about age <strong>{c.lastsTo >= 200 ? "100+" : c.lastsTo}</strong>.</div>
            {c.shortOfPlan && <div data-testid={`cushion-warn-${c.id}`} style={{ fontSize: 11.5, color: "var(--rust)" }}>This runs out before age {plan.planAge}.</div>}
            <div style={small}>{c.line}</div>
          </label>
        )) : <div style={small}>Fill in the ages and your spending to see the choices.</div>}
        <details style={{ marginTop: 4 }}>
          <summary style={{ ...small, cursor: "pointer" }}>What does the cushion mean?</summary>
          <div style={{ fontSize: 11.5, marginTop: 4 }}>Each year in retirement you take some money out of the pot to spend. A Big cushion means you take out a smaller share of the pot each year (3%), so the pot has to be larger, but it lasts longer. A Small cushion takes out a bigger share (4%), so you need less to start, but it runs out sooner. A smaller pot always means less safety, which is why a bigger share is not "bolder", only riskier.</div>
        </details>
      </div>

      <details data-testid="ret-more" style={{ marginBottom: 10 }}>
        <summary style={{ fontSize: 12, cursor: "pointer" }}>More details (optional)</summary>
        <div style={{ ...box, marginTop: 8 }}>
          <div className="bw-grid2">
            <div className="bw-field"><label>Already set aside for retirement (₹)</label><input data-testid="ret-saved" type="text" inputMode="decimal" value={form.saved} onChange={set("saved")} placeholder="EPF, PPF, NPS, investments" /></div>
            <div className="bw-field"><label>Spending in retirement vs now (%)</label><input data-testid="ret-lifestyle" type="text" inputMode="decimal" value={form.lifestyle} onChange={set("lifestyle")} placeholder="e.g. -10 for less" /></div>
            <div className="bw-field"><label>Prices rise (% a year)</label><input data-testid="ret-inflation" type="text" inputMode="decimal" value={form.inflationPct} onChange={set("inflationPct")} /></div>
            <div className="bw-field"><label>Rent or pension in retirement (₹ a month, today's money)</label><input data-testid="ret-rent" type="text" inputMode="decimal" value={form.rent} onChange={set("rent")} placeholder="0" /></div>
          </div>
          <div style={{ fontSize: 11.5, marginBottom: 4 }}>How much will your money grow each year until you retire?</div>
          <ReturnChoices testid="ret-return-before" value={num(form.returnBeforePct)} onPick={(r) => pick("returnBeforePct", String(r))} />
          <div className="bw-field" style={{ maxWidth: 260, marginTop: 8 }}><label>And after you retire (% a year)</label><input data-testid="ret-return-after" type="text" inputMode="decimal" value={form.returnAfterPct} onChange={set("returnAfterPct")} /><span style={small}>Usually lower, because the money moves to safer places.</span></div>
          <div className="bw-grid2">
            <div className="bw-field"><label>A big one-time expense later (₹, today's money)</label><input data-testid="ret-once-cost" type="text" inputMode="decimal" value={form.onceCost} onChange={set("onceCost")} placeholder="e.g. 1000000" /></div>
            <div className="bw-field"><label>At age</label><input data-testid="ret-once-age" type="text" inputMode="numeric" value={form.onceAge} onChange={set("onceAge")} /></div>
          </div>
          <div className="bw-field" style={{ maxWidth: 280 }}><label>Raise my monthly amount every year by (%) (optional)</label><input data-testid="ret-stepup" type="text" inputMode="decimal" value={form.stepUp} onChange={set("stepUp")} placeholder="Leave empty to keep it the same" /></div>
        </div>
      </details>

      {plan && <RetirementAnswer plan={plan} stepUp={input.stepUpPct} saved={input.savedToday} input={input} />}
    </div>
  );
}

/** The result in words first (D3), then the picture. */
export function RetirementAnswer({ plan, stepUp, saved, input }) {
  const c = plan.chosen, [big, , small_] = plan.choices;
  const rows = balanceByAge(input || {}, c.pot);
  const W = 280, H = 70, max = Math.max(1, ...rows.map((r) => r.balance));
  const x = (i) => (i / Math.max(1, rows.length - 1)) * W, y = (v) => H - (v / max) * H;
  const path = rows.map((r, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(r.balance).toFixed(1)}`).join(" ");
  return (
    <div data-testid="retirement-answer" style={{ ...box, background: "var(--card)" }}>
      <div style={{ fontSize: 13, lineHeight: 1.5 }}>
        At {plan.retireAge} you will be spending about <strong>{rupee(plan.monthlySpendAtRetirement)}</strong> a month. With a {c.label.toLowerCase()} that needs about <strong>{money(c.pot)}</strong> (a big cushion {money(big.pot)}, a small one {money(small_.pot)}); the {rupee(plan.firstYearSpend)} you take out in the first year is {c.sharePct}% of the pot.
        {saved > 0 ? <> You have {money(saved)} set aside, which grows to about {money(plan.savedAtRetirement)}. </> : " "}
        To close the gap put in <strong>{rupee(c.monthlyNeeded)}</strong> a month{stepUp > 0 ? <>, or start at <strong>{rupee(c.monthlyStart)}</strong> and raise it {stepUp}% every year</> : ""}.
      </div>
      <div data-testid="retirement-lasts" style={{ fontSize: 12, marginTop: 6, color: c.shortOfPlan ? "var(--rust)" : "var(--teal)" }}>
        {c.shortOfPlan ? `Warning: with this cushion the money runs out at about age ${c.lastsTo}, before ${plan.planAge}.` : `The money lasts until about age ${c.lastsTo >= 200 ? "100 or more" : c.lastsTo}, past the age ${plan.planAge} you planned for.`}
      </div>
      {rows.length > 1 && (
        <svg viewBox={`0 0 ${W} ${H + 4}`} style={{ width: "100%", maxWidth: 420, height: "auto", marginTop: 8 }} role="img" aria-label="What is left in the pot at each age">
          <path d={path} fill="none" stroke="var(--teal)" strokeWidth="2" />
        </svg>
      )}
      <div style={small}>What is left in the pot, from age {plan.retireAge} to {plan.planAge}. A guide, not a promise.</div>
      <div data-testid="retirement-assumes" style={{ ...small, marginTop: 4 }}>Assumes prices rise {input && input.inflationPct}% a year, your money grows {input && input.returnBeforePct}% a year until you retire and {input && input.returnAfterPct}% after, and money goes in at the end of each month. You can change these under More details (or Change on the goal).</div>
    </div>
  );
}

/** On the retirement goal's card: the answer again, and the cushion can be switched without going back through the steps. */
export function RetirementSummary({ goal, onUpdate }) {
  const input = inputFromGoal(goal);
  if (!goal.retirement || !(input.retireAge > input.age)) return null;
  const plan = planRetirement(input);
  return (
    <div data-testid="retirement-card" style={{ marginBottom: 10 }}>
      <RetirementAnswer plan={plan} stepUp={input.stepUpPct} saved={input.savedToday} input={input} />
      <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center", marginBottom: 6 }}>
        <span style={small}>Cushion:</span>
        {CUSHIONS.map((c) => (
          <button key={c.id} type="button" data-testid={`card-cushion-${c.id}`} className={(goal.retirement.cushion || "medium") === c.id ? "bw-btn small" : "bw-btn ghost small"} onClick={() => onUpdate(retirementPatch(goal, { cushion: c.id }))}>{c.label}</button>
        ))}
      </div>
    </div>
  );
}
