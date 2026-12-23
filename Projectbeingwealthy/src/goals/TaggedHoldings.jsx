/**
 * "Money for this goal": the holdings tagged to a goal, each with the share of it that counts, and a picker to tag more (backlog 787).
 * The goal's progress is the value of these holdings, so it moves by itself when a newer statement is uploaded. A holding can serve more
 * than one goal: each goal takes a share, and the shares of one holding never add up to more than all of it.
 */
import React, { useState } from "react";
import { Slide } from "./ui.jsx";
import { availablePct } from "./tagTracking.js";
import { money } from "./GoalPanels.jsx";

const rupee = (n) => "₹" + Math.round(Number(n) || 0).toLocaleString("en-IN");

export default function TaggedHoldings({ holdings, tags, taken, onChange, asOf, savedTags }) {
  const [open, setOpen] = useState(false);
  const byKey = {}; holdings.forEach((h) => { byKey[h.instrumentKey] = h; });
  const keys = Object.keys(tags);
  const free = holdings.filter((h) => !(h.instrumentKey in tags)).sort((a, b) => (b.currentValue || 0) - (a.currentValue || 0));
  const total = keys.reduce((s, k) => s + (byKey[k] ? (byKey[k].currentValue || 0) * tags[k] / 100 : 0), 0);
  const add = (h) => { const a = availablePct(taken, h.instrumentKey); if (a > 0) { onChange({ ...tags, [h.instrumentKey]: a }); setOpen(false); } };
  const drop = (k) => { const n = { ...tags }; delete n[k]; onChange(n); };
  const row = { padding: "14px 0", borderTop: "1px solid var(--g-grid)", display: "flex", flexDirection: "column", gap: 8 };
  return (
    <section className="gx-card" style={{ display: "flex", flexDirection: "column", gap: 4 }} data-testid="goal-tags" id="gx-tags">
      <h2 className="gx-serif" style={{ fontSize: 20 }}>Money for this goal</h2>
      <div className="gx-soft" style={{ fontSize: 14 }}>
        Tag the funds, shares or deposits you are keeping for this goal. When you upload a newer statement, this goal updates by itself.
        {asOf ? ` Values are as of ${asOf}.` : ""}
      </div>
      {keys.length === 0 && <div style={{ marginTop: 10, padding: "12px 14px", background: "var(--g-paper)", borderRadius: 12 }} data-testid="goal-tags-empty">Nothing is tagged yet. Tag something you already hold, or start investing and tag it once it shows up in your next statement.</div>}
      {keys.map((k) => {
        const h = byKey[k], pct = tags[k], avail = availablePct(taken, k), changed = !savedTags || savedTags[k] !== pct;
        if (!h) return (
          <div key={k} style={row} data-testid="goal-tag-missing">
            <div style={{ fontWeight: 500 }}>{k.startsWith("acct:") ? "An investment with no value on file" : "A holding that is no longer in your latest statement"}</div>
            <div className="gx-soft" style={{ fontSize: 13 }}>It counts as {money(0)} until it comes back. If you sold it, remove the tag.</div>
            <div><button type="button" className="gx-btn" data-testid="goal-tag-remove" onClick={() => drop(k)}>Remove tag</button></div>
          </div>
        );
        const part = (h.currentValue || 0) * pct / 100;
        return (
          <div key={k} style={row} data-testid="goal-tag" data-key={k}>
            <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", gap: "4px 16px" }}>
              <div style={{ minWidth: 0 }}><div style={{ fontWeight: 600 }}>{h.name}</div><div className="gx-soft" style={{ fontSize: 13 }}>{h.accountNickname}{h.kind === "other" ? "" : ""}</div></div>
              <div className="gx-num" style={{ textAlign: "right" }}><div style={{ fontWeight: 600, color: "var(--g-teal)" }}>{rupee(part)}</div><div className="gx-soft" style={{ fontSize: 13 }}>{pct === 100 ? "all of it" : `${pct}% of ${rupee(h.currentValue)}`}</div></div>
            </div>
            {avail > 5 || pct < 100 ? <Slide id={`gx-share-${k}`} testid="goal-tag-share" label="Share counted for this goal" valueText={`${pct}%`} min={5} max={Math.max(5, avail)} step={1} value={pct}
              onChange={(v) => onChange({ ...tags, [k]: Math.min(v, Math.max(5, avail)) })}
              help={avail < 100 ? `Other goals count ${100 - avail}% of this holding, so up to ${avail}% is left for this one.` : "You can count only part of it and keep the rest for another goal."} changedFrom={changed && savedTags && savedTags[k] != null ? `${savedTags[k]}%` : null} /> : null}
            <div><button type="button" className="gx-link" data-testid="goal-tag-remove" onClick={() => drop(k)}>Remove tag</button></div>
          </div>
        );
      })}
      {keys.length > 0 && <div className="gx-num" style={{ borderTop: "1px solid var(--g-grid)", paddingTop: 12, fontWeight: 600 }} data-testid="goal-tags-total">Counting {rupee(total)} from {keys.length} {keys.length === 1 ? "holding" : "holdings"}</div>}
      <div style={{ marginTop: 8 }}>
        <button type="button" className="gx-btn" data-testid="goal-tag-open" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? "Close the list" : "Tag a holding"}</button>
      </div>
      {open && (
        <div data-testid="goal-tag-picker" style={{ marginTop: 8, display: "flex", flexDirection: "column", gap: 8 }}>
          {holdings.length === 0 && <div className="gx-soft">No investments found yet. Upload a holdings statement, or add a deposit under Investments, and it will be listed here.</div>}
          {holdings.length > 0 && free.length === 0 && <div className="gx-soft">Everything you hold is already tagged to this goal.</div>}
          {free.map((h) => {
            const avail = availablePct(taken, h.instrumentKey);
            return (
              <button key={h.instrumentKey} type="button" className="gx-card" disabled={avail <= 0} data-testid="goal-tag-pick" data-key={h.instrumentKey}
                style={{ textAlign: "left", font: "inherit", cursor: avail > 0 ? "pointer" : "not-allowed", opacity: avail > 0 ? 1 : 0.6, padding: "12px 14px", display: "flex", flexWrap: "wrap", justifyContent: "space-between", gap: "4px 16px", minHeight: 44 }}
                onClick={() => add(h)}>
                <span style={{ minWidth: 0 }}><span style={{ fontWeight: 600, display: "block" }}>{h.name}</span><span className="gx-soft" style={{ fontSize: 13 }}>{h.accountNickname}</span></span>
                <span className="gx-num" style={{ textAlign: "right" }}><span style={{ fontWeight: 600, display: "block" }}>{rupee(h.currentValue)}</span>
                  <span className="gx-soft" style={{ fontSize: 13 }}>{avail <= 0 ? "Fully used by other goals" : avail < 100 ? `${avail}% free` : "Free"}</span></span>
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
}
