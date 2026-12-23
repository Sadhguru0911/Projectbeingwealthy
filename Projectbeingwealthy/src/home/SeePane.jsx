/** The See page, built to the agreed sketch (backlog 795, "Home redesign sketch", approved 17 Dec). Presentational: every figure arrives worked out (seeModel.js, seeGoDeeper.js).
 *  A list of cards the person can show, hide and move (homeLayout.js). A warning card (Money insights) is always shown. */
import React, { useState } from "react"; // React is imported because the icon table below builds JSX when the file loads (the golden engine loader uses the classic JSX transform)
import { SEE_CARDS, orderedIds, isShown, moveCard, setShown, setLarge, resetLayout } from "./homeLayout.js";

export const INK = "#21262B", SOFT = "#57616B", CARD = "#F9F7F1", LINE = "#D3CAB5", LINE2 = "#E1D9C6", GREEN = "#2E6659", GREEN_D = "#1F4A3F", OCHRE = "#A8703A", OCHRE_T = "#7A4E17", SLATE = "#2F4B5B", BAR = "#9A917B";

const ICONS = {
  cash: <><rect x="3" y="6" width="18" height="13" rx="3" /><path d="M3 10h18M16 14.5h2" /></>,
  networth: <path d="M5 20V11M12 20V4M19 20v-6M3 20h18" />,
  income: <path d="M12 4v11m0 0-4-4m4 4 4-4M5 20h14" />,
  spending: <path d="M12 15V4m0 0L8 8m4-4 4 4M5 20h14" />,
  savings: <><circle cx="12" cy="12" r="9" /><path d="M8.5 8h7M8.5 11.5h7M10 8c4.4 0 4.4 5.2 0 5.2H9l5.2 4.3" /></>,
  invest: <path d="M3 17l6-6 4 4 8-9M15 6h6v6" />,
  goals: <><circle cx="12" cy="12" r="9" /><circle cx="12" cy="12" r="5" /><circle cx="12" cy="12" r="1.4" /></>,
  protect: <path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z" />,
  debt: <><rect x="3" y="5" width="18" height="14" rx="3" /><path d="M3 10h18M7 15h4" /></>,
  see: <><path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z" /><circle cx="12" cy="12" r="3" /></>,
  alert: <><path d="M12 4l9 16H3z" /><path d="M12 10v4M12 17.2v.1" /></>,
  ask: <><circle cx="12" cy="12" r="9" /><path d="M9.5 9.5a2.6 2.6 0 1 1 3.6 2.4c-.7.4-1.1.9-1.1 1.7M12 17v.1" /></>,
  split: <path d="M4 20V10M10 20V4M16 20v-7M22 20H2" />,
  repeat: <path d="M17 2l4 4-4 4M3 11V9a3 3 0 0 1 3-3h15M7 22l-4-4 4-4M21 13v2a3 3 0 0 1-3 3H3" />,
  sort: <path d="M4 6h16M7 12h10M10 18h4" />,
};
export const Icon = ({ name, size = 20 }) => <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{ICONS[name] || ICONS.see}</svg>;

export const SEE_CSS = `
.home-v2 .sp-soft { color: ${SOFT}; } .home-v2 .sp-sm { font-size: 13px; } .home-v2 .sp-num { font-variant-numeric: tabular-nums; } .home-v2 .sp-b { font-weight: 600; }
.home-v2 .sp-cards { display: flex; flex-wrap: wrap; gap: 16px; align-items: stretch; }
.home-v2 .sp-it { min-width: 0; display: flex; flex-direction: column; }
.home-v2 .sp-it > * { flex: 1 1 auto; }
.home-v2 .sp-full { flex: 1 1 100%; } .home-v2 .sp-half { flex: 1 1 calc(50% - 8px); min-width: 300px; } .home-v2 .sp-third { flex: 1 1 calc(33.333% - 11px); min-width: 240px; } .home-v2 .sp-quarter { flex: 1 1 calc(25% - 12px); min-width: 230px; }
.home-v2 .sp-card { background: ${CARD}; border: 1px solid ${LINE}; border-radius: 20px; padding: 20px; display: flex; flex-direction: column; gap: 12px; min-width: 0; }
.home-v2 a.sp-card, .home-v2 button.sp-card { text-decoration: none; color: inherit; text-align: left; font: inherit; cursor: pointer; } .home-v2 .sp-link:hover { border-color: ${GREEN}; }
.home-v2 .sp-ch { display: flex; align-items: center; gap: 6px 10px; flex-wrap: wrap; } .home-v2 .sp-ch .sp-chip { margin-left: auto; }
.home-v2 .sp-ct { font-size: 15px; font-weight: 600; color: ${SOFT}; flex: 1; min-width: 120px; margin: 0; font-family: inherit; }
.home-v2 .sp-ic { width: 36px; height: 36px; border-radius: 50%; display: inline-flex; align-items: center; justify-content: center; flex: none; }
.home-v2 .sp-ic.green { background: #DCEAE4; color: ${GREEN_D}; } .home-v2 .sp-ic.ochre { background: #F1E2CB; color: ${OCHRE_T}; } .home-v2 .sp-ic.slate { background: #DDE6EB; color: ${SLATE}; }
.home-v2 .sp-hl { font-size: 19px; font-weight: 600; line-height: 1.3; margin: 0; }
.home-v2 .sp-big { font-family: 'IBM Plex Mono', monospace; font-size: 34px; font-weight: 600; line-height: 1.1; letter-spacing: -0.01em; }
.home-v2 .sp-mid { font-family: 'IBM Plex Mono', monospace; font-size: 24px; font-weight: 600; line-height: 1.15; }
.home-v2 .sp-chip { display: inline-flex; align-items: center; min-height: 28px; padding: 0 12px; border-radius: 99px; font-size: 13px; font-weight: 600; line-height: 1.2; text-align: left; align-self: flex-start; }
.home-v2 .sp-chip.good { background: #DCEAE4; color: ${GREEN_D}; } .home-v2 .sp-chip.attn { background: #F4E4C8; color: ${OCHRE_T}; } .home-v2 .sp-chip.info { background: #DDE6EB; color: ${SLATE}; } .home-v2 .sp-chip.neutral { background: #EAE4D2; color: #454E56; }
.home-v2 .sp-rows { display: flex; flex-direction: column; }
.home-v2 .sp-kv { display: flex; justify-content: space-between; gap: 12px; align-items: baseline; padding: 8px 0; border-top: 1px solid ${LINE2}; font-size: 14.5px; } .home-v2 .sp-kv:first-child { border-top: 0; }
.home-v2 .sp-lk { background: none; border: 0; padding: 0; min-height: 44px; color: ${GREEN_D}; font: inherit; font-weight: 600; text-decoration: underline; text-underline-offset: 3px; text-align: left; cursor: pointer; display: inline-flex; align-items: center; }
.home-v2 .sp-btn { min-height: 44px; padding: 0 16px; border-radius: 12px; border: 1px solid ${GREEN}; background: #fff; color: ${GREEN_D}; font: inherit; font-weight: 600; display: inline-flex; align-items: center; cursor: pointer; text-align: left; }
.home-v2 .sp-tgl { cursor: pointer; min-height: 44px; align-self: flex-start; border-radius: 999px; border: 1px solid ${GREEN}; background: #fff; color: ${GREEN_D}; font: inherit; font-weight: 600; padding: 0 16px; } .home-v2 .sp-tgl[aria-pressed=true] { background: ${GREEN}; color: #fff; }
.home-v2 .sp-note { font-size: 13px; color: ${SOFT}; line-height: 1.45; margin: 0; }
.home-v2 .sp-more { border-top: 1px solid ${LINE2}; padding-top: 2px; } .home-v2 .sp-more > summary { cursor: pointer; color: ${GREEN_D}; font-weight: 600; min-height: 44px; display: flex; align-items: center; font-size: 14.5px; list-style: none; text-decoration: underline; text-underline-offset: 3px; } .home-v2 .sp-more > summary::-webkit-details-marker { display: none; } .home-v2 .sp-more[open] > summary { text-decoration: none; } .home-v2 .sp-more .sp-mb { padding: 4px 0 6px; display: flex; flex-direction: column; gap: 10px; }
.home-v2 .sp-stack { display: flex; border-radius: 99px; overflow: hidden; border: 1px solid ${LINE}; background: #fff; }
.home-v2 .sp-legend { display: flex; flex-wrap: wrap; gap: 4px 16px; font-size: 13px; color: ${SOFT}; } .home-v2 .sp-legend i { display: inline-block; width: 12px; height: 12px; border-radius: 3px; margin-right: 6px; vertical-align: -1px; }
.home-v2 .sp-ins { display: grid; grid-template-columns: 34px minmax(0, 1fr) auto; gap: 6px 16px; align-items: center; padding: 14px 0; border-top: 1px solid ${LINE2}; } .home-v2 .sp-ins:first-child { border-top: 0; padding-top: 4px; }
.home-v2 .sp-insr { display: flex; flex-direction: column; align-items: flex-end; gap: 8px; }
@media (max-width: 640px) { .home-v2 .sp-ins { grid-template-columns: 34px minmax(0, 1fr); } .home-v2 .sp-insr { grid-column: 1 / -1; flex-direction: row; flex-wrap: wrap; align-items: center; gap: 8px 12px; } .home-v2 .sp-cards { flex-direction: column; flex-wrap: nowrap; } .home-v2 .sp-it { flex: none; width: 100%; min-width: 0; } .home-v2 .sp-card { padding: 16px; border-radius: 18px; } .home-v2 .sp-big { font-size: 30px; } }
.home-v2 .sp-cust { position: relative; } .home-v2 .sp-custbtn { cursor: pointer; min-height: 44px; display: inline-flex; align-items: center; gap: 8px; padding: 0 16px; border-radius: 999px; border: 1px solid ${LINE}; background: ${CARD}; font: inherit; font-weight: 600; font-size: 14.5px; color: ${INK}; }
.home-v2 .sp-panel { position: absolute; right: 0; top: calc(100% + 8px); z-index: 30; width: min(600px, 92vw); max-height: 80vh; overflow: auto; background: ${CARD}; border: 1px solid ${LINE}; border-radius: 14px; padding: 16px 18px; box-shadow: 0 10px 30px rgba(33,38,43,.18); display: flex; flex-direction: column; gap: 6px; }
@media (max-width: 640px) { .home-v2 .sp-panel { position: static; width: 100%; margin-top: 8px; box-shadow: none; max-height: none; } }
.home-v2 .sp-cgh { font-size: 12px; letter-spacing: .06em; text-transform: uppercase; font-weight: 600; color: ${SOFT}; margin-top: 8px; }
.home-v2 .sp-crow { display: flex; align-items: center; gap: 8px; min-height: 48px; border-bottom: 1px solid ${LINE}; } .home-v2 .sp-clab { flex: 1 1 auto; min-width: 0; font-size: 14.5px; }
.home-v2 .sp-swt { cursor: pointer; min-height: 36px; min-width: 104px; border-radius: 999px; border: 1px solid ${LINE}; background: #fff; font: inherit; font-weight: 600; font-size: 13px; color: ${SOFT}; flex: none; } .home-v2 .sp-swt[aria-pressed=true] { background: ${GREEN}; color: #fff; border-color: ${GREEN}; } .home-v2 .sp-swt:disabled { cursor: default; background: #ECE7DA; color: ${SOFT}; border-style: dashed; }
.home-v2 .sp-mv { cursor: pointer; width: 44px; height: 44px; border-radius: 10px; border: 1px solid ${LINE}; background: #fff; color: ${INK}; font-size: 14px; flex: none; } .home-v2 .sp-mv:disabled { opacity: .3; cursor: default; }
.home-v2 .sp-cust button:focus-visible, .home-v2 .sp-card button:focus-visible, .home-v2 .sp-lk:focus-visible { outline: 3px solid ${SLATE}; outline-offset: 2px; }
`;

export const Chip = ({ tone = "neutral", children, ...rest }) => <span className={"sp-chip " + tone} {...rest}>{children}</span>;
export const Kv = ({ label, value, testid }) => <div className="sp-kv"><span>{label}</span><b className="sp-num" data-testid={testid}>{value}</b></div>;
export const More = ({ label, children, testid }) => <details className="sp-more" data-testid={testid}><summary>{label}</summary><div className="sp-mb">{children}</div></details>;
export function Card({ title, icon, tone = "green", right, children, onOpen, testid }) {
  const head = <header className="sp-ch"><span className={"sp-ic " + tone}><Icon name={icon} /></span><h3 className="sp-ct">{title}</h3>{right}</header>;
  return onOpen
    ? <button type="button" className="sp-card sp-link" onClick={onOpen} data-testid={testid}>{head}{children}</button>
    : <section className="sp-card" data-testid={testid}>{head}{children}</section>;
}

/** Months January to December of one year: a bar for each month that has data, a small mark for a month with none (never drawn as zero), the usual month as a dashed line, the usual range as a shaded band. */
export function TrendChart({ trend, aria, tone }) {
  const W = 560, H = 140, padl = 4, padr = 4, padt = 12, padb = 18, pts = trend.points.filter((p) => p.value !== null), vals = pts.map((p) => p.value); // a month with no data is left out (17 Dec, 17:45): the chart starts in January and grows as statements arrive
  if (!vals.length) return null;
  let vmin = Math.min(0, ...vals, trend.usual), vmax = Math.max(0, ...vals, trend.usual);
  if (trend.range) { vmin = Math.min(vmin, trend.range.low); vmax = Math.max(vmax, trend.range.high); }
  const rng = vmax - vmin || 1, ch = H - padt - padb, Y = (v) => padt + ((vmax - v) / rng) * ch, slot = (W - padl - padr) / pts.length, bw = Math.min(26, slot * 0.58);
  const lastIdx = pts.reduce((a, p, i) => (p.value !== null ? i : a), -1);
  return (
    <svg viewBox={"0 0 " + W + " " + H} width="100%" role="img" aria-label={aria} style={{ display: "block" }}>
      {trend.range && <rect x={padl} y={Y(trend.range.high)} width={W - padl - padr} height={Math.max(3, Y(trend.range.low) - Y(trend.range.high))} fill={GREEN} opacity=".13" />}
      <line x1={padl} x2={W - padr} y1={Y(0)} y2={Y(0)} stroke={LINE} />
      {pts.map((p, i) => {
        const x = padl + slot * i + (slot - bw) / 2;
        if (p.value === null) return <g key={p.month}><rect x={x} y={Y(0) - 1} width={bw} height="2" rx="1" fill={LINE} /><text x={x + bw / 2} y={H - 4} textAnchor="middle" fontSize="11" fill="#8A8F93">{p.label}</text></g>;
        const [y0, y1] = [Y(0), Y(p.value)].sort((a, b) => a - b);
        return <g key={p.month}><rect x={x} y={y0} width={bw} height={Math.max(2, y1 - y0)} rx="3" fill={i === lastIdx ? (tone === "ochre" ? OCHRE : GREEN) : BAR} /><text x={x + bw / 2} y={H - 4} textAnchor="middle" fontSize="11" fill={SOFT}>{p.label}</text></g>;
      })}
      <line x1={padl} x2={W - padr} y1={Y(trend.usual)} y2={Y(trend.usual)} stroke={INK} strokeWidth="1.4" strokeDasharray="4 3" />
    </svg>
  );
}

/** "Customise this page": show, hide and move cards, and the one text-size switch for the whole app. onChange gets the whole new layout. */
export function Customise({ tab, catalog, layout, onChange }) {
  const [open, setOpen] = useState(false);
  const saved = layout && layout[tab], order = orderedIds(catalog, saved), label = (id) => catalog.find((c) => c.id === id).label;
  return (
    <div className="sp-cust" data-testid="customise">
      <button type="button" className="sp-custbtn" aria-expanded={open} data-testid="customise-open" onClick={() => setOpen((o) => !o)}><Icon name="split" size={18} />Customise this page</button>
      {open && (
        <div className="sp-panel" data-testid="customise-panel">
          <p className="sp-soft sp-sm" style={{ margin: 0 }}>Show, hide and move the cards on this page. Hiding a card never deletes anything. A warning card cannot be hidden. Your choices stay on this device.</p>
          <div className="sp-cgh">Cards on this page</div>
          <div>
            {order.map((id, i) => {
              const locked = !!catalog.find((c) => c.id === id).locked, shown = isShown(catalog, saved, id);
              return (
                <div className="sp-crow" key={id} data-testid={"customise-row-" + id}>
                  <button type="button" className="sp-swt" aria-pressed={shown} disabled={locked} data-testid={"customise-toggle-" + id} aria-label={locked ? label(id) + " is always shown" : (shown ? "Hide " : "Show ") + label(id)} onClick={() => onChange(setShown(layout, tab, catalog, id, !shown))}>{locked ? "Always shown" : shown ? "Shown" : "Hidden"}</button>
                  <span className="sp-clab">{label(id)}</span>
                  <button type="button" className="sp-mv" disabled={i === 0} aria-label={"Move " + label(id) + " up"} data-testid={"customise-up-" + id} onClick={() => onChange(moveCard(layout, tab, catalog, id, -1))}>&#9650;</button>
                  <button type="button" className="sp-mv" disabled={i === order.length - 1} aria-label={"Move " + label(id) + " down"} data-testid={"customise-down-" + id} onClick={() => onChange(moveCard(layout, tab, catalog, id, 1))}>&#9660;</button>
                </div>
              );
            })}
          </div>
          <div className="sp-cgh">Whole app</div>
          <div className="sp-crow">
            <button type="button" className="sp-swt" aria-pressed={!!(layout && layout.large)} data-testid="customise-large" aria-label="Larger text for the whole app" onClick={() => onChange(setLarge(layout, !(layout && layout.large)))}>{layout && layout.large ? "On" : "Off"}</button>
            <span className="sp-clab">Larger text <span className="sp-soft sp-sm">(one setting for the whole app, not just this page)</span></span>
          </div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: "0 22px" }}>
            <button type="button" className="sp-lk" data-testid="customise-reset" onClick={() => onChange(resetLayout())}>Reset to standard</button>
            <button type="button" className="sp-lk" data-testid="customise-done" onClick={() => setOpen(false)}>Done</button>
          </div>
        </div>
      )}
    </div>
  );
}

const Tile = ({ id, title, icon, tone, t, testid, onGo }) => (
  <Card title={title} icon={icon} tone={tone} onOpen={() => onGo(t.go)} testid={testid}>
    <div><div className="sp-mid sp-num">{t.big}</div><div className="sp-soft sp-sm">{t.bigsub}</div></div>
    <div className="sp-rows">{t.lines.map(([l, v]) => <Kv key={l} label={l} value={v} />)}</div>
    {t.chips.map((c) => <Chip key={c.label} tone={c.tone}>{c.label}</Chip>)}
  </Card>
);

/** props: layout, money, nw (netWorthCard), nwFacts, insights, future (element or null), cards (monthCards), trendOn, onToggleTrend, tiles, workedOut, onGo, extras */
export default function SeePane({ layout, money, nw, nwFacts, insights, future, cards, trendOn, onToggleTrend, tiles, workedOut, onGo, goPane, cashExtras, nwExtras, usualMonths, inr }) {
  const saved = layout && layout.see, order = orderedIds(SEE_CARDS, saved), byId = {};
  const go = (to) => (to === "act" || to === "understand" ? goPane(to) : onGo(to));
  const card = {
    cash: money && (
      <Card title={"Your money \u00B7 today"} icon="cash" right={money.months ? <Chip tone="good">{money.months} {money.months === 1 ? "month" : "months"} covered</Chip> : null} testid="card-cash">
        <div><div className="sp-soft">Free to use</div><div className="sp-big sp-num" data-testid="free-to-use">{inr(money.free)}</div></div>
        {money.setAside > 0 && <p className="sp-soft sp-sm" style={{ margin: "-6px 0 0" }} data-testid="cash-set-aside">{inr(money.cash)} in your bank {"\u2212"} {inr(money.setAside)} set aside</p>}
        {money.months ? <p className="sp-hl" data-testid="cover-line">Covers about {money.months} {money.months === 1 ? "month" : "months"} of your essential spending.</p> : null}
        <div className="sp-rows"><Kv label="Cash in your bank today" value={inr(money.cash)} /><Kv label="Set aside for planned spends" value={inr(money.setAside)} />{money.cushion > 0 && <Kv label="Your cushion" value={inr(money.cushion)} />}</div>
        <More label="What do these mean?">
          <p className="sp-note"><b>Free to use</b> is the cash in your bank minus the money you have set aside for planned spends.</p>
          {money.monthly ? <p className="sp-note" data-testid="cover-detail"><b>Essential spending</b> is the things you cannot skip, such as rent: {inr(money.monthly)} a month, from {money.count} commitment{money.count === 1 ? "" : "s"}{money.variableMonthly > 0 ? " and " + inr(money.variableMonthly) + " of everyday Necessary spending" : ""}; yearly and part-yearly ones are spread over their months; Lifestyle is not counted.{money.emergency > 0 ? " Your cash and emergency money are counted against it." : ""}</p> : null}
          <p className="sp-note"><b>Your cushion</b> is the least cash you want to keep in your bank.</p>
          <div style={{ display: "flex", flexWrap: "wrap", gap: "0 18px" }}><button type="button" className="sp-lk" onClick={() => go("understand")}>Why {money.months || "this many"} months? {"\u2192"}</button><button type="button" className="sp-lk" onClick={() => go("cashflow")}>Change your cushion</button></div>
          {cashExtras}
        </More>
      </Card>
    ),
    nw: !nwFacts && money ? (
      <Card title={"Net worth \u00B7 today"} icon="networth" tone="slate" testid="card-nw">
        <p className="sp-soft" style={{ margin: 0 }} data-testid="net-worth-cash-only">Net worth needs both sides {"\u2014"} what you own and what you owe. So far I know your cash: <b style={{ color: INK }}>{inr(money.cash)}</b>.</p>
        <p className="sp-note">Add your investments and loans and this fills in.</p>
        {nwExtras}
      </Card>
    ) : nwFacts && (
      <Card title={"Net worth \u00B7 today"} icon="networth" tone="slate" right={<Chip tone="neutral">Owe {inr(nwFacts.owe)}</Chip>} testid="card-nw">
        <div><div className="sp-soft">Net worth</div><div className="sp-big sp-num" style={{ color: nwFacts.net >= 0 ? INK : "#9C4A34" }} data-testid="net-worth">{inr(nwFacts.net)}</div><div className="sp-soft">Own {inr(nwFacts.own)} {"\u00B7"} Owe {inr(nwFacts.owe)}</div></div>
        {nw.segments.length > 0 && (
          <>
            <div className="sp-stack" role="img" aria-label={"What you own: " + nw.segments.map((s) => s.label + " " + inr(s.value)).join(", ")} style={{ height: 16 }}>{nw.segments.map((s) => <div key={s.label} style={{ width: (s.value / nw.segments.reduce((a, x) => a + x.value, 0)) * 100 + "%", background: s.color }} />)}</div>
            <div className="sp-legend">{nw.segments.map((s) => <span key={s.label}><i style={{ background: s.color }} />{s.label}</span>)}</div>
          </>
        )}
        {nw.sentence && <p className="sp-hl">{nw.sentence}</p>}
        <button type="button" className="sp-lk" onClick={() => onGo("networth")}>See the full breakdown {"\u2192"}</button>
        <More label="What does this mean?">
          <p className="sp-note"><b>Net worth</b> is everything you own minus everything you owe.</p>
          {nwFacts.needNewer > 0 && <p className="sp-note">Totals are as at the date of each account{"\u2019"}s latest statement, not today. {nwFacts.needNewer} {nwFacts.needNewer === 1 ? "account needs" : "accounts need"} a newer statement.</p>}
          {nwFacts.needNewer > 0 && <button type="button" className="sp-lk" onClick={() => onGo("coverage")}>Add the missing statements {"\u2192"}</button>}
          {nwExtras}
        </More>
      </Card>
    ),
    ins: insights && insights.statements.length > 0 && (
      <Card title="Money insights" icon="alert" tone="ochre" right={<Chip tone={insights.rightChip.tone}>{insights.rightChip.label}</Chip>} testid="card-ins">
        <p className="sp-hl" data-testid="insights-headline">{insights.headline}</p>
        <div data-testid="insights-list">
          {insights.statements.map((s) => (
            <div className="sp-ins" key={s.id} data-testid={"insight-" + s.id}>
              <span className={"sp-ic " + s.tone} style={{ width: 34, height: 34 }}><Icon name={s.icon} size={18} /></span>
              <div style={{ minWidth: 0 }}><b style={{ fontSize: 17, display: "block", marginBottom: 2 }}>{s.title}</b><span className="sp-soft" style={{ display: "block" }}>{s.text}</span></div>
              <div className="sp-insr"><Chip tone={s.chip.tone}>{s.chip.label}</Chip><button type="button" className="sp-btn" data-testid={"insight-go-" + s.id} onClick={() => go(s.action.to)}>{s.action.label}</button></div>
            </div>
          ))}
        </div>
        <div style={{ display: "flex", flexWrap: "wrap", gap: "4px 16px", justifyContent: "space-between", alignItems: "center" }}><span className="sp-soft sp-sm">The figures behind each one are in the cards below.</span>{insights.actCount > 0 && <button type="button" className="sp-lk" onClick={() => goPane("act")}>See all {insights.actCount} in Act {"\u2192"}</button>}</div>
      </Card>
    ),
    fut: future && (
      <section className="sp-card" data-testid="card-fut" id="see-cash-trajectory"><header className="sp-ch"><span className="sp-ic green"><Icon name="cash" /></span><h3 className="sp-ct">Your future {"\u00B7"} next 3 months</h3></header>{future}</section>
    ),
  };
  (cards || []).forEach((c, i) => {
    card["m" + (i + 1)] = (
      <Card title={c.title} icon={c.icon} tone={c.tone === "ochre" ? "ochre" : c.icon === "invest" ? "slate" : "green"} testid={"tile-" + c.id}>
        <div><div className="sp-mid sp-num">{c.big}</div><div className="sp-soft sp-sm">{c.sub}</div></div>
        <div className="sp-rows"><Kv label="Your usual month" value={c.usual} testid={"tile-usual-" + c.id} /><Kv label="Difference" value={c.diff} testid={"tile-compare-" + c.id} /></div>
        <Chip tone={c.chip.tone} data-testid={c.id === "income" ? "income-profile" : "tile-chip-" + c.id}>{c.chip.label}</Chip>
        {c.note && <p className="sp-note" data-testid="income-profile-note">{c.note}</p>}
        <button type="button" className="sp-tgl" aria-pressed={trendOn} data-testid={"tile-trend-" + c.id} onClick={onToggleTrend}>{trendOn ? "Hide trend" : "Show trend"}</button>
        {trendOn && (
          <div data-testid={"tile-trend-chart-" + c.id}>
            <TrendChart trend={c.trend} tone={c.tone} aria={c.title + ", month by month, " + c.trend.year + ". The dashed line is your usual month, " + c.usual + (c.range ? ". The shaded band is where most of your months fall." : ".")} />
            <p className="sp-soft sp-sm" style={{ margin: "8px 0 0" }}>{c.sentence}</p>
          </div>
        )}
      </Card>
    );
  });
  const tileMeta = { t1: ["Cash Flow", "cash", "green"], t2: ["Investments", "invest", "slate"], t3: ["Debt", "debt", "ochre"], t4: ["Goals", "goals", "green"], t5: ["Protection", "protect", "slate"], t6: ["Coverage", "see", "ochre"] };
  Object.keys(tileMeta).forEach((k) => { if (tiles[k]) card[k] = <Tile title={tileMeta[k][0]} icon={tileMeta[k][1]} tone={tileMeta[k][2]} t={tiles[k]} testid={"tile-go-" + k} onGo={go} />; });
  card.t3 = tiles.t3 && <Tile title="Debt" icon="debt" tone="ochre" t={tiles.t3} testid="tile-debt" onGo={go} />;
  card.dec = (
    <details className="sp-card" style={{ padding: 0 }} data-testid="card-dec">
      <summary style={{ listStyle: "none", cursor: "pointer", display: "flex", gap: 12, alignItems: "center", padding: "14px 20px", minHeight: 60 }}>
        <span className="sp-ic slate"><Icon name="ask" /></span>
        <span style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: 2 }}><b style={{ fontSize: 15, color: SOFT }}>What the app worked out for you</b><span style={{ fontSize: 16, fontWeight: 600, lineHeight: 1.35 }}>{workedOut.length} figures chosen by the app, not typed by you. Each one says how, and you can change it.</span></span>
        <span style={{ color: GREEN_D, fontWeight: 600, textDecoration: "underline", textUnderlineOffset: 3, fontSize: 14 }}>Show / Hide</span>
      </summary>
      <div style={{ padding: "0 20px 20px", display: "flex", flexDirection: "column" }}>
        {workedOut.map((r) => (
          <div key={r.id} style={{ display: "flex", flexWrap: "wrap", gap: 12, padding: "12px 0", borderTop: "1px solid " + LINE2 }} data-testid={"worked-" + r.id}>
            <div style={{ flex: "1 1 240px", display: "flex", flexDirection: "column", gap: 4 }}><b>{r.title}</b><span className="sp-soft">{r.text}</span></div>
            <button type="button" className="sp-lk" onClick={() => go(r.go)}>{r.action}</button>
          </div>
        ))}
      </div>
    </details>
  );
  card.legend = (
    <section className="sp-card" style={{ gap: 10 }} data-testid="card-legend">
      <div className="sp-soft" style={{ fontWeight: 600 }}>Legend</div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "8px 18px", alignItems: "center" }}>
        <span><Chip tone="good">Green</Chip> <span className="sp-soft sp-sm">fine</span></span>
        <span><Chip tone="attn">Amber</Chip> <span className="sp-soft sp-sm">worth a look</span></span>
        <span><Chip tone="info">Blue</Chip> <span className="sp-soft sp-sm">for your information, not a problem</span></span>
        <span><Chip tone="neutral">Grey</Chip> <span className="sp-soft sp-sm">about as usual</span></span>
      </div>
      <p className="sp-note"><b>Your usual month</b> is the middle value of your last {usualMonths || "few"} complete months, so one odd month does not swing it. On a trend chart, the dashed line is your usual month and the shaded band is where most of your months fall. <b>Why?</b> and <b>What does this mean?</b> open a plain explanation.</p>
    </section>
  );
  const size = Object.fromEntries(SEE_CARDS.map((c) => [c.id, c.size]));
  return (
    <div className="sp-cards" data-testid="see-cards">
      {order.map((id, pos) => {
        const node = card[id]; if (!node || !isShown(SEE_CARDS, saved, id)) return null;
        const widen = trendOn && /^m[1-4]$/.test(id);
        return <div key={id} className={"sp-it sp-" + size[id]} data-card={id} style={{ order: pos, ...(widen ? { flex: "1 1 calc(50% - 8px)", minWidth: 300 } : null) }}>{node}</div>;
      })}
    </div>
  );
}
