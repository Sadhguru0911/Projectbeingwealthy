// Test helper for the new Home (backlog #172). The detail screens are reached through Home > Explore, and Home content lives in four panes.
// install(page) makes page.click("button:has-text('Review')") (and Rules, Upload, Accounts, Recurring, Cash Flow, Net Worth, Goals, Investments, Debt, Home)
// behave like a person would: back to Home, Explore tab, the tile. Anything else is clicked as is. openPane(page, "act") shows a Home pane.
const TILE = { "Review": "review", "Rules": "rules", "Upload": "upload", "Accounts": "accounts", "Recurring": "recurring", "Cash Flow": "cashflow", "Net Worth": "networth", "Goals": "goals", "Investments": "investments", "Debt": "debt", "Protection": "protection", "Coverage": "coverage" };
const DATA = new Set(["upload", "review", "rules", "accounts", "recurring", "coverage"]); // these tiles sit under the Your data tile on Explore
async function openPane(p, id) { const ok = await p.evaluate((i) => { const t = document.querySelector('[data-testid="pane-tab-' + i + '"]'); if (t) t.click(); return !!t; }, id); if (ok) await p.waitForTimeout(250); }
function install(p, opts) {
  // Backlog 750: the Debt card keeps "How this was worked out" and "Full schedule" closed until asked for. The tests that read what is inside open each one the first time it appears
  // (a person would tap it); install(p, { keepClosed: true }) leaves them as the app draws them (browser-debtcard.cjs checks the closed state).
  if (!(opts && opts.keepClosed)) p.addInitScript(() => { setInterval(() => { document.querySelectorAll('details[data-testid^="loan-how-"], details[data-testid^="loan-full-"]').forEach((d) => { if (!d.dataset.bwSeen) { d.dataset.bwSeen = "1"; d.open = true; } }); }, 100); });
  const orig = p.click.bind(p);
  p.click = async (sel, opts) => {
    if (/ai-names-open|goback-open|has-text\("(About Us|Take a tour|Backup|Restore|Reset local data|Classic view|Dark|Light|Free plan|Enable auto-backup)/.test(String(sel)) && await p.$('[data-testid="settings-btn"]') && !(await p.isVisible('[data-testid="settings-menu"]'))) { await orig('[data-testid="settings-btn"]'); await p.waitForTimeout(200); }
    if (false && /ai-names-open/.test(String(sel)) && await p.$('[data-testid="settings-btn"]')) { await orig('[data-testid="settings-btn"]'); await p.waitForTimeout(200); }
    const m = /^button:has-text\("([^"]+)"\)$/.exec(String(sel));
    if (m && (m[1] === "Home" || TILE[m[1]]) && await p.$('[data-testid="primary-nav"]')) {
      if (m[1] === "Home") return orig('[data-testid="primary-nav"] button:has-text("Home")', opts);
      if (!(await p.$('[data-testid="explore-tiles"]'))) { await orig('[data-testid="primary-nav"] button:has-text("Explore")'); await p.waitForTimeout(300); }
      if (DATA.has(TILE[m[1]]) && !(await p.$('[data-testid="yourdata-tiles"]'))) { await orig('[data-testid="explore-yourdata"]'); await p.waitForTimeout(300); }
      return orig('[data-testid="explore-' + TILE[m[1]] + '"]', opts);
    }
    if (await p.$('[data-testid^="pane-tab-"]') && !(await p.$(String(sel)))) { for (const id of ["act", "understand", "see"]) { await openPane(p, id); if (await p.$(String(sel))) break; } }
    return orig(sel, opts);
  };
}
async function allText(p) {
  if (!(await p.$('[data-testid^="pane-tab-"]'))) return p.evaluate(() => document.body.innerText);
  const was = await p.evaluate(() => { const t = document.querySelector('[role="tab"][aria-selected="true"][data-testid^="pane-tab-"]'); return t ? t.getAttribute("data-testid").replace("pane-tab-", "") : "see"; });
  let out = "";
  for (const id of ["see", "understand", "act"]) { await openPane(p, id); out += "\n" + await p.evaluate(() => document.body.innerText); }
  await openPane(p, was); return out;
}
module.exports = { install, openPane, allText };

/** 746: a loan document is added from the one Upload screen (the Debt screen has no upload of its own). Leaves the screen first so the drop zone is fresh, then sets the file;
 *  the page's own identifying step (stubbed by the test) routes it to the loan summary or statement review. */
module.exports.addLoanDoc = async (p, file) => {
  await p.click('button:has-text("Debt")'); await p.waitForTimeout(400);
  await p.click('button:has-text("Upload")'); await p.waitForTimeout(700);
  await p.setInputFiles('.bw-dropzone input[type=file]', file);
};
