import { useState } from "react";
import { hiddenId } from "./epfPassbook.js";
import { matchBankSide } from "./pfFields.js";

/** The PF card on Other Investments (V5.7 step 7, backlog 348): what a PF or PPF account holds, as its newest passbook or statement says.
 *  Shown for an account that has a passbook entry. The account id or member id and the UAN are hidden except the last four, with a Show button.
 *  The entries listed under "Entries in this passbook" are NON-CASH events: they are kept off the transactions list and are in no cash-flow, savings or invested total.
 *  Where one is the cash side of a bank row (a PPF deposit, a withdrawal), the row says so, so the same money is not read twice. */
const KIND_LABEL = { contribution: "Contribution", "transfer-in": "Transfer in", deposit: "Deposit", interest: "Interest credited", withdrawal: "Withdrawal", other: "Other" };

export default function PfCard({ acct, entries, transactions, accounts, fmt }) {
  const [reveal, setReveal] = useState(false);
  const withPf = (entries || []).filter((e) => e.pf);
  if (!acct || !acct.pfKind || withPf.length === 0) return null;
  const e = withPf[0], pf = e.pf, b = pf.balances || {};
  const isEpf = acct.pfKind === "EPF";
  const idText = isEpf ? acct.memberId : acct.accountNumber;
  const failed = (pf.checks || []).filter((c) => c.ok === false);
  const matches = matchBankSide(pf.events || [], transactions, accounts, acct.pfKind);
  const row = (l, v, tid) => <div key={l} style={{ display: "flex", justifyContent: "space-between", gap: 12, padding: "3px 0", fontSize: 12.5 }}><span style={{ color: "var(--ink-soft)" }}>{l}</span><span data-testid={tid} style={{ fontFamily: "'IBM Plex Mono', monospace" }}>{fmt(v)}</span></div>;
  return (
    <div data-testid={"pf-card-" + acct.id} style={{ border: "1px solid var(--line)", borderRadius: 8, padding: 12, margin: "0 0 10px", background: "var(--paper)" }}>
      <div style={{ fontSize: 11.5, color: "var(--ink-soft)", marginBottom: 6 }}>
        {acct.pfKind}{acct.status === "closed" ? " · closed" : ""}
        {idText ? <> · {isEpf ? "member id " : "account "}<span data-testid={"pf-id-" + acct.id}>{reveal ? idText : hiddenId(idText)}</span></> : null}
        {isEpf && acct.uan ? <> · UAN <span data-testid={"pf-uan-" + acct.id}>{reveal ? acct.uan : hiddenId(acct.uan)}</span></> : null}
        {idText || acct.uan ? <button className="bw-btn ghost small" style={{ marginLeft: 6, padding: "0 6px" }} data-testid={"pf-reveal-" + acct.id} onClick={() => setReveal(!reveal)}>{reveal ? "Hide" : "Show"}</button> : null}
        {pf.financialYear ? " · year " + pf.financialYear : ""} · as of {e.asOfDate}
      </div>
      {isEpf ? (
        <>
          {row("Your share (employee)", b.employee, "pf-employee")}
          {row("Employer's share", b.employer, "pf-employer")}
          {row("Pension (EPS)", b.pension, "pf-pension")}
          <div data-testid={"pf-eps-line-" + acct.id} style={{ fontSize: 11.5, color: "var(--ink-soft)", marginTop: 4 }}>The pension (EPS) pays a monthly pension from age 60. It cannot be withdrawn as a lump sum, so it is not part of the value above or your net worth.</div>
        </>
      ) : row("Balance", b.balance, "pf-balance")}
      {failed.length > 0 && (
        <div data-testid={"pf-checks-" + acct.id} style={{ fontSize: 11.5, color: "var(--rust)", marginTop: 6 }}>
          The numbers on this {isEpf ? "passbook" : "statement"} do not add up: {failed.map((c) => c.label).join("; ")}.
        </div>
      )}
      {(pf.events || []).length > 0 && (
        <details style={{ marginTop: 8 }} data-testid={"pf-events-" + acct.id}>
          <summary style={{ fontSize: 12, cursor: "pointer" }}>Entries in this {isEpf ? "passbook" : "statement"} ({pf.events.length})</summary>
          <div style={{ fontSize: 11, color: "var(--ink-soft)", margin: "4px 0" }}>These record money moving inside the account. They are not bank transactions and are not in your cash flow or savings.</div>
          <table className="bw-table"><tbody>
            {pf.events.map((ev, i) => (
              <tr key={i}>
                <td style={{ fontSize: 11.5, color: "var(--ink-soft)" }}>{ev.date || ""}</td>
                <td style={{ fontSize: 11.5 }}>{KIND_LABEL[ev.kind] || ev.kind}{ev.wageMonth ? " (" + ev.wageMonth + ")" : ""}{matches[i] ? <span data-testid={"pf-bank-match-" + acct.id + "-" + i} style={{ color: "var(--teal)" }}> · {ev.direction === "in" ? "paid from" : "paid into"} your bank on {matches[i].date}</span> : null}</td>
                <td className="bw-amt">{ev.direction === "out" ? "−" : ""}{fmt(ev.amount)}</td>
              </tr>
            ))}
          </tbody></table>
        </details>
      )}
    </div>
  );
}
