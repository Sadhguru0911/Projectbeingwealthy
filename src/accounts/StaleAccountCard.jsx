import { useState } from "react";

/** The body of the "is this account still in use?" card on Home (backlog #195). The title and the sentence around it come from the
 *  Home card; this renders the three answers and, for "closed", the date question. Reuses Home's hv2 styles. */
const field = { padding: "8px 10px", borderRadius: 6, border: "1px solid #A9A08A", fontFamily: "inherit", fontSize: 14 };

export default function StaleAccountCard({ item, onAnswer }) {
  const [mode, setMode] = useState("choose");
  const [date, setDate] = useState(item.suggestedClosedOn || "");
  if (mode === "closed") {
    return (
      <div data-testid="stale-closed">
        <p className="hv2-muted" style={{ marginBottom: 8 }}>When did you close it? The day of your last statement is filled in.</p>
        {item.balance ? <p className="hv2-muted" style={{ marginBottom: 8 }} data-testid="stale-closed-note">Closing it takes {item.balanceText} out of your cash today. If that money moved to another account, it is already counted there.</p> : null}
        <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
          <input data-testid="stale-date" type="date" value={date} max={item.today} onChange={(e) => setDate(e.target.value)} style={field} />
          <button className="hv2-btn" style={{ marginTop: 0 }} data-testid="stale-closed-save" onClick={() => onAnswer("closed", date || null)}>Mark as closed</button>
          <button className="hv2-chip" data-testid="stale-closed-unsure" onClick={() => onAnswer("closed", null)}>I'm not sure of the date</button>
          <button className="hv2-link" style={{ fontSize: 12 }} onClick={() => setMode("choose")}>Back</button>
        </div>
      </div>
    );
  }
  return (
    <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }} data-testid="stale-choices">
      <button className="hv2-btn" style={{ marginTop: 0 }} data-testid="stale-statement" onClick={() => onAnswer("statement")}>Yes, I'll add a statement</button>
      {item.type === "bank" && item.balance ? <button className="hv2-chip" data-testid="stale-unchanged" onClick={() => onAnswer("unchanged")}>Open, nothing has changed ({item.balanceText})</button> : null}
      <button className="hv2-chip" data-testid="stale-close" onClick={() => setMode("closed")}>No, it's closed</button>
      <button className="hv2-link" style={{ fontSize: 12 }} data-testid="stale-later" onClick={() => onAnswer("later")}>Remind me later</button>
    </div>
  );
}
