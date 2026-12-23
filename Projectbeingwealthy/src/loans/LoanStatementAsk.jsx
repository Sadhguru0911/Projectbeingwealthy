/**
 * The optional ask for a loan account statement and its review step (V5_SCOPE.md 13 step 9, backlog 697).
 *
 * The statement is the lender's own record of the payments it received. It is optional evidence: it changes no outstanding and no plan. It gives the loan
 * account number and the borrowers once, the span it covers (as coverage), and the lender's receipts, which are tied to the person's own bank debits.
 * As on the summary's review step nothing can be typed or edited: the person sees what was read and the debits it ties, then confirms, or rejects it with a reason.
 *
 * The host gives the reader's inputs and does the writing: `loadKey`, `loadImages(file, password)`, `aiModel`, `onConfirm({ fields, pick, fileName })`, and
 * `evidenceFor(accountId, fields)`, which says what the statement does against the person's debits (shown before anything is saved).
 */
import React, { useEffect, useMemo, useRef, useState } from "react";
import { REJECT_REASONS, MAX_REREADS, afterReject, rereadNote, matchLoanForSummary } from "../intake/loanSummaryReview.js";
import { readLoanStatement } from "../intake/loanStatementRead.js";
import { dayWords } from "./LoanSummaryAsk.jsx";

const rupees = (n) => (typeof n === "number" && Number.isFinite(n) ? "₹" + new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 }).format(n) : "—");
const plural = (n, one, many) => n + " " + (n === 1 ? one : many);

/** The rows the person checks: label, value. Read-only. */
export function statementRows(f) {
  const received = (f.lines || []).filter((l) => !l.bounced);
  return [
    { key: "loanAccountNumber", label: "Loan account number", value: f.loanAccountNumber || "—" },
    { key: "loanType", label: "Loan type", value: f.loanType || "—" },
    { key: "borrowers", label: "Borrowers", value: (f.borrowers || []).join(", ") || "—" },
    { key: "period", label: "Period covered", value: f.periodFrom && f.periodTo ? dayWords(f.periodFrom) + " to " + dayWords(f.periodTo) : "Not read" },
    { key: "emi", label: "EMI", value: rupees(f.emi) },
    { key: "receipts", label: "Payments received", value: received.length ? plural(received.length, "payment", "payments") + ", " + rupees(received.reduce((s, l) => s + l.amount, 0)) + " in all" : "None listed" },
  ];
}

/** What to say after a reject that cannot be fixed by reading again. */
const anotherWords = (reason, rereads) => {
  if (reason === "cutOff") return "You said the statement is cut off. Please share the whole statement, from its heading to its last line: the PDF downloaded from your lender's portal.";
  if (reason === "old") return "You said this statement is old. Please share the latest loan account statement from your lender's portal.";
  return (rereads > 0 ? "I read this statement " + (rereads + 1) + " times and " : "") + "a figure still looks wrong to you. Please share another copy: the PDF downloaded from your lender's portal reads more reliably than a photo.";
};

export default function LoanStatementAsk({ loans, loadKey, loadImages, aiModel, onConfirm, evidenceFor, initialFile, onInitialFileConsumed, onClose, presetLoanId, onSaved }) {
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
  const filesRef = useRef({ file: null, images: null });
  const inputRef = useRef(null);

  const evidence = useMemo(() => {
    if (!evidenceFor || !fields || !pick) return null;
    try { return evidenceFor(pick, fields); } catch (e) { return null; }
  }, [evidenceFor, fields, pick]);

  function reset() { setStage("idle"); setFields(null); setPick(""); setHow(null); setRereads(0); setReason(""); setWords(""); setError(""); setPassword(""); setWrongPassword(false); filesRef.current = { file: null, images: null }; if (inputRef.current) inputRef.current.value = ""; }
  const startOver = () => { reset(); if (onClose) onClose(); };

  async function readFile(file, pwd) {
    if (!file) return;
    reset(); setFileName(file.name); filesRef.current = { file, images: null }; setStage("reading");
    try {
      const key = await loadKey();
      if (!key) { setStage("needsKey"); return; }
      const images = await loadImages(file, pwd || undefined);
      filesRef.current.images = images;
      show(await readLoanStatement(images, { apiKey: key, model: aiModel }));
    } catch (e) {
      if (e && e.needsPassword) { setWrongPassword(!!e.wasWrongPassword); setStage("password"); return; }
      setError((e && e.message) || "I couldn't read that statement."); setStage("error");
    }
  }
  function show(f) {
    setFields(f);
    const m = matchLoanForSummary(f, loans || []);
    setHow(m.how); setPick(m.accountId || (presetLoanId && (loans || []).some((l) => l.id === presetLoanId) ? presetLoanId : (loans || []).length === 1 && !m.how && !f.loanAccountNumber ? loans[0].id : "")); setStage("review");
  }
  useEffect(() => { if (initialFile) { readFile(initialFile); if (onInitialFileConsumed) onInitialFileConsumed(); } }, []); // eslint-disable-line react-hooks/exhaustive-deps

  async function reread() {
    setStage("reading");
    try {
      const key = await loadKey();
      const f = await readLoanStatement(filesRef.current.images, { apiKey: key, model: aiModel, note: rereadNote("figureWrong") });
      setRereads((n) => n + 1); show(f);
    } catch (e) { setError((e && e.message) || "I couldn't read that statement again."); setStage("error"); }
  }
  function reject() {
    const next = afterReject(reason, rereads);
    if (next.action === "reread") { reread(); return; }
    if (next.action === "pickLoan") { setPick(""); setHow(null); setReason(""); setStage("review"); return; }
    setWords(anotherWords(reason, rereads)); setStage("another");
  }
  async function confirm() {
    const r = await onConfirm({ fields, pick, fileName });
    if (r && r.ok) { setDone(r); setStage("saved"); if (onSaved) onSaved(r.message); } else { setError((r && r.message) || "That could not be saved."); setStage("error"); }
  }

  const noLoans = !(loans || []).length;
  return (
    <div data-testid="loan-statement-ask" style={{ border: "1px solid var(--line)", borderRadius: 8, padding: 16, background: "var(--card)", marginBottom: 16 }}>
      {stage === "idle" && (
        <div>
          <div style={{ fontFamily: "'Fraunces', serif", fontSize: 16, fontWeight: 600 }}>Share your loan account statement <span style={{ fontSize: 12, fontWeight: 400, color: "var(--ink-soft)" }}>(optional)</span></div>
          <div style={{ fontSize: 12.5, color: "var(--ink-soft)", margin: "4px 0 10px" }}>
            Your lender's own list of the payments it received. It does not change the outstanding or the plan. It gives the loan account number and the borrowers, the period it covers, and which of your bank debits the lender received, so they can be tied to their months. Read on this device; nothing is saved until you confirm it.
          </div>
          {noLoans
            ? <div data-testid="loan-statement-noloan" style={{ fontSize: 12.5 }}>Share your loan account summary first: it is what puts the loan in the app.</div>
            : (
              <label className="bw-btn small" style={{ cursor: "pointer" }}>
                Choose the statement (PDF or photo)
                <input ref={inputRef} data-testid="loan-statement-file" type="file" accept=".pdf,.png,.jpg,.jpeg,.webp" style={{ display: "none" }} onChange={(e) => readFile(e.target.files[0])} />
              </label>
            )}
        </div>
      )}
      {stage === "reading" && <div data-testid="loan-statement-reading" style={{ fontSize: 13 }}>Reading {fileName}{rereads > 0 ? " again" : ""}…</div>}
      {stage === "needsKey" && <div data-testid="loan-statement-needskey" style={{ fontSize: 13 }}>Reading a statement needs your Gemini key. Add it under Upload, then share the statement again. <button className="bw-btn ghost small" onClick={startOver}>Close</button></div>}
      {stage === "password" && (
        <div data-testid="loan-statement-password" style={{ fontSize: 13 }}>
          {wrongPassword ? "That password didn't work." : "This PDF is password-protected."}{" "}
          <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} style={{ marginLeft: 6 }} />{" "}
          <button className="bw-btn small" onClick={() => readFile(filesRef.current.file, password)}>Open it</button>{" "}
          <button className="bw-btn ghost small" onClick={startOver}>Cancel</button>
        </div>
      )}
      {stage === "error" && <div data-testid="loan-statement-error" style={{ fontSize: 13 }}>{error} <button className="bw-btn ghost small" onClick={startOver}>Start again</button></div>}
      {stage === "saved" && done && (
        <div data-testid="loan-statement-saved" style={{ fontSize: 13 }}>{done.message} <button className="bw-btn ghost small" onClick={startOver}>Done</button></div>
      )}
      {stage === "another" && (
        <div data-testid="loan-statement-another" style={{ fontSize: 13 }}>
          <div style={{ marginBottom: 10 }}>{words}</div>
          <div style={{ fontSize: 12, color: "var(--ink-soft)", marginBottom: 10 }}>Nothing from this statement was saved.</div>
          <button className="bw-btn small" onClick={startOver}>Choose another file</button>
        </div>
      )}
      {(stage === "review" || stage === "reject") && fields && (
        <div>
          <div style={{ fontFamily: "'Fraunces', serif", fontSize: 16, fontWeight: 600 }}>Check what I read</div>
          <div style={{ fontSize: 12, color: "var(--ink-soft)", margin: "2px 0 10px" }}>From {fileName}. Nothing is saved until you confirm. If something is wrong, say so and I will read the statement again; you do not type anything here.</div>
          <table style={{ width: "100%", fontSize: 13, borderCollapse: "collapse" }}>
            <tbody>
              {statementRows(fields).map((r) => (
                <tr key={r.key} data-testid={"loan-statement-row-" + r.key} style={{ borderTop: "1px solid var(--line)" }}>
                  <td style={{ padding: "5px 6px 5px 0", color: "var(--ink-soft)" }}>{r.label}</td>
                  <td style={{ padding: "5px 6px" }} data-testid={"loan-statement-value-" + r.key}>{r.value}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {fields.notes && fields.notes.length > 0 && <ul data-testid="loan-statement-notes" style={{ fontSize: 12, margin: "10px 0 0", paddingLeft: 18 }}>{fields.notes.map((n, i) => <li key={i}>{n}</li>)}</ul>}
          {stage === "review" && evidence && (
            <div data-testid="loan-statement-evidence" style={{ marginTop: 12, fontSize: 13, padding: "10px 12px", border: "1px solid var(--line)", borderRadius: 6 }}>
              <div style={{ fontWeight: 600, marginBottom: 4 }}>Against your bank debits</div>
              {evidence.words.map((w) => <div key={w.key} data-testid={"loan-statement-evidence-" + w.key} style={{ marginTop: 3, color: w.tone === "warn" ? "var(--rust)" : "var(--ink)" }}>{w.text}</div>)}
              {evidence.numberNote && <div data-testid="loan-statement-numbernote" style={{ marginTop: 6, fontSize: 12, color: "var(--rust)" }}>{evidence.numberNote}</div>}
            </div>
          )}
          {stage === "review" && (
            <div style={{ marginTop: 12 }}>
              <div style={{ marginBottom: 10, fontSize: 13 }}>
                <label>
                  Which loan is this?{" "}
                  <select data-testid="loan-statement-pick" value={pick} onChange={(e) => setPick(e.target.value)}>
                    <option value="">Choose</option>
                    {(loans || []).map((l) => <option key={l.id} value={l.id}>{l.label}</option>)}
                  </select>
                </label>
                {how === "number" && <span data-testid="loan-statement-matched" style={{ marginLeft: 8, fontSize: 12, color: "var(--ink-soft)" }}>matched by its loan account number</span>}
                {how === "details" && <span data-testid="loan-statement-matched" style={{ marginLeft: 8, fontSize: 12, color: "var(--ink-soft)" }}>matched by loan type, borrower and amount</span>}
              </div>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                <button className="bw-btn small" data-testid="loan-statement-confirm" disabled={!pick} onClick={confirm}>These are right</button>
                <button className="bw-btn ghost small" data-testid="loan-statement-reject" onClick={() => { setReason(""); setStage("reject"); }}>Something is wrong</button>
                <button className="bw-btn ghost small" data-testid="loan-statement-cancel" onClick={startOver}>Cancel</button>
              </div>
            </div>
          )}
          {stage === "reject" && (
            <div data-testid="loan-statement-reject-panel" style={{ marginTop: 12, fontSize: 13 }}>
              <div style={{ marginBottom: 6 }}>What is wrong?</div>
              {REJECT_REASONS.map((r) => (
                <label key={r.key} style={{ display: "block", marginBottom: 4 }}>
                  <input type="radio" name="loan-statement-reason" data-testid={"loan-statement-reason-" + r.key} checked={reason === r.key} onChange={() => setReason(r.key)} /> {r.label}
                </label>
              ))}
              <div style={{ fontSize: 12, color: "var(--ink-soft)", margin: "6px 0" }}>{reason === "figureWrong" ? (rereads < MAX_REREADS ? "I will read the statement again." : "I have already read it " + (rereads + 1) + " times; I will ask for another copy.") : reason === "wrongLoan" ? "Nothing is read again. You pick the loan." : reason ? "This statement cannot give what it does not show; I will ask for another." : ""}</div>
              <button className="bw-btn small" data-testid="loan-statement-reject-go" disabled={!reason} onClick={reject}>{reason === "figureWrong" && rereads < MAX_REREADS ? "Read it again" : "Continue"}</button>{" "}
              <button className="bw-btn ghost small" onClick={() => setStage("review")}>Back</button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
