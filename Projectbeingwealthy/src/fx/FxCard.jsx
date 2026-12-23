import { currencyName } from "./fxCurrency.js";
import { checkRate } from "./fxRate.js";
import { convertHoldings, sumPrinted } from "./fxConvert.js";

/** The rate card (V5.7 step 8, backlog 647, 659): shown instead of the review table while a statement is in a currency other than rupees and the rate is not yet confirmed.
 *  It shows the figures as printed, asks which currency when only a symbol was printed, finds or takes a rate for the statement's date, and shows the rupee total it would give.
 *  Nothing is saved from here; "Use this rate" only converts the review table. A rate the AI estimated without a page behind it is labelled and still needs the person's click. */
const num = (n) => new Intl.NumberFormat("en-US", { maximumFractionDigits: 4 }).format(n);

export default function FxCard({ fx, fmt, onChoose, onLook, onEdit, onConfirm, onCancel, onDate }) {
  const dateOk = /^\d{4}-\d{2}-\d{2}$/.test(fx.statementDate || "");
  const printed = (fx.printedHoldings || []).filter((h) => h.include !== false);
  const rate = Number(String(fx.rate || "").replace(/,/g, ""));
  const chk = checkRate({ rate, rateDate: fx.rateDate }, fx.statementDate);
  const rupees = chk.ok ? convertHoldings(printed, { code: fx.code, rate, rateDate: fx.rateDate }).reduce((s, h) => s + (h.currentValue || 0), 0) : null;
  const showProblems = (fx.rate !== "" || fx.rateDate) && !chk.ok;
  return (
    <div data-testid="fx-card" style={{ marginTop: 16, border: "1px solid var(--line)", borderRadius: 8, padding: 14, background: "var(--paper)" }}>
      {!fx.code ? (
        <>
          <div style={{ fontSize: 14, fontWeight: 600, marginBottom: 6 }} data-testid="fx-ask">This statement shows a {fx.symbol} sign but no currency code. Which currency is it?</div>
          <div style={{ fontSize: 12, color: "var(--ink-soft)", marginBottom: 10 }}>The sign alone could mean more than one currency, so the app does not choose for you.</div>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            {fx.choices.map((c) => <button key={c} className="bw-btn small" data-testid={"fx-ask-" + c} onClick={() => onChoose(c)}>{c} · {currencyName(c)}</button>)}
          </div>
          <div style={{ marginTop: 12 }}><button className="bw-btn ghost small" onClick={onCancel}>Cancel</button></div>
        </>
      ) : (
        <>
          <div style={{ fontSize: 14, fontWeight: 600, marginBottom: 4 }} data-testid="fx-title">This statement is in {currencyName(fx.code)} ({fx.code}), as of {fx.statementDate}</div>
          <div style={{ fontSize: 12, color: "var(--ink-soft)", marginBottom: 8 }}>The figures below are as printed. They are converted to rupees at one rate, for the statement's date, and the rupee value stays fixed at that rate until you ask for it to be redone.</div>
          <table className="bw-table" data-testid="fx-printed"><tbody>
            {printed.map((h, i) => (
              <tr key={i}>
                <td style={{ fontSize: 12.5 }}>{h.name}{h.ticker ? <span style={{ color: "var(--ink-soft)" }}> · {h.ticker}</span> : null}</td>
                <td className="bw-amt" style={{ fontSize: 12 }}>{h.units != null ? num(h.units) : ""}</td>
                <td className="bw-amt">{fx.code} {num(h.currentValue || 0)}</td>
              </tr>
            ))}
            <tr><td style={{ fontSize: 12.5, fontWeight: 600 }}>Total as printed</td><td /><td className="bw-amt" style={{ fontWeight: 600 }} data-testid="fx-printed-total">{fx.code} {num(sumPrinted(printed))}</td></tr>
          </tbody></table>

          {!dateOk && <div style={{ marginTop: 10, fontSize: 12.5 }}>The statement's date could not be read. <input className="bw-input" data-testid="fx-statement-date" style={{ width: 120 }} placeholder="YYYY-MM-DD" value={fx.statementDate || ""} onChange={(e) => onDate(e.target.value)} /></div>}
          <div style={{ marginTop: 12, display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
            <button className="bw-btn small" data-testid="fx-lookup" disabled={fx.status === "looking"} onClick={onLook}>{fx.status === "looking" ? "Looking…" : fx.by ? "Look again" : "Find the rate for " + fx.statementDate}</button>
            <span style={{ fontSize: 12, color: "var(--ink-soft)" }}>FBIL reference rate (published by RBI) for that day, or the nearest earlier working day.</span>
          </div>
          {fx.status === "failed" && <div data-testid="fx-failed" style={{ fontSize: 12, color: "var(--rust)", marginTop: 6 }}>No rate could be found: {(fx.problems || []).join("; ")}. You can type one below.</div>}
          <div style={{ marginTop: 10, display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
            <label style={{ fontSize: 12.5 }}>Rupees per 1 {fx.code} <input className="bw-input" data-testid="fx-rate-input" style={{ width: 110 }} inputMode="decimal" value={fx.rate} onChange={(e) => onEdit({ rate: e.target.value })} /></label>
            <label style={{ fontSize: 12.5 }}>for the day <input className="bw-input" data-testid="fx-rate-date" style={{ width: 120 }} placeholder="YYYY-MM-DD" value={fx.rateDate} onChange={(e) => onEdit({ rateDate: e.target.value })} /></label>
          </div>
          {fx.by === "search" && <div data-testid="fx-source" style={{ fontSize: 11.5, color: "var(--ink-soft)", marginTop: 6 }}>{fx.kind || "Rate"} · found on {(fx.sources || []).map((s) => s.title).slice(0, 3).join(", ")}{fx.source ? " (" + fx.source + ")" : ""}</div>}
          {fx.by === "ai-estimate" && <div data-testid="fx-estimate-warning" style={{ fontSize: 12, color: "var(--ochre)", marginTop: 6 }}>Estimated by AI, please check. No web page was found for this rate, so compare it with the published rate before you use it.</div>}
          {fx.by === "typed" && <div data-testid="fx-source" style={{ fontSize: 11.5, color: "var(--ink-soft)", marginTop: 6 }}>A rate you typed. It is kept as yours, with its date.</div>}
          {showProblems && <div data-testid="fx-problems" style={{ fontSize: 12, color: "var(--rust)", marginTop: 6 }}>{chk.problems.join("; ")}.</div>}
          {rupees != null && <div style={{ marginTop: 10, fontSize: 13 }}>In rupees at this rate: <b data-testid="fx-rupee-total">{fmt(rupees)}</b></div>}
          <div style={{ display: "flex", gap: 10, marginTop: 12 }}>
            <button className="bw-btn" data-testid="fx-confirm" disabled={!chk.ok} onClick={onConfirm}>Use this rate</button>
            <button className="bw-btn ghost" data-testid="fx-cancel" onClick={onCancel}>Cancel</button>
          </div>
        </>
      )}
    </div>
  );
}
