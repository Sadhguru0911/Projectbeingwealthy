/**
 * Calling the reader for a loan account statement (V5_SCOPE.md 13 step 9, backlog 697). Same call as the summary reader: the page images and the key go to
 * Google's Gemini API directly from the device, the answer is cleaned by `loanStatementFields`. `fetchImpl` is for tests.
 *
 * @param images  [{ mimeType, data }] page images, base64 without a data-URL prefix
 */
import { LOAN_STATEMENT_SCHEMA, LOAN_STATEMENT_PROMPT, loanStatementFields } from "./loanStatement.js";

export async function readLoanStatement(images, { apiKey, model, note, fetchImpl } = {}) {
  if (!apiKey) throw new Error("Reading a statement needs your Gemini key.");
  if (!Array.isArray(images) || images.length === 0) throw new Error("There is no page to read.");
  const doFetch = fetchImpl || ((...a) => fetch(...a));
  const effectiveModel = model || "gemini-3.6-flash";
  const text = note ? LOAN_STATEMENT_PROMPT + "\n\n" + note : LOAN_STATEMENT_PROMPT;
  const response = await doFetch(`https://generativelanguage.googleapis.com/v1beta/models/${effectiveModel}:generateContent`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
    body: JSON.stringify({
      contents: [{ role: "user", parts: [...images.map((i) => ({ inlineData: { mimeType: i.mimeType || "image/png", data: i.data } })), { text }] }],
      generationConfig: { maxOutputTokens: 4000, responseMimeType: "application/json", responseSchema: LOAN_STATEMENT_SCHEMA },
    }),
  });
  const data = await response.json();
  if (!response.ok) throw new Error((data.error && data.error.message) || `Request failed (HTTP ${response.status}).`);
  const part = ((data.candidates && data.candidates[0] && data.candidates[0].content && data.candidates[0].content.parts) || []).find((p) => typeof p.text === "string" && !p.thought);
  if (!part) throw new Error("No usable response from the model.");
  return loanStatementFields(JSON.parse(part.text.replace(/```json|```/g, "").trim()));
}
