import React, { useEffect, useMemo, useState } from "react";
import { descriptionsToName, batchesOf, batchPrompt, readBatchAnswer, buildMigrationPlan } from "../inference/aiMigration.js";

const MODEL = "gemini-3.6-flash";
const SCHEMA = { type: "ARRAY", items: { type: "OBJECT", properties: { i: { type: "INTEGER" }, aiMerchant: { type: "STRING", nullable: true }, counterpartyType: { type: "STRING", enum: ["merchant", "person", "unclear"] }, incomeKind: { type: "STRING", nullable: true, enum: ["dividend", "interest", "other"] }, displayName: { type: "STRING", nullable: true } }, required: ["i"] } };

function parseAnswer(text) {
  const t = text.replace(/```json|```/g, "").trim();
  try { return JSON.parse(t); } catch (e) {
    // a slightly broken answer: keep every complete {...} object in it
    const got = (t.match(/\{[^{}]*\}/g) || []).map((x) => { try { return JSON.parse(x); } catch { return null; } }).filter(Boolean);
    if (got.length) return got;
    throw e;
  }
}
async function askBatch(descriptions, apiKey) {
  const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`, {
    method: "POST", headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
    body: JSON.stringify({ contents: [{ role: "user", parts: [{ text: batchPrompt(descriptions) }] }], generationConfig: { maxOutputTokens: 8000, responseMimeType: "application/json", responseSchema: SCHEMA } }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error((data.error && data.error.message) || `Request failed (HTTP ${res.status}).`);
  const part = ((data.candidates && data.candidates[0] && data.candidates[0].content.parts) || []).find((p) => typeof p.text === "string" && !p.thought);
  if (!part) throw new Error("No usable response from the model.");
  return readBatchAnswer(descriptions, parseAnswer(part.text));
}
/** A garbled answer is not fatal: ask again, then ask in halves; a line that still cannot be read is left without a name. Request errors (bad key, quota) do stop. */
async function askResilient(descs, key, depth = 0) {
  let got;
  try { got = await askBatch(descs, key); } catch (e) {
    if (!(e instanceof SyntaxError)) { try { got = await askBatch(descs, key); } catch (e2) { if (!(e2 instanceof SyntaxError)) throw e2; } }
    if (!got) {
      if (descs.length > 1) { const h = Math.ceil(descs.length / 2); return { ...(await askResilient(descs.slice(0, h), key, depth + 1)), ...(await askResilient(descs.slice(h), key, depth + 1)) }; }
      return { [descs[0]]: { aiMerchant: null, counterpartyType: null } };
    }
  }
  const missing = descs.filter((d) => !got[d]);
  if (missing.length && depth < 2) { const more = await askResilient(missing, key, depth + 1); return { ...got, ...more }; }
  for (const d of missing) got[d] = { aiMerchant: null, counterpartyType: null };
  return got;
}

/** Step 3 (#162): move stored transactions to AI merchant names. Button-only; backup first; preview before anything changes. */
export default function AiNamesMigration({ transactions, merchantAliases, loadKey, loadSaved, saveSaved, onBackup, onApply, displayName, onClose }) {
  const [phase, setPhase] = useState("intro"); // intro | reading | preview | done
  const [progress, setProgress] = useState({ done: 0, total: 0 });
  const [error, setError] = useState("");
  const [plan, setPlan] = useState(null);
  const [names, setNames] = useState({}); // names already read, kept on this device after every batch so a stop never loses them
  useEffect(() => { (async () => { const d = await loadSaved(); if (d && typeof d === "object") setNames(d); })(); }, []);
  const list = useMemo(() => descriptionsToName(transactions), [transactions]);
  const done0 = list.filter((x) => x.description in names).length;
  const rowCount = useMemo(() => list.reduce((n, x) => n + x.ids.length, 0), [list]);

  async function start() {
    setError("");
    const key = await loadKey();
    if (!key) { setError("Add your Gemini key first (Import tab), then come back."); return; }
    const have = { ...((await loadSaved()) || {}) };
    if (!Object.keys(have).length) onBackup(); // the backup is taken at the first attempt only
    setPhase("reading");
    const batches = batchesOf(list.map((x) => x.description).filter((d) => !(d in have)), 25);
    setProgress({ done: 0, total: batches.length });
    try {
      for (let i = 0; i < batches.length; i++) {
        Object.assign(have, await askResilient(batches[i], key));
        setNames({ ...have }); await saveSaved(have); // after every batch
        setProgress({ done: i + 1, total: batches.length });
      }
    } catch (e) { setNames({ ...have }); setError("Stopped: " + (e.message || "the request failed") + ". Nothing was changed, and the names already read are kept: press the button again to carry on from there."); setPhase("intro"); return; }
    setPlan(buildMigrationPlan(transactions, merchantAliases, have, { displayName }));
    setPhase("preview");
  }
  function apply() { onApply(plan); saveSaved({}); setPhase("done"); }

  const s = plan && plan.summary;
  const box = { position: "fixed", inset: 0, background: "rgba(0,0,0,.4)", zIndex: 1000, display: "flex", alignItems: "center", justifyContent: "center", padding: 16 };
  const card = { background: "var(--paper, #fff)", color: "var(--ink)", border: "1px solid var(--line)", borderRadius: 8, maxWidth: 640, width: "100%", maxHeight: "86vh", overflow: "auto", padding: 20, fontSize: 13, lineHeight: 1.55 };
  return (
    <div style={box} data-testid="ai-migration"><div style={card}>
      <h3 style={{ margin: "0 0 8px" }}>Update merchant names with AI</h3>
      {phase === "intro" && (<>
        <p>{rowCount} transactions ({list.length} different descriptions) still use the app's own reading of the merchant. Gemini can read the name from the description, the same way it does for new PDF statements.</p>
        <p><b>What is sent:</b> only the description text, in small batches, straight from this browser to Google with your own key. No amounts, dates or accounts.</p>
        <p><b>What changes:</b> the merchant name shown and used for each row. Your categories, rules, answers and accounts stay as they are, and each new name joins the group the old one was in. Nothing is changed until you have seen the preview. A backup file is downloaded first.</p>
        {done0 > 0 && <p data-testid="ai-migration-kept">{done0} of {list.length} descriptions already read and kept; only the rest will be asked.</p>}
        {error && <p style={{ color: "var(--rust)" }}>{error}</p>}
        <div style={{ display: "flex", gap: 8 }}><button className="btn teal" data-testid="ai-migration-start" onClick={start}>{done0 > 0 ? "Carry on reading names" : "Back up and read names"}</button><button className="bw-reset" onClick={onClose}>Not now</button></div>
      </>)}
      {phase === "reading" && <p data-testid="ai-migration-progress">Reading names… batch {progress.done} of {progress.total}</p>}
      {phase === "preview" && (<>
        <p data-testid="ai-migration-summary"><b>{s.renamed}</b> rows get a new name, <b>{s.unchanged}</b> keep the same name, <b>{s.noName}</b> have no name Gemini could read from the line (they keep the app's reading), <b>{s.conflicts}</b> are left alone because the new name would land in two different groups.</p>
        {s.merges.length > 0 && (<><b>Several old names become one</b><ul data-testid="ai-migration-merges">{s.merges.slice(0, 12).map((m) => <li key={m.to}>{m.from.slice(0, 4).join(", ")}{m.from.length > 4 ? ` +${m.from.length - 4}` : ""} → <b>{m.to}</b></li>)}</ul>{s.merges.length > 12 && <p>…and {s.merges.length - 12} more</p>}</>)}
        {s.splits.length > 0 && (<><b>One old name becomes several</b><ul data-testid="ai-migration-splits">{s.splits.slice(0, 12).map((m) => <li key={m.from}>{m.from} → {m.to.slice(0, 4).join(", ")}{m.to.length > 4 ? ` +${m.to.length - 4}` : ""}</li>)}</ul>{s.splits.length > 12 && <p>…and {s.splits.length - 12} more</p>}</>)}
        {plan.conflicts.length > 0 && (<><b>Left alone (two groups)</b><ul>{[...new Set(plan.conflicts.map((c) => c.from + " → " + c.to))].slice(0, 8).map((x) => <li key={x}>{x}</li>)}</ul></>)}
        <div style={{ display: "flex", gap: 8, marginTop: 10 }}><button className="btn teal" data-testid="ai-migration-apply" onClick={apply}>Apply these names</button><button className="bw-reset" onClick={onClose}>Cancel, change nothing</button></div>
      </>)}
      {phase === "done" && (<><p data-testid="ai-migration-done">Done. {s.renamed} rows were renamed. The backup file from the start of this step is your way back.</p><button className="btn teal" onClick={onClose}>Close</button></>)}
    </div></div>
  );
}
