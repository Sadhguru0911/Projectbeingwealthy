/**
 * The plan call and its validation (backlog #176, step 3). Pure: no network, no React.
 * For a question the local rules cannot place, a small AI step is given the question, today's date and the catalogue (names and availability,
 * no amounts) and answers with 1-3 cells: component + period + lens (+ an optional scope). The app then checks every part against the
 * catalogue, so the AI can only ever use what exists and is usable. The same check is used for the "need more" requests an answer can make.
 */
const SCOPE_KEYS = ["category", "group", "source", "account"];

export const PLAN_SCHEMA = {
  type: "OBJECT",
  properties: {
    cells: { type: "ARRAY", items: { type: "OBJECT", properties: {
      component: { type: "STRING" }, period: { type: "STRING" }, lens: { type: "STRING" },
      category: { type: "STRING", nullable: true }, group: { type: "STRING", nullable: true }, source: { type: "STRING", nullable: true }, account: { type: "STRING", nullable: true } },
      required: ["component", "lens"] } },
    voice: { type: "STRING", enum: ["explain", "decide"] },
    needs_user: { type: "STRING", nullable: true },
  },
  required: ["cells", "voice"],
};

/** Adds an optional `need_more` list to an answer schema: what the AI says it still needs, in catalogue terms. */
export function withNeedMore(schema) {
  return { ...schema, properties: { ...schema.properties, need_more: { type: "ARRAY", nullable: true, description: "Only if the data given does not cover something the question needs: what you need, using only components, periods and lenses from the CATALOGUE.",
    items: { type: "OBJECT", properties: { component: { type: "STRING" }, period: { type: "STRING", nullable: true }, lens: { type: "STRING", nullable: true },
      category: { type: "STRING", nullable: true }, group: { type: "STRING", nullable: true }, source: { type: "STRING", nullable: true }, account: { type: "STRING", nullable: true }, reason: { type: "STRING" } }, required: ["component", "reason"] } } } };
}

/** The catalogue as sent: components (id, what it means, status, why, lenses, scopes), periods, lenses, rules. Names and availability only. */
export function catalogueForPrompt(cat, opts) {
  const withScopes = !opts || opts.scopes !== false;
  return { as_of: cat.as_of, history: cat.history,
    components: cat.components.map((c) => ({ id: c.id, means: c.means, status: c.status, ...(c.why ? { why: c.why } : {}), ...(c.how_to_add ? { how_to_add: c.how_to_add } : {}), lenses: c.lenses, ...(withScopes && c.scopes ? { scopes: c.scopes } : {}) })),
    periods: cat.periods.map((p) => ({ id: p.id, label: p.label, available: p.available, ...(p.note ? { note: p.note } : {}) })), lenses: cat.lenses.map((l) => ({ id: l.id, label: l.label })), rules: cat.rules };
}

export function planPrompt(question, cat, today) {
  return [
    "Place a question about the person's money on the app's components. Use ONLY the components, periods, lenses and scope names in the CATALOGUE below; never invent any.",
    "- Choose 1 to 3 cells. Each cell is one component, one period, one lens, and optionally a scope (category, group, source or account) copied exactly from that component's scopes.",
    "- Components marked empty or not_built cannot be used: leave them out.",
    "- voice is \"decide\" when the person is choosing what to do (afford, what if, should I); otherwise \"explain\".",
    "- If the question cannot be answered with the usable components, return no cells and set needs_user to one plain sentence saying what is missing.",
    "Today: " + today, "Question: " + question, "CATALOGUE:", JSON.stringify(catalogueForPrompt(cat), null, 2),
  ].join("\n");
}

const eq = (a, b) => String(a).toLowerCase() === String(b).toLowerCase();
const DEFAULT_PERIOD = { forecast: "next_90_days", spending: "last_3_months", income: "last_3_months", savings: "last_3_months", channels: "last_3_months", accounts: "last_3_months" };

/**
 * @param raw {cells, voice, needs_user} (or a need_more list wrapped as {cells})
 * @returns {{cells:Array, notes:string[], unavailable:Array, voice:string, needsUser:string|null}}
 * A cell that cannot be used is dropped with a reason; a period, lens or scope that does not exist is replaced by a safe default and noted.
 */
export function validatePlan(raw, cat) {
  const notes = [], unavailable = [], cells = [], seen = new Set();
  const list = raw && Array.isArray(raw.cells) ? raw.cells : [];
  for (const c of list) {
    if (cells.length >= 3) { notes.push("Only the first 3 components are used."); break; }
    const comp = cat.components.find((x) => x.id === String(c.component || "").toLowerCase());
    if (!comp) { notes.push("Ignored an unknown component: " + c.component); continue; }
    if (comp.status === "empty" || comp.status === "not_built") { unavailable.push({ component: comp.id, label: comp.label, status: comp.status, why: comp.why || null, how_to_add: comp.how_to_add || null }); continue; }
    const periodOk = (id) => cat.periods.find((p) => p.id === id && p.available);
    let period = periodOk(c.period) ? c.period : null;
    if (comp.id === "forecast" && !(period || "").startsWith("next_")) period = periodOk("next_90_days") ? "next_90_days" : null;
    if (comp.id !== "forecast" && (period || "").startsWith("next_")) period = null;
    if (!period && DEFAULT_PERIOD[comp.id]) { period = periodOk(DEFAULT_PERIOD[comp.id]) ? DEFAULT_PERIOD[comp.id] : (periodOk("since_start") ? "since_start" : null); if (c.period) notes.push("Used " + period + " for " + comp.label + " (asked: " + c.period + ")."); }
    let lens = comp.lenses.includes(c.lens) ? c.lens : comp.lenses[0];
    if (lens !== c.lens) notes.push("Used the \"" + lens + "\" view for " + comp.label + " (asked: " + c.lens + ").");
    const scope = {};
    for (const k of SCOPE_KEYS) {
      if (!c[k]) continue;
      const lists = comp.scopes ? { category: comp.scopes.categories, group: comp.scopes.groups, source: comp.scopes.sources, account: comp.scopes.accounts }[k] : null;
      const hit = lists && lists.find((v) => eq(v, c[k]));
      if (hit) scope[k] = hit; else notes.push("Ignored the " + k + " \"" + c[k] + "\": not one you have.");
    }
    const key = JSON.stringify([comp.id, period, lens, scope]);
    if (seen.has(key)) continue; seen.add(key);
    cells.push({ component: comp.id, period: period || null, lens, scope: Object.keys(scope).length ? scope : null });
  }
  return { cells, notes, unavailable, voice: raw && raw.voice === "decide" ? "decide" : "explain", needsUser: raw && raw.needs_user ? String(raw.needs_user) : null };
}

/** "need_more" items from an answer, checked the same way; cells already used are not suggested again. */
export function validateNeedMore(list, cat, have) {
  if (!Array.isArray(list) || !list.length) return [];
  const v = validatePlan({ cells: list.map((x) => ({ ...x, lens: x.lens || undefined })) }, cat);
  const used = new Set((have || []).map((c) => JSON.stringify([c.component, c.period, c.lens, c.scope])));
  return v.cells.map((c, i) => ({ ...c, reason: String((list[i] && list[i].reason) || "").slice(0, 160) })).filter((c) => !used.has(JSON.stringify([c.component, c.period, c.lens, c.scope])));
}

/** instant: every lens is one the app can fully work out; otherwise explain or decide. */
export function kindOf(cells, voice, cat) {
  const kinds = Object.fromEntries(cat.lenses.map((l) => [l.id, l.kind]));
  if (cells.length && cells.every((c) => kinds[c.lens] === "instant") && voice !== "decide") return "instant";
  return cells.some((c) => ["can_i_afford", "what_if", "should_i"].includes(c.lens)) || voice === "decide" ? "decide" : "explain";
}

export function cellLabel(cell, cat) {
  const comp = cat.components.find((c) => c.id === cell.component), per = cat.periods.find((p) => p.id === cell.period);
  return [comp ? comp.label : cell.component, ...(cell.scope ? Object.values(cell.scope) : []), per ? per.label.replace(/ \(.*\)$/, "") : null].filter(Boolean).join(" · ");
}
