import React, { useMemo, useState } from "react";
import { batchesOf } from "./../inference/aiMigration.js";
import { descriptionsForParts, partsPrompt, PARTS_SCHEMA, readPartsAnswer } from "../inference/parts.js";

const MODEL = "gemini-3.6-flash";
function parseAnswer(text) {
  const t = text.replace(/```json|```/g, "").trim();
  try { return JSON.parse(t); } catch (e) {
    const got = (t.match(/\{[^{}]*(?:\[[^\]]*\][^{}]*)?\}/g) || []).map((x) => { try { return JSON.parse(x); } catch { return null; } }).filter(Boolean);
    if (got.length) return got;
    throw e;
  }
}
async function askBatch(descriptions, apiKey) {
  const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`, {
    method: "POST", headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
    body: JSON.stringify({ contents: [{ role: "user", parts: [{ text: partsPrompt(descriptions) }] }], generationConfig: { maxOutputTokens: 12000, responseMimeType: "application/json", responseSchema: PARTS_SCHEMA } }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error((data.error && data.error.message) || `Request failed (HTTP ${res.status}).`);
  const part = ((data.candidates && data.candidates[0] && data.candidates[0].content.parts) || []).find((p) => typeof p.text === "string" && !p.thought);
  if (!part) throw new Error("No usable response from the model.");
  return readPartsAnswer(descriptions, parseAnswer(part.text));
}
/** A garbled answer is asked again, then in halves; a line that still cannot be read is left unread (asked again next time). Request errors (bad key, quota) stop. */
async function askResilient(descs, key, depth = 0) {
  let got;
  try { got = await askBatch(descs, key); } catch (e) {
    if (!(e instanceof SyntaxError)) { try { got = await askBatch(descs, key); } catch (e2) { if (!(e2 instanceof SyntaxError)) throw e2; } }
    if (!got) {
      if (descs.length > 1) { const h = Math.ceil(descs.length / 2); return { ...(await askResilient(descs.slice(0, h), key, depth + 1)), ...(await askResilient(descs.slice(h), key, depth + 1)) }; }
      return {};
    }
  }
  const missing = descs.filter((d) => !got[d]);
  if (missing.length && depth < 2) return { ...got, ...(await askResilient(missing, key, depth + 1)) };
  return got;
}

/** #239: split every bank description into fixed parts. Button-only; sends descriptions only; changes no category, rule or name. Each batch is stored as it arrives, so a stop loses nothing. */
export default function PartsReader({ transactions, loadKey, onApply, onClose }) {
  const [phase, setPhase] = useState("intro");
  const [progress, setProgress] = useState({ done: 0, total: 0 });
  const [error, setError] = useState("");
  const list = useMemo(() => descriptionsForParts(transactions), [transactions]);
  const rowsLeft = useMemo(() => list.reduce((n, x) => n + x.ids.length, 0), [list]);
  const readRows = transactions.length - rowsLeft;

  async function start() {
    setError("");
    const key = await loadKey();
    if (!key) { setError("Add your Gemini key first (Import tab), then come back."); return; }
    const batches = batchesOf(list.map((x) => x.description), 25);
    setPhase("reading"); setProgress({ done: 0, total: batches.length });
    try {
      for (let i = 0; i < batches.length; i++) {
        onApply(await askResilient(batches[i], key));
        setProgress({ done: i + 1, total: batches.length });
      }
    } catch (e) { setError("Stopped: " + (e.message || "the request failed") + ". The rows already read are kept; press the button again to carry on."); setPhase("intro"); return; }
    setPhase("done");
  }
  const box = { position: "fixed", inset: 0, background: "rgba(0,0,0,.4)", zIndex: 1000, display: "flex", alignItems: "center", justifyContent: "center", padding: 16 };
  const card = { background: "var(--paper, #fff)", color: "var(--ink)", border: "1px solid var(--line)", borderRadius: 8, maxWidth: 600, width: "100%", maxHeight: "86vh", overflow: "auto", padding: 20, fontSize: 13, lineHeight: 1.55 };
  return (
    <div style={box} data-testid="parts-reader"><div style={card}>
      <h3 style={{ margin: "0 0 8px" }}>Read the parts of each description</h3>
      {phase === "intro" && (<>
        <p>Gemini splits each bank description into the same fixed parts (counterparty, bank, mode, reference, sender, remark and so on), so you can check them in Review under each description.</p>
        <p><b>What is sent:</b> only the description text, in small batches, straight from this browser to Google with your own key. No amounts, dates or accounts.</p>
        <p><b>What changes:</b> nothing you have set. Categories, rules, merchant names and groups stay as they are; the parts are only stored and shown. A part that is not printed in the line is left out.</p>
        <p data-testid="parts-count">{readRows} of {transactions.length} transactions read; {rowsLeft} left ({list.length} different descriptions).</p>
        {error && <p style={{ color: "var(--rust)" }}>{error}</p>}
        <div style={{ display: "flex", gap: 8 }}>{rowsLeft > 0 && <button className="btn teal" data-testid="parts-start" onClick={start}>{readRows > 0 ? "Carry on reading" : "Read the parts"}</button>}<button className="bw-reset" onClick={onClose}>Close</button></div>
      </>)}
      {phase === "reading" && <p data-testid="parts-progress">Reading… batch {progress.done} of {progress.total}</p>}
      {phase === "done" && (<><p data-testid="parts-done">Done. The parts are shown under each description in Review.</p><button className="btn teal" onClick={onClose}>Close</button></>)}
    </div></div>
  );
}
