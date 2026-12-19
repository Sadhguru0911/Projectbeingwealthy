# Ask about your money: one Ask, AI-written answers from on-device numbers (backlog #42, #173)

Status: step 1 built (0.7.2.0): the core pack and the numbers-by-reference check, as pure code with tests, not yet wired to any screen.

## What the person sees
One "Ask about your money". They type in plain words, tap a suggestion, or tap "Why?" next to a figure. They never see two personas. Behind the scenes each question is handled as **Explain** (what happened; the Analyst prompt) or **Decide** (what to do; the Money Coach prompt). A small Explain / Decide control stays as a manual override.

## Pipeline
1. **Route** (free text only): a small AI step receives ONLY the question, today's date and the category names, and returns {intent, persona, slots}. Library questions, saved prompts and "Why?" skip this step: they already know their intent and persona.
2. **Compute**: the on-device engine builds the data the question needs (the existing bundles: category, account, goal, affordability, monthly summary, leaks, and so on) and reports how much history covers it (full / partial / none).
3. **Write**: a second AI step receives that result plus the **core pack** and the persona's prompt, and writes the answer. It must refer to figures as `{{metric_id}}`.
4. **Check**: the app fills the references from the pack and checks any literal number against the pack (values, dates, the person's own typed numbers). A failed check gets one retry; if it fails again the on-device answer is shown instead, labelled as such.
5. **Show**: answer, based on, how I know, options, what I don't know, what would change this, and **What was sent**, showing the real payloads.

## What happens to what exists
- **Built-in questions (10) and saved prompts**: unchanged. They become "Suggested" and "Saved" under the one Ask. Tapping one runs the same pipeline from step 2, so no router call and the same data bundle as today. Placeholders ([category], [account], [goal], [amount]) still open the same small chooser. A saved prompt keeps its stored persona; the person is never asked about it.
- **Old chats**: stay readable. Persona moves from the chat to each message, so new messages in an old chat can be either kind.
- **Home Ask bar and "Why?" links**: move onto this pipeline (step 3). The scripted answers stay only as the **no-key fallback** (the demo has no key): shown with the note "Worked out on your device. Add a Gemini key for a fuller explanation."
- **No key**: the Ask screen says so plainly, as for PDF reading (#37). Free text needs the key; suggestions fall back to the on-device answer where one exists.

## Step 1 (built)
`src/ask/corePack.js`: `buildCorePack(facts, netWorth)` gives named metrics (cash today, cushion, lowest point and date, forecast length, a normal month, monthly bills that repeat, net worth with owned and owed, invested, goal), each with a plain-words definition; anything that cannot be worked out is left out and listed under `missing` with the reason (no placeholder numbers). `packForPrompt(pack)` is exactly what would be sent.
`src/ask/numberCheck.js`: `renderRefs` fills `{{id}}`; `checkNumbers` accepts a literal number only if it is a pack value in an ordinary rendering (6,41,792 / 6.42L / 642K), a date the pack holds, or a number the person typed. Not checked: numbers written as words; the sign of a number.

## Next
2. Router and the two prompts; free text in the Ask screen; automatic Explain / Decide with override; the on-screen "What was sent".
3. Home Ask bar and "Why?" on the same pipeline; scripted answers become the fallback.
4. Offline eval set run against the demo data (#39) before this is the default.
