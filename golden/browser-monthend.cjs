// Backlog 638: on the 29th-31st "N months from today" can spill into the month after (30 Nov + 3 months = "30 Feb" = 1 Mar). The Summary's Scheduled card and the Events strip must still agree.
// Runs browser-events.cjs as if it were 30 Nov 2026 (the overflow day for "Next 3 months": the end date is 1 Mar) and, as a control that never overflowed, 31 Mar 2027.
const { spawnSync } = require("child_process"); const path = require("path");
let fail = 0;
for (const day of ["2026-11-30", "2027-03-31"]) {
  const r = spawnSync("node", [path.join(__dirname, "browser-events.cjs")], { env: { ...process.env, NO_BUILD: "1", FAKE_TODAY: day }, encoding: "utf8", timeout: 240000 });
  const out = (r.stdout || "") + (r.stderr || "");
  const good = r.status === 0 && /ok\s+: the totals strip matches the numbers on the card that was clicked/.test(out);
  if (!good) { fail++; console.log("FAIL: Events agrees with the Summary card when today is " + day, out.split("\n").filter((l) => /FAIL|ERROR|Error/.test(l)).slice(0, 4).join(" | ")); } else console.log("ok  : Events agrees with the Summary card when today is " + day + (day === "2026-11-30" ? " (end date spills into March)" : " (control)"));
}
console.log(fail ? fail + " FAILED" : "all pass"); process.exit(fail ? 1 : 0);
