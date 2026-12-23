import { useState } from "react";

/** The yearly check on Home (backlog #216): "was the last 12 months a normal year?" for an occasional spend.
 *  Three answers: normal (plus a visible price rise), a yearly number of their own, or part of it was a one-off. */
const field = { padding: "8px 10px", borderRadius: 6, border: "1px solid #A9A08A", fontFamily: "inherit", fontSize: 14, width: 120 };
const money = (n) => "₹" + Math.round(n).toLocaleString("en-IN");
const monthName = (k) => new Date(k + "-01T00:00:00Z").toLocaleDateString("en-IN", { month: "short", year: "2-digit", timeZone: "UTC" });

export default function YearlyCheckCard({ item, onAnswer }) {
  const [mode, setMode] = useState("choose");
  const [pct, setPct] = useState(String(item.inflationPct));
  const [yearly, setYearly] = useState(String(Math.round(item.total)));
  const [left, setLeft] = useState([]);
  const shown = item.spendMonths.slice(0, 6);
  const rise = Math.round(item.total * (Number(pct) || 0) / 100);
  const toggle = (k) => setLeft((l) => (l.includes(k) ? l.filter((x) => x !== k) : [...l, k]));
  const summary = (
    <p className="hv2-muted" style={{ marginBottom: 8 }} data-testid="yearly-months">
      Biggest months: {shown.map((m) => monthName(m.month) + " " + money(m.amount)).join(", ")}.
    </p>
  );
  if (mode === "normal") {
    return (
      <div data-testid="yearly-normal">
        {summary}
        <p className="hv2-muted" style={{ marginBottom: 8 }}>We'll plan for the same again, with prices rising by:</p>
        <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
          <input data-testid="yearly-pct" type="number" min="0" step="0.5" value={pct} onChange={(e) => setPct(e.target.value)} style={{ ...field, width: 80 }} /> <span>% a year = {money(item.total + rise)} next year</span>
          <button className="hv2-btn" style={{ marginTop: 0 }} data-testid="yearly-normal-save" onClick={() => onAnswer("normal", { inflationPct: pct })}>Use this</button>
          <button className="hv2-link" style={{ fontSize: 12 }} onClick={() => setMode("choose")}>Back</button>
        </div>
      </div>
    );
  }
  if (mode === "own") {
    return (
      <div data-testid="yearly-own">
        <p className="hv2-muted" style={{ marginBottom: 8 }}>What do you expect to spend on {item.name} over the next 12 months?</p>
        <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
          <input data-testid="yearly-amount" type="number" min="0" value={yearly} onChange={(e) => setYearly(e.target.value)} style={field} />
          <button className="hv2-btn" style={{ marginTop: 0 }} data-testid="yearly-own-save" onClick={() => onAnswer("own", { yearly })}>Use this</button>
          <button className="hv2-link" style={{ fontSize: 12 }} onClick={() => setMode("choose")}>Back</button>
        </div>
      </div>
    );
  }
  if (mode === "exclude") {
    return (
      <div data-testid="yearly-exclude">
        <p className="hv2-muted" style={{ marginBottom: 8 }}>Tick the months that were one-offs. They're left out; the rest carries forward with prices rising by {pct}% a year.</p>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginBottom: 8 }}>
          {shown.map((m) => (
            <label key={m.month} style={{ display: "flex", gap: 4, alignItems: "center" }}>
              <input type="checkbox" data-testid={"yearly-skip-" + m.month} checked={left.includes(m.month)} onChange={() => toggle(m.month)} /> {monthName(m.month)} {money(m.amount)}
            </label>
          ))}
        </div>
        <button className="hv2-btn" style={{ marginTop: 0 }} data-testid="yearly-exclude-save" disabled={left.length === 0} onClick={() => onAnswer("exclude", { excludeMonths: left, inflationPct: pct })}>Leave these out</button>{" "}
        <button className="hv2-link" style={{ fontSize: 12 }} onClick={() => setMode("choose")}>Back</button>
      </div>
    );
  }
  return (
    <div data-testid="yearly-choices">
      {summary}
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        <button className="hv2-btn" style={{ marginTop: 0 }} data-testid="yearly-yes" onClick={() => setMode("normal")}>Yes, a normal year</button>
        <button className="hv2-chip" data-testid="yearly-no" onClick={() => setMode("own")}>No, I'll enter a number</button>
        <button className="hv2-chip" data-testid="yearly-oneoff" onClick={() => setMode("exclude")}>Part of it was a one-off</button>
        <button className="hv2-link" style={{ fontSize: 12 }} data-testid="yearly-later" onClick={() => onAnswer("later")}>Ask me later</button>
        <button className="hv2-link" style={{ fontSize: 12 }} data-testid="yearly-never" onClick={() => onAnswer("never")}>Don't ask again</button>
      </div>
    </div>
  );
}
