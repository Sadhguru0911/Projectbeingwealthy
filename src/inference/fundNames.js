/**
 * "Is this the same fund?" (backlog 632, 386; V5.4a).
 *
 * A holding is identified by its `instrumentKey`: the ISIN where the statement prints one, else the printed name (and AMC). A provider can reword a scheme between statements
 * ("icici prudential pension fund scheme e - tier i" became "nps trust a/c icici pension fund scheme e - tier i direct" on the real Protean NPS account), and then the old key is
 * gone and a new one appears: the fund's history is cut in two. A holding with an ISIN is safe (the key is the ISIN); only name-keyed holdings need this.
 *
 * Never silent, and never by name similarity alone (the rule merchants have). Between two consecutive snapshots of one account, a fund the new snapshot lacks and a fund the old one
 * lacks are paired only when:
 *   - the names share enough of their distinguishing words (noise such as NPS, TRUST, DIRECT, FUND, SCHEME is not counted), at least 0.5 when the units are within 1%,
 *     at least 0.8 when the units changed by more (the units are shown on the card, and nothing is said about why they moved);
 *   - there is no single-letter clash (scheme E against scheme C), no plan clash (Regular against Direct) and no option clash (Growth against IDCW), and no two different ISINs;
 *   - the pair is the only candidate for both funds. When two funds could each be either, nothing is offered (the funds stay new).
 * A folio is NOT proof: a folio holds several funds (Groww's 50 lines share 36 folios), so it is not used.
 *
 * Yes: the new line takes the old key (the name stays as the statement printed it) and the answer is remembered, so a later statement that prints the new name joins the same fund
 * without asking again (`links.fundLinks.sameAs["<account>|<new key>"] = "<old key>"`). A goal assigned to either key follows. No: remembered (`notSame`), never asked again.
 * The change in units is shown, never explained: whether it was a sale, a switch or a charge is a later step (backlog 389).
 *
 * Pure. The formatters are passed in.
 */
import { normalizeLinks } from "./merchantGroups.js";

export const FUND_YES = "Yes, same fund";
export const FUND_NO = "No, different";

const NOISE = new Set(["nps", "trust", "a/c", "direct", "regular", "plan", "growth", "idcw", "dividend", "payout", "reinvestment", "option", "fund", "ltd", "limited", "the", "of", "and", "-", "scheme"]);
const words = (s) => String(s || "").toLowerCase().replace(/&amp;/g, "and").replace(/[^a-z0-9/ ]+/g, " ").split(/\s+/).filter(Boolean);
const core = (s) => new Set(words(s).filter((w) => !NOISE.has(w)));
const jaccard = (a, b) => { const i = [...a].filter((x) => b.has(x)).length; const u = new Set([...a, ...b]).size; return u ? i / u : 0; };
const oneLetters = (s) => new Set([...s].filter((w) => w.length === 1));
const letterClash = (a, b) => { const x = oneLetters(a), y = oneLetters(b); return [...x].some((w) => !y.has(w)) && [...y].some((w) => !x.has(w)); };
const planOf = (name) => { const w = words(name); return w.includes("direct") ? "direct" : w.includes("regular") ? "regular" : null; };
const optionOf = (name) => { const w = words(name); return w.includes("growth") ? "growth" : w.includes("idcw") || w.includes("dividend") || w.includes("payout") ? "idcw" : null; };
const clash = (g, f) => {
  if (g.isin && f.isin && g.isin !== f.isin) return true;
  if (letterClash(core(g.name), core(f.name))) return true;
  const p1 = planOf(g.name), p2 = planOf(f.name); if (p1 && p2 && p1 !== p2) return true;
  const o1 = optionOf(g.name), o2 = optionOf(f.name); if (o1 && o2 && o1 !== o2) return true;
  return false;
};
const unitGap = (a, b) => { const m = Math.max(Math.abs(a), Math.abs(b)); return m ? Math.abs(a - b) / m : 1; };
const lc = (s) => String(s || "").toLowerCase();
const accKey = (accountId, key) => accountId + "|" + lc(key);
const pairKeyOf = (accountId, oldKey, newKey) => accountId + "|" + lc(oldKey) + "|" + lc(newKey);

/** The funds a new snapshot lacks and the old one lacks, paired as above. Returns { cards: [{ from, to, unitGap, words }], held: [...] } (held = ambiguous, not offered). */
export function pairHoldings(prev, next) {
  const nextKeys = new Set(next.map((h) => h.instrumentKey)), prevKeys = new Set(prev.map((h) => h.instrumentKey));
  const gone = prev.filter((h) => !nextKeys.has(h.instrumentKey)), fresh = next.filter((h) => !prevKeys.has(h.instrumentKey));
  const cands = [];
  for (const g of gone) for (const f of fresh) {
    if (clash(g, f)) continue;
    if (!((g.units || 0) > 0 && (f.units || 0) > 0)) continue;
    const gap = unitGap(g.units, f.units), w = jaccard(core(g.name), core(f.name));
    if ((gap <= 0.01 && w >= 0.5) || w >= 0.8) cands.push({ from: g, to: f, unitGap: gap, words: w });
  }
  const cards = [], held = [];
  for (const c of cands) (cands.some((o) => o !== c && (o.from === c.from || o.to === c.to)) ? held : cards).push(c);
  return { cards, held };
}

const sortedByAccount = (snapshots) => {
  const by = {};
  for (const s of snapshots || []) (by[s.accountId] ||= []).push(s);
  for (const k of Object.keys(by)) by[k].sort((a, b) => String(a.asOfDate).localeCompare(String(b.asOfDate)));
  return by;
};

/** Rewrite each line whose (account, key) was answered Yes to the key it is the same as; goals assigned to the new key follow. Returns the same objects when nothing changes. */
export function applyFundLinks(snapshots, goals, links0) {
  const sameAs = normalizeLinks(links0).fundLinks.sameAs;
  const resolve = (acc, key) => { let k = key, n = 0; while (sameAs[accKey(acc, k)] && n++ < 20) k = sameAs[accKey(acc, k)]; return k; };
  let snapsChanged = false, goalsChanged = false;
  const snaps = (snapshots || []).map((s) => {
    const has = new Set((s.holdings || []).map((h) => lc(h.instrumentKey)));
    let touched = false;
    const holdings = (s.holdings || []).map((h) => {
      if (!sameAs[accKey(s.accountId, h.instrumentKey)]) return h;
      const target = resolve(s.accountId, h.instrumentKey);
      if (lc(target) === lc(h.instrumentKey) || has.has(lc(target))) return h; // never collide with a line that already has the key
      touched = true; return { ...h, instrumentKey: target };
    });
    if (!touched) return s;
    snapsChanged = true; return { ...s, holdings };
  });
  const goalMap = {}; // new key (any account) -> the key it is the same as
  for (const m of Object.keys(sameAs)) { const [acc, ...rest] = m.split("|"); goalMap[rest.join("|")] = resolve(acc, rest.join("|")); }
  const goalList = (goals || []).map((g) => {
    const keys = g.assignedInstrumentKeys || [];
    if (!keys.some((k) => goalMap[lc(k)] && lc(goalMap[lc(k)]) !== lc(k))) return g;
    const mapped = keys.map((k) => (goalMap[lc(k)] ? goalMap[lc(k)] : k));
    const next = mapped.filter((k, i) => mapped.indexOf(k) === i);
    goalsChanged = true; return { ...g, assignedInstrumentKeys: next };
  });
  return { snapshots: snapsChanged ? snaps : snapshots, goals: goalsChanged ? goalList : goals, changed: snapsChanged || goalsChanged };
}

/** One card per pair, oldest first. deps: { fmtDate(iso), fmtMoney(n), accounts } */
export function buildFundCards(snapshots0, links0, deps) {
  const links = normalizeLinks(links0), d = deps || {};
  const fmtD = d.fmtDate || ((x) => x), fmtM = d.fmtMoney || ((n) => String(n));
  const nameOf = (id) => { const a = (d.accounts || []).find((x) => x.id === id); return a ? (a.nickname || a.institution || "Account") : "Account"; };
  const snaps = applyFundLinks(snapshots0, [], links).snapshots;
  const out = [];
  const fmtU = (n) => Number(n).toLocaleString("en-IN", { maximumFractionDigits: 2 });
  const by = sortedByAccount(snaps);
  for (const [accountId, list] of Object.entries(by)) {
    for (let i = 1; i < list.length; i++) {
      const prev = list[i - 1], curr = list[i];
      const { cards } = pairHoldings(prev.holdings || [], curr.holdings || []);
      for (const c of cards) {
        const pk = pairKeyOf(accountId, c.from.instrumentKey, c.to.instrumentKey);
        if (links.fundLinks.notSame[pk]) continue;
        const pct = c.from.units ? ((c.to.units - c.from.units) / c.from.units) * 100 : 0;
        const pctText = (pct > 0 ? "+" : pct < 0 ? "−" : "") + Math.abs(pct).toFixed(2) + "%";
        const near = c.unitGap <= 0.01;
        out.push({
          key: "fund:" + pk, fundName: true, accountId, oldKey: c.from.instrumentKey, newKey: c.to.instrumentKey, name: c.to.name, ask: "Is this the same fund?",
          why: near ? "The names are close and the units are almost the same."
            : "The names are close, but the units changed by " + pctText + ". Say Yes only if this is the same fund. Nothing is recorded about why the units changed.",
          meta: nameOf(accountId) + " · " + fmtD(prev.asOfDate) + " and " + fmtD(curr.asOfDate),
          fundRows: [
            { label: fmtD(prev.asOfDate), text: c.from.name + " · " + fmtU(c.from.units) + " units · " + fmtM(c.from.currentValue) },
            { label: fmtD(curr.asOfDate), text: c.to.name + " · " + fmtU(c.to.units) + " units (" + pctText + ") · " + fmtM(c.to.currentValue) },
          ],
          choices: [FUND_YES, FUND_NO],
        });
      }
    }
  }
  return out;
}

/** Yes: the answer is remembered and the lines are rewritten. No: remembered. Anything else (Not now) changes nothing.
 *  Returns { snapshots, goals, links }; the same objects when nothing changes. */
export function answerFundCard(snapshots, goals, links0, card, choice) {
  const links = normalizeLinks(links0);
  if (choice === FUND_NO) {
    const pk = pairKeyOf(card.accountId, card.oldKey, card.newKey);
    return { snapshots, goals, links: { ...links, fundLinks: { ...links.fundLinks, notSame: { ...links.fundLinks.notSame, [pk]: "no" } } } };
  }
  if (choice !== FUND_YES) return { snapshots, goals, links: links0 };
  const canon = card.oldKey; // as stored: an ISIN key keeps its case
  const next = { ...links, fundLinks: { ...links.fundLinks, sameAs: { ...links.fundLinks.sameAs, [accKey(card.accountId, card.newKey)]: canon } } };
  const applied = applyFundLinks(snapshots, goals, next);
  return { snapshots: applied.snapshots, goals: applied.goals, links: next };
}
