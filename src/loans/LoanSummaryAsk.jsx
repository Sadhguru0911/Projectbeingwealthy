/**
 * The ask for a loan account summary and its review step (V5_SCOPE.md 13 step 5, backlog 701, 705; decided 5 Dec by the person).
 *
 * "Share your loan account summary" opens a file; the reader reads the page; the person sees what was read and either confirms it or rejects it with a
 * reason. No field can be typed or edited. Nothing is saved before the confirm. A reject reads the page again (at most twice) or asks for another version
 * of the document, with the reason in plain words. The only pick is which loan the page belongs to.
 *
 * The host gives the reader's inputs and does the writing: `loadKey`, `loadImages(file, password)`, `aiModel`, and `onConfirm({ fields, pick, fileName })`.
 * `driftFor(accountId, fields)` gives the drift report of a revised summary against the plan from the last one (step 7); it is shown before the page is used.
 */
import React, { useEffect, useMemo, useRef, useState } from "react";
import { loanCompleteness } from "../intake/loanCompleteness.js";
import { REJECT_REASONS, MAX_REREADS, afterReject, rereadNote, matchLoanForSummary } from "../intake/loanSummaryReview.js";
import { readLoanSummary } from "../intake/loanSummaryRead.js";
import { driftWords } from "./driftWords.js";
import { deriveMissingTerms } from "../intake/loanDerive.js"; // backlog 719, narrowed by 731 step 1: arithmetic only; a missing rate, EMI or outstanding is asked for by name, never solved by formula

const rupees = (n) => (typeof n === "number" && Number.isFinite(n) ? "₹" + new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 }).format(n) : "—");
export const dayWords = (d) => { if (!/^\d{4}-\d{2}-\d{2}$/.test(d || "")) return d || "—"; const [y, m, dd] = d.split("-").map(Number); return dd + " " + ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][m - 1] + " " + y; };
const pct = (n) => (typeof n === "number" ? n + "%" : "—");

/** The rows the person checks: label, value, and how the app got it. Read-only. */
export function reviewRows(fields, completeness) {
  const f = fields || {};
  const item = (k) => completeness.anchor.concat(completeness.identity).find((i) => i.key === k);
  const tag = (k) => { const i = item(k); return i ? (i.status === "found" ? "On the page" : i.status === "derived" ? "Worked out from the page" : "Not on the page") : "On the page"; };
  const rows = [
    { key: "asOfDate", label: "Figures as of", value: dayWords(f.asOfDate), tag: tag("asOfDate") },
    { key: "outstanding", label: "Outstanding principal", value: rupees(f.outstanding && f.outstanding.value), tag: tag("outstanding") },
    { key: "rate", label: "Interest rate", value: f.rateAsOfSummary != null ? pct(f.rateAsOfSummary) + " as of that date" + (f.currentRate != null && f.currentRate !== f.rateAsOfSummary ? " (" + pct(f.currentRate) + " now)" : "") : pct(f.currentRate), tag: tag("rate") },
    { key: "emi", label: "EMI", value: rupees(f.emi), tag: tag("emi") },
    { key: "nextEmiDueDate", label: "Next EMI due", value: dayWords(f.nextEmiDueDate), tag: tag("nextEmiDueDate") },
    { key: "remainingMonths", label: "Months left", value: f.remainingMonths != null ? String(f.remainingMonths) : (item("remainingMonths") && item("remainingMonths").value != null ? String(item("remainingMonths").value) : "—"), tag: tag("remainingMonths") },
    { key: "loanAmount", label: "Loan amount", value: rupees(f.loanAmount), tag: f.loanAmount != null ? "On the page" : "Not on the page" },
    { key: "principalRecovered", label: "Principal repaid", value: rupees(f.principalRecovered), tag: f.principalRecovered != null ? "On the page" : "Not on the page" },
    { key: "interestRecovered", label: "Interest paid", value: rupees(f.interestRecovered), tag: f.interestRecovered != null ? "On the page" : "Not on the page" },
    { key: "endDate", label: "Loan ends", value: dayWords(f.endDate), tag: f.endDate ? "On the page" : "Not on the page" },
    { key: "loanType", label: "Loan type", value: f.loanType || "—", tag: tag("loanType") },
    { key: "borrowers", label: "Borrowers", value: (f.borrowers || []).join(", ") || "—", tag: tag("borrowers") },
    { key: "loanAccountNumber", label: "Loan account number", value: f.loanAccountNumber || "—", tag: tag("loanAccountNumber") },
  ];
  return rows;
}

export default function LoanSummaryAsk({ loans, anchors, loadKey, loadImages, aiModel, onConfirm, driftFor, linkOfferFor, initialFile, onInitialFileConsumed, onClose, presetLoanId, onSaved }) {
  const [stage, setStage] = useState("idle"); // idle | reading | review | reject | another | password | error | needsKey | saved
  const [fields, setFields] = useState(null);
  const [fileName, setFileName] = useState("");
  const [pick, setPick] = useState("");
  const [how, setHow] = useState(null);
  const [rereads, setRereads] = useState(0);
  const [reason, setReason] = useState("");
  const [words, setWords] = useState("");
  const [error, setError] = useState("");
  const [password, setPassword] = useState("");
  const [wrongPassword, setWrongPassword] = useState(false);
  const [done, setDone] = useState(null);
  const [linkOn, setLinkOn] = useState(true); // 757: the offer to link matching bank debits; on by default, said in words, one tick to leave it
  const filesRef = useRef({ file: null, images: null });
  const inputRef = useRef(null);

  const completeness = useMemo(() => (fields ? loanCompleteness({ summary: fields }) : null), [fields]);
  // What this page says against the plan from the last summary, shown before the page is used (step 7, backlog 696). Nothing is saved by looking.
  const drift = useMemo(() => {
    if (!driftFor || !fields || !completeness || !completeness.canAnchor || !pick || pick === "__new__") return null;
    try { return driftWords(driftFor(pick, fields)); } catch (e) { return null; }
  }, [driftFor, fields, completeness, pick]);
  // 757: unlinked bank debits that match the EMI on this page, offered with what, why and how to leave them.
  const linkOffer = useMemo(() => {
    if (!linkOfferFor || !fields || !completeness || !completeness.canAnchor) return null;
    try { return linkOfferFor(fields); } catch (e) { return null; }
  }, [linkOfferFor, fields, completeness]);

  function reset() { setLinkOn(true); setStage("idle"); setFields(null); setPick(""); setHow(null); setRereads(0); setReason(""); setWords(""); setError(""); setPassword(""); setWrongPassword(false); filesRef.current = { file: null, images: null }; if (inputRef.current) inputRef.current.value = ""; }
  const startOver = () => { reset(); if (onClose) onClose(); };

  async function readFile(file, pwd) {
    if (!file) return;
    reset(); setFileName(file.name); filesRef.current = { file, images: null }; setStage("reading");
    try {
      const key = await loadKey();
      if (!key) { setStage("needsKey"); return; }
      const images = await loadImages(file, pwd || undefined);
      filesRef.current.images = images;
      const f = await readLoanSummary(images, { apiKey: key, model: aiModel });
      show(f);
    } catch (e) {
      if (e && e.needsPassword) { setWrongPassword(!!e.wasWrongPassword); setStage("password"); return; }
      setError((e && e.message) || "I couldn't read that page."); setStage("error");
    }
  }
  function show(read) {
    const d = deriveMissingTerms(read);
    const f = d.cannot ? { ...d.fields, cannotDerive: d.cannot } : d.fields;
    setFields(f);
    const m = matchLoanForSummary(f, loans || []);
    // The printed number decides first. Otherwise the loan the person came from (746), and with no loan yet the page can only be a new one: nothing to choose.
    const list = loans || [];
    setHow(m.how); setPick(m.accountId || (presetLoanId && list.some((l) => l.id === presetLoanId) ? presetLoanId : list.length === 0 ? "__new__" : "")); setStage("review");
  }
  useEffect(() => { if (initialFile) { readFile(initialFile); if (onInitialFileConsumed) onInitialFileConsumed(); } }, []); // eslint-disable-line react-hooks/exhaustive-deps

  async function reread() {
    setStage("reading");
    try {
      const key = await loadKey();
      const f = await readLoanSummary(filesRef.current.images, { apiKey: key, model: aiModel, note: rereadNote("figureWrong") });
      setRereads((n) => n + 1); show(f);
    } catch (e) { setError((e && e.message) || "I couldn't read that page again."); setStage("error"); }
  }
  function reject() {
    const next = afterReject(reason, rereads);
    if (next.action === "reread") { reread(); return; }
    if (next.action === "pickLoan") { setPick(""); setHow(null); setReason(""); setStage("review"); return; }
    setWords(next.words); setStage("another");
  }
  async function confirm() {
    const r = await onConfirm({ fields, pick, fileName, linkDebits: !!linkOffer && linkOn });
    if (r && r.ok) { setDone(r); setStage("saved"); if (onSaved) onSaved(r.message); } else { setError((r && r.message) || "That could not be saved."); setStage("error"); }
  }

  const needsLoan = pick === "";
  const missingRequired = completeness ? completeness.anchor.filter((i) => i.required && i.status === "missing") : [];

  return (
    <div data-testid="loan-summary-ask" style={{ border: "1px solid var(--line)", borderRadius: 8, padding: 16, background: "var(--card)", marginBottom: 16 }}>
      {stage === "idle" && (
        <div>
          <div style={{ fontFamily: "'Fraunces', serif", fontSize: 16, fontWeight: 600 }}>Share your loan account summary</div>
          <div style={{ fontSize: 12.5, color: "var(--ink-soft)", margin: "4px 0 10px" }}>
            The page on your lender's portal that shows the loan's totals as of a date: outstanding, rate, EMI and months left. It tells the app where the loan stands today; the page is read on this device and nothing is saved until you confirm it.
          </div>
          <label className="bw-btn small" style={{ cursor: "pointer" }}>
            Choose the summary (PDF or photo)
            <input ref={inputRef} data-testid="loan-summary-file" type="file" accept=".pdf,.png,.jpg,.jpeg,.webp" style={{ display: "none" }} onChange={(e) => readFile(e.target.files[0])} />
          </label>
          {(anchors || []).length > 0 && (
            <div data-testid="loan-summary-latest" style={{ marginTop: 12, fontSize: 12, color: "var(--ink-soft)" }}>
              {(anchors || []).map((a) => (
                <div key={a.accountId}>{a.nickname}: summary as of {dayWords(a.asOfDate)}, outstanding {rupees(a.outstanding)} <span style={{ opacity: 0.8 }}>({a.state === "printed" ? "printed" : "confirmed by you"})</span></div>
              ))}
            </div>
          )}
        </div>
      )}
      {stage === "reading" && <div data-testid="loan-summary-reading" style={{ fontSize: 13 }}>Reading {fileName}{rereads > 0 ? " again" : ""}…</div>}
      {stage === "needsKey" && <div data-testid="loan-summary-needskey" style={{ fontSize: 13 }}>Reading a page needs your Gemini key. Add it under Upload, then share the summary again. <button className="bw-btn ghost small" onClick={startOver}>Close</button></div>}
      {stage === "password" && (
        <div data-testid="loan-summary-password" style={{ fontSize: 13 }}>
          {wrongPassword ? "That password didn't work." : "This PDF is password-protected."}{" "}
          <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} style={{ marginLeft: 6 }} />{" "}
          <button className="bw-btn small" onClick={() => readFile(filesRef.current.file, password)}>Open it</button>{" "}
          <button className="bw-btn ghost small" onClick={startOver}>Cancel</button>
        </div>
      )}
      {stage === "error" && <div data-testid="loan-summary-error" style={{ fontSize: 13 }}>{error} <button className="bw-btn ghost small" onClick={startOver}>Start again</button></div>}
      {stage === "saved" && done && (
        <div data-testid="loan-summary-saved" style={{ fontSize: 13 }}>
          {done.message} <button className="bw-btn ghost small" onClick={startOver}>Done</button>
        </div>
      )}
      {stage === "another" && (
        <div data-testid="loan-summary-another" style={{ fontSize: 13 }}>
          <div style={{ marginBottom: 10 }}>{words}</div>
          <div style={{ fontSize: 12, color: "var(--ink-soft)", marginBottom: 10 }}>Nothing from this page was saved.</div>
          <button className="bw-btn small" onClick={startOver}>Choose another file</button>
        </div>
      )}
      {(stage === "review" || stage === "reject") && fields && completeness && (
        <div>
          <div style={{ fontFamily: "'Fraunces', serif", fontSize: 16, fontWeight: 600 }}>Check what I read</div>
          <div style={{ fontSize: 12, color: "var(--ink-soft)", margin: "2px 0 10px" }}>From {fileName}. Nothing is saved until you confirm. If a figure is wrong, say so and I will read the page again; you do not type anything here.</div>
          <table style={{ width: "100%", fontSize: 13, borderCollapse: "collapse" }}>
            <tbody>
              {reviewRows(fields, completeness).map((r) => (
                <tr key={r.key} data-testid={"loan-summary-row-" + r.key} style={{ borderTop: "1px solid var(--line)" }}>
                  <td style={{ padding: "5px 6px 5px 0", color: "var(--ink-soft)" }}>{r.label}</td>
                  <td style={{ padding: "5px 6px" }} data-testid={"loan-summary-value-" + r.key}>{r.value}</td>
                  <td style={{ padding: "5px 0 5px 6px", fontSize: 11.5, color: r.tag === "Worked out from the page" ? "var(--rust)" : "var(--ink-soft)" }}>{r.tag}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {fields.notes && fields.notes.length > 0 && <ul data-testid="loan-summary-notes" style={{ fontSize: 12, margin: "10px 0 0", paddingLeft: 18 }}>{fields.notes.map((n, i) => <li key={i}>{n}</li>)}</ul>}
          {!completeness.canAnchor && (
            <div data-testid="loan-summary-cannot" style={{ fontSize: 12.5, marginTop: 10, padding: "8px 10px", border: "1px solid var(--rust)", borderRadius: 6 }}>
              This page does not give {missingRequired.map((i) => i.label.toLowerCase()).join(", ")}, so it cannot be used as it is. {fields.cannotDerive ? fields.cannotDerive.why + ". " : ""}{completeness.next ? "Please share " + completeness.next.words + " that prints the " + missingRequired.map((i) => i.label.toLowerCase()).join(", ") + "." : ""}
            </div>
          )}
          {completeness.canAnchor && !completeness.identityComplete && (
            <div data-testid="loan-summary-identity-gap" style={{ fontSize: 12, marginTop: 10, color: "var(--ink-soft)" }}>
              Still missing: {completeness.missing.map((i) => i.label.toLowerCase()).join(", ")}. {completeness.next ? completeness.next.words.charAt(0).toUpperCase() + completeness.next.words.slice(1) + " gives it; you can share it later." : ""}
            </div>
          )}
          {stage === "review" && drift && (
            <div data-testid="loan-summary-drift" style={{ marginTop: 12, fontSize: 13, padding: "10px 12px", border: "1px solid var(--line)", borderRadius: 6 }}>
              <div style={{ fontWeight: 600, marginBottom: 4 }}>{drift.title}</div>
              {drift.agree && <div data-testid="loan-summary-drift-agrees">{drift.agree}</div>}
              {drift.lines.map((l) => <div key={l.key} data-testid={"loan-summary-drift-" + l.key} style={{ marginTop: 4, color: l.tone === "warn" ? "var(--rust)" : "var(--ink)" }}>{l.text}</div>)}
              {drift.totals && <div data-testid="loan-summary-drift-totals" style={{ marginTop: 6, fontSize: 12, color: "var(--ink-soft)" }}>{drift.totals}</div>}
              {drift.check && <div data-testid="loan-summary-drift-check" style={{ fontSize: 12, color: "var(--ink-soft)" }}>{drift.check}</div>}
            </div>
          )}
          {stage === "review" && (
            <div style={{ marginTop: 12 }}>
              {completeness.canAnchor && (
                <div style={{ marginBottom: 10, fontSize: 13 }}>
                  <label>
                    Which loan is this?{" "}
                    <select data-testid="loan-summary-pick" value={pick} onChange={(e) => setPick(e.target.value)}>
                      <option value="">Choose</option>
                      {(loans || []).map((l) => <option key={l.id} value={l.id}>{l.label}</option>)}
                      <option value="__new__">A new loan</option>
                    </select>
                  </label>
                  {how === "number" && <span data-testid="loan-summary-matched" style={{ marginLeft: 8, fontSize: 12, color: "var(--ink-soft)" }}>matched by its loan account number</span>}
                  {how === "details" && <span data-testid="loan-summary-matched" style={{ marginLeft: 8, fontSize: 12, color: "var(--ink-soft)" }}>matched by loan type, borrower and amount</span>}
                </div>
              )}
              {linkOffer && (
                <div data-testid="loan-summary-linkoffer" style={{ marginBottom: 10, fontSize: 12.5, border: "1px solid var(--line)", borderRadius: 6, padding: "8px 10px" }}>
                  <label style={{ display: "flex", gap: 8, alignItems: "flex-start", cursor: "pointer" }}>
                    <input type="checkbox" data-testid="loan-summary-linkoffer-on" checked={linkOn} onChange={(e) => setLinkOn(e.target.checked)} style={{ marginTop: 2 }} />
                    <span>
                      Link {linkOffer.count === 1 ? "the 1 bank debit" : "the " + linkOffer.count + " bank debits"} of about {rupees(fields.emi)} ({dayWords(linkOffer.firstDate)}{linkOffer.count > 1 ? " to " + dayWords(linkOffer.lastDate) : ""}) to this loan.
                      <span style={{ display: "block", color: "var(--ink-soft)", marginTop: 2 }}>
                        {linkOffer.count === 1 ? "It is" : "They are"} classified as debt payments but linked to nothing, and the amount matches this EMI, so {linkOffer.count === 1 ? "it is" : "they are"} very likely this loan's. Those on or after {dayWords(fields.asOfDate)} are then checked against the plan automatically; earlier ones are only linked. Untick to leave {linkOffer.count === 1 ? "it" : "them"} as {linkOffer.count === 1 ? "it is" : "they are"}.
                      </span>
                    </span>
                  </label>
                </div>
              )}
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                {completeness.canAnchor && <button className="bw-btn small" data-testid="loan-summary-confirm" disabled={needsLoan} onClick={confirm}>These are right</button>}
                <button className="bw-btn ghost small" data-testid="loan-summary-reject" onClick={() => { setReason(""); setStage("reject"); }}>Something is wrong</button>
                <button className="bw-btn ghost small" data-testid="loan-summary-cancel" onClick={startOver}>Cancel</button>
              </div>
            </div>
          )}
          {stage === "reject" && (
            <div data-testid="loan-summary-reject-panel" style={{ marginTop: 12, fontSize: 13 }}>
              <div style={{ marginBottom: 6 }}>What is wrong?</div>
              {REJECT_REASONS.map((r) => (
                <label key={r.key} style={{ display: "block", marginBottom: 4 }}>
                  <input type="radio" name="loan-summary-reason" data-testid={"loan-summary-reason-" + r.key} checked={reason === r.key} onChange={() => setReason(r.key)} /> {r.label}
                </label>
              ))}
              <div style={{ fontSize: 12, color: "var(--ink-soft)", margin: "6px 0" }}>{reason === "figureWrong" ? (rereads < MAX_REREADS ? "I will read the page again." : "I have already read it " + (rereads + 1) + " times; I will ask for another copy.") : reason === "wrongLoan" ? "You can choose the loan again." : reason ? "A page that is " + (reason === "old" ? "old" : "cut off") + " cannot be fixed by reading it again; I will ask for another copy." : ""}</div>
              <button className="bw-btn small" data-testid="loan-summary-reject-go" disabled={!reason} onClick={reject}>{reason === "figureWrong" && rereads < MAX_REREADS ? "Read it again" : "Continue"}</button>{" "}
              <button className="bw-btn ghost small" onClick={() => setStage("review")}>Back</button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
