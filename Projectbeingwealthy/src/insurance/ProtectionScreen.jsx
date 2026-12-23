import React, { useState } from "react";
import { POLICY_FIELDS, POLICY_LISTS, fmtValue, fmtDate, fmtMoney, listLine, last4Of, limitText, protectionSummary, EXCLUSION_KINDS, EXCLUSION_LABELS, TYPE_LABELS } from "./policy.js";
import PolicyNumber from "./PolicyNumber.jsx";
import { RELATION_LABELS } from "./people.js";
import { whoIs, namesOf } from "./toProfile.js";
import { records } from "../profile/family.js";
import { fundLinkOf } from "./fundLink.js";

const SECTIONS = [
  ["Cover", ["sumInsured", "totalCover", "structure", "deductible", "coPayPercent", "roomRent"]],
  ["Premium", ["basePremium", "tax", "totalPremium", "frequency", "dueMonthOrDay", "nextDue", "payingTerm", "grace", "lastPremiumDue", "paymentMethod"]],
  ["Term", ["start", "policyTerm", "endOrRenewal", "maturity", "renewable", "lockIn"]],
  ["Policy", ["insurer", "product", "plan", "group", "type", "statusPrinted"]],
];
const KIND = Object.fromEntries(POLICY_FIELDS.map(([k, , kind]) => [k, kind]));
const LABEL = Object.fromEntries(POLICY_FIELDS.map(([k, l]) => [k, l]));
// One accent colour per policy, fixed when the policy is added (account.tone). Policies saved before that have no tone and take their place in the list.
// The colour is worked out from the number, so any number of policies each get a different one (hue steps by the golden angle, so neighbours stay far apart).
const toneHue = (n) => Math.round((150 + n * 137.508) % 360);
const card = { background: "var(--card, #fff)", border: "1px solid var(--line, #ddd)", borderRadius: 12 };

function sourceOf(x) {
  if (!x) return "";
  if (x.source === "entered") return "entered by you";
  if (x.unquoted) return "read by the reader with no printed words quoted: check against the document" + (x.doc && x.doc.at ? " · " + x.doc.at : "");
  if (x.classified) return "sorted by the reader" + (x.doc && x.doc.at ? " · " + x.doc.at : "");
  return "read from " + ((x.doc && x.doc.name) || "the document") + (x.page ? ", page " + x.page : "") + (x.doc && x.doc.at ? " · " + x.doc.at : "") + (x.quoteMismatch ? " · this number is not in the quoted words: check against the document" : "");
}
function Stat({ label, children }) {
  return <div style={{ minWidth: 150 }}><div className="bw-muted" style={{ fontSize: 12 }}>{label}</div><div style={{ fontWeight: 600, marginTop: 2 }}>{children}</div></div>;
}

function PolicyCard({ account, answers, tone, link, onLink, onRefuse, onUnlink }) {
  const [open, setOpen] = useState(false);
  const p = account.policy, f = p.fields;
  const v = (k) => (f[k] ? fmtValue(KIND[k], f[k].value) : null);
  const title = (f.insurer && f.insurer.value) || account.nickname;
  const sub = [f.product && f.product.value, f.plan && f.plan.value, f.type ? TYPE_LABELS[f.type.value] || f.type.value : f.structure && f.structure.value].filter(Boolean).join(" · ");
  const lists = p.lists || {}, people = lists.people || [], summary = protectionSummary(p);
  const blank = POLICY_FIELDS.filter(([k]) => !f[k]).map((x) => x[1]);
  const valid = f.start && f.endOrRenewal ? fmtDate(f.start.value) + " → " + fmtDate(f.endOrRenewal.value) : null;
  return (
    <div style={{ ...card, marginBottom: 14, borderLeft: "6px solid hsl(" + toneHue(tone) + ", 45%, 40%)", background: "hsla(" + toneHue(tone) + ", 45%, 40%, .07)" }} data-testid="policy-card">
      <button type="button" data-testid="policy-card-toggle" aria-expanded={open} onClick={() => setOpen((o) => !o)}
        style={{ all: "unset", boxSizing: "border-box", display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 12, width: "100%", padding: "16px 18px 6px", cursor: "pointer" }}>
        <span>
          <span style={{ display: "block", fontFamily: "'Fraunces', serif", fontSize: 17, fontWeight: 600 }}>{title}</span>
          {sub && <span className="bw-muted" style={{ display: "block", marginTop: 2 }}>{sub}</span>}
        </span>
        <span className="bw-muted" style={{ fontSize: 13, whiteSpace: "nowrap" }}>{open ? "Hide details ▲" : "Details ▼"}</span>
      </button>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "12px 28px", padding: "8px 18px 16px" }}>
        {(f.policyNumber || f.policyNumberLast4) && <Stat label="Policy number"><PolicyNumber value={f.policyNumber && f.policyNumber.value} last4={last4Of(p)} /></Stat>}
        {f.sumInsured && <Stat label="Sum insured">{v("sumInsured")}</Stat>}
        {f.totalPremium && <Stat label="Premium">{v("totalPremium")}{f.nextDue ? <span className="bw-muted" style={{ fontWeight: 400 }}> {"· due " + fmtDate(f.nextDue.value)}</span> : null}</Stat>}
        {valid && <Stat label="Valid">{valid}</Stat>}
        {people.length > 0 && <Stat label="People named">{people.length}</Stat>}
        {lists.inclusions && <Stat label="Covered items listed">{lists.inclusions.length}</Stat>}
        {lists.exclusions && <Stat label="Exclusions listed">{lists.exclusions.length}</Stat>}
      </div>
      {link && link.state !== "none" && (
        <div data-testid="fund-link" data-state={link.state} style={{ borderTop: "1px solid var(--line, #ddd)", padding: "10px 18px 14px", fontSize: 13 }}>
          {link.state === "suggest" ? (<>
            <div style={{ fontWeight: 600 }}>Is this the fund account for this policy?</div>
            <p style={{ margin: "4px 0 8px" }}>{"\u201C" + link.account.nickname + "\u201D (an investment account at the same insurer" + (link.latest ? ", " + fmtMoney(link.latest.totalCurrentValue) + " as of " + fmtDate(link.latest.asOfDate) : "") + ") has no policy number yet. If you say yes, this policy\u2019s number is saved on it, so the two stay together."}</p>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <button className="bw-btn small" data-testid="fund-link-yes" onClick={() => onLink(account.id, link.account.id)}>Yes, link them</button>
              <button className="bw-btn ghost small" data-testid="fund-link-no" onClick={() => onRefuse(account.id, link.account.id)}>No, it is not</button>
            </div>
          </>) : (<>
            <div style={{ fontWeight: 600 }}>Fund value</div>
            <p style={{ margin: "4px 0 0" }} data-testid="fund-link-value">
              {link.latest ? <><strong>{fmtMoney(link.latest.totalCurrentValue)}</strong>{" as of " + fmtDate(link.latest.asOfDate) + ", from your \u201C" + link.account.nickname + "\u201D fund statement."}</> : "Linked to \u201C" + link.account.nickname + "\u201D, which has no statement yet."}
            </p>
            <p className="bw-muted" style={{ margin: "4px 0 0", fontSize: 12 }}>
              {link.by === "number" ? "Matched because both carry the same policy number. " : "You linked these. "}
              {"The money is counted once, under your investments, not here."}
              {link.by === "you" && <> <button className="bw-btn ghost small" data-testid="fund-link-undo" onClick={() => onUnlink(account.id)}>Unlink</button></>}
            </p>
          </>)}
        </div>
      )}
      {open && (
        <div data-testid="policy-details" style={{ borderTop: "1px solid var(--line, #ddd)", padding: "14px 18px 18px" }}>
          {summary.length > 0 && (
            <div data-testid="protection-summary" style={{ marginBottom: 14 }}>
              <div style={{ fontWeight: 600, marginBottom: 4 }}>Summary of protection</div>
              {summary.map((t, i) => <p key={i} style={{ margin: "2px 0" }}>{t}</p>)}
            </div>
          )}
          {lists.inclusions && (
            <div data-testid="protection-inclusions" style={{ marginBottom: 14 }}>
              <div style={{ fontWeight: 600, marginBottom: 4 }}>What it covers, with sub-limits</div>
              <table style={{ width: "100%", borderCollapse: "collapse" }}><tbody>
                {lists.inclusions.map((it, i) => (
                  <tr key={i} style={{ borderTop: "1px solid var(--line, #eee)" }}>
                    <td style={{ padding: "6px 0", width: "38%", verticalAlign: "top" }}>{it.name}{it.covered === false ? <span className="bw-muted"> (not covered)</span> : null}</td>
                    <td style={{ padding: "6px 0" }}>{limitText(it) || <span className="bw-muted">no sub-limit printed</span>}{it.waiting_period_as_printed ? <div>Waiting period: {it.waiting_period_as_printed}</div> : null}
                      <div className="bw-muted" style={{ fontSize: 11.5 }}>{it.unquoted ? "no printed words quoted: check against the document" : it.page ? "page " + it.page : ""}</div></td>
                  </tr>
                ))}
              </tbody></table>
            </div>
          )}
          {lists.exclusions && (
            <div data-testid="protection-exclusions" style={{ marginBottom: 14 }}>
              <div style={{ fontWeight: 600, marginBottom: 4 }}>What it does not cover</div>
              {EXCLUSION_KINDS.filter((k) => lists.exclusions.some((x) => x.kind === k)).map((k) => (
                <div key={k} style={{ marginBottom: 8 }}>
                  <div className="bw-muted" style={{ fontSize: 13 }}>{EXCLUSION_LABELS[k]}</div>
                  <ul style={{ margin: "2px 0 0 18px", padding: 0 }}>{lists.exclusions.filter((x) => x.kind === k).map((it, i) => <li key={i} style={{ padding: "2px 0" }}>{listLine("exclusions", it)}{it.unquoted ? <span className="bw-muted" style={{ fontSize: 11.5 }}> (no printed words quoted)</span> : it.page ? <span className="bw-muted" style={{ fontSize: 11.5 }}> (page {it.page})</span> : null}</li>)}</ul>
                </div>
              ))}
            </div>
          )}
          {SECTIONS.map(([name, keys]) => {
            const have = keys.filter((k) => f[k]);
            if (!have.length) return null;
            return (
              <div key={name} style={{ marginBottom: 14 }}>
                <div style={{ fontWeight: 600, marginBottom: 4 }}>{name}</div>
                <table style={{ width: "100%", borderCollapse: "collapse" }}><tbody>
                  {have.map((k) => (
                    <tr key={k} style={{ borderTop: "1px solid var(--line, #eee)" }}>
                      <td style={{ padding: "6px 0", width: "38%", verticalAlign: "top" }}>{LABEL[k]}</td>
                      <td style={{ padding: "6px 0" }}>{v(k)}<div className="bw-muted" style={{ fontSize: 11.5 }}>{sourceOf(f[k])}</div></td>
                    </tr>
                  ))}
                </tbody></table>
              </div>
            );
          })}
          {POLICY_LISTS.filter(([k]) => p.lists && p.lists[k] && k !== "inclusions" && k !== "exclusions").map(([k, label]) => (
            <div key={k} style={{ marginBottom: 14 }}>
              <div style={{ fontWeight: 600, marginBottom: 4 }}>{label}</div>
              <ul style={{ margin: "0 0 0 18px", padding: 0 }}>{p.lists[k].map((it, i) => <li key={i} style={{ padding: "2px 0" }}>{listLine(k, it, k === "people" ? whoIs(answers, it.personId, RELATION_LABELS) : undefined)}</li>)}</ul>
            </div>
          ))}
          {p.checks && p.checks.length > 0 && <div style={{ marginBottom: 12 }}>{p.checks.map((c, i) => <p key={i} style={{ margin: "2px 0" }}>{c}</p>)}</div>}
          <p className="bw-muted" data-testid="policy-blank" style={{ fontSize: 13, margin: 0 }}>Not in what you have uploaded: {blank.join(", ")}.</p>
        </div>
      )}
    </div>
  );
}

/** The people in the profile who are named on the policies. The profile holds name, relation and age; the policies hold only each person's role. */
function People({ accounts, answers }) {
  const roles = {}; (accounts || []).filter((a) => a.type === "insurance" && a.policy && a.policy.lists).forEach((a) => ((a.policy.lists.people) || []).forEach((x) => {
    if (!x.personId) return; (roles[x.personId] = roles[x.personId] || new Set()).add(x.role); }));
  const rows = [];
  if (roles.me) { const w = whoIs(answers, "me", RELATION_LABELS); rows.push({ key: "me", text: [namesOf(answers).join(" / ") || "You", "You", [...roles.me].filter(Boolean).join(", "), w.age && "age " + w.age.age + " as of " + fmtDate(w.age.at)] }); }
  records(answers).filter((r) => roles[r.id]).forEach((r) => rows.push({ key: r.id, text: [r.name, RELATION_LABELS[r.relation], [...roles[r.id]].filter(Boolean).join(", "), r.age && "age " + r.age.age + " as of " + fmtDate(r.age.at), r.doubt && "to confirm"] }));
  if (!rows.length) return null;
  return (
    <div style={{ ...card, padding: "14px 18px" }} data-testid="people-list">
      <div style={{ fontWeight: 600, marginBottom: 6 }}>People named on your policies</div>
      <ul style={{ margin: "0 0 0 18px", padding: 0 }}>
        {rows.map((r) => <li key={r.key} style={{ padding: "2px 0" }}>{r.text.filter(Boolean).join(" \u00B7 ")}</li>)}
      </ul>
      <p className="bw-muted" style={{ fontSize: 12, margin: "8px 0 0" }}>Names, relations and ages are kept in your profile, not on the policy.</p>
    </div>
  );
}

/** #250: one card per policy: basics on the card, everything else on a click. Facts only: no scores, no verdicts. */
export default function ProtectionScreen({ accounts, answers, onGoToUpload, holdingSnapshots, onLinkFund, onRefuseFund, onUnlinkFund }) {
  const policies = (accounts || []).filter((a) => a.type === "insurance" && a.policy);
  return (
    <div data-testid="protection-screen">
      <h2 style={{ marginTop: 0 }}>Protection</h2>
      {policies.length === 0 && (
        <div style={{ ...card, padding: 16 }}>
          <p style={{ marginTop: 0 }}>No insurance policy added yet. Upload a policy PDF and it appears here.</p>
          <button className="bw-btn" data-testid="protection-upload" onClick={onGoToUpload}>Upload a policy</button>
        </div>
      )}
      {policies.map((a, i) => <PolicyCard key={a.id} account={a} answers={answers} tone={typeof a.tone === "number" ? a.tone : i} link={onLinkFund ? fundLinkOf(a, accounts, holdingSnapshots) : null} onLink={onLinkFund} onRefuse={onRefuseFund} onUnlink={onUnlinkFund} />)}
      <People accounts={accounts} answers={answers} />
    </div>
  );
}
