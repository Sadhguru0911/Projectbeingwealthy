/** Sends the pages of a PPF statement to Gemini and returns the answer (V5.7 step 7). Same pattern as epfAsk.js: the answer is asked for in a fixed shape,
 *  and if the service refuses that shape (HTTP 400) the same request is sent once more without it. Nothing is saved here. fetchImpl is only for tests. */
import { PPF_SCHEMA, PPF_PROMPT } from "./ppfSchema.js";
const MODEL = "gemini-3.6-flash";

export async function askPpfStatement(images, apiKey, model, fetchImpl) {
  const doFetch = fetchImpl || fetch;
  const parts = [...images.map((b) => ({ inlineData: { mimeType: "image/png", data: b } })), { text: PPF_PROMPT }];
  const send = (withSchema) => doFetch(`https://generativelanguage.googleapis.com/v1beta/models/${model || MODEL}:generateContent`, {
    method: "POST", headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
    body: JSON.stringify({ contents: [{ role: "user", parts }], generationConfig: { maxOutputTokens: 16000, responseMimeType: "application/json", ...(withSchema ? { responseSchema: PPF_SCHEMA } : {}) } }),
  });
  let res = await send(true);
  if (res.status === 400) res = await send(false);
  const data = await res.json();
  if (!res.ok) throw new Error((data.error && data.error.message) || `Request failed (HTTP ${res.status}).`);
  const part = ((data.candidates && data.candidates[0] && data.candidates[0].content.parts) || []).find((p) => typeof p.text === "string" && !p.thought);
  if (!part) throw new Error("No usable response from the model.");
  return { answer: JSON.parse(part.text.replace(/```json|```/g, "").trim()), text: part.text };
}
