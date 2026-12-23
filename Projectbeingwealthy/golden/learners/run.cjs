#!/usr/bin/env node
/**
 * Learner scorecard (LEARNER_LAYER.md section 10). Builds each test life, runs the app's real functions on it and on variants of it
 * (re-run, shuffled, doubled, cut to 3 months), and prints pass or fail per check.
 *   node golden/learners/run.cjs                      - run, and compare with golden/learners/baseline.json
 *   node golden/learners/run.cjs --update-baseline    - write the baseline (only after reading the scorecard; the change is deliberate)
 * The release fails when a check that passed in the baseline fails now, or a check not in the baseline fails. A check that failed in the
 * baseline and still fails is a KNOWN fault (listed, not failing the release). A check that now passes but failed in the baseline asks for
 * the baseline to be updated, so quality cannot drift quietly.
 */
const fs = require("fs"), path = require("path");
const { build } = require("../personas/rohan.cjs");
const { measure } = require("./engine.cjs");
const { generic, accuracy } = require("./checks.cjs");
const BASELINE = path.join(__dirname, "baseline.json");
const lives = [build({ emergency: "none" }), build({ emergency: "goal" })];

(async () => {
  const cells = {}, details = {};
  for (const life of lives) {
    const m = await measure(life);
    const res = [...(await generic(life, measure, m)), ...accuracy(life, m)];
    res.forEach((r) => { const k = life.name + " | " + r.id; cells[k] = r.ok ? "pass" : "fail"; details[k] = { label: r.label, detail: r.detail }; });
  }
  const base = fs.existsSync(BASELINE) ? JSON.parse(fs.readFileSync(BASELINE, "utf8")) : null;
  let regress = 0, fresh = 0, improved = 0, known = 0;
  const names = [...new Set(Object.keys(cells).map((k) => k.split(" | ")[0]))];
  names.forEach((name) => {
    console.log("\n" + name);
    Object.keys(cells).filter((k) => k.startsWith(name + " | ")).forEach((k) => {
      const id = k.split(" | ")[1], c = cells[k], b = base ? base[k] : undefined;
      let tag = c === "pass" ? "pass" : "FAIL";
      if (base) {
        if (c === "fail" && b === "pass") { tag = "FAIL (REGRESSION)"; regress++; }
        else if (c === "fail" && b === undefined) { tag = "FAIL (NEW)"; fresh++; }
        else if (c === "fail" && b === "fail") { tag = "known fault"; known++; }
        else if (c === "pass" && b === "fail") { tag = "pass (now fixed: update the baseline)"; improved++; }
      }
      console.log("  " + tag.padEnd(36) + id.padEnd(24) + details[k].label);
      if (c === "fail") console.log("      " + JSON.stringify(details[k].detail).slice(0, 400));
    });
  });
  const total = Object.keys(cells).length, passed = Object.values(cells).filter((x) => x === "pass").length;
  console.log("\n" + passed + " of " + total + " checks pass." + (base ? " " + known + " known fault(s), " + improved + " newly fixed, " + regress + " regression(s), " + fresh + " new failure(s)." : " No baseline yet."));
  if (process.argv.includes("--update-baseline")) { fs.writeFileSync(BASELINE, JSON.stringify(cells, null, 2) + "\n"); console.log("Baseline written: " + path.relative(process.cwd(), BASELINE)); process.exit(0); }
  if (!base) { console.log("No baseline: run with --update-baseline after reading the scorecard."); process.exit(1); }
  process.exit(regress + fresh > 0 ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
