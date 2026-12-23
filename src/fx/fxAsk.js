/** V5.7 step 8 (backlog 647, 659): the two Gemini calls for a rate. Call 1 has Google Search on and no schema; if its labelled lines cannot be read, call 2 reads the number out of
 *  call 1's own text (no search). If search is unavailable, or the answer was not grounded in any page, the rate is labelled "estimated by AI" and must be checked by the person.
 *  Only the currency code and the date are sent. fetchImpl is given for tests. */
import { rateSearchPrompt, parseRateText, checkRate, RATE_EXTRACT_SCHEMA } from "./fxRate.js";

const textOf = (data) => ((data && data.candidates && data.candidates[0] && data.candidates[0].content && data.candidates[0].content.parts) || []).filter((p) => typeof p.text === "string" && !p.thought).map((p) => p.text).join("\n");
const sourcesOf = (data) => {
  const chunks = (data && data.candidates && data.candidates[0] && data.candidates[0].groundingMetadata && data.candidates[0].groundingMetadata.groundingChunks) || [];
  const seen = new Set(); const out = [];
  for (const c of chunks) { const w = c && c.web; if (w && w.uri && !seen.has(w.uri)) { seen.add(w.uri); out.push({ title: w.title || w.uri, uri: w.uri }); } }
  return out;
};

async function call(fetchImpl, apiKey, model, body) {
  const res = await fetchImpl(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
    method: "POST", headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey }, body: JSON.stringify(body),
  });
  let data = null; try { data = await res.json(); } catch { data = null; }
  return { status: res.status, ok: !!res.ok, data };
}

/** @returns { ok, rate, rateDate, kind, source, sources, by: "search"|"ai-estimate", problems } */
export async function askRate(code, date, apiKey, model, fetchImpl) {
  const f = fetchImpl || fetch; const m = model || "gemini-3.6-flash";
  const contents = [{ role: "user", parts: [{ text: rateSearchPrompt(code, date) }] }];
  let r = await call(f, apiKey, m, { contents, tools: [{ google_search: {} }], generationConfig: { maxOutputTokens: 2000 } });
  let searched = r.ok;
  if (!r.ok) {
    if (r.status === 400 || r.status === 403 || r.status === 404) { r = await call(f, apiKey, m, { contents, generationConfig: { maxOutputTokens: 2000 } }); searched = false; }
    if (!r.ok) return { ok: false, by: null, sources: [], problems: [`the rate could not be asked for (${r.status || "no answer"})`] };
  }
  const text = textOf(r.data);
  const sources = searched ? sourcesOf(r.data) : [];
  let parsed = parseRateText(text);
  if (!parsed || !parsed.rateDate) {
    const r2 = await call(f, apiKey, m, { contents: [{ role: "user", parts: [{ text: "Read the rate out of this answer exactly as stated; never work one out.\n\n" + text }] }], generationConfig: { maxOutputTokens: 500, responseMimeType: "application/json", responseSchema: RATE_EXTRACT_SCHEMA } });
    if (r2.ok) { try { const j = JSON.parse(textOf(r2.data).replace(/```json|```/g, "").trim()); if (j && Number.isFinite(j.rate)) parsed = { rate: j.rate, rateDate: j.rateDate || null, kind: j.kind || null, source: j.source || null }; } catch { /* left as it was */ } }
  }
  const grounded = searched && sources.length > 0;
  const by = grounded ? "search" : "ai-estimate";
  if (!parsed) return { ok: false, by, sources, problems: ["no rate could be read from the answer"] };
  const chk = checkRate(parsed, date);
  return { ok: chk.ok, ...parsed, by, sources, problems: chk.problems };
}
