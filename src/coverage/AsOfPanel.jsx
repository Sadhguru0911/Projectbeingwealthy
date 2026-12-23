/**
 * "What these figures are standing on" — the panel that makes a net worth total
 * say how current it is (backlog 380, 379; version 2 step V4).
 *
 * The problem it fixes: a total is added up from readings taken on different days,
 * and until now the screen showed one confident number with nothing to say that
 * one account was last read two months ago. Every row here carries its own date,
 * and where a stretch is covered by no statement the missing dates are named.
 *
 * Presentational only. Everything shown is computed by the model's selectors; this
 * file decides nothing.
 */

import React from "react";

const money = (n) =>
  n == null ? "—" : "₹" + Math.round(n).toLocaleString("en-IN");

const ageText = (d) => {
  if (d == null) return "";
  if (d <= 0) return "current";
  if (d === 1) return "1 day old";
  return `${d} days old`;
};

const dateText = (iso) => {
  if (!iso) return "—";
  const [y, m, d] = iso.split("-");
  return `${Number(d)} ${["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][Number(m) - 1]} ${y}`;
};

const spanText = (g) => (g.from === g.to ? dateText(g.from) : `${dateText(g.from)} to ${dateText(g.to)}`);

export default function AsOfPanel({ summary, onGoToUpload }) {
  if (!summary || !summary.rows.length) return null;

  const { rows, currentCount, accountCount, oldestAsOf, oldestAgeDays } = summary;
  const notCurrent = rows.filter((r) => r.ageDays > 0);
  const withGaps = rows.filter((r) => r.uncovered && r.uncovered.length);
  const allCurrent = notCurrent.length === 0 && !summary.missing.length;

  return (
    <div className="bw-insight-card" data-testid="asof-panel" style={{ marginTop: 16 }}>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 10, alignItems: "baseline", justifyContent: "space-between" }}>
        <span style={{ fontFamily: "ui-monospace, monospace", fontSize: 10.5, letterSpacing: ".12em", color: "var(--ink-soft)" }}>WHAT THESE FIGURES ARE STANDING ON</span>
        <span
          data-testid="asof-chip"
          style={{
            fontSize: 12.5, padding: "4px 10px", borderRadius: 999,
            border: "1px solid var(--line)", color: "var(--ink-soft)", whiteSpace: "nowrap",
          }}
        >
          {allCurrent ? "every account is current" : `${currentCount} of ${accountCount} accounts current`}
        </span>
      </div>

      {!allCurrent && (
        <p data-testid="asof-lede" style={{ fontSize: 13, color: "var(--ink-soft)", margin: "8px 0 0", lineHeight: 1.5 }}>
          This total is as at the dates below, not at {dateText(summary.date)}.
          {oldestAsOf ? ` The oldest reading it uses is from ${dateText(oldestAsOf)}, ${ageText(oldestAgeDays)}.` : ""}
        </p>
      )}

      <div style={{ marginTop: 12 }}>
        {rows.map((r) => (
          <div
            key={r.accountId}
            data-testid={"asof-row-" + r.accountId}
            style={{
              display: "flex", flexWrap: "wrap", gap: "4px 12px", alignItems: "baseline",
              justifyContent: "space-between", padding: "8px 0", borderBottom: "1px solid var(--line)",
            }}
          >
            <div style={{ minWidth: 0, flex: "1 1 190px" }}>
              <div style={{ fontSize: 13.5 }}>{r.nickname}</div>
              {r.uncovered && r.uncovered.length > 0 && (
                <div style={{ fontSize: 11.5, color: "var(--ink-soft)", marginTop: 2 }}>
                  no statement covers {r.uncovered.map(spanText).join(", ")}
                </div>
              )}
            </div>
            <div style={{ display: "flex", alignItems: "baseline", gap: 10 }}>
              <span style={{ fontSize: 11.5, color: "var(--ink-soft)", whiteSpace: "nowrap" }}>
                {dateText(r.asOf)}
                {r.ageDays > 0 ? ` · ${ageText(r.ageDays)}` : ""}
              </span>
              <span style={{ fontVariantNumeric: "tabular-nums", fontSize: 13.5, minWidth: 96, textAlign: "right" }}>
                {r.class === "liability" && r.value != null ? "-" : ""}
                {money(r.value)}
              </span>
            </div>
          </div>
        ))}
      </div>

      {summary.missing.length > 0 && (
        <p data-testid="asof-missing" style={{ fontSize: 12.5, color: "var(--ink-soft)", margin: "10px 0 0", lineHeight: 1.5 }}>
          Left out of the total because no figure could be established:{" "}
          {summary.missing.map((m) => m.accountId).join(", ")}.
        </p>
      )}

      {withGaps.length > 0 && onGoToUpload && (
        <button type="button" className="bw-btn small" style={{ marginTop: 12 }} onClick={onGoToUpload}>
          Add the missing statements
        </button>
      )}
    </div>
  );
}
