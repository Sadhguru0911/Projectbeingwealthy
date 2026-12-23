/**
 * A ULIP (or any policy that holds fund units) is two things in the app: the policy account (cover, premium, dates), and an investment
 * account made from the fund statement (the units and their value). This finds the one that belongs to the other. Pure.
 *
 *  - Linked by number: the fund account carries the same policy number (the ULIP reader fills it from the statement). Nothing to ask.
 *  - Suggested by insurer: the fund account has no number, and it is the only one at the same insurer. The app asks; it never decides alone.
 *  - Otherwise nothing is linked and nothing is guessed.
 * The link is the policy number on the fund account (the existing identifier). The policy only remembers who made it and what was refused.
 * The value is always the dated fund statement's: the policy's page never adds money of its own, so nothing is counted twice.
 */
import { sameIdentifier } from "../intake/accountIdentity.js";

const NOISE = new Set(["limited", "ltd", "company", "co", "pvt", "private", "the"]);
export const insurerWords = (n) => String(n || "").toLowerCase().replace(/[^a-z0-9 ]/g, " ").split(/\s+/).filter((w) => w && !NOISE.has(w));
/** Same insurer: the same words, or the shorter name is two or more words that all appear in the longer ("HDFC Life" in "HDFC Life Insurance"). "HDFC Bank" is not "HDFC Life". */
export function sameInsurer(a, b) {
  const x = insurerWords(a), y = insurerWords(b);
  if (!x.length || !y.length) return false;
  if (x.join(" ") === y.join(" ")) return true;
  const [s, l] = x.length <= y.length ? [x, y] : [y, x];
  return s.length >= 2 && s.every((w) => l.includes(w));
}
export const policyNumberOf = (acct) => { const f = acct && acct.policy && acct.policy.fields; return f && f.policyNumber && f.policyNumber.value ? String(f.policyNumber.value) : null; };
const latestSnapshot = (snapshots, accountId) => (snapshots || []).filter((s) => s.accountId === accountId).sort((a, b) => String(b.asOfDate).localeCompare(String(a.asOfDate)))[0] || null;

/** @returns {{state:"linked"|"suggest"|"none", account?:object, by?:"number"|"you", latest?:object|null}} */
export function fundLinkOf(policyAccount, accounts, snapshots) {
  const num = policyNumberOf(policyAccount);
  if (!num) return { state: "none" };
  const funds = (accounts || []).filter((a) => a.type === "mutualFund");
  const hit = funds.find((a) => a.identifiers && a.identifiers.policyNumber && sameIdentifier(a.identifiers.policyNumber, num));
  if (hit) return { state: "linked", account: hit, by: policyAccount.policy.fundLink && policyAccount.policy.fundLink.accountId === hit.id ? "you" : "number", latest: latestSnapshot(snapshots, hit.id) };
  const refused = (policyAccount.policy.fundLinkNo) || [];
  const cands = funds.filter((a) => !(a.identifiers && a.identifiers.policyNumber) && !refused.includes(a.id) && sameInsurer(a.institution, policyAccount.institution));
  if (cands.length === 1) return { state: "suggest", account: cands[0], latest: latestSnapshot(snapshots, cands[0].id) };
  return { state: "none" };
}

const mapAcct = (accounts, id, f) => accounts.map((a) => (a.id === id ? f(a) : a));
const clean = (o) => { const r = { ...o }; Object.keys(r).forEach((k) => r[k] === undefined && delete r[k]); return r; };

/** The person said yes: put the policy's number on the fund account, and remember that the person made the link. */
export function confirmLink(accounts, policyId, fundId) {
  const pol = accounts.find((a) => a.id === policyId); const num = policyNumberOf(pol);
  if (!num || !accounts.some((a) => a.id === fundId)) return accounts;
  let out = mapAcct(accounts, fundId, (a) => ({ ...a, identifiers: { ...(a.identifiers || {}), policyNumber: num } }));
  out = mapAcct(out, policyId, (a) => ({ ...a, policy: clean({ ...a.policy, fundLink: { accountId: fundId, by: "you" }, fundLinkNo: (a.policy.fundLinkNo || []).filter((x) => x !== fundId) }) }));
  return out;
}
/** The person said no: that account is not offered again for this policy. */
export function refuseLink(accounts, policyId, fundId) {
  return mapAcct(accounts, policyId, (a) => ({ ...a, policy: { ...a.policy, fundLinkNo: [...new Set([...(a.policy.fundLinkNo || []), fundId])] } }));
}
/** Undo a link the person made (a link made by a number printed on the statement is not undone here: it is the document's). */
export function unlink(accounts, policyId) {
  const pol = accounts.find((a) => a.id === policyId); const l = pol && pol.policy && pol.policy.fundLink;
  if (!l) return accounts;
  let out = mapAcct(accounts, l.accountId, (a) => { const id = { ...(a.identifiers || {}) }; delete id.policyNumber; return clean({ ...a, identifiers: Object.keys(id).length ? id : undefined }); });
  out = mapAcct(out, policyId, (a) => { const p = { ...a.policy }; delete p.fundLink; p.fundLinkNo = [...new Set([...(p.fundLinkNo || []), l.accountId])]; return { ...a, policy: p }; });
  return out;
}
