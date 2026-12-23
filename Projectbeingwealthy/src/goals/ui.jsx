/**
 * The look of the Goals screens (GOALS_UI_SPEC.md, taken from the "Goals redesign v2" mockup): one set of small pieces so the goal page,
 * the new-goal page and the retirement planner all look and behave the same. Presentation only; no money maths lives here except the
 * chart's axis arithmetic. The colours are CSS variables on `.gx-root`, with the app's dark theme mapped, because Goals sits in the app's
 * classic shell (white) and takes the same cream look the Home, Onboarding and Profile screens already use.
 */
import React, { useEffect, useRef, useState } from "react";

export const GX_CSS = `
.gx-root{--g-paper:#ECE7DA;--g-card:#F9F7F1;--g-ink:#21262B;--g-soft:#57616B;--g-line:#D3CAB5;--g-line2:#A9A08A;--g-teal:#2E6659;--g-ochre:#A8703A;--g-ochre-t:#86571F;--g-teal-d:#1F4A3F;
--g-ok:#E4EFEA;--g-warn:#F3E9D8;--g-warn-t:#5E3D14;--g-read:#F1EDE0;--g-grid:#E1D9C6;--g-danger:#8A2A1C;--g-field:#FFFFFF;--g-bar:#21262B;--g-bar-t:#FFFFFF;--g-bar-btn:#7FC4B0;--g-bar-btn-t:#10261F;
background:var(--g-paper);color:var(--g-ink);border-radius:16px;padding:22px 20px 28px;font-family:'IBM Plex Sans',system-ui,sans-serif;font-size:15px;line-height:1.45}
.theme-dark .gx-root{--g-paper:#101214;--g-card:#191C1F;--g-ink:#F2F3F5;--g-soft:#9CA1A8;--g-line:#2C2F34;--g-line2:#4A4F56;--g-teal:#4B9C87;--g-ochre:#C4915C;--g-ochre-t:#D9A96F;--g-teal-d:#9ADBC8;
--g-ok:#1B2B26;--g-warn:#2D251A;--g-warn-t:#E8C89A;--g-read:#20242A;--g-grid:#2C2F34;--g-danger:#E58A78;--g-field:#14161A;--g-bar:#2C3138;--g-bar-t:#F2F3F5;--g-bar-btn:#4B9C87;--g-bar-btn-t:#06130F}
.gx-root *{box-sizing:border-box}
.gx-root h1,.gx-root h2,.gx-root h3,.gx-root p{margin:0}
.gx-serif{font-family:'Fraunces',Georgia,serif;font-weight:500;letter-spacing:-.01em}
.gx-card{background:var(--g-card);border:1px solid var(--g-line);border-radius:14px;padding:20px}
.gx-lbl{font-size:12px;letter-spacing:.06em;text-transform:uppercase;color:var(--g-soft);font-weight:500}
.gx-soft{color:var(--g-soft)}.gx-num{font-variant-numeric:tabular-nums}
.gx-help{font-size:13px;color:var(--g-soft);margin-top:6px}
.gx-btn{min-height:44px;padding:0 16px;border-radius:12px;border:1px solid var(--g-line2);background:var(--g-card);color:var(--g-ink);font:inherit;font-weight:500;cursor:pointer}
.gx-btn:hover{background:var(--g-read)}
.gx-btn.pri{background:var(--g-teal);border-color:var(--g-teal);color:#fff}.gx-btn.pri:hover{filter:brightness(.92)}
.gx-btn.danger{color:var(--g-danger);border-color:var(--g-danger)}
.gx-fix{min-height:44px;padding:8px 14px;border-radius:12px;border:1px solid var(--g-teal);background:var(--g-field);color:var(--g-teal-d);font:inherit;font-weight:500;text-align:left;cursor:pointer}
.gx-fix:hover{background:var(--g-ok)}
.gx-seg{display:inline-flex;flex-wrap:wrap;border:1px solid var(--g-line2);border-radius:12px;overflow:hidden;background:var(--g-card)}
.gx-seg button{min-height:44px;padding:0 14px;border:0;border-right:1px solid var(--g-line);background:transparent;color:var(--g-ink);font:inherit;cursor:pointer}
.gx-seg button:last-child{border-right:0}.gx-seg button.on{background:var(--g-teal);color:#fff;font-weight:500}
.gx-fld{display:flex;align-items:center;min-height:46px;border:1px solid var(--g-line2);border-radius:12px;background:var(--g-field);padding:0 12px;gap:6px}
.gx-fld:focus-within{outline:2px solid var(--g-teal);outline-offset:1px}
.gx-fld input{border:0;outline:0;background:transparent;font:inherit;font-size:16px;font-variant-numeric:tabular-nums;width:100%;min-width:0;color:var(--g-ink);padding:0}
.gx-fld span{color:var(--g-soft)}
.gx-root input[type=range]{width:100%;height:44px;accent-color:var(--g-teal);margin:0;padding:0;background:transparent;border:0}
.gx-row{padding:16px 0;border-top:1px solid var(--g-grid)}.gx-row:first-child{border-top:0;padding-top:0}
.gx-chg{font-size:12.5px;color:var(--g-ochre-t);font-weight:500;margin-top:2px}
.gx-link{background:none;border:0;padding:0 2px;min-height:32px;color:var(--g-teal-d);text-decoration:underline;font:inherit;font-weight:500;cursor:pointer}
.gx-key{display:inline-block;width:22px;height:0;border-top:3px solid var(--g-teal);vertical-align:middle;margin-right:6px}
.gx-pill{display:inline-flex;align-items:center;min-height:30px;padding:0 12px;border-radius:99px;font-size:13px;font-weight:500;white-space:nowrap}
.gx-pill.ok{background:var(--g-ok);color:var(--g-teal-d)}.gx-pill.warn{background:var(--g-warn);color:var(--g-warn-t)}.gx-pill.idle{background:var(--g-read);color:var(--g-soft)}
.gx-bar{position:sticky;bottom:0;z-index:5;background:var(--g-bar);color:var(--g-bar-t);padding:12px 20px;display:flex;flex-wrap:wrap;gap:10px 16px;align-items:center;justify-content:center;border-radius:12px;margin-top:18px}
.gx-bar .gx-btn{background:transparent;color:var(--g-bar-t);border-color:var(--g-bar-t)}
.gx-bar .gx-btn.pri{background:var(--g-bar-btn);border-color:var(--g-bar-btn);color:var(--g-bar-btn-t)}
.gx-gcard{text-decoration:none;color:inherit;display:flex;flex-direction:column;gap:10px;min-width:0;text-align:left;font:inherit;cursor:pointer}
.gx-gcard:hover{border-color:var(--g-line2)}
@media (max-width:520px){.gx-root{padding:16px 12px 24px;border-radius:12px}.gx-card{padding:16px}}
`;

export function GoalsStyle() { return <style>{GX_CSS}</style>; }

// ---------- small numbers helpers (display only) ----------
export const IN = (n) => String(Math.round(Math.abs(Number(n) || 0))).replace(/\B(?=(\d\d)+\d(?!\d))/g, ",");
const trim = (s) => s.replace(/\.?0+$/, "");
/** Axis labels: 0, 20k, 5 L, 10 Cr. */
export function axisLabel(v) {
  if (v === 0) return "0";
  if (v >= 1e7) return trim((v / 1e7).toFixed(1)) + " Cr";
  if (v >= 1e5) return trim((v / 1e5).toFixed(1)) + " L";
  return trim((v / 1e3).toFixed(1)) + "k";
}
/** Round gridline steps: 0, 10 L, 20 L, 30 L. Returns the ticks and the top value they reach. */
export function niceTicks(max, want = 4) {
  const raw = Math.max(max, 1) / want, mag = Math.pow(10, Math.floor(Math.log10(raw)));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw) || raw;
  const top = Math.ceil(max / step) * step, ticks = [];
  for (let v = 0; v <= top + 1e-9; v += step) ticks.push(v);
  return { ticks, top };
}
/** Two end labels (money above, "you put in" below) kept at least `gap` apart inside lo..hi, so they never overlap, even at zero. */
export function spreadLabels(a, b, gap, lo, hi) {
  let upper = Math.min(a, b), lower = Math.max(a, b);
  if (lower - upper < gap) lower = upper + gap;
  if (lower > hi) { lower = hi; upper = Math.min(upper, hi - gap); }
  upper = Math.max(lo, upper);
  return a <= b ? [upper, lower] : [lower, upper];
}

// ---------- controls ----------
export function Pill({ tone = "idle", children, testid }) { return <span data-testid={testid} className={`gx-pill ${tone}`}>{children}</span>; }

/** One-of-a-few choice as a joined row of buttons. options: [{ value, label }]. */
export function Seg({ options, value, onChange, label, testid }) {
  return (
    <div className="gx-seg" role="group" aria-label={label} data-testid={testid}>
      {options.map((o) => (
        <button key={String(o.value)} type="button" className={o.value === value ? "on" : ""} aria-pressed={o.value === value} data-testid={testid ? `${testid}-${o.value}` : undefined} onClick={() => onChange(o.value)}>{o.label}</button>
      ))}
    </div>
  );
}

/** A labelled slider with its value on the right and, when it differs from the saved value, "Changed from X". */
export function Slide({ id, label, valueText, min, max, step, value, onChange, help, changedFrom, testid }) {
  return (
    <div data-testid={testid}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 8 }}>
        <label className="gx-lbl" htmlFor={id}>{label}</label>
        <span style={{ fontWeight: 600 }} className="gx-num">{valueText}</span>
      </div>
      <input id={id} type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} />
      {help && <div className="gx-help" style={{ marginTop: 0 }}>{help}</div>}
      {changedFrom != null && <div className="gx-chg">Changed from {changedFrom}</div>}
    </div>
  );
}

/** A rupee box that shows Indian commas. `value` is a number; `onChange(number)`. */
export function MoneyField({ id, label, value, onChange, help, changedFrom, disabled, testid }) {
  const text = Number(value) > 0 ? IN(value) : "";
  return (
    <div>
      <label className="gx-lbl" htmlFor={id}>{label}</label>
      <div className="gx-fld" style={{ marginTop: 6 }}><span>₹</span>
        <input id={id} data-testid={testid} inputMode="numeric" value={text} placeholder="0" disabled={!!disabled}
          onChange={(e) => onChange(Number(String(e.target.value).replace(/[^0-9]/g, "")) || 0)} />
      </div>
      {help && <div className="gx-help">{help}</div>}
      {changedFrom != null && <div className="gx-chg" style={{ marginTop: 4 }}>Changed from {changedFrom}</div>}
    </div>
  );
}

/** The dark bar that appears while something is changed and not yet saved. */
export function SaveBar({ onUndo, onSave, saveLabel = "Save these numbers", testid = "goal-savebar" }) {
  return (
    <div className="gx-bar" data-testid={testid} role="region" aria-label="Unsaved changes">
      <span style={{ fontWeight: 500 }}>You are trying different numbers. Nothing is saved yet.</span>
      <button type="button" className="gx-btn" data-testid={`${testid}-undo`} onClick={onUndo}>Undo</button>
      <button type="button" className="gx-btn pri" data-testid={`${testid}-save`} onClick={onSave}>{saveLabel}</button>
    </div>
  );
}

/** Width of an element, so a chart can be drawn at the size it is shown (text stays 12px on a phone). */
export function useWidth(ref, fallback = 720) {
  const [w, setW] = useState(fallback);
  useEffect(() => {
    const el = ref.current; if (!el) return undefined;
    const read = () => setW(el.getBoundingClientRect().width || fallback);
    read();
    if (typeof ResizeObserver === "undefined") return undefined;
    const ro = new ResizeObserver(read); ro.observe(el);
    return () => ro.disconnect();
  }, [ref, fallback]);
  return w;
}

/**
 * "Path to the goal": money you would have, what you put in, and the goal, by year, with axes, direct labels and a year readout.
 * money / put: one value per year from now (index 0) to the date; target: the goal; yearAt(i) -> "2031"; dateAt(i) -> "Dec 2031".
 */
export function GoalChart({ money, put, target, yearAt, dateAt, endDate, fmt, ariaLabel, goalWord = "Goal", moneyWord = "Money you would have", testid = "goal-chart" }) {
  const wrap = useRef(null), w = useWidth(wrap);
  const phone = w < 520;
  const VW = phone ? 380 : 720, PL = phone ? 46 : 56, PR = phone ? 300 : 636, PW = PR - PL, H = 330, BASE = 288;
  const n = Math.max(1, money.length - 1);
  const [sel, setSel] = useState(null);
  const idx = Math.min(sel == null ? n : sel, n);
  const top = niceTicks(Math.max(target, money[n], put[n]) * 1.04, 4).top;
  const X = (i) => PL + (PW * i) / n, Y = (v) => BASE - ((BASE - 16) * v) / top;
  const line = (a) => a.map((v, i) => `${i ? "L" : "M"}${X(i).toFixed(1)},${Y(v).toFixed(1)}`).join(" ");
  const ticks = niceTicks(top, 4).ticks;
  const step = n <= 8 ? 1 : n <= 16 ? 2 : n <= 24 ? 4 : 5, xt = [];
  for (let i = 0; i <= n; i += step) xt.push(i);
  const [em, ep] = spreadLabels(Y(money[n]), Y(put[n]), 34, 24, 284);
  const move = (e) => {
    const r = e.currentTarget.getBoundingClientRect(), x = ((e.clientX - r.left) / r.width) * VW;
    const i = Math.max(0, Math.min(n, Math.round(((x - PL) / PW) * n)));
    if (i !== sel) setSel(i);
  };
  return (
    <div data-testid={testid} ref={wrap}>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "8px 20px", alignItems: "center", justifyContent: "space-between" }}>
        <h2 className="gx-serif" style={{ fontSize: 20 }}>Path to the goal</h2>
        <div className="gx-soft" style={{ fontSize: 13, display: "flex", flexWrap: "wrap", gap: "4px 16px" }}>
          <span><i className="gx-key" />{moneyWord}</span>
          <span><i className="gx-key" style={{ borderTopColor: "var(--g-soft)" }} />What you put in</span>
          <span><i className="gx-key" style={{ borderTopColor: "var(--g-ochre)", borderTopStyle: "dashed" }} />{goalWord}</span>
        </div>
      </div>
      <svg viewBox={`0 0 ${VW} ${H}`} width="100%" role="img" aria-label={ariaLabel} style={{ display: "block", marginTop: 8, touchAction: "pan-y" }} onPointerMove={move} onPointerDown={move}>
        {ticks.map((v) => (<g key={v}><line x1={PL} x2={PR} y1={Y(v)} y2={Y(v)} stroke="var(--g-grid)" /><text x={PL - 8} y={Y(v) + 4} textAnchor="end" fontSize="12" fill="var(--g-soft)">{axisLabel(v)}</text></g>))}
        {xt.map((i) => (<g key={i}><line x1={X(i)} x2={X(i)} y1={BASE} y2={BASE + 5} stroke="var(--g-line2)" /><text x={X(i)} y={BASE + 24} textAnchor={i === 0 ? "start" : "middle"} fontSize="12" fill="var(--g-soft)">{i === 0 ? "Now" : yearAt(i)}</text></g>))}
        <line x1={PL} x2={PR} y1={BASE} y2={BASE} stroke="var(--g-line2)" />
        <path d={`${line(money)} L${X(n).toFixed(1)},${BASE} L${PL},${BASE} Z`} fill="var(--g-teal)" fillOpacity="0.10" />
        <line x1={PL} x2={PR} y1={Y(target)} y2={Y(target)} stroke="var(--g-ochre)" strokeWidth="2" strokeDasharray="7 5" />
        <text x={PL + 6} y={Y(target) - 8} fontSize="12.5" fill="var(--g-ochre-t)" fontWeight="500">{goalWord} {fmt(target)} on {endDate}</text>
        <path d={line(put)} fill="none" stroke="var(--g-soft)" strokeWidth="2.5" />
        <path d={line(money)} fill="none" stroke="var(--g-teal)" strokeWidth="3.5" strokeLinejoin="round" />
        <line x1={X(idx)} x2={X(idx)} y1="16" y2={BASE} stroke="var(--g-ink)" strokeOpacity="0.35" strokeDasharray="3 3" />
        <circle cx={X(idx)} cy={Y(money[idx])} r="6" fill="var(--g-teal)" stroke="var(--g-card)" strokeWidth="2" />
        <circle cx={X(idx)} cy={Y(put[idx])} r="5" fill="var(--g-soft)" stroke="var(--g-card)" strokeWidth="2" />
        <text x={PR + 8} y={em - 2} fontSize="12.5" fontWeight="600" fill="var(--g-teal)">Money</text><text x={PR + 8} y={em + 13} fontSize="12" fill="var(--g-teal)">{axisLabel(money[n])}</text>
        <text x={PR + 8} y={ep - 2} fontSize="12.5" fontWeight="600" fill="var(--g-soft)">You put in</text><text x={PR + 8} y={ep + 13} fontSize="12" fill="var(--g-soft)">{axisLabel(put[n])}</text>
      </svg>
      <div style={{ marginTop: 4, background: "var(--g-read)", borderRadius: 12, padding: "12px 14px", display: "flex", flexDirection: "column", gap: 6 }}>
        <label htmlFor="gx-year" style={{ fontWeight: 500 }}>Look at a year: {idx === 0 ? "Now" : `${dateAt(idx)} (year ${idx})`}</label>
        <input id="gx-year" data-testid="goal-chart-year" type="range" min="0" max={n} step="1" value={idx} onChange={(e) => setSel(Number(e.target.value))} aria-label="Look at a year along the path" />
        <div className="gx-num" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(140px,1fr))", gap: "8px 16px" }}>
          <div><span className="gx-soft" style={{ fontSize: 13 }}>{moneyWord}</span><div style={{ fontWeight: 600, color: "var(--g-teal)" }}>{fmt(money[idx])}</div></div>
          <div><span className="gx-soft" style={{ fontSize: 13 }}>What you put in</span><div style={{ fontWeight: 600 }}>{fmt(put[idx])}</div></div>
          <div><span className="gx-soft" style={{ fontSize: 13 }}>Growth earned</span><div style={{ fontWeight: 600 }}>{fmt(Math.max(0, money[idx] - put[idx]))}</div></div>
        </div>
      </div>
    </div>
  );
}

/** A small chart for a goal card on the Goals home: the money line against the dashed goal, no axes. */
export function MiniPath({ money, target, ariaLabel }) {
  const n = Math.max(1, money.length - 1), top = Math.max(target, ...money) * 1.05 || 1;
  const X = (i) => 4 + (272 * i) / n, Y = (v) => 88 - (80 * v) / top;
  const line = money.map((v, i) => `${i ? "L" : "M"}${X(i).toFixed(1)},${Y(v).toFixed(1)}`).join(" ");
  return (
    <svg viewBox="0 0 280 96" width="100%" role="img" aria-label={ariaLabel} style={{ display: "block" }}>
      <line x1="4" x2="276" y1="88" y2="88" stroke="var(--g-line)" />
      <path d={`${line} L276,88 L4,88 Z`} fill="var(--g-teal)" fillOpacity="0.12" />
      <line x1="4" x2="276" y1={Y(target)} y2={Y(target)} stroke="var(--g-ochre)" strokeWidth="1.5" strokeDasharray="5 4" />
      <path d={line} fill="none" stroke="var(--g-teal)" strokeWidth="2.5" strokeLinejoin="round" />
    </svg>
  );
}
