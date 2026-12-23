import React, { useEffect, useState } from "react";
import { POLICY_SCHEMA } from "./policySchema.js";
import { POLICY_PROMPT, POLICY_FIELDS, POLICY_LISTS, readPolicy, buildPolicy, fmtValue, listLine, maskLongNumbers } from "./policy.js";
import PolicyNumber from "./PolicyNumber.jsx";

const MODEL = "gemini-3.6-flash";
async function askPolicy(images, apiKey, model) {
  const parts = [...images.map((b) => ({ inlineData: { mimeType: "image/png", data: b } })), { text: POLICY_PROMPT }];
  const send = (withSchema) => fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model || MODEL}:generateContent`, {
    method: "POST", headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
    body: JSON.stringify({ contents: [{ role: "user", parts }], generationConfig: { maxOutputTokens: 16000, responseMimeType: "application/json", ...(withSchema ? { responseSchema: POLICY_SCHEMA } : {}) } }),
  });
  // The answer is asked for in a fixed shape (value, quote, page for every field). If the service refuses that shape (HTTP 400), the same request is sent once more without it.
  let res = await send(true);
  if (res.status === 400) res = await send(false);
  const data = await res.json();
  if (!res.ok) throw new Error((data.error && data.error.message) || `Request failed (HTTP ${res.status}).`);
  const part = ((data.candidates && data.candidates[0] && data.candidates[0].content.parts) || []).find((p) => typeof p.text === "string" && !p.thought);
  if (!part) throw new Error("No usable response from the model.");
  const text = part.text.replace(/```json|```/g, "").trim();
  return { answer: JSON.parse(text), text };
}

/** #247: read one policy, show what was read, save only after the person has seen it. Button-driven; sends the page images and the prompt to Gemini, nothing else. */
export default function PolicyReader({ file, password, loadKey, renderPages, model, onSave, onClose }) {
  const [phase, setPhase] = useState("notice");
  const [error, setError] = useState("");
  const [reading, setReading] = useState(null);
  const [images, setImages] = useState([]);
  const [removed, setRemoved] = useState({});
  const [raw, setRaw] = useState("");
  const [copied, setCopied] = useState(false);
  const isPdf = /\.pdf$/i.test(file.name);

  async function start() {
    setError("");
    const key = await loadKey();
    if (!key) { setError("Add your Gemini key first (Import tab), then come back."); return; }
    if (!isPdf) { setError("Policies are read from a PDF. Please upload the PDF of the policy."); return; }
    setPhase("reading");
    try {
      const imgs = await renderPages(file, password || undefined);
      if (!imgs.length) throw new Error("Couldn't render any pages from that PDF.");
      setImages(imgs);
      const { answer, text } = await askPolicy(imgs, key, model);
      setRaw(text);
      setReading(readPolicy(answer, { name: file.name, at: new Date().toISOString().slice(0, 10) }));
      setPhase("review");
    } catch (e) { setError(e instanceof SyntaxError ? "The answer could not be read. Nothing was saved. You can try again." : (e.message || "The request failed.") + " Nothing was saved."); setPhase("notice"); }
  }
  useEffect(() => { /* the person starts it with the button; nothing is sent before that */ }, []);

  function save() {
    onSave(buildPolicy(reading, { removed }, { name: file.name, at: new Date().toISOString().slice(0, 10) }));
  }
  const shown = reading ? POLICY_FIELDS.filter(([k]) => reading.fields[k]) : [];
  const notPrinted = reading ? POLICY_FIELDS.filter(([k, label]) => !reading.fields[k] && !reading.dropped.includes(label)).map((f) => f[1]) : [];
  const pagesToShow = reading && reading.schedulePages.length ? reading.schedulePages.slice(0, 2) : [1];

  return (
    <div data-testid="policy-reader" style={{ position: "fixed", inset: 0, background: "rgba(20,20,20,.55)", zIndex: 60, overflow: "auto", padding: 16 }}>
      <div style={{ maxWidth: 800, margin: "0 auto", padding: 22, background: "var(--card, #fff)", color: "var(--ink)", border: "1px solid var(--line, #ddd)", borderRadius: 12, boxShadow: "0 12px 40px rgba(0,0,0,.35)" }}>
        <h3 style={{ marginTop: 0 }}>Insurance policy</h3>
        {phase === "notice" && (
          <>
            <p>This sends the pages of <b>{file.name}</b> to Gemini to read the policy. The document may include names, addresses and other personal details. Only what you keep below is saved on this device (including the full policy number, which is hidden on screen until you tap the eye).</p>
            {error && <p data-testid="policy-error" style={{ color: "var(--bad, #b00020)" }}>{error}</p>}
            <button className="bw-btn" data-testid="policy-read" onClick={start}>Read this policy</button>{" "}
            <button className="bw-btn ghost" onClick={onClose}>Cancel</button>
          </>
        )}
        {phase === "reading" && <p data-testid="policy-reading">Reading the policy&hellip; this can take a minute.</p>}
        {phase === "review" && reading && (
          <>
            {reading.documentType !== "insurance_policy" && <p data-testid="policy-doctype" className="bw-muted">The reader describes this document as "{String(reading.documentType).replace(/_/g, " ")}". Check what was read before saving.</p>}
            {shown.length === 0 && <p>Nothing could be read from this document. Nothing is saved.</p>}
            <p className="bw-muted">Check each line against the document. Untick a line to leave it out. Blank means the document does not print it.</p>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 220px", gap: 16 }}>
              <table className="bw-table" data-testid="policy-review-table" style={{ width: "100%", borderCollapse: "collapse" }}>
                <tbody>
                  {shown.map(([k, label, kind]) => {
                    const f = reading.fields[k];
                    return (
                      <tr key={k} data-testid={"policy-row-" + k}>
                        <td style={{ width: 24 }}><input type="checkbox" checked={!removed[k]} onChange={(e) => setRemoved((r) => ({ ...r, [k]: !e.target.checked }))} aria-label={"Keep " + label} /></td>
                        <td>{label}</td>
                        <td>{k === "policyNumber" ? <b><PolicyNumber value={f.value} /></b> : <b>{fmtValue(kind, f.value)}</b>}{f.unquoted ? <div data-testid={"policy-unquoted-" + k} style={{ fontSize: 12, color: "var(--warn, #8a5a00)" }}>no printed words quoted, check against the page</div> : null}{f.quoteMismatch ? <div data-testid={"policy-mismatch-" + k} style={{ fontSize: 12, color: "var(--warn, #8a5a00)" }}>this number is not in the quoted words (it may have been worked out, not printed), check against the page</div> : null}{f.na ? <div className="bw-muted" style={{ fontSize: 12 }}>printed as shown</div> : null}{f.quote ? <div className="bw-muted" style={{ fontSize: 12 }}>&ldquo;{k === "policyNumber" ? maskLongNumbers(f.quote) : f.quote}&rdquo;{f.page ? " (page " + f.page + ")" : ""}</div> : f.classified ? <div className="bw-muted" style={{ fontSize: 12 }}>sorted by the reader, not printed words</div> : null}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              <div>{pagesToShow.map((n) => images[n - 1] && <img key={n} alt={"Page " + n + " of the document"} src={"data:image/png;base64," + images[n - 1]} style={{ width: "100%", border: "1px solid var(--line, #ddd)", marginBottom: 8 }} />)}</div>
            </div>
            {POLICY_LISTS.filter(([k]) => reading.lists[k]).map(([k, label]) => (
              <div key={k} data-testid={"policy-list-" + k} style={{ marginTop: 10 }}><b>{label}</b>
                <ul style={{ margin: "4px 0 0 18px" }}>{reading.lists[k].map((it, i) => <li key={i}>{listLine(k, it)}{it.unquoted ? <span className="bw-muted" style={{ fontSize: 12 }}> (no printed words quoted, check against the page)</span> : null}</li>)}</ul>
              </div>
            ))}
            {reading.checks.length > 0 && <div data-testid="policy-checks" style={{ marginTop: 10 }}>{reading.checks.map((c, i) => <p key={i} style={{ margin: "4px 0" }}>{c}</p>)}</div>}
            {reading.dropped.length > 0 && <p data-testid="policy-dropped" className="bw-muted" style={{ marginTop: 10, fontSize: 13 }}>Read but not usable (not a date or amount in the expected form), so not shown: {reading.dropped.join(", ")}.</p>}
            {notPrinted.length > 0 && <p data-testid="policy-notprinted" className="bw-muted" style={{ marginTop: 10, fontSize: 13 }}>The reader returned nothing for: {notPrinted.join(", ")}. The document may not print these.</p>}
            <details data-testid="policy-raw" style={{ marginTop: 10 }}>
              <summary>Show what the reader returned</summary>
              <p className="bw-muted" style={{ fontSize: 12, margin: "4px 0" }}>This is the reader&rsquo;s reply as received. It can include names and numbers from the document.</p>
              <button className="bw-btn ghost" data-testid="policy-raw-copy" onClick={() => { try { navigator.clipboard.writeText(raw).then(() => setCopied(true)); } catch (e) { /* the text can still be selected below */ } }}>{copied ? "Copied" : "Copy"}</button>
              <pre style={{ whiteSpace: "pre-wrap", fontSize: 12, maxHeight: 240, overflow: "auto", userSelect: "all" }}>{raw}</pre>
            </details>
            <div style={{ marginTop: 14 }}>
              <button className="bw-btn" data-testid="policy-save" disabled={shown.length === 0} onClick={save}>Save this policy</button>{" "}
              <button className="bw-btn ghost" data-testid="policy-discard" onClick={onClose}>Don&rsquo;t save</button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
