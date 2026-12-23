/**
 * The Goals home (GOALS_UI_SPEC.md, mockup screen 1): "Can you afford all of it?" bar, then a card per goal with a small chart and a
 * plain status. Presentation only; App.jsx builds `items` from the same plan code the goal page uses.
 */
import React from "react";
import { GoalsStyle, MiniPath, Pill } from "./ui.jsx";
import { money } from "./GoalPanels.jsx";

const rupee = (n) => "₹" + Math.round(Number(n) || 0).toLocaleString("en-IN");

/**
 * Can you afford all of it? going: what is put into goals each month now; stillNeeded: what would still have to be added to be on track;
 * free: what a usual month leaves after spending, loan payments and what is set aside for planned spends (null when unknown). The black line is the free money.
 */
export function AffordBar({ going, stillNeeded, free, income, expense, loanPayments = 0, plannedSetAside = 0 }) {
  const known = free !== null && free !== undefined && Number(income) > 0 && Number(expense) > 0;
  const total = going + stillNeeded;
  if (!(total > 0) && !(going > 0)) {
    return (
      <section className="gx-card" data-testid="goals-afford"><h2 className="gx-serif" style={{ fontSize: 20 }}>Can you afford all of it?</h2>
        <p style={{ marginTop: 6 }}>Nothing more is needed each month: your goals are already on track without putting in more.</p></section>
    );
  }
  const scale = Math.max(total, known ? free : 0) || 1, over = known && total > free;
  const verdict = !known ? "Add a few months of statements and we can show what a usual month leaves for this."
    : free <= 0 ? `Your statements show about ${rupee(income)} coming in and ${rupee(expense + loanPayments + plannedSetAside)} going out or already promised in a usual month, so nothing is left over for these goals yet.`
    : over ? `Being on track with every goal needs ${rupee(total - free)} a month more than you have free. Choose which goal to move or stretch.`
    : `You can be on track with every goal and still have ${rupee(free - total)} free each month.`;
  return (
    <section className="gx-card" style={{ display: "flex", flexDirection: "column", gap: 14 }} data-testid="goals-afford" data-over={over ? "yes" : "no"}>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "6px 24px", alignItems: "baseline", justifyContent: "space-between" }}>
        <h2 className="gx-serif" style={{ fontSize: 20 }}>Can you afford all of it?</h2>
        {known && <span className="gx-soft" style={{ fontSize: 14 }}>Your free money each month, from your statements: <b className="gx-num" style={{ color: "var(--g-ink)" }}>{rupee(free)}</b></span>}
      </div>
      {known && <p className="gx-soft" style={{ fontSize: 13, marginTop: -6 }} data-testid="goals-afford-working">How it is worked out: income {rupee(income)}, less usual spending {rupee(expense)}{loanPayments > 0 ? `, less loan payments ${rupee(loanPayments)}` : ""}{plannedSetAside > 0 ? `, less ${rupee(plannedSetAside)} a month you set aside for planned spends` : ""}. Change what is set aside on the planned spend itself.</p>}
      <div style={{ position: "relative", padding: "4px 0" }}>
        <div style={{ display: "flex", height: 26, borderRadius: 13, overflow: "hidden", border: "1px solid var(--g-line)", background: "var(--g-field)" }} role="img" aria-label={`Going to goals ${rupee(going)}, still needed ${rupee(stillNeeded)}${known ? ` of ${rupee(free)} free each month` : ""}`}>
          <div style={{ width: `${(going / scale) * 100}%`, background: "var(--g-teal)" }} /><div style={{ width: `${(stillNeeded / scale) * 100}%`, background: "var(--g-ochre)" }} />
        </div>
        {known && free > 0 && <div aria-hidden="true" style={{ position: "absolute", top: 0, bottom: 0, left: `${Math.min(100, (free / scale) * 100)}%`, width: 3, background: "var(--g-ink)" }} />}
      </div>
      <div className="gx-num" style={{ display: "flex", flexWrap: "wrap", gap: "6px 24px" }}>
        <span><i className="gx-key" />Going to goals now {rupee(going)}</span>
        <span><i className="gx-key" style={{ borderTopColor: "var(--g-ochre)" }} />Still needed to be on track {rupee(stillNeeded)}</span>
        {known && free > 0 && <span className="gx-soft">Black line = your free money. Left free after that: {over ? "nothing" : rupee(free - total)}</span>}
      </div>
      <p style={{ fontWeight: 500 }}>{verdict}</p>
    </section>
  );
}

/** One goal card: name, status, target and date, a small chart (or a progress bar for a goal funded from specific holdings), the monthly amount. */
export function GoalTile({ item, onOpen }) {
  return (
    <button type="button" className="gx-card gx-gcard" data-testid="goal-tile" data-goal-id={item.id} data-state={item.state} aria-label={`Open ${item.name}`} onClick={onOpen}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 8, width: "100%" }}>
        <div style={{ minWidth: 0 }}><div className="gx-lbl">{item.kind}</div><h3 className="gx-serif" style={{ fontSize: 20, marginTop: 2 }}>{item.name}</h3></div>
        <Pill tone={item.tone}>{item.pill}</Pill>
      </div>
      <div className="gx-soft" style={{ fontSize: 14 }}>{item.targetText} by {item.dateText}</div>
      {item.series ? <MiniPath money={item.series.money} target={item.target} ariaLabel={`${item.name}: expected ${money(item.series.money[item.series.money.length - 1])} against a goal of ${money(item.target)}`} />
        : <div style={{ height: 10, background: "var(--g-paper)", borderRadius: 5, overflow: "hidden", border: "1px solid var(--g-line)" }} aria-hidden="true"><div style={{ width: `${item.pct}%`, height: "100%", background: item.pct >= 100 ? "var(--g-teal)" : "var(--g-ochre)" }} /></div>}
      <div className="gx-num" style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
        <span className="gx-soft" style={{ fontSize: 13 }}>Now {item.nowText}</span>
        {item.endText && <span style={{ fontSize: 13, fontWeight: 600, color: "var(--g-teal)" }}>Expected {item.endText}</span>}
      </div>
      <div style={{ borderTop: "1px solid var(--g-grid)", paddingTop: 10, display: "flex", justifyContent: "space-between", gap: 8, fontSize: 14, width: "100%" }}>
        <span>{item.monthlyText}</span><span style={{ color: "var(--g-teal-d)", fontWeight: 500 }}>Open</span>
      </div>
    </button>
  );
}

/** The whole Goals home. `header` is the title row (with New goal); `notice` holds anything to say above the cards (over-allocation, investments line). */
export default function GoalsHome({ items, afford, onOpen, header, notice, empty }) {
  const [showPut, setShowPut] = React.useState(false);
  const live = items.filter((it) => it.state !== "archived"), put = items.filter((it) => it.state === "archived");
  return (
    <div className="gx-root" data-testid="goals-home">
      <GoalsStyle />
      <div style={{ maxWidth: 1240, margin: "0 auto", display: "flex", flexDirection: "column", gap: 20 }}>
        {header}
        {notice}
        {afford}
        {items.length === 0 ? empty : (
          <>
            {live.length > 0 && <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(300px,1fr))", gap: 18 }}>
              {live.map((it) => <GoalTile key={it.id} item={it} onOpen={() => onOpen(it.id)} />)}
            </div>}
            {put.length > 0 && (
              <section data-testid="goals-archived" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                <button type="button" className="gx-link" style={{ alignSelf: "flex-start", minHeight: 44, fontSize: 15 }} aria-expanded={showPut} data-testid="goals-archived-toggle" onClick={() => setShowPut(!showPut)}>
                  {showPut ? "Hide" : "Show"} archived goals ({put.length})
                </button>
                {showPut && <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(300px,1fr))", gap: 18 }}>
                  {put.map((it) => <GoalTile key={it.id} item={it} onOpen={() => onOpen(it.id)} />)}
                </div>}
              </section>
            )}
          </>
        )}
      </div>
    </div>
  );
}
