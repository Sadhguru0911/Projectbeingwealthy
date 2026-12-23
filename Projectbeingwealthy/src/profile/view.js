/** The Profile screen's data (backlog #278). Pure: no React, no storage.
 *  profileView(ctx, qa, legacy) lists every built profile question by section, with the answer, where it came from, when, and its status.
 *  ctx = the same context Home builds for pickQuestions (answers are taken from qa). legacy = { household, householdAnswered, priorities, cashBuffer, profileAt }
 *  for the three older Home questions that are not in the profile store yet.
 *  Status: answered | confirmed | worked_out | waiting_confirm | stopped | snoozed | waiting | not_yet | not_enough (a worked-out figure with too little data). */
import { ORDER, key, subjectsFor, isDue, learn, effective, ageOf } from "./questions.js";
import { records } from "./family.js";
import { namesOf } from "./names.js";

export const SECTIONS = [
  { id: "about", title: "About you", ids: ["P01", "P02", "P03", "P06", "P05"] },
  { id: "goals", title: "Goals and priorities", ids: ["P13", "P14"] },
  { id: "assets", title: "Your assets", ids: ["P20", "P21", "P23", "P24"] },
  { id: "risk", title: "Risk", ids: ["P30", "P31", "P32", "P35", "P34"] },
  { id: "debt", title: "Debt, protection and tax", ids: ["P41", "P42", "P43", "P43e", "P44", "P45"] },
  { id: "talk", title: "How the app talks to you", ids: ["P50"] },
];
const SOURCE_TEXT = { asked: "You answered", confirmed: "You confirmed", policy: "From your policy", statement: "From your statement", inferred: "Worked out from your data", imported: "From your policy" };
const REL = { partner: "Partner or spouse", children: "Child", parents: "Parent", other: "Someone else" };
const HOUSEHOLD_LABEL = { partner: "Partner or spouse", children: "Children", parents: "Parents", other: "Someone else" };
const PRIO_LABEL = { security: "Building financial security", wealth: "Building wealth", home: "Buying a home", edu: "Children’s education", retire: "Retirement", debt: "Clearing debt", other: "Something else" };

export const fmtDate = (iso) => (iso ? new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }) : "");
const nameOf = (a) => a.nickname || a.institution || "this account";

/** The answer as words. `form` gives the option labels. Returns null when there is nothing to show. */
export function answerText(id, value, ctx, subject, form) {
  if (value === undefined || value === null) return null;
  const opts = (form && form.input && form.input.options) || [];
  const lab = (v) => { const o = opts.find((x) => x.id === v); return o ? o.label : v; };
  if (id === "P01") return value.dob ? "Born " + fmtDate(value.dob) : typeof value.age === "number" ? "Age " + value.age : null;
  if (id === "P02" || id === "P06") return typeof value.age === "number" ? "Age " + value.age : null;
  if (id === "P03") return typeof value.age === "number" ? "Up to age " + value.age : "Not sure";
  if (id === "P21") return value.untilAge ? "Until age " + value.untilAge : value.untilDate ? "Until " + fmtDate(value.untilDate) : value.openedYear ? "Opened in " + value.openedYear : value.age ? "Until age " + value.age : null;
  if (id === "P43e") return value.year ? "Ends in " + value.year : null;
  if (id === "P44") return value.statementDay ? "Bill on the " + value.statementDay + ", due on the " + value.dueDay : null;
  if (id === "P24") return (value.choices || []).map(lab).join(", ") || null;
  if (id === "P23") return value.goalId ? ((ctx.goals || []).find((g) => g.id === value.goalId) || {}).name || "A goal" : "Nothing in particular";
  const v = value.choice !== undefined ? value.choice : value.access !== undefined ? value.access : value.emergency !== undefined ? value.emergency : null;
  if (v === null) return null;
  return v === "notsure" ? "Not sure" : lab(v);
}

function titleOf(id, ctx, subject, form) {
  const a = (ctx.accounts || []).find((x) => x.id === subject), nm = a ? nameOf(a) : "";
  if (id === "P20") return "Can you take out the money in " + nm + " whenever you want?";
  if (id === "P21" && form.form === "confirm") return "Until what age is " + nm + " locked?";
  return form.title;
}

/** One row per question (and per account for the per-account questions). Each row carries `num`, the question's number (P01...), so it can be referred to. */
function questionRows(id, ctx, qa) {
  const rows = [], st = qa.state || {}, nowIso = ctx.asOf + "T23:59:59.999Z";
  subjectsFor(id, ctx).forEach((subject) => {
    const k = key(id, subject), stored = (qa.answers || {})[k], s = st[k] || {};
    const f = learn(id, ctx, subject, { ask: true }); if (f.form === "known") return;
    const eff = stored ? null : effective(id, ctx, subject);
    let status, answer = null, source = null, at = null, because = null;
    if (stored && stored.value !== undefined) {
      status = stored.source === "confirmed" ? "confirmed" : "answered"; source = stored.source; at = stored.at; answer = answerText(id, stored.value, ctx, subject, f);
      if (stored.source === "policy" || stored.source === "statement") status = "answered";
    } else if (eff) {
      status = "worked_out"; source = "inferred"; because = eff.because || null; answer = answerText(id, eff.value, ctx, subject, f);
    } else if (f.form === "confirm" && f.suggestion !== undefined && isDue(id, ctx, subject)) {
      status = "waiting_confirm"; because = f.because || null;
      answer = typeof f.suggestion === "string" ? answerText(id, { choice: f.suggestion }, ctx, subject, f) : answerText(id, f.suggestion, ctx, subject, f);
    } else if (s.never) status = "stopped";
    else if (s.snoozeUntil && s.snoozeUntil > nowIso) { status = "snoozed"; at = s.snoozeUntil; }
    else status = isDue(id, ctx, subject) ? "waiting" : "not_yet";
    // An offer (a goal) is "answered" by the goal existing.
    if ((id === "P13" && (ctx.goals || []).some((g) => g.type === "retirement")) || (id === "P14" && (ctx.goals || []).some((g) => g.type === "education"))) { status = "answered"; answer = (id === "P13" ? "Retirement" : "Education") + " goal set"; source = "goal"; }
    const edit = { k, id, subject, skips: s.skips || 0, form: stored || eff ? { ...f, form: "ask" } : f };
    rows.push({ kind: "question", num: id, k, id, subject, title: titleOf(id, ctx, subject, f), answer, status, source, sourceText: source === "goal" ? "From your goals" : source ? SOURCE_TEXT[source] || source : null, at, because, why: f.why, item: edit, canRemove: !!stored && stored.value !== undefined && id !== "P13" && id !== "P14" });
  });
  return rows;
}

export function profileView(ctx, qa, legacy) {
  const c = { ...ctx, answers: qa.answers || {} }, L = legacy || {}, answers = qa.answers || {}, at = L.profileAt || {};
  const sections = SECTIONS.map((sec) => {
    const rows = [];
    if (sec.id === "about") {
      const names = namesOf(answers), cands = ((answers["N:names"] && answers["N:names"].value && answers["N:names"].value.candidates) || []);
      rows.push({ kind: "names", k: "N:names", title: "Names you appear under", answer: names.length ? names.join(", ") : null, status: names.length ? "confirmed" : cands.length ? "waiting_confirm" : "not_yet", sourceText: names.length ? "You confirmed" : null, candidates: cands.map((x) => x.name) });
    }
    sec.ids.forEach((id) => {
      questionRows(id, c, qa).forEach((r) => rows.push(r));
      if (sec.id === "about" && id === "P06") {
        const ticks = ["partner", "children", "parents", "other"].filter((g) => L.household && (L.household[g] || (g === "children" && L.household.kids))); // the Children tick is saved as "kids"
        rows.push({ kind: "household", num: "P04", k: "household", title: "Who depends on your money?", answer: L.householdAnswered ? (ticks.length ? ticks.map((g) => HOUSEHOLD_LABEL[g]).join(", ") : "Just me") : null, status: L.householdAnswered ? "answered" : "waiting", sourceText: L.householdAnswered ? "You answered" : null, at: at.household || null });
        records(answers).filter((r) => r.name && !r.placeholder).forEach((r) => {
          rows.push({ kind: "person", k: "F:" + r.id, id: r.id, title: r.name, answer: REL[r.relation] || "Someone else", status: r.confirmed === true && !r.doubt ? "confirmed" : "waiting_confirm", sourceText: r.confirmed === true && !r.doubt ? "You confirmed" : "From your policy", relation: r.relation, doubt: r.doubt || null, printed: r.printed || null, age: r.age ? r.age.age : null, at: r.at });
        });
      }
    });
    if (sec.id === "goals") {
      rows.unshift({ kind: "priorities", num: "P10", k: "priorities", title: "What matters most right now?", answer: (L.priorities || []).length ? (L.priorities || []).map((p, i) => (i + 1) + ". " + (PRIO_LABEL[p] || p)).join("  ") : null, status: (L.priorities || []).length ? "answered" : "waiting", sourceText: (L.priorities || []).length ? "You answered" : null, at: at.priorities || null, value: L.priorities || [] });
      rows.push({ kind: "cushion", num: "P15", k: "cashBuffer", title: "How much cash do you want to keep as a cushion?", answer: L.cashBuffer ? "₹" + Number(L.cashBuffer).toLocaleString("en-IN") : null, status: L.cashBuffer ? "answered" : "waiting", sourceText: L.cashBuffer ? "You answered" : null, value: L.cashBuffer || 0 });
    }
    if (sec.id === "risk" && L.cover) {
      const cv = L.cover.cover, inrs = (n) => "\u20B9" + Math.round(n).toLocaleString("en-IN");
      rows.push({ kind: "computed", num: "P33", k: "P33", title: "How many months of your recurring commitments does your cash cover?", answer: cv ? "About " + cv.months + " months" : "Not enough data yet", status: cv ? "worked_out" : "not_enough", sourceText: "Worked out from your data, not asked",
        because: cv ? "from " + L.cover.count + " recurring commitments" + (L.cover.variableMonthly > 0 ? " and everyday Necessary spending" : "") + " (" + inrs(L.cover.monthly) + " a month), " + inrs(cv.cash) + " in bank cash" + (cv.emergency > 0 ? " and " + inrs(cv.emergency) + " in your Emergency fund goal" : "") + (L.cover.emergencyGoalSet === false ? ". No Emergency fund goal is set, so none of your holdings count as emergency money" : "") : L.cover.count ? null : "no recurring commitments found yet" });
    }
    return { id: sec.id, title: sec.title, rows };
  });
  const counts = { answered: 0, waiting_confirm: 0, worked_out: 0, open: 0 };
  sections.forEach((s) => s.rows.forEach((r) => { if (r.status === "answered" || r.status === "confirmed") counts.answered++; else if (r.status === "waiting_confirm") counts.waiting_confirm++; else if (r.status === "worked_out") counts.worked_out++; else counts.open++; }));
  return { sections, counts, age: ageOf(c) };
}
