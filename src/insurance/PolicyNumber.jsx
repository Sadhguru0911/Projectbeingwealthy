import React, { useState } from "react";
import { hiddenNumber } from "./policy.js";

const Eye = ({ off }) => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7S1 12 1 12z" /><circle cx="12" cy="12" r="3" />{off && <line x1="3" y1="3" x2="21" y2="21" />}
  </svg>
);
/** The policy number with all but the last 4 characters hidden; the eye shows the whole number. Looks only: the number is kept on this device either way. */
export default function PolicyNumber({ value, last4 }) {
  const [shown, setShown] = useState(false);
  if (!value) return <span data-testid="policy-number">{last4 ? "ending " + last4 : ""}</span>;
  return (
    <span data-testid="policy-number" style={{ display: "inline-flex", alignItems: "center", gap: 6, fontVariantNumeric: "tabular-nums" }}>
      <span data-testid="policy-number-text">{shown ? value : hiddenNumber(value)}</span>
      <button type="button" data-testid="policy-number-eye" aria-label={shown ? "Hide policy number" : "Show policy number"} aria-pressed={shown} onClick={(e) => { e.stopPropagation(); setShown((s) => !s); }}
        style={{ background: "none", border: "none", cursor: "pointer", color: "var(--ink-soft)", padding: 2, display: "inline-flex" }}><Eye off={shown} /></button>
    </span>
  );
}
