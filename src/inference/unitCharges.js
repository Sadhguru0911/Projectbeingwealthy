/**
 * "Did charges take these units?" (backlog 636, V5.4a step 2).
 *
 * NPS and ULIP charges are not paid from a bank: the provider cancels units. Between two statements of the same account the units of a fund fall and no money moves anywhere
 * the app can see. Decided 30 Nov by the person: that fall is recorded as an expense (a transaction on the account) which the person classifies. Never silent, never for an account
 * whose units fall because the person sold (Groww, Zerodha: that is backlog 389).
 *
 * Which accounts: an NPS or a ULIP account only. The account says so (`assetSubtype`), or the funds' printed names do ("PENSION FUND SCHEME", "TIER I", "NPS TRUST" for NPS; a
 * "ULIF" fund code for a ULIP). Nothing else is offered.
 *
 * What is offered: for two consecutive snapshots of such an account, every fund both hold whose units fell, with the units fallen times the NEW price (the units were cancelled at some
 * price in between; the new one is the nearest the app has, so the amount is an estimate and is written as one). Funds whose units rose are listed as a warning (a switch between
 * funds, or a contribution, would make part of the fall not a charge). A fund only one snapshot holds is ignored. The card waits while the account still has a same-fund question open
 * (a reworded fund would otherwise be missed). The pair of dates is asked once.
 *
 * Yes: one expense on the account, dated the new statement's date: One-Time (so it is never read as a repeating payment), Necessary, Personal, and filed under a spending group.
 * The card offers one group (Bank Charges where the person has it, else Investment charges) and "I'll choose the group", which leaves the group for the ordinary filing card.
 * No: remembered. Not now: nothing recorded.
 *
 * Pure. The formatters are passed in.
 */
import { normalizeLinks } from "./merchantGroups.js";
import { applyFundLinks, buildFundCards } from "./fundNames.js";

export const CH_OWN = "Yes, I’ll choose the group";
export const CH_NO = "No, not charges";
export const DEFAULT_GROUP = "Bank Charges";
export const FALLBACK_GROUP = "Investment charges";

const lc = (s) => String(s || "").toLowerCase();
const r2 = (n) => Math.round(n * 100) / 100;
const pairKey = (accountId, prevDate, currDate) => accountId + "|" + prevDate + "|" + currDate;

/** "NPS", "ULIP" or null. */
export function chargeKindOf(account, snapshots) {
  const sub = lc(account && account.assetSubtype);
  if (sub === "nps") return "NPS";
  if (sub === "ulip") return "ULIP";
  const names = (snapshots || []).flatMap((s) => (s.holdings || []).map((h) => String(h.name || "")));
  if (!names.length) return null;
  if (names.some((n) => /\bULIF\b/i.test(n))) return "ULIP";
  if (names.some((n) => /\bNPS\b|PENSION FUND SCHEME|\bTIER[ -]I+\b/i.test(n))) return "NPS";
  return null;
}

/** The funds both snapshots hold whose units fell. { lines: [{ name, key, fall, price, amount }], gains: [name], total } */
export function chargeFalls(prev, curr) {
  const before = new Map((prev.holdings || []).map((h) => [lc(h.instrumentKey), h]));
  const lines = [], gains = [];
  for (const h of curr.holdings || []) {
    const p = before.get(lc(h.instrumentKey));
    if (!p) continue;
    const pu = Number(p.units) || 0, cu = Number(h.units) || 0;
    if (!(pu > 0) || !(cu >= 0)) continue;
    if (cu > pu * (1 + 1e-6)) { gains.push(h.name); continue; }
    const fall = pu - cu;
    if (!(fall / pu > 1e-6)) continue;
    const price = Number(h.currentPrice) > 0 ? Number(h.currentPrice) : cu > 0 ? (Number(h.currentValue) || 0) / cu : Number(p.currentPrice) || 0;
    const amount = r2(fall * price);
    if (!(amount > 0)) continue;
    lines.push({ name: h.name, key: h.instrumentKey, fall, price, amount });
  }
  return { lines, gains, total: r2(lines.reduce((s, l) => s + l.amount, 0)) };
}

const expenseGroupNames = (aliases) => (aliases || []).filter((g) => (g.type || "category") === "category" && !/^income/i.test(g.canonical)).map((g) => g.canonical);
const defaultGroupName = (aliases) => {
  const names = expenseGroupNames(aliases);
  return names.find((n) => lc(n) === lc(DEFAULT_GROUP)) || names.find((n) => lc(n) === lc(FALLBACK_GROUP)) || FALLBACK_GROUP;
};

/** One card per account and pair of statements, oldest first. deps: { accounts, fmtDate(iso), fmtMoney(n) } */
export function buildChargeCards(snapshots0, links0, aliases, deps) {
  const links = normalizeLinks(links0), d = deps || {};
  const fmtD = d.fmtDate || ((x) => x), fmtM = d.fmtMoney || ((n) => String(n));
  const fmtU = (n) => Number(n).toLocaleString("en-IN", { maximumFractionDigits: 3 });
  const snaps = applyFundLinks(snapshots0, [], links).snapshots;
  const openFund = new Set(buildFundCards(snapshots0, links, d).map((c) => c.accountId)); // a reworded fund not yet answered: wait
  const by = {};
  for (const s of snaps || []) (by[s.accountId] ||= []).push(s);
  const group = defaultGroupName(aliases);
  const out = [];
  for (const [accountId, list] of Object.entries(by)) {
    list.sort((a, b) => String(a.asOfDate).localeCompare(String(b.asOfDate)));
    const account = (d.accounts || []).find((a) => a.id === accountId);
    const kind = chargeKindOf(account, list);
    if (!kind || openFund.has(accountId)) continue;
    const acctName = account ? account.nickname || account.institution || "Account" : "Account";
    for (let i = 1; i < list.length; i++) {
      const prev = list[i - 1], curr = list[i], pk = pairKey(accountId, prev.asOfDate, curr.asOfDate);
      if (links.fundLinks.charges[pk]) continue;
      const f = chargeFalls(prev, curr);
      if (!(f.total >= 1)) continue;
      out.push({
        key: "charge:" + pk, charge: true, accountId, kind, prevDate: prev.asOfDate, currDate: curr.asOfDate, amount: f.total, groupName: group, name: acctName,
        ask: "Did charges take these units?",
        why: (kind === "NPS" ? "NPS charges are taken by cancelling units, so the units fall and no money leaves your bank." : "ULIP charges (fund management, mortality and admin) are taken by cancelling units, so the units fall and no money leaves your bank.")
          + " If you say yes, it is recorded as one expense of about " + fmtM(f.total) + " on " + fmtD(curr.asOfDate) + " (the units fallen times the newer price). That is an estimate; you can change the amount in Review."
          + " It is filed as One-Time, Necessary and Personal."
          + (f.gains.length ? " Units of " + f.gains.length + " other fund" + (f.gains.length === 1 ? "" : "s") + " rose in the same period, so part of this could be a switch between funds or a contribution, not a charge." : ""),
        meta: acctName + " · " + fmtD(prev.asOfDate) + " and " + fmtD(curr.asOfDate),
        chargeRows: f.lines.map((l) => ({ label: l.name, text: "−" + fmtU(l.fall) + " units × " + fmtM(l.price) + " = " + fmtM(l.amount) })),
        choices: ["Yes, file under " + group, CH_OWN, CH_NO],
      });
    }
  }
  return out;
}

/** Yes: the expense is written and the answer remembered. No: remembered. Anything else (Not now) changes nothing.
 *  Returns { transactions, merchantAliases, links }; the same objects when nothing changes. */
export function answerChargeCard(transactions, aliases, links0, card, choice) {
  const links = normalizeLinks(links0);
  const pk = pairKey(card.accountId, card.prevDate, card.currDate);
  const remember = (v) => ({ ...links, fundLinks: { ...links.fundLinks, charges: { ...links.fundLinks.charges, [pk]: v } } });
  if (choice === CH_NO) return { transactions, merchantAliases: aliases, links: remember("no") };
  const filed = choice === card.choices[0];
  if (!filed && choice !== CH_OWN) return { transactions, merchantAliases: aliases, links: links0 };
  const merchant = card.kind + " charges", id = "chg_" + card.accountId + "_" + card.currDate;
  const row = {
    id, date: card.currDate, description: merchant + ": units cancelled between " + card.prevDate + " and " + card.currDate + " (estimate)", merchant, amount: card.amount,
    accountId: card.accountId, direction: "debit", category: "Expense", subCategory: null, frequencyClass: "One-Time", frequency: null, control: null, necessity: "Necessary",
    purpose: "Personal", merchantLocked: true, handEdited: true, estimate: true, derivedFrom: { kind: "unit fall", accountId: card.accountId, from: card.prevDate, to: card.currDate },
  };
  const txns = (transactions || []).some((t) => t.id === id) ? transactions : [...(transactions || []), row];
  let groups = aliases;
  if (filed) {
    const ex = (aliases || []).find((g) => lc(g.canonical) === lc(card.groupName) && (g.type || "category") === "category");
    groups = ex ? (ex.variants.includes(merchant) ? aliases : aliases.map((g) => (g === ex ? { ...g, variants: [...g.variants, merchant] } : g)))
      : [...(aliases || []), { id: "mg_" + lc(card.groupName).replace(/[^a-z0-9]+/g, "_"), canonical: card.groupName, type: "category", variants: [merchant] }];
  }
  return { transactions: txns, merchantAliases: groups, links: remember("yes") };
}
