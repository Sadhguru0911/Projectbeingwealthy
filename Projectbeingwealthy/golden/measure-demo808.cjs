// Measurement helper for backlog 808/832 (not a pass/fail test): plays Asha's story in the real app and prints the real figures at each button,
// so they can be compared with boards 20-27. Run: NO_BUILD=1 node golden/measure-demo808.cjs
const { chromium } = require("/home/claude/.npm-global/lib/node_modules/playwright");
const { execFileSync } = require("child_process"); const path = require("path");
(async () => {
  if (!process.env.NO_BUILD) execFileSync(path.join(__dirname, "appharness/build.sh"), { stdio: "inherit" });
  const nav = require("./home-nav.cjs");
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1200, height: 1000 } }); nav.install(p, { keepClosed: false });
  const errs = []; p.on("pageerror", (e) => { errs.push(e.message); console.log("PAGE ERROR:", e.message.slice(0, 300)); });
  await p.goto("file://" + path.join(__dirname, "appharness/index.html")); await p.waitForTimeout(1000);
  await p.click('button:has-text("Explore")'); await p.waitForTimeout(2500);
  await p.click('button:has-text("Read Asha")'); await p.waitForSelector("h2:has-text('organised')", { timeout: 15000 }); await p.waitForTimeout(1300);
  await p.click("button.btn.big"); await p.waitForSelector(".qcard");
  const asked = [];
  for (let n = 0; n < 14 && (await p.$(".qcard")); n++) { const chips = await p.$$eval(".chips .chip", (els) => els.map((e) => e.textContent.trim())); asked.push((await p.textContent(".mname")) + " | " + (await p.textContent(".mmeta")) + " | guess:" + !!(await p.$(".guess")) + " | chips: " + chips.join(" / ")); if (await p.$(".guess")) await p.click('button:has-text("Looks right")'); else { const i = chips.findIndex((c) => /invest|SIP/i.test(c)); await p.click(".chips .chip >> nth=" + (i >= 0 ? i : 0)); } await p.waitForTimeout(250); }
  console.log("CARDS ASKED:\n  " + asked.join("\n  "));
  await p.waitForSelector(".snap"); console.log("SNAP:", (await p.textContent(".snap")).replace(/\s+/g, " ").slice(0, 600));
  await p.click('button:has-text("See what I know")'); await p.waitForSelector("#stepbtn");
  console.log("PAYOFF:", (await p.evaluate(() => document.body.innerText)).replace(/\s+/g, " ").slice(0, 1500));
  await p.click('button:has-text("Your dashboard is ready")'); await p.waitForTimeout(2500);
  const dump = async (label) => {
    console.log("\n===== " + label + " =====");
    for (const id of ["see", "understand", "act"]) {
      await nav.openPane(p, id); await p.waitForTimeout(500);
      const t = await p.evaluate(() => document.body.innerText);
      console.log("--- " + id.toUpperCase() + " ---\n" + t.replace(/\n{2,}/g, "\n").slice(0, 6000));
    }
  };
  if (process.env.STAGES !== "none") {
    await dump("ONE MONTH (opening)");
    await nav.openPane(p, "see");
    const steps = [["Jump to six months"], ["Asha adds"], ["Asha adds"], ["Asha adds"]];
    await p.click('button:has-text("Jump to six months")'); await p.waitForTimeout(2500);
    for (let i = 0; i < 3; i++) { const bt = await p.$('.hv2-btn:has-text("Asha adds")'); if (!bt) break; await bt.click(); await p.waitForTimeout(2500); }
    await dump("TWELVE MONTHS");
    for (const l of ["Adds her credit card", "Adds her loan", "Adds her investments", "Sets a goal target"]) {
      await nav.openPane(p, "see"); const c = await p.$('button.hv2-chip:has-text("' + l + '")'); if (c) { await c.click(); await p.waitForTimeout(2500); await dump("AFTER: " + l); }
    }
  }
  // the saved data, summarised by merchant
  const saved = await p.evaluate(() => { try { return JSON.parse(localStorage.getItem("being-wealthy-demo:appData")); } catch (e) { return null; } });
  if (saved) {
    const by = {}; (saved.transactions || []).forEach((t) => { const k = [t.category, t.subCategory, t.necessity || "-", t.control || "-", t.merchant || t.description.slice(0, 18)].join(" | "); by[k] = by[k] || { n: 0, sum: 0 }; by[k].n++; by[k].sum += t.amount; });
    console.log("\nSAVED TRANSACTIONS BY LABEL:"); Object.entries(by).sort().forEach(([k, v]) => console.log("  " + k + "  x" + v.n + "  " + Math.round(v.sum)));
  }
  console.log("\nPAGE ERRORS:", errs.length); await b.close();
})();
