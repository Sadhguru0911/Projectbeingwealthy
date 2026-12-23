/**
 * V5.3d (backlog 519, 520, 521): the "Same merchant" tab of the Rules screen. It lists the merchant groups (Level 1: one merchant or person, several names) with their totals,
 * shows the groups whose names are filed more than one way (the drift flag) with a way to file them all the same, lets the person ungroup, and says how many sets of names
 * may be the same and opens the review deck for them. It never touches spending groups (Level 2).
 */
import { useState } from "react";
import { merchantTotals, groupDrift, fileTogether, ruleFilingFields, keepApart, normalizeLinks } from "../inference/merchantGroups.js";

export default function SameMerchantPanel({ transactions, merchantLinks, setMerchantLinks, setTransactions, setRules, suggestionCount = 0, onOpenDeck, showToast, fmtDate, fmtMoney }) {
  const links = normalizeLinks(merchantLinks);
  const totals = merchantTotals(transactions, links);
  const drift = groupDrift(transactions, links);
  const driftOf = new Map(drift.map((d) => [d.group.id, d]));
  const [pick, setPick] = useState({}); // group id -> index of the filing chosen to file all the names as

  function fileAll(d) {
    const choice = d.choices[pick[d.group.id] || 0];
    const out = fileTogether(transactions, d.group.members, choice.fields);
    if (out.changed) setTransactions(out.transactions);
    if (out.ruleIds.length) setRules((prev) => prev.map((r) => (out.ruleIds.includes(r.id) ? { ...r, ...ruleFilingFields(choice.fields) } : r)));
    if (showToast) showToast(out.changed ? "Filed " + out.changed + " payment" + (out.changed === 1 ? "" : "s") + " of " + d.group.name + " as " + choice.label + "." : d.group.name + " was already filed that way (payments you filed by hand keep their filing).");
  }
  function ungroup(g) {
    setMerchantLinks((prev) => { const l = keepApart(prev, g.members); return { ...l, groups: l.groups.filter((x) => x.id !== g.id) }; });
    if (showToast) showToast(g.name + " is no longer one merchant. These names won’t be suggested together again.");
  }

  return (
    <div data-testid="same-merchant-panel">
      <h2 className="bw-h2">Same merchant</h2>
      <p className="bw-lead">Names you have said are one merchant or person. This is separate from your spending groups (Eating Out, Grocery): a merchant can be in both.</p>
      {suggestionCount > 0 && (
        <p data-testid="same-suggestions"><button className="bw-btn small" onClick={onOpenDeck}>{suggestionCount} set{suggestionCount === 1 ? "" : "s"} of names may be the same &mdash; review</button></p>
      )}
      {totals.length === 0 ? (
        <div className="bw-empty">No merchants combined yet. When two names look like one merchant, you are asked on Home and in Review.</div>
      ) : (
        <table className="bw-table" data-testid="same-totals">
          <thead><tr><th>Merchant</th><th>Names</th><th>Payments</th><th>Money out</th><th>Money in</th><th>First &ndash; last</th><th /></tr></thead>
          <tbody>
            {totals.map((g) => {
              const d = driftOf.get(g.id), group = links.groups.find((x) => x.id === g.id);
              return [
                <tr key={g.id} data-testid="same-row">
                  <td><b>{g.name}</b></td>
                  <td style={{ fontSize: 12 }}>{g.names.join(", ")}</td>
                  <td className="bw-amt">{g.payments}</td>
                  <td className="bw-amt">{fmtMoney(g.out)}</td>
                  <td className="bw-amt">{g.in ? fmtMoney(g.in) : "–"}</td>
                  <td style={{ fontSize: 12 }}>{g.first ? fmtDate(g.first) + " – " + fmtDate(g.last) : "–"}</td>
                  <td><button className="bw-btn ghost small" data-testid="same-ungroup" onClick={() => ungroup(group)}>Ungroup</button></td>
                </tr>,
                d && (
                  <tr key={g.id + "-drift"} data-testid="same-drift">
                    <td colSpan={7} style={{ fontSize: 13 }}>
                      <b>Filed {d.choices.length} different ways.</b> File all of {g.name} as{" "}
                      <select aria-label="File all as" className="bw-select-inline" value={pick[g.id] || 0} onChange={(e) => setPick((p) => ({ ...p, [g.id]: Number(e.target.value) }))}>
                        {d.choices.map((c, k) => <option key={c.key} value={k}>{c.label} ({c.rows} payment{c.rows === 1 ? "" : "s"})</option>)}
                      </select>{" "}
                      <button className="bw-btn small" data-testid="same-file-all" onClick={() => fileAll(d)}>File all this way</button>
                    </td>
                  </tr>
                ),
              ];
            })}
          </tbody>
        </table>
      )}
    </div>
  );
}
