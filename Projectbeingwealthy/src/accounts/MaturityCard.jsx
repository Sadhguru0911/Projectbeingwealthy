/** The body of the "was it renewed?" card on Home for a fixed deposit that has reached its maturity date (backlog 646, DATA_MODEL.md 3.12 decision 3).
 *  The title and the sentence around it come from the Home card; this renders the three answers. Reuses Home's hv2 styles. */
export default function MaturityCard({ item, onAnswer }) {
  return (
    <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }} data-testid="maturity-choices">
      <button className="hv2-btn" style={{ marginTop: 0 }} data-testid="maturity-renewed" onClick={() => onAnswer("renewed")}>Yes, it was renewed</button>
      <button className="hv2-chip" data-testid="maturity-matured" onClick={() => onAnswer("matured")}>No, it paid out{item.valueText ? " (" + item.valueText + ")" : ""}</button>
      <button className="hv2-link" style={{ fontSize: 12 }} data-testid="maturity-later" onClick={() => onAnswer("later")}>Remind me later</button>
    </div>
  );
}
