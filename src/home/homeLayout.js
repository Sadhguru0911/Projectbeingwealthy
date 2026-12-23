/** The person's layout of Home: which cards show, in what order, and the one text-size switch (backlog 795; sketch "Customise this page", agreed 17 Dec).
 *  Stored as ONE optional setting, `homeLayout`, held per person like the other settings (model/owners.js). Absent means the standard layout, so nothing in an existing book changes.
 *    { see: { order: [cardId, ...], hidden: { cardId: true } }, understand: {...}, act: {...}, large: true }
 *  Pure: no screen, no storage. A card that is locked (a warning card) is always shown. A card the app adds later appears in its standard place; an id that is no longer a card is ignored. */

/** The See cards, in the standard order. size: how wide the card is on a wide screen. */
export const SEE_CARDS = [
  { id: "cash", label: "Your money", size: "half" },
  { id: "nw", label: "Net worth", size: "half" },
  { id: "ins", label: "Money insights", size: "full", locked: true },
  { id: "fut", label: "Your future \u00B7 next 3 months", size: "full" },
  { id: "m1", label: "Income", size: "quarter" },
  { id: "m2", label: "Spending", size: "quarter" },
  { id: "m3", label: "Savings", size: "quarter" },
  { id: "m4", label: "Investments", size: "quarter" },
  { id: "t1", label: "Cash Flow", size: "third" },
  { id: "t2", label: "Investments", size: "third" },
  { id: "t3", label: "Debt", size: "third" },
  { id: "t4", label: "Goals", size: "third" },
  { id: "t5", label: "Protection", size: "third" },
  { id: "t6", label: "Coverage", size: "third" },
  { id: "dec", label: "What the app worked out for you", size: "full" },
  { id: "legend", label: "Legend", size: "full" },
];
/** The Understand cards, in the standard order (backlog 799). Nothing on Understand is a warning, so every card can be hidden. */
export const UNDERSTAND_CARDS = [
  { id: "guide", label: "How to read this page", size: "full" },
  { id: "lens", label: "Period", size: "full" },
  { id: "cash", label: "Cash math", size: "half" },
  { id: "struct", label: "Spending structure", size: "half" },
  { id: "matrix", label: "Where the money goes", size: "full" },
  { id: "merch", label: "Top merchant groups", size: "half" },
  { id: "unsure", label: "What the app is unsure of", size: "half" },
  { id: "sure", label: "How sure are we?", size: "full" },
  { id: "assume", label: "How the forecast was worked out", size: "full" },
  { id: "sav", label: "How Savings was worked out", size: "full" },
  { id: "inc", label: "Income by source", size: "full" },
  { id: "mbm", label: "Month by month", size: "full" },
];
/** The Act cards, in the standard order (backlog 801). "Do this next" is the warning card, so it is always shown. */
export const ACT_CARDS = [
  { id: "guide", label: "How to read this page", size: "full" },
  { id: "next", label: "Do this next", size: "twothird", locked: true },
  { id: "rail", label: "What the app sees", size: "third" },
  { id: "queue", label: "Alerts and Questions", size: "twothird" },
  { id: "sort", label: "Sorting", size: "third" },
];
export const TABS = ["see", "understand", "act"];

const isObj = (v) => !!v && typeof v === "object" && !Array.isArray(v);

/** Whatever was stored, as a layout that is safe to read (anything unreadable is the standard layout). */
export function normaliseLayout(raw) {
  const out = { large: !!(isObj(raw) && raw.large) };
  TABS.forEach((t) => {
    const p = isObj(raw) && isObj(raw[t]) ? raw[t] : null; if (!p) return;
    const order = Array.isArray(p.order) ? p.order.filter((x) => typeof x === "string") : [], hidden = {};
    if (isObj(p.hidden)) Object.keys(p.hidden).forEach((k) => { if (p.hidden[k] === true) hidden[k] = true; });
    if (order.length || Object.keys(hidden).length) out[t] = { order, hidden };
  });
  return out;
}

/** The ids in the order to draw them: the saved order for cards that still exist, then any card the saved order has never seen, in its standard place after the card before it. */
export function orderedIds(catalog, saved) {
  const std = catalog.map((c) => c.id), known = new Set(std), have = (saved && saved.order ? saved.order : []).filter((id, i, a) => known.has(id) && a.indexOf(id) === i);
  const out = have.slice();
  std.forEach((id, i) => { if (out.includes(id)) return; const prev = std.slice(0, i).reverse().find((x) => out.includes(x)); out.splice(prev ? out.indexOf(prev) + 1 : 0, 0, id); });
  return out;
}

export const isShown = (catalog, saved, id) => { const c = catalog.find((x) => x.id === id); return !!c && (!!c.locked || !(saved && saved.hidden && saved.hidden[id])); };

/** The layout with one card moved up (-1) or down (+1) in one tab. */
export function moveCard(layout, tab, catalog, id, d) {
  const cur = (layout && layout[tab]) || { order: [], hidden: {} }, order = orderedIds(catalog, cur), i = order.indexOf(id), j = i + d;
  if (i < 0 || j < 0 || j >= order.length) return normaliseLayout(layout);
  order.splice(i, 1); order.splice(j, 0, id);
  return normaliseLayout({ ...layout, [tab]: { order, hidden: cur.hidden || {} } });
}

/** The layout with one card shown or hidden. A locked card cannot be hidden. */
export function setShown(layout, tab, catalog, id, shown) {
  const c = catalog.find((x) => x.id === id); if (!c || c.locked) return normaliseLayout(layout);
  const cur = (layout && layout[tab]) || { order: [], hidden: {} }, hidden = { ...(cur.hidden || {}) };
  if (shown) delete hidden[id]; else hidden[id] = true;
  return normaliseLayout({ ...layout, [tab]: { order: cur.order || [], hidden } });
}

export const setLarge = (layout, large) => normaliseLayout({ ...layout, large: !!large });
/** Back to the standard layout: order, hidden cards and text size. */
export const resetLayout = () => ({ large: false });
/** True when nothing differs from the standard layout, so the setting can be left out of the book. */
export const isStandard = (layout) => { const n = normaliseLayout(layout); return !n.large && !TABS.some((t) => n[t]); };
