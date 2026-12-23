/**
 * V5.3e step 2 (backlog 534, 541, CLASSIFICATION_MODEL.md): what a library entry says about necessity and whether it repeats, in the words Review uses.
 *
 * The data is on the entries themselves (merchantLibrary.v4.source.csv, merchantLibrary.additions.js, and the nine entries kept in App.jsx):
 *   necessity       "Necessary" (you cannot reasonably skip it) or "Lifestyle" (you could cut it if you had to); every Expense entry has one
 *   frequencyClass  "Recurring" or "Irregular" (Review's "How often"); absent = the library expects nothing and the dates decide
 *   frequency       "Monthly" (Review's "Repeats every"), only on a Recurring entry; absent on Recurring = it repeats, the interval comes from the dates (insurance, school fees, mobile)
 * There is no separate "ask once" or necessity-confidence field: an entry whose default is a guess for this person is Medium or Low in classificationConfidence, and the review card asks.
 * Nothing in the app reads these yet (steps 4 and 5 of the plan). They are a starting guess for a new person with no history: the person's own answer and then the dates of the pile replace them.
 *
 * Pure.
 */
export const NECESSITY = ["Necessary", "Lifestyle"];
export const FREQUENCY_CLASSES = ["Recurring", "Irregular"];
export const FREQUENCIES = ["Monthly"];

/**
 * The control that necessity and "how often" give together: Necessary and Recurring = "Committed"; Necessary with no expectation of repeating either way (frequencyClass absent) = "Depends"
 * (the dates decide); everything else = "Flexible". No necessity gives null.
 */
export function controlFor(necessity, frequencyClass) {
  if (!NECESSITY.includes(necessity)) return null;
  if (necessity !== "Necessary") return "Flexible";
  if (frequencyClass === "Recurring") return "Committed";
  if (!frequencyClass) return "Depends";
  return "Flexible";
}

/** The control an entry would give on its own. An entry that is not an Expense, or has no necessity, gives null. */
export function expectedControl(entry) {
  if (!entry || entry.category !== "Expense") return null;
  return controlFor(entry.necessity, entry.frequencyClass);
}
