/**
 * One quiet line for each Home card saying what its figure stands on (backlog 662, decided 1 Dec):
 * which accounts it covers and how old the oldest of them is. Read from the coverage view; pure.
 *
 * It replaces the old "Cash includes a balance N days old" wording. The line turns to a warning only
 * when an account it relies on is past its own limit.
 */
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
/** "2 Oct", or "2 Oct 2025" when the year is not the current one. */
function shortDay(d, today) {
  const label = +d.slice(8, 10) + " " + MONTHS[+d.slice(5, 7) - 1];
  return today && d.slice(0, 4) !== today.slice(0, 4) ? label + " " + d.slice(0, 4) : label;
}
const plural = (n, one, many) => n + " " + (n === 1 ? one : many);

function lineFor(rows, noun, today) {
  const withData = rows.filter((r) => r.lastUpdated);
  if (rows.length === 0) return null;
  if (withData.length === 0) return { text: "Nothing on file yet for " + plural(rows.length, noun, noun + "s"), warn: true };
  const oldest = withData.slice().sort((a, b) => (a.lastUpdated < b.lastUpdated ? -1 : 1))[0];
  const late = rows.filter((r) => r.pastLimit || !r.lastUpdated);
  let text = "From " + plural(rows.length, noun, noun + "s") + ", the oldest as of " + shortDay(oldest.lastUpdated, today) + " (" + oldest.nickname + ")";
  if (late.length) text += ". " + late.length + (late.length === 1 ? " needs" : " need") + " a fresh look";
  return { text, warn: late.length > 0 };
}

/**
 * @param view   the coverage view ({ rows })
 * @param today  YYYY-MM-DD, only used to leave the year off a date in this year
 * @returns { cash, networth }  each { text, warn } or null when there is nothing to say
 */
export function coverageLines(view, today) {
  const rows = (view && view.rows) || [];
  const cash = lineFor(rows.filter((r) => r.type === "bank"), "bank account", today);
  const worth = lineFor(rows.filter((r) => ["statements", "holdings", "valued"].includes(r.group)), "account", today);
  return { cash, networth: worth };
}
