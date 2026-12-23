/**
 * Calling the reader for a loan account summary (V5_SCOPE.md 13 step 5, backlog 701). The page images and the key go to Google's Gemini API directly
 * from the device, the same call every other reader makes; the answer is cleaned by `loanSummaryFields`. A re-read adds the note of what the person
 * said was wrong. `fetchImpl` is for tests.
 *
 * @param images  [{ mimeType, data }] page images, base64 without a data-URL prefix
 */
import { LOAN_SUMMARY_SCHEMA, LOAN_SUMMARY_PROMPT, loanSummaryFields } from "./loanSummary.js";

export async function readLoanSummary(images, { apiKey, model, note, fetchImpl } = {}) {
  if (!apiKey) throw new Error("Reading a page needs your Gemini key.");
  if (!Array.isArray(images) || images.length === 0) throw new Error("There is no page to read.");
  const doFetch = fetchImpl || ((...a) => fetch(...a));
  const effectiveModel = model || "gemini-3.6-flash";
  const text = note ? LOAN_SUMMARY_PROMPT + "\n\n" + note : LOAN_SUMMARY_PROMPT;
  const response = await doFetch(`https://generativelanguage.googleapis.com/v1beta/models/${effectiveModel}:generateContent`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
    body: JSON.stringify({
      contents: [{ role: "user", parts: [...images.map((i) => ({ inlineData: { mimeType: i.mimeType || "image/png", data: i.data } })), { text }] }],
      generationConfig: { maxOutputTokens: 2000, responseMimeType: "application/json", responseSchema: LOAN_SUMMARY_SCHEMA },
    }),
  });
  const data = await response.json();
  if (!response.ok) throw new Error((data.error && data.error.message) || `Request failed (HTTP ${response.status}).`);
  const part = ((data.candidates && data.candidates[0] && data.candidates[0].content && data.candidates[0].content.parts) || []).find((p) => typeof p.text === "string" && !p.thought);
  if (!part) throw new Error("No usable response from the model.");
  return loanSummaryFields(JSON.parse(part.text.replace(/```json|```/g, "").trim()));
}
