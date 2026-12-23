/** Sends the pages of an EPF passbook to Gemini and returns the answer (backlog 347). Same pattern as the policy reader: the answer is asked for in a fixed shape,
 *  and if the service refuses that shape (HTTP 400) the same request is sent once more without it. Nothing is saved here. fetchImpl is only for tests. */
import { EPF_SCHEMA, EPF_PROMPT } from "./epfSchema.js";
const MODEL = "gemini-3.6-flash";

export async function askEpfPassbook(images, apiKey, model, fetchImpl) {
  const doFetch = fetchImpl || fetch;
  const parts = [...images.map((b) => ({ inlineData: { mimeType: "image/png", data: b } })), { text: EPF_PROMPT }];
  const send = (withSchema) => doFetch(`https://generativelanguage.googleapis.com/v1beta/models/${model || MODEL}:generateContent`, {
    method: "POST", headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
    body: JSON.stringify({ contents: [{ role: "user", parts }], generationConfig: { maxOutputTokens: 16000, responseMimeType: "application/json", ...(withSchema ? { responseSchema: EPF_SCHEMA } : {}) } }),
  });
  let res = await send(true);
  if (res.status === 400) res = await send(false);
  const data = await res.json();
  if (!res.ok) throw new Error((data.error && data.error.message) || `Request failed (HTTP ${res.status}).`);
  const part = ((data.candidates && data.candidates[0] && data.candidates[0].content.parts) || []).find((p) => typeof p.text === "string" && !p.thought);
  if (!part) throw new Error("No usable response from the model.");
  const text = part.text.replace(/```json|```/g, "").trim();
  return { answer: JSON.parse(text), text };
}
