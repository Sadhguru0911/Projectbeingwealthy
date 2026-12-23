import { monthYear as debtMonthYear } from "../loans/debtCard.js"; // backlog 750 step 4
import { useRef, useState } from "react";
import { HOUSE, PRIO, ChoiceGrid, OnbStyle, PriorityPicker } from "../onboarding/OnboardingFlow.jsx";
import AskLayer from "../ask/AskLayer.jsx";
import ProfileQuestion from "../profile/ProfileQuestion.jsx";
import StaleAccountCard from "../accounts/StaleAccountCard.jsx";
import MaturityCard from "../accounts/MaturityCard.jsx";
import YearlyCheckCard from "../projection/YearlyCheckCard.jsx";
import { canAnswer, messageFor, fmtDay, askQ } from "../ask/askEngine.js";
import { USUAL_CAP } from "./seeTiles.js";
import SeePane, { Customise, SEE_CSS } from "./SeePane.jsx";
import UnderstandPane from "./UnderstandPane.jsx";
import ActPane, { ACT_CSS } from "./ActPane.jsx";
import { SEE_CARDS, UNDERSTAND_CARDS, ACT_CARDS } from "./homeLayout.js";
import { classify, keyOf, dipHero, railRows, sortingCount, recordsOf, pausedKeys, outcomeOfChoice, actCounts as countAct } from "./actModel.js";
import { periodLine, cashMath, structure as structureOf, whereTheMoneyGoes, topGroups, unsureLines, sureness, forecastWorked, dipWorked, savingsWorked, incomeWorked, monthByMonth } from "./understandModel.js";
import { yourMoney, monthCards, moneyInsights, netWorthCard, workedOut, inr as seeInr } from "./seeModel.js";
import { cashFlowTile, investmentsTile, debtTile, goalsTile, protectionTile, coverageTile } from "./seeGoDeeper.js";
import { DEMO_MONTHS } from "../demo/demoDates.js";

/**
 * Home (migration plan, backlog #41/#45). Pure presentational component - every
 * number here is computed by App.jsx and passed down as a plain prop; zero
 * App.jsx imports, avoiding circular-import risk.
 *
 * VISUAL DESIGN, corrected 30 Sep 2026: this now matches home-prototype-v1.html
 * (the agreed design, reviewed and iterated on together) precisely, not an
 * approximation of it. An earlier version of this file reused the classic app's
 * existing shell classes instead, reasoning that would look more consistent - that
 * reasoning turned out to rest on an unverified assumption (that the classic
 * app's own light theme already used this same warm-paper palette; it doesn't -
 * the classic app's --paper is plain white, #FFFFFF, while the agreed design's is
 * #ECE7DA) and, more importantly, substituting a new decision for a design already
 * agreed on was the wrong call to make unilaterally either way. Colors, card
 * grid, the named history ladder, and the real SVG forecast chart all now come
 * directly from the prototype's own CSS/markup, scoped to a `.home-v2` wrapper so
 * nothing here touches the classic app's shared tokens or any other screen.
 */

const PAPER = "#ECE7DA", CARD = "#F9F7F1", INK = "#21262B", INK_SOFT = "#57616B";
const LINE = "#D3CAB5", LINE_STRONG = "#A9A08A", TEAL = "#2E6659", OCHRE = "#A8703A";

const inr = (n) => new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(Math.round(n || 0));
const inrK = (n) => (Math.abs(n) >= 100000 ? "\u20B9" + (n / 100000).toFixed(1) + "L" : inr(n));
function daysBetween(a, b) { return Math.round((new Date(b) - new Date(a)) / 86400000); }

// Asha's story stepper, same steps and labels as the prototype (STEPS / STEPBTN).
const STORY_NEXT = { 1: 2, 2: 3, 3: 6, 6: 12 };
// The months follow Asha's latest statement (src/demo/demoDates.js), so the button always names the month it really adds.
const LONG_MONTH = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const monthOf = (k) => LONG_MONTH[+DEMO_MONTHS[k].slice(5, 7) - 1];
const STORY_BTN = { 1: "Asha adds " + monthOf(10), 2: "Asha adds " + monthOf(9), 3: "Asha adds " + monthOf(6) + " to " + monthOf(8), 6: "Asha adds the six months before that" };
const STAGES = ["Snapshot", "Emerging patterns", "Reliable patterns", "Stronger forecasts"];
function stageForMonths(m) {
  if (m < 2) return 0;
  if (m < 3) return 1;
  if (m < 6) return 2;
  return 3;
}

/** The calculation drawer (backlog #41's original spec), built as one small,
 *  reusable piece rather than one-off per number: a "Why?" toggle that reveals
 *  the real evidence already computed for that number, never a claim with
 *  nothing behind it. Local, per-instance expand state only - purely a
 *  display concern, not data, so it stays out of App.jsx entirely. Renders
 *  nothing at all when there's no real evidence to show, rather than an
 *  empty, misleading "Why?" link. */
/** One line of the last months as a small picture (rupees, no scale shown; the numbers are in the working). */
function TileSpark({ values }) {
  if (!values || values.length < 2) return null;
  const w = 120, h = 28, pad = 2, min = Math.min(...values), max = Math.max(...values), range = max - min || 1;
  const pts = values.map((v, i) => (i / (values.length - 1)) * (w - pad * 2) + pad + "," + (h - pad - ((v - min) / range) * (h - pad * 2))).join(" ");
  return <svg style={{ marginTop: 8 }} width="100%" height={h} viewBox={"0 0 " + w + " " + h} preserveAspectRatio="none" aria-hidden="true"><polyline points={pts} fill="none" stroke={TEAL} strokeWidth="2" /></svg>;
}
const monthLong = (k) => { const [y, m] = k.split("-").map(Number); return new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString("en-IN", { month: "long", year: "numeric", timeZone: "UTC" }); };

/** What a figure stands on: the accounts it covers and the oldest date among them, from the coverage view. Opens the Coverage screen; amber when an account it relies on is past its limit. */
function CoverageLine({ line, testid, onOpen }) {
  if (!line) return null;
  return (
    <p className="hv2-muted" style={{ margin: "6px 0 0", fontSize: 12 }}>
      <button className="hv2-link" data-testid={testid} data-warn={line.warn ? "yes" : "no"} title="Open Coverage" style={{ fontSize: 12, textAlign: "left", color: line.warn ? "#9C6A1E" : undefined }} onClick={onOpen}>{line.text} &rarr;</button>
    </p>
  );
}

function Evidence({ items }) {
  const [open, setOpen] = useState(false);
  if (!items || items.length === 0) return null;
  return (
    <div style={{ marginTop: 6 }}>
      <button className="hv2-link" style={{ fontSize: 11.5 }} onClick={() => setOpen((o) => !o)}>{open ? "Hide the working" : "Why?"}</button>
      {open && (
        <ul style={{ margin: "6px 0 0", paddingLeft: 16, fontSize: 12, color: INK_SOFT, lineHeight: 1.6 }}>
          {items.map((line, i) => <li key={i}>{line}</li>)}
        </ul>
      )}
    </div>
  );
}

/** "Show the proof" (backlog #61): a click reveals the real, named,
 *  well-established commitments behind the patterns ladder, not just an
 *  abstract stage name and month count. Renders nothing when there's
 *  genuinely nothing established yet, rather than an empty, misleading link -
 *  same discipline as <Evidence>. */
function PatternsProof({ patterns }) {
  const [open, setOpen] = useState(false);
  if (!patterns || patterns.length === 0) return null;
  return (
    <div style={{ marginTop: 8 }}>
      <button className="hv2-link" style={{ fontSize: 11.5 }} onClick={() => setOpen((o) => !o)}>{open ? "Hide what we've learned" : `See the ${patterns.length} pattern${patterns.length === 1 ? "" : "s"} we've confirmed`}</button>
      {open && (
        <ul style={{ margin: "6px 0 0", paddingLeft: 16, fontSize: 12, color: INK_SOFT, lineHeight: 1.7 }}>
          {patterns.map((p, i) => <li key={i}>{p.name} &mdash; {p.occurrenceCount}&times;, last {inr(p.lastAmount)}</li>)}
        </ul>
      )}
    </div>
  );
}

/** An inline, answerable question card (backlog #63) - built to match the
 *  exact pattern already designed for onboarding's own quick-review cards
 *  (SCREENS.quick in the journey prototype: an open question, answered with
 *  a tap on a chip, right there, never a screen change). Cash cushion is a
 *  numeric answer rather than a category, so the chips here are common
 *  preset amounts rather than labeled choices, with a free-text field for
 *  anything else - same spirit, adapted to the kind of answer this
 *  particular question needs. Generalizing this into a single reusable
 *  question-engine (for other profile-building questions beyond this one)
 *  is real, deliberately deferred work, not attempted in this pass. */
function CashBufferQuestion({ onAnswer, choices }) {
  const [custom, setCustom] = useState("");
  const presets = [50000, 100000, 200000, 300000];
  return (
    <div style={{ marginTop: 4 }}>
      {choices && choices.length > 0 && (
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 8 }} data-testid="cushion-months">
          {choices.map((c) => <button key={c.months} className="hv2-chip" data-testid={"cushion-m" + c.months} onClick={() => onAnswer(c.amount)}>{c.months} months of commitments &middot; {inr(c.amount)}</button>)}
        </div>
      )}
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 8 }}>
        {presets.map((p) => (
          <button key={p} className="hv2-chip" onClick={() => onAnswer(p)}>{inr(p)}</button>
        ))}
      </div>
      <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
        <input type="number" placeholder="A different amount" value={custom} onChange={(e) => setCustom(e.target.value)} style={{ flex: 1, padding: "8px 10px", borderRadius: 6, border: "1px solid " + LINE_STRONG, fontFamily: "inherit", fontSize: 13, background: CARD }} />
        <button className="hv2-btn" style={{ marginTop: 0 }} onClick={() => { const v = Number(custom); if (v > 0) onAnswer(v); }}>Set</button>
      </div>
    </div>
  );
}

/** Same real question, same real choice list, as onboarding's own Q1 - just
 *  answered from Home instead (backlog #66), for anyone who hasn't yet,
 *  regardless of whether they ever saw the sequential onboarding flow at
 *  all. Multi-select (several people can be part of a financial life at
 *  once), "me" always included and not toggleable - matching Q1 exactly. */
const REL_CHOICES = [["partner", "Partner or spouse"], ["children", "Child"], ["parents", "Parent"], ["other", "Someone else"]];
/** A person a policy named: confirm them, or say how they are related. The profile keeps the answer. */
function FamilyConfirmCard({ item, onConfirm, onRelation }) {
  const known = item.doubt !== "relation_unknown" && item.doubt !== "second_partner" && item.relation !== "other";
  return (
    <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 4 }} data-testid="family-card">
      {known && <button className="hv2-btn" style={{ marginTop: 0 }} data-testid="family-yes" onClick={() => onConfirm(item.id)}>Yes</button>}
      {REL_CHOICES.filter(([k]) => !known || k !== item.relation).map(([k, l]) => <button key={k} className="hv2-chip" data-testid={"family-" + k} onClick={() => onRelation(item.id, k)}>{known ? "No, " + l.toLowerCase() : l}</button>)}
    </div>
  );
}

/** A name read from a statement: is it the person's? */
function NameConfirmCard({ item, onAnswer }) {
  return (
    <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 4 }} data-testid="name-card">
      <button className="hv2-btn" style={{ marginTop: 0 }} data-testid="name-yes" onClick={() => onAnswer(item.name, true)}>Yes</button>
      <button className="hv2-chip" data-testid="name-no" onClick={() => onAnswer(item.name, false)}>No, someone else</button>
    </div>
  );
}

function HouseholdQuestion({ household, onToggle, onConfirm }) {
  return (
    <div style={{ marginTop: 4 }}>
      <div className="onb-root embed"><OnbStyle />
        <ChoiceGrid options={HOUSE} isSelected={(key) => !!household[key]} disabledKey="me"
          onToggle={(key) => onToggle({ ...household, [key]: !household[key] })} /></div>
      <button className="hv2-btn" style={{ marginTop: 10 }} onClick={onConfirm}>Confirm</button>
    </div>
  );
}

/** Same picker as onboarding's Q2: choose up to 3, then Save. */
function PriorityQuestion({ onAnswer }) {
  const [sel, setSel] = useState([]);
  return <div className="onb-root embed"><OnbStyle /><PriorityPicker value={sel} onChange={setSel} /><div className="row"><button className="btn" disabled={!sel.length} onClick={() => onAnswer(sel)}>Save</button></div></div>;
}

const LockIcon = () => (
  <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
    <rect x="3" y="11" width="18" height="11" rx="2" /><path d="M7 11V7a5 5 0 0 1 10 0v4" />
  </svg>
);

/** The real SVG forecast chart - built from projection.dailyStates (the app's own
 *  real day-by-day balance walk, already computed for Cash Flow's own chart), not
 *  a placeholder. Mirrors the prototype's chart exactly: axis line, date labels,
 *  a shaded band under the line, a dashed cushion line, and a marked lowest point. */
function ForecastChart({ projection, cashBuffer }) {
  const W = 560, H = 160, L = 8, R = W - 8, T = 16, B = H - 28;
  const days = projection.dailyStates;
  const values = days.map((d) => d.balance).concat([cashBuffer || 0]);
  const min = Math.min(...values), max = Math.max(...values);
  const range = max - min || 1;
  const X = (i) => L + (i / (days.length - 1)) * (R - L);
  const Y = (v) => B - ((v - min) / range) * (B - T);
  const linePath = days.map((d, i) => (i === 0 ? "M" : "L") + X(i).toFixed(1) + " " + Y(d.balance).toFixed(1)).join(" ");
  const bandPath = "M" + X(0) + " " + B + " " + days.map((d, i) => "L" + X(i).toFixed(1) + " " + Y(d.balance).toFixed(1)).join(" ") + " L" + X(days.length - 1) + " " + B + " Z";
  const lowIdx = days.reduce((best, d, i) => (d.balance < days[best].balance ? i : best), 0);

  return (
    <svg viewBox={"0 0 " + W + " " + H} width="100%" style={{ display: "block", marginTop: 8 }} role="img" aria-label="Cash forecast for the next three months">
      <line x1={L} y1={B} x2={R} y2={B} stroke={LINE} />
      <text x={L} y={B + 20} fontSize="12.5" fill={INK_SOFT} fontFamily="IBM Plex Mono">Today</text>
      <text x={R} y={B + 20} textAnchor="end" fontSize="12.5" fill={INK_SOFT} fontFamily="IBM Plex Mono">{days[days.length - 1].date}</text>
      <path d={bandPath} fill={TEAL} opacity="0.13" />
      {cashBuffer > 0 && (
        <>
          <line x1={L} y1={Y(cashBuffer)} x2={R} y2={Y(cashBuffer)} stroke={OCHRE} strokeWidth="1.3" strokeDasharray="4 4" />
          <text x={L + 2} y={Y(cashBuffer) - 7} fontSize="12.5" fill={OCHRE}>Your cushion {inrK(cashBuffer)}</text>
        </>
      )}
      <path d={linePath} fill="none" stroke={TEAL} strokeWidth="2.4" strokeLinejoin="round" strokeLinecap="round" />
      <circle cx={X(lowIdx)} cy={Y(days[lowIdx].balance)} r="5" fill={CARD} stroke={TEAL} strokeWidth="2.4" />
    </svg>
  );
}

const PANES = [["see", "See"], ["understand", "Understand"], ["act", "Act"]];
// Each pane names itself and the question it answers (shown in the header, so the title always matches what is below it).
const PANE_HEAD = {
  see: ["Where you stand", "Where does my money stand today?"],
  understand: ["Why it looks this way", "Why does it look like this, and how sure are we?"],
  act: ["What to do next", "What should I do about it?"],
};
// Explore is its own screen next to Home (not a Home pane); "Your data" is a tile on it that opens the data screens in place.
const HUB_HEAD = { explore: ["Go deeper", "Where do I want to look in detail?"] };
let lastDataOpen = false;
let lastPane = "see"; // the pane left behind when a detail screen was opened, so coming back lands there (the app always opens on See)
export const resetHomePane = () => { lastPane = "see"; };

export default function HomeScreen({
  cashToday, netWorth,
  lastTransactionDate, todayStr, hasAnyData, setView, onOpenUploadFor, projection, uncategorizedCount,
  monthsOfHistory, cashBuffer, cover, seeFigures, nextSteps, attentionItems, hasGoalSet, onDismissItem, onSnoozeItem, onStepAct, onStaleAnswer, onMaturityAnswer, onYearlyAnswer, onFreeCashNotNow, balanceAge, coverageSummary, coverageLines, onFamilyConfirm, onFamilyRelation, onNameAnswer, onProfileAnswer, onProfileSkip, onProfileNever,
  helpMeUnderstandItems, cashTodayEvidence, netWorthEvidence, lastBackupAt, autoBackupOn, onBackupNow,
  homeLayout, onSetHomeLayout, spendPartsData, conflictCount, debtKeys, nwAssets, goalsTileInput, investTileInput, protectionInput, coverageRows, plannedSpends,
  establishedPatterns, priority, demoStory, onDemoStory, onDemoStartOver, debtHome, askFacts, onAskAi, deck, onOpenDeck, onOpenLibraryDeck, onSetCashBuffer, household, onSetHousehold, onConfirmHousehold, onSetPriorities, onGo, hub, actHistory, actKnowledge, onActLog, onActUnlog, onReopenItem,
}) {
  // Ask (backlog #75): the panel's own state lives here so a "Why?" link below can open it on a question.
  const [ask, setAsk] = useState({ open: false, thread: [] });
  const openAsk = (id) => onAskAi ? onAskAi(askQ(askFacts, id)) : setAsk((a) => ({ open: true, thread: [...(a.open ? a.thread : []), messageFor(askFacts, id)] }));
  // Panes (backlog #172): See / Understand / Act / Explore. Tabs on every width; swipe on touch. Only the active pane is rendered.
  const [dataOpen, setDataOpen] = useState(() => lastDataOpen); // "Your data" tile on Explore; stays open when coming back from a detail screen
  const [pane, setPaneState] = useState(() => { const m = typeof window !== "undefined" && /#home\/(see|understand|act)/.exec(window.location.hash || ""); return m ? m[1] : lastPane; });
  const [dir, setDir] = useState("");
  const [trendOn, setTrendOn] = useState(false); // See: one "Show trend" for the four monthly cards (backlog 795)
  const touch = useRef(null);
  // card (optional): the card to open and scroll to once the pane is showing, e.g. goPane("understand", "assume") from Act's "See why it dips" (backlog 824: the second argument used to be ignored).
  const goPane = (id, card) => {
    const from = PANES.findIndex((x) => x[0] === pane), to = PANES.findIndex((x) => x[0] === id);
    setDir(to > from ? "from-right" : "from-left"); lastPane = id; setPaneState(id);
    if (card) {
      let tries = 0;
      const open = () => { const el = document.querySelector('[data-testid="' + id + '-cards"] [data-card="' + card + '"] details'); if (el) { el.open = true; el.scrollIntoView({ block: "start" }); } else if (++tries < 12) setTimeout(open, 50); };
      setTimeout(open, 50);
    }
  };
  const step = (d) => { const i = PANES.findIndex((x) => x[0] === pane) + d; if (i >= 0 && i < PANES.length) goPane(PANES[i][0]); };
  const onTabKey = (e) => { if (e.key === "ArrowRight" || e.key === "ArrowLeft") { e.preventDefault(); const i = PANES.findIndex((x) => x[0] === pane) + (e.key === "ArrowRight" ? 1 : -1); if (i >= 0 && i < PANES.length) { goPane(PANES[i][0]); setTimeout(() => { const b = document.getElementById("hv2-tab-" + PANES[i][0]); if (b) b.focus(); }, 0); } } };
  const onTouchStart = (e) => { const t = e.touches && e.touches[0]; touch.current = t ? { x: t.clientX, y: t.clientY } : null; };
  const onTouchEnd = (e) => { const t0 = touch.current, t = e.changedTouches && e.changedTouches[0]; touch.current = null; if (!t0 || !t) return; const dx = t.clientX - t0.x, dy = t.clientY - t0.y; if (Math.abs(dx) > 60 && Math.abs(dx) > 1.5 * Math.abs(dy)) step(dx < 0 ? 1 : -1); };
  const styleBlock = (
    <style>{`
      .home-v2 { background: ${PAPER}; color: ${INK}; font-family: 'IBM Plex Sans', sans-serif; padding: 20px; border-radius: 8px; }
      .home-v2 h2.hv2-h { font-family: 'Fraunces', serif; font-weight: 600; font-size: clamp(24px, 5vw, 30px); margin: 0 0 12px; }
      .home-v2 p.hv2-q { margin: -6px 0 12px; font-size: 14px; color: ${INK_SOFT}; }
      .home-v2 .hv2-kicker { font-family: 'IBM Plex Mono', monospace; font-size: 12px; font-weight: 500; letter-spacing: .06em; text-transform: uppercase; color: ${TEAL}; margin-bottom: 8px; }
      .home-v2 .hv2-fresh { font-size: 12.5px; color: ${INK_SOFT}; border: 1px solid ${LINE_STRONG}; border-radius: 22px; padding: 4px 12px; display: inline-flex; align-items: center; gap: 7px; }
      .home-v2 .hv2-fresh i { width: 7px; height: 7px; border-radius: 50%; background: ${TEAL}; display: inline-block; }
      .home-v2 .hv2-grid { display: grid; grid-template-columns: 1fr; gap: 16px; margin-bottom: 16px; }
      @media (min-width: 860px) { .home-v2 .hv2-grid.two { grid-template-columns: 1fr 1fr; align-items: start; } }
      .home-v2 .hv2-card { background: ${CARD}; border: 1px solid ${LINE}; border-radius: 12px; padding: 22px; }
      .home-v2 .hv2-money { font-family: 'IBM Plex Mono', monospace; font-size: 34px; font-weight: 600; letter-spacing: -0.01em; }
      .home-v2 .hv2-money small { display: block; font-size: 13px; font-weight: 400; color: ${INK_SOFT}; margin-top: 10px; font-family: 'IBM Plex Sans', sans-serif; }
      .home-v2 .hv2-lockrow { display: flex; gap: 10px; align-items: center; font-size: 13.5px; color: ${INK_SOFT}; }
      .home-v2 .hv2-lockrow b { color: ${INK}; font-weight: 600; }
      .home-v2 .hv2-note { font-size: 12.5px; color: ${INK_SOFT}; line-height: 1.5; margin: 10px 0 0; }
      .home-v2 .hv2-muted { font-size: 13.5px; color: ${INK_SOFT}; line-height: 1.5; margin: 0 0 6px; }
      .home-v2 .hv2-link { background: none; border: none; padding: 4px 0; font: inherit; font-size: 13px; color: ${TEAL}; text-decoration: underline; cursor: pointer; }
      .home-v2 .hv2-stat-row { display: flex; gap: 14px; flex-wrap: wrap; margin-top: 10px; }
      .home-v2 .hv2-stat .l { font-size: 11.5px; text-transform: uppercase; letter-spacing: 0.04em; color: ${INK_SOFT}; }
      .home-v2 .hv2-stat .v { font-family: 'IBM Plex Mono', monospace; font-size: 18px; font-weight: 600; margin-top: 2px; }
      .home-v2 .hv2-ladder { display: flex; align-items: center; gap: 5px; margin-bottom: 10px; }
      .home-v2 .hv2-ladder .seg { width: 22px; height: 5px; border-radius: 3px; background: ${LINE}; }
      .home-v2 .hv2-ladder .seg.on { background: ${TEAL}; }
      .home-v2 .hv2-ladder b { font-size: 13.5px; margin-left: 6px; }
      .home-v2 .hv2-btn { font-family: inherit; font-size: 13px; font-weight: 600; padding: 9px 16px; border-radius: 6px; border: 1px solid ${INK}; background: ${INK}; color: ${CARD}; cursor: pointer; margin-top: 10px; }
      .home-v2 .hv2-btn:hover { background: ${TEAL}; border-color: ${TEAL}; }
      .home-v2 .hv2-chip { font-family: inherit; font-size: 12.5px; padding: 6px 12px; border-radius: 16px; border: 1px solid ${LINE_STRONG}; background: ${CARD}; color: ${INK}; cursor: pointer; }
      .home-v2 .hv2-chip:hover { border-color: ${TEAL}; color: ${TEAL}; }
      .home-v2 .hv2-headline { font-family: 'Fraunces', serif; font-weight: 600; font-size: 22px; line-height: 1.25; margin: 16px 0 8px; }
      .home-v2 .hv2-pill { display: inline-block; font-size: 12px; padding: 3px 11px; border-radius: 16px; border: 1px solid ${LINE_STRONG}; color: ${INK_SOFT}; margin-top: 6px; }
      .home-v2 .hv2-pill.ok { color: ${TEAL}; border-color: ${TEAL}; }
      .home-v2 .hv2-pill.warn { color: ${OCHRE}; border-color: ${OCHRE}; }
      .home-v2 .hv2-story { background: #F1EDE1; border: 1px dashed ${LINE_STRONG}; }
      .home-v2 .hv2-crow { display: flex; align-items: center; gap: 14px; flex-wrap: wrap; padding: 8px 0; }
      .home-v2 .hv2-crow > span { min-width: 120px; font-size: 14.5px; color: ${INK_SOFT}; }
      .home-v2 .hv2-chip.sel { background: ${TEAL}; border-color: ${TEAL}; color: ${CARD}; }
      .home-v2 .hv2-tabs { display: flex; gap: 4px; border-bottom: 1px solid ${LINE_STRONG}; margin: 4px 0 16px; }
      .home-v2 .hv2-tab { flex: 1 1 0; min-width: 0; font: inherit; font-size: 14px; font-weight: 600; padding: 11px 6px; background: none; border: none; border-bottom: 3px solid transparent; color: ${INK_SOFT}; cursor: pointer; display: inline-flex; align-items: center; justify-content: center; gap: 6px; }
      @media (max-width: 420px) { .home-v2 .hv2-tab { font-size: 13px; gap: 4px; padding: 11px 2px; } .home-v2 .hv2-tile { padding: 12px; } }
      @media (min-width: 720px) { .home-v2 .hv2-tab { flex: 0 0 auto; padding: 11px 22px; } }
      .home-v2 .hv2-tab.on { color: ${INK}; border-bottom-color: ${TEAL}; }
      .home-v2 .hv2-tab:focus-visible { outline: 2px solid ${TEAL}; outline-offset: -2px; }
      .home-v2 .hv2-badge { background: #9C4A34; color: #fff; border-radius: 10px; font-size: 11px; padding: 1px 7px; font-weight: 600; }
      .home-v2 .hv2-dot { width: 8px; height: 8px; border-radius: 50%; background: ${OCHRE}; display: inline-block; }
      .home-v2 .hv2-pane { animation-duration: 180ms; animation-fill-mode: both; touch-action: pan-y; }
      .home-v2 .hv2-pane.from-right { animation-name: hv2-in-right; }
      .home-v2 .hv2-pane.from-left { animation-name: hv2-in-left; }
      @keyframes hv2-in-right { from { opacity: 0; transform: translateX(24px); } to { opacity: 1; transform: none; } }
      @keyframes hv2-in-left { from { opacity: 0; transform: translateX(-24px); } to { opacity: 1; transform: none; } }
      @media (prefers-reduced-motion: reduce) { .home-v2 .hv2-pane { animation: none; } }
      .home-v2 .hv2-signal { display: block; width: 100%; text-align: left; font: inherit; font-size: 14px; color: ${INK}; background: ${CARD}; border: 1px solid ${OCHRE}; border-radius: 10px; padding: 12px 16px; margin-bottom: 16px; cursor: pointer; }
      .home-v2 .hv2-tiles { display: grid; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap: 12px; }
      .home-v2 .hv2-tile { text-align: left; font: inherit; background: ${CARD}; border: 1px solid ${LINE}; border-radius: 12px; padding: 16px; cursor: pointer; display: flex; flex-direction: column; gap: 4px; color: ${INK}; height: 104px; overflow: hidden; }
      .home-v2 .hv2-tile:hover { border-color: ${TEAL}; }
      .home-v2 .hv2-tile b { font-family: 'Fraunces', serif; font-size: 16px; font-weight: 600; }
      .home-v2 .hv2-tile span { font-size: 13px; color: ${INK_SOFT}; }
      .home-v2 .hv2-footer { display: flex; justify-content: space-between; flex-wrap: wrap; gap: 8px; font-size: 12px; color: ${INK_SOFT}; border-top: 1px solid ${LINE}; padding-top: 14px; margin-top: 4px; }
    ` + SEE_CSS + ACT_CSS}</style>
  );

  if (!hasAnyData) {
    return (
      <div className="home-v2">
        {styleBlock}
        <h2 className="hv2-h">Home</h2>
        <div className="hv2-card">Nothing here yet - import a statement to see your first financial picture, or explore with sample data from the front page.</div>
      </div>
    );
  }

  const freshnessDays = lastTransactionDate ? daysBetween(lastTransactionDate, todayStr) : null;
  const isStaleOverall = freshnessDays !== null && freshnessDays > 35;
  // one account's old balance matters even when another account is current (backlog #195)
  const oldBalance = balanceAge && balanceAge.days > 30 ? balanceAge : null;
  const isStale = isStaleOverall || !!oldBalance;
  const stage = stageForMonths(monthsOfHistory || 0);
  const cashOnly = cashToday !== null && netWorth.totalLiabilities === 0 && Math.round(netWorth.totalAssets) === Math.round(cashToday);
  // Act (backlog 801): every finding sorted into the cards of the Act page, and the one count the tab badge shows (each unread item once).
  const actPaused = pausedKeys(actHistory, todayStr);
  const act = classify({ attention: (attentionItems || []).filter((x) => !actPaused.has(keyOf(x))), steps: nextSteps || [] });
  const actUnreadItems = [act.hero && act.hero.item, ...act.alerts, ...act.questions, ...act.steps, ...act.rail.threat, ...act.rail.build, ...act.rail.protect].filter(Boolean);
  const actRecs = recordsOf({ knowledge: actKnowledge, history: actHistory, unreadKeys: actUnreadItems.flatMap((x) => [keyOf(x), ...(x.ids || [])]), now: new Date().toISOString() });
  const actCountsNow = countAct({ ...act, sorting: sortingCount({ deck, uncategorizedCount }), records: actRecs });
  const actCount = actCountsNow.unread;
  const reviewN = deck && deck.count > 0 ? deck.count : (uncategorizedCount || 0);
  const tiles = [
    ["cashflow", "Cash Flow", "Money in, money out, and what's coming"],
    ["networth", "Net Worth", cashOnly ? "Add what you own and what you owe" : inr(netWorth.netWorth)],
    ["investments", "Investments", "Where your money is growing"],
    ["debt", "Debt", debtHome && debtHome.exploreLine ? debtHome.exploreLine : "What you owe"],
    ["protection", "Protection", "Your insurance policies"],
    ["goals", "Goals", hasGoalSet ? "What you're saving toward" : "Set a target"],
  ];
  const dataTiles = [
    ["upload", "Upload", "Add a bank or card statement"],
    ["review", "Review", reviewN > 0 ? reviewN + " to finish" : "Everything is sorted"],
    ["rules", "Rules", "How transactions get sorted"],
    ["accounts", "Accounts", "Your banks and cards"],
    ["recurring", "Recurring", "Bills and income that repeat"],
    ["coverage", "Coverage", !coverageSummary || coverageSummary.total === 0 ? "What the app sees, and the gaps" : coverageSummary.gaps + coverageSummary.unknown > 0 ? (coverageSummary.gaps + coverageSummary.unknown) + " to look at" : "All up to date"],
  ];
  if (hub) {
    return (
      <div className="home-v2">
        {styleBlock}
        <div className="hv2-kicker">Explore</div>
        <h2 className="hv2-h" data-testid="pane-title">{HUB_HEAD.explore[0]}</h2>
        <p className="hv2-q" data-testid="pane-question">{HUB_HEAD.explore[1]}</p>
        <div className="hv2-tiles" data-testid="explore-tiles">
          {tiles.map(([id, label, sub]) => (
            <button key={id} className="hv2-tile" data-testid={"explore-" + id} onClick={() => (onGo || setView)(id)}>
              <b>{label}</b><span>{sub}</span>
            </button>
          ))}
          <button className={"hv2-tile" + (dataOpen ? " on" : "")} data-testid="explore-yourdata" aria-expanded={dataOpen} onClick={() => setDataOpen((o) => { lastDataOpen = !o; return !o; })}>
            <b>Your data</b><span>{reviewN > 0 ? "Upload, review, rules \u00B7 " + reviewN + " to finish" : "Upload, review, rules, accounts"}</span>
          </button>
        </div>
        {dataOpen && (
          <>
            <div className="hv2-kicker" style={{ marginTop: 18 }}>Your data</div>
            <div className="hv2-tiles" data-testid="yourdata-tiles">
              {dataTiles.map(([id, label, sub]) => (
                <button key={id} className="hv2-tile" data-testid={"explore-" + id} onClick={() => (onGo || setView)(id)}>
                  <b>{label}</b><span>{sub}</span>
                </button>
              ))}
            </div>
          </>
        )}
      </div>
    );
  }
  return (
    <div className="home-v2">
      {styleBlock}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", flexWrap: "wrap", gap: 8 }}>
        <div>
          <div className="hv2-kicker">Home</div>
          <h2 className="hv2-h" data-testid="pane-title">{PANE_HEAD[pane][0]}</h2>
          <p className="hv2-q" data-testid="pane-question">{PANE_HEAD[pane][1]}</p>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 8, alignItems: "flex-end" }}>
          <button type="button" className="hv2-fresh" data-testid="fresh-chip" data-warn={isStale ? "yes" : "no"} style={{ cursor: "pointer", background: isStale ? "#F4E4C8" : undefined, color: isStale ? "#7A4E17" : undefined, borderColor: isStale ? "#A8703A" : undefined, font: "inherit", fontSize: 12.5 }} onClick={() => setView("coverage")}>
            <i style={isStale ? { background: "#A8703A" } : undefined} />{isStaleOverall ? `Data last updated ${freshnessDays} days ago` : oldBalance ? "Some of your figures are out of date" : "Up to date through " + todayStr} {"\u00B7"} See data coverage {"\u2192"}
          </button>
          {pane === "see" && hasAnyData && onSetHomeLayout && <Customise tab="see" catalog={SEE_CARDS} layout={homeLayout} onChange={onSetHomeLayout} />}
          {pane === "understand" && hasAnyData && onSetHomeLayout && <Customise tab="understand" catalog={UNDERSTAND_CARDS} layout={homeLayout} onChange={onSetHomeLayout} />}
          {pane === "act" && hasAnyData && onSetHomeLayout && <Customise tab="act" catalog={ACT_CARDS} layout={homeLayout} onChange={onSetHomeLayout} />}
        </div>
      </div>

      <div role="tablist" aria-label="Home sections" className="hv2-tabs" onKeyDown={onTabKey}>
        {PANES.map(([id, label]) => (
          <button key={id} role="tab" id={"hv2-tab-" + id} aria-selected={pane === id} aria-controls="hv2-panel" tabIndex={pane === id ? 0 : -1} className={"hv2-tab" + (pane === id ? " on" : "")} data-testid={"pane-tab-" + id} onClick={() => goPane(id)}>
            {label}
            {id === "act" && actCount > 0 && <span className="hv2-badge" data-testid="act-badge">{actCount}</span>}
            {id === "see" && isStale && <span className="hv2-dot" title="Data is out of date" data-testid="stale-dot" />}
          </button>
        ))}
      </div>

      <div role="tabpanel" id="hv2-panel" aria-labelledby={"hv2-tab-" + pane} className={"hv2-pane " + dir} key={pane} data-testid={"pane-" + pane} onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}>
      {pane === "see" && (
        <>
      {demoStory && (
        <div className="hv2-card hv2-story" style={{ marginBottom: 16 }}>
          <div className="hv2-kicker">Asha&rsquo;s story</div>
          <p className="hv2-muted">Add to her history, add her accounts &mdash; and watch Home adapt.</p>
          <div className="hv2-crow"><span>Her history</span>
            {demoStory.h < 12
              ? <button className="hv2-btn" style={{ marginTop: 0 }} onClick={() => onDemoStory({ h: STORY_NEXT[demoStory.h] || 12 })}>{STORY_BTN[demoStory.h] || "Asha adds more months"} &rarr;</button>
              : <span style={{ minWidth: 0 }}>A full year</span>}
            {demoStory.h < 6 && <button className="hv2-link" onClick={() => onDemoStory({ h: 6 })}>Jump to six months</button>}
          </div>
          <div className="hv2-crow"><span>Her accounts</span>
            {[["card", "Adds her credit card"], ["loan", "Adds her loan"], ["inv", "Adds her investments"], ["goalSet", "Sets a goal target"]].map(([k, label]) => (
              <button key={k} className={"hv2-chip" + (demoStory[k] ? " sel" : "")} onClick={() => onDemoStory({ [k]: !demoStory[k] })}>{label}</button>
            ))}
          </div>
          <div className="hv2-crow"><span></span><button className="hv2-link" onClick={onDemoStartOver}>&#8634; Start Asha over</button></div>
        </div>
      )}

          {(() => {
            const months = seeFigures || [], cards = monthCards(months), usedMonths = Math.min(months.length, USUAL_CAP);
            const money = cashToday === null ? null : yourMoney({ cashToday, reserved: projection && projection.dailyStates && projection.dailyStates[0] ? projection.dailyStates[0].reserved : 0, cashBuffer, cover });
            const needNewer = coverageSummary ? (coverageSummary.gaps || 0) + (coverageSummary.unknown || 0) : 0;
            const insights = moneyInsights({ projection, cashBuffer, monthsOfHistory, money, cards, coverageSummary, freshnessDays, plannedSpends, actCount });
            const nw = netWorthCard({ netWorth, assets: nwAssets });
            const low = projection ? projection.projectedMinimumCash : null;
            const future = monthsOfHistory < 3 || projection === null ? (
              <div className="hv2-lockrow"><LockIcon /><span><b>Where your cash is headed</b> - unlocks with 3 months of history</span></div>
            ) : (
              <>
                <p className="sp-hl" style={{ margin: 0 }} data-testid="future-headline">{low < projection.actualCashState ? "If nothing changes, your bank cash falls from " + seeInr(projection.actualCashState) + " today to " + seeInr(low) + " around " + projection.projectedMinimumCashDate + "." : "If nothing changes, your bank cash does not fall below today\u2019s " + seeInr(projection.actualCashState) + " in the next 3 months."}</p>
                <ForecastChart projection={projection} cashBuffer={cashBuffer} />
                <div className="hv2-stat-row">
                  <div className="hv2-stat"><div className="l">Lowest point</div><div className="v" style={{ color: low < 0 ? "#9C4A34" : INK }}>{inr(low)}</div></div>
                  <div className="hv2-stat"><div className="l">Around</div><div className="v">{projection.projectedMinimumCashDate}</div></div>
                  <div className="hv2-stat"><div className="l">Drawdown</div><div className="v">{inr(projection.cashDrawdown)}</div></div>
                </div>
                <details className="sp-more"><summary>What do these words mean?</summary><div className="sp-mb">
                  <p className="sp-note">The green line is your expected cash each day. The dashed line is your cushion.</p>
                  <p className="sp-note"><b>Lowest point</b> is the lowest your bank cash is forecast to reach. <b>Around</b> is about when that happens. <b>Drawdown</b> is how far it falls from today{"\u2019"}s {inr(projection.actualCashState)}.</p>
                  <p className="sp-note">Worked out from {monthsOfHistory} months of your history and your bills that repeat.</p>
                  <button type="button" className="sp-lk" onClick={() => (onGo || setView)("cashflow")}>Open Cash Flow {"\u2192"}</button>
                </div></details>
              </>
            );
            const tiles = {
              t1: cashFlowTile(projection, todayStr),
              t2: investmentsTile({ ...(investTileInput || { positions: [], otherValue: 0 }), oldWarn: !!(coverageLines && coverageLines.networth && coverageLines.networth.warn), today: todayStr }),
              t3: (debtHome && debtHome.count > 0) || netWorth.creditCardOwed > 0 ? debtTile({ cards: netWorth.creditCardOwed, loans: netWorth.totalDebt, toAdd: debtHome ? debtHome.notKnown.length : 0 }) : null,
              t4: goalsTile(goalsTileInput || { count: 0 }),
              t5: protectionTile({ policies: protectionInput, today: todayStr }),
              t6: coverageTile({ summary: coverageSummary, rows: coverageRows }),
            };
            const first = months.length ? months[Math.max(0, months.length - USUAL_CAP)].month : null, last = months.length ? months[months.length - 1].month : null;
            const worked = workedOut({ cashBuffer, months: { count: usedMonths, first, last }, cover: cover ? { monthly: cover.monthly, count: cover.count, variableMonthly: cover.variableMonthly } : null });
            const cashExtras = (<>
              <CoverageLine line={coverageLines && coverageLines.cash} testid="coverage-line-cash" onOpen={() => setView("coverage")} />
              <Evidence items={cashTodayEvidence} />
            </>);
            const nwExtras = (<>
              {!cashOnly && <CoverageLine line={coverageLines && coverageLines.networth} testid="coverage-line-networth" onOpen={() => setView("coverage")} />}
              <Evidence items={netWorthEvidence} />
            </>);
            return (
              <SeePane layout={homeLayout} money={money} nw={nw} nwFacts={cashOnly ? null : { net: netWorth.netWorth, own: netWorth.totalAssets, owe: netWorth.totalLiabilities, needNewer }} insights={insights}
                future={future} cards={cards} trendOn={trendOn} onToggleTrend={() => setTrendOn((v) => !v)} tiles={tiles} workedOut={worked} onGo={onGo || setView} goPane={goPane}
                cashExtras={cashExtras} nwExtras={nwExtras} usualMonths={usedMonths} inr={seeInr} />
            );
          })()}
        </>
      )}

      {pane === "understand" && (() => {
        const months = seeFigures || [], usedMonths = Math.min(months.length, USUAL_CAP), parts = spendPartsData && months.length ? spendPartsData : null;
        const reserved = projection && projection.dailyStates && projection.dailyStates[0] ? projection.dailyStates[0].reserved : 0;
        const go = (to) => (to === "deck" ? (onOpenDeck || (() => setView("review")))() : to === "conflicts" ? (onStepAct ? onStepAct({ act: "conflicts" }) : setView("review")) : (onGo || setView)(to));
        return (
          <UnderstandPane layout={homeLayout} usualMonths={usedMonths} inr={seeInr} onGo={go}
            period={periodLine(months, todayStr)} cash={cashMath({ cashToday, cover, setAside: reserved })}
            structure={parts ? structureOf(parts) : null} where={parts ? whereTheMoneyGoes(parts, months) : null} merch={parts ? topGroups(parts) : null}
            unsure={unsureLines({ notKnown: debtHome ? debtHome.notKnown : [], incomplete: uncategorizedCount || 0, conflicts: conflictCount || 0, combines: deck ? deck.combines || 0 : 0 })}
            sure={sureness(coverageRows)} forecast={forecastWorked({ projection, today: todayStr, patterns: establishedPatterns, monthsOfHistory, cashBuffer, debtKeys })} dip={monthsOfHistory >= 3 ? dipWorked({ projection, cashBuffer, plannedSpends, debtKeys }) : null}
            savings={parts ? savingsWorked(months, parts) : null} income={months.length ? incomeWorked(months) : null} mbm={months.length ? monthByMonth(months) : null} />
        );
      })()}

      {pane === "act" && (() => {
        const now = new Date().toISOString();
        const log = (item, choice) => onActLog && choice !== "statement" && onActLog({ key: keyOf(item), title: item.title, outcome: outcomeOfChoice(choice), at: now });
        const isStep = (item) => (nextSteps || []).includes(item);
        const pause = (item) => {
          if (isStep(item) && item.id && onSnoozeItem) { onSnoozeItem(item.ids || item.id); return; }
          const until = new Date(new Date(now).getTime() + 30 * 86400000).toISOString();
          onActLog && onActLog({ key: keyOf(item), title: item.title, outcome: "dismissed", at: now, until, local: true });
        };
        const renderWhy = (item) => (askFacts && item.why && canAnswer(askFacts, item.why) ? <button className="hv2-link" style={{ fontSize: 11.5 }} onClick={() => openAsk(item.why)}>Why?</button> : null);
        const renderItem = (item) => {
          if (!isStep(item)) return (
            <div data-lane={item.lane || undefined} data-stance={item.stance || undefined}>
              <b style={{ fontFamily: "'Fraunces', serif", fontSize: 15, fontWeight: 600, display: "block", marginBottom: 3 }}>{item.title}</b>
              <p className="hv2-muted" style={{ margin: 0 }}>{item.body}</p>
              {askFacts && item.why && canAnswer(askFacts, item.why)
                ? <button className="hv2-link" style={{ fontSize: 11.5 }} onClick={() => openAsk(item.why)}>Why?</button>
                : <Evidence items={item.evidence} />}
            </div>
          );
          const step = item;
          return (
            <div data-lane={step.lane || undefined} data-stance={step.stance || undefined}>
              <div style={{ display: "flex", justifyContent: "space-between", gap: 10 }}>
                <b style={{ fontFamily: "'Fraunces', serif", fontSize: 15, fontWeight: 600, display: "block", marginBottom: 3 }}>{step.title}</b>
                {step.id && onSnoozeItem && (
                  <button className="hv2-link" style={{ flexShrink: 0, fontSize: 12 }} onClick={() => onSnoozeItem(step.ids || step.id)} title="Ask me again in a month">Snooze</button>
                )}
              </div>
              {step.items ? (
                <div data-testid="richer-card">
                  {step.items.map((it, k) => (
                    <div key={k} style={{ padding: "8px 0", borderTop: "1px solid " + LINE }}>
                      <b style={{ fontSize: 13.5, display: "block" }}>{it.label}</b>
                      <span className="hv2-muted" style={{ fontSize: 13 }}>{it.text}</span>
                    </div>
                  ))}
                </div>
              ) : <p className="hv2-muted">{step.body}</p>}
              <Evidence items={step.evidence} />
              {step.inlineType === "cashBuffer" ? (
                <CashBufferQuestion onAnswer={(...a) => { log(step, "answered"); return onSetCashBuffer(...a); }} choices={cover && cover.choices} />
              ) : step.inlineType === "household" ? (
                <HouseholdQuestion household={household} onToggle={onSetHousehold} onConfirm={(...a) => { log(step, "answered"); return onConfirmHousehold(...a); }} />
              ) : step.inlineType === "priority" ? (
                <PriorityQuestion onAnswer={(...a) => { log(step, "answered"); return onSetPriorities(...a); }} />
              ) : step.inlineType === "staleAccount" && step.staleAcct ? (
                <StaleAccountCard key={step.staleAcct.id} item={step.staleAcct} onAnswer={(choice, closedOn) => { log(step, choice); onStaleAnswer && onStaleAnswer(step.staleAcct, choice, closedOn); }} />
              ) : step.inlineType === "fdMaturity" && step.fdMaturity ? (
                <MaturityCard key={step.fdMaturity.id} item={step.fdMaturity} onAnswer={(choice) => { log(step, choice); onMaturityAnswer && onMaturityAnswer(step.fdMaturity, choice); }} />
              ) : step.inlineType === "freeCash" && step.freeCash ? (
                <button className="hv2-btn" data-testid="freecash-notnow" onClick={() => { log(step, "later"); onFreeCashNotNow && onFreeCashNotNow(); }}>Not now</button>
              ) : step.inlineType === "yearlyCheck" && step.yearlyQ ? (
                <YearlyCheckCard key={step.yearlyQ.key} item={step.yearlyQ} onAnswer={(choice, opts) => { log(step, choice); onYearlyAnswer && onYearlyAnswer(step.yearlyQ, choice, opts); }} />
              ) : step.inlineType === "nameConfirm" && step.nameQ ? (
                <NameConfirmCard key={step.nameQ.name} item={step.nameQ} onAnswer={(...a) => { log(step, "answered"); return onNameAnswer(...a); }} />
              ) : step.inlineType === "familyConfirm" && step.familyQ ? (
                <FamilyConfirmCard key={step.familyQ.id} item={step.familyQ} onConfirm={(...a) => { log(step, "answered"); return onFamilyConfirm(...a); }} onRelation={onFamilyRelation} />
              ) : step.inlineType === "profileQ" && step.profileQ ? (
                <ProfileQuestion item={step.profileQ} onAnswer={(raw) => { log(step, raw && raw.choice === "later" ? "later" : "answered"); onProfileAnswer && onProfileAnswer(step.profileQ, raw); }} onSkip={() => { log(step, "skip"); onProfileSkip && onProfileSkip(step.profileQ); }} onNever={() => { log(step, "never"); onProfileNever && onProfileNever(step.profileQ); }} />
              ) : step.cta ? (
                <button className="hv2-btn" onClick={() => (onStepAct ? onStepAct(step) : setView(step.act || "upload"))}>{step.cta}</button>
              ) : null}
            </div>
          );
        };
        const needNewer = coverageSummary ? (coverageSummary.gaps || 0) + (coverageSummary.unknown || 0) : 0;
        const oldest = (coverageRows || []).filter((r) => r.status === "gap" || r.status === "unknown").reduce((m, r) => Math.max(m, r.ageDays || 0), 0);
        const rail = railRows({ rail: act.rail, coverage: coverageSummary && coverageSummary.total > 0 ? { need: needNewer, total: coverageSummary.total, oldest: oldest || null } : null, policies: protectionInput, today: todayStr });
        const dip = act.hero && act.hero.kind === "dip" ? dipHero({ projection, cashBuffer, plannedSpends, inr: seeInr, dayText: fmtDay }) : null;
        const go = (to) => (to === "deck" ? (onOpenDeck || (() => setView("review")))() : (onGo || setView)(to));
        const sortingNode = (
          <div data-testid="act-sorting">
          {deck && deck.count > 0 ? (
        <p className="hv2-note"><button className="hv2-link" onClick={onOpenDeck}>Finish sorting {deck.count} merchant{deck.count === 1 ? "" : "s"} &mdash; about {Math.max(1, Math.ceil(deck.count / 6))} min &rarr;</button></p>
      ) : uncategorizedCount > 0 ? (
        <p className="hv2-note"><button className="hv2-link" onClick={() => setView("review")}>Review the {uncategorizedCount} still incomplete &rarr;</button></p>
      ) : (
        <p className="hv2-muted" style={{ marginTop: 8 }}>Everything is complete - categorized, and linked where relevant.</p>
      )}
      {deck && deck.shorts > 0 && (
        <p className="hv2-note" data-testid="home-short"><button className="hv2-link" onClick={onOpenDeck}>{deck.shorts} short merchant name{deck.shorts === 1 ? "" : "s"} to confirm &mdash; check &rarr;</button></p>
      )}
      {deck && deck.libraryChanges > 0 && (
        <p className="hv2-note" data-testid="home-libchange"><button className="hv2-link" onClick={onOpenDeck}>{deck.libraryChanges} library correction{deck.libraryChanges === 1 ? "" : "s"} to your merchant rules &mdash; check &rarr;</button></p>
      )}
      {deck && deck.printedNames > 0 && (
        <p className="hv2-note" data-testid="home-printedname"><button className="hv2-link" onClick={onOpenDeck}>{deck.printedNames} merchant name{deck.printedNames === 1 ? "" : "s"} the bank printed to confirm &mdash; check &rarr;</button></p>
      )}
      {deck && deck.fundNames > 0 && (
        <p className="hv2-note" data-testid="home-fundname"><button className="hv2-link" onClick={onOpenDeck}>{deck.fundNames} fund name{deck.fundNames === 1 ? "" : "s"} that may be the same fund &mdash; check &rarr;</button></p>
      )}
      {deck && deck.charges > 0 && (
        <p className="hv2-note" data-testid="home-charges"><button className="hv2-link" onClick={onOpenDeck}>{deck.charges} fall{deck.charges === 1 ? "" : "s"} in units that may be charges &mdash; check &rarr;</button></p>
      )}
      {deck && deck.lumpSums > 0 && (
        <p className="hv2-note" data-testid="home-loanlump"><button className="hv2-link" onClick={onOpenDeck}>{deck.lumpSums} loan{deck.lumpSums === 1 ? "" : "s"} with a payment that is not an EMI &mdash; is it a part-payment? &rarr;</button></p>
      )}
      {deck && deck.newerSummary > 0 && (
        <p className="hv2-note" data-testid="home-newersummary"><button className="hv2-link" onClick={() => (onOpenUploadFor ? onOpenUploadFor({ kind: "summary", loanId: deck.newerSummaryLoanId || undefined }) : (onGo || setView)("debt"))}>{deck.newerSummary} loan{deck.newerSummary === 1 ? "" : "s"} where something disagrees with the loan summary &mdash; a newer summary is needed &rarr;</button></p>
      )}
      {deck && deck.libraryReviews > 0 && (
        <p className="hv2-note" data-testid="home-libreview"><button className="hv2-link" onClick={onOpenLibraryDeck || onOpenDeck}>{deck.libraryReviews} merchant{deck.libraryReviews === 1 ? "" : "s"} filed from our library to confirm &mdash; check &rarr;</button></p>
      )}
      {deck && deck.combines > 0 && (
        <p className="hv2-note" data-testid="home-combine"><button className="hv2-link" onClick={onOpenDeck}>{deck.combines} merchant{deck.combines === 1 ? "" : "s"} may be the same &mdash; check &rarr;</button></p>
      )}
          </div>
        );
        return (
          <ActPane layout={homeLayout} hero={act.hero ? { ...act.hero, dip } : null}
            chart={dip && projection ? <ForecastChart projection={projection} cashBuffer={cashBuffer} /> : null}
            rail={rail} sections={{ alerts: act.alerts, questions: act.questions, steps: act.steps }} records={actRecs} counts={actCountsNow}
            sortingNode={sortingNode} sortingMinutes={deck && deck.count > 0 ? Math.max(1, Math.ceil(deck.count / 6)) : null}
            renderItem={renderItem} renderWhy={renderWhy} onPause={pause} onGo={go} goPane={goPane} coverageTotal={coverageSummary ? coverageSummary.total : null} freshnessDays={freshnessDays}
            onPutBack={(r) => (r.source === "knowledge" ? onReopenItem && onReopenItem(r.key) : onActUnlog && onActUnlog(r.key))} />
        );
      })()}
      </div>

      {askFacts && <AskLayer facts={askFacts} ask={ask} setAsk={setAsk} onAskAi={onAskAi} />}

      <div className="hv2-footer">
        <span>Everything here stays on this device.</span>
        {demoStory ? null : lastBackupAt ? (
          <span>Backed up {daysBetween(lastBackupAt, todayStr) === 0 ? "today" : daysBetween(lastBackupAt, todayStr) + " day" + (daysBetween(lastBackupAt, todayStr) === 1 ? "" : "s") + " ago"}{autoBackupOn ? " (auto)" : ""} &middot; <button className="hv2-link" style={{ fontSize: 12 }} onClick={onBackupNow}>Back up now</button></span>
        ) : (
          <span>Never backed up &middot; <button className="hv2-link" style={{ fontSize: 12 }} onClick={onBackupNow}>Back up now</button></span>
        )}
      </div>
    </div>
  );
}
