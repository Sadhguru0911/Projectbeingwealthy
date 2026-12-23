/** The Act page, built to the agreed sketch (backlog 801, "Home redesign sketch", approved 17 Dec). Layout only: the findings arrive sorted (actModel.js) and each item is drawn by the render functions Home passes in,
 *  so the questions keep the same cards and buttons they have always had. Cards can be shown, hidden and moved (homeLayout.js); "Do this next" is the warning card and is always shown. */
import React, { useState } from "react";
import { ACT_CARDS, orderedIds, isShown } from "./homeLayout.js";
import { Card, Chip, Icon, SOFT, GREEN, GREEN_D, LINE, LINE2 } from "./SeePane.jsx";

export const ACT_CSS = `
.home-v2 .sp-twothird { flex: 2 1 calc(66.666% - 8px); min-width: 320px; }
.home-v2 .sp-tabs { display: flex; flex-wrap: wrap; gap: 8px; }
.home-v2 .sp-prog { height: 8px; border-radius: 99px; background: #EAE4D2; overflow: hidden; } .home-v2 .sp-prog > i { display: block; height: 100%; background: ${GREEN}; }
.home-v2 .sp-act-row { display: flex; gap: 12px; padding: 12px 0; border-top: 1px solid ${LINE2}; } .home-v2 .sp-act-row:first-child { border-top: 0; }
.home-v2 .sp-act-row > .sp-ic { width: 34px; height: 34px; }
.home-v2 .sp-sec { font-weight: 600; color: ${SOFT}; margin-top: 6px; }
`;

const SECTION_ICON = { alerts: "alert", questions: "ask", steps: "see" };
const day = (iso) => (iso || "").slice(0, 10);

/** props: layout, hero ({ kind, item, dip: { headline, text } | null }), chart (element), rail (railRows), sections ({ alerts, questions, steps }), records ({ read, dismissed }), counts, sortingNode, sortingMinutes,
 *  renderItem(item, section), renderWhy(item), onPause(item), onPutBack(record), onGo, goPane, staleCount, coverageTotal */
export default function ActPane({ layout, hero, chart, rail, sections, records, counts, sortingNode, sortingMinutes, renderItem, renderWhy, onPause, onPutBack, onGo, goPane, coverageTotal, usualMonths, freshnessDays }) {
  const saved = layout && layout.act, order = orderedIds(ACT_CARDS, saved);
  const [tab, setTab] = useState("unread");
  const showTab = tab;
  const card = {};
  card.guide = (
    <details className="sp-card" style={{ padding: 0 }} data-testid="card-guide">
      <summary style={{ listStyle: "none", cursor: "pointer", display: "flex", gap: 12, alignItems: "center", padding: "10px 20px", minHeight: 52 }}><span className="sp-ic slate"><Icon name="ask" /></span><span style={{ flex: 1, fontSize: 15, color: SOFT, fontWeight: 600 }}>How to read this page</span><span style={{ color: GREEN_D, fontWeight: 600, textDecoration: "underline", textUnderlineOffset: 3, fontSize: 14 }}>Show / Hide</span></summary>
      <div style={{ padding: "0 20px 18px", display: "flex", flexDirection: "column", gap: 10 }}>
        <p style={{ margin: 0 }}>This page lists what needs you. Each item says what we noticed, why it matters and what to tap.</p>
        <div style={{ display: "flex", flexWrap: "wrap", gap: "8px 18px", alignItems: "center" }}>
          <span><Chip tone="good">Green</Chip> <span className="sp-soft sp-sm">fine</span></span><span><Chip tone="attn">Amber</Chip> <span className="sp-soft sp-sm">worth a look</span></span>
          <span><Chip tone="info">Blue</Chip> <span className="sp-soft sp-sm">for your information, not a problem</span></span><span><Chip tone="neutral">Grey</Chip> <span className="sp-soft sp-sm">about as usual</span></span>
        </div>
        <p className="sp-note">Answered items move to <b>Read</b>, put-off items to <b>Dismissed</b>. Nothing is deleted.</p>
      </div>
    </details>
  );
  card.next = (
    <Card title="Do this next" icon="alert" tone="ochre" right={hero ? <Chip tone="attn">{hero.kind === "dip" ? "Nearest threat" : "First in line"}</Chip> : <Chip tone="good">All caught up</Chip>} testid="card-next">
      {!hero ? (
        <>
          <p className="sp-hl" data-testid="next-empty">Nothing needs you right now.</p>
          <p className="sp-soft">When the app finds a cash dip, a question or a next step, the most important one is shown here first.</p>
        </>
      ) : hero.kind === "dip" ? (
        <>
          <p className="sp-hl" data-testid="hero-headline">{hero.dip ? hero.dip.headline : hero.item.title}</p>
          <p className="sp-soft" data-testid="hero-text">{hero.dip ? hero.dip.text : hero.item.body}</p>
          {chart}
          <div style={{ display: "flex", flexWrap: "wrap", gap: "8px 12px", alignItems: "center" }}>
            <button type="button" className="sp-btn" style={{ background: GREEN, color: "#fff" }} data-testid="hero-why" onClick={() => goPane("understand", "assume")}>See why it dips</button>
            <button type="button" className="sp-btn" data-testid="hero-cashflow" onClick={() => onGo("cashflow")}>Open Cash Flow</button>
            <button type="button" className="sp-lk" data-testid="hero-snooze" onClick={() => onPause(hero.item)}>Snooze</button>
          </div>
          <p className="sp-soft sp-sm">Ranked first because it is the nearest threat to your cushion. Snooze only pauses the reminder; the dip stays shown on See.{freshnessDays != null ? " This is worked out from data up to " + freshnessDays + " days ago." : ""} <button type="button" className="sp-lk" style={{ minHeight: 0 }} onClick={() => onGo("coverage")}>Check Coverage</button> for a fuller picture.</p>
          {renderWhy(hero.item)}
        </>
      ) : (
        <>
          <p className="sp-soft sp-sm" style={{ margin: 0 }}>Ranked first because it is the most pressing thing that needs you.</p>
          {renderItem(hero.item, hero.kind === "alert" ? "alerts" : "questions", true)}
          {hero.kind === "alert" && <button type="button" className="sp-lk" style={{ alignSelf: "flex-start" }} onClick={() => onPause(hero.item)}>Snooze</button>}
        </>
      )}
    </Card>
  );
  card.rail = (
    <Card title="What the app sees" icon="see" tone="slate" testid="card-rail">
      <div className="sp-rows">
        {rail.map((r) => (
          <div className="sp-act-row" key={r.id} data-testid={"rail-" + r.id}>
            <span className={"sp-ic " + r.tone}><Icon name={r.icon} size={18} /></span>
            <div style={{ minWidth: 0, flex: 1, display: "flex", flexDirection: "column", gap: 4 }}>
              <b style={{ fontSize: 15.5 }}>{r.title}</b>
              {r.text && <span className="sp-soft">{r.text}</span>}
              {r.items && r.items.map((it, i) => <div key={i} style={{ paddingTop: i ? 8 : 0 }}>{renderItem(it, "rail")}</div>)}
              {r.chip && <Chip tone={r.chip.tone}>{r.chip.label}</Chip>}
              {r.action && <button type="button" className="sp-btn" style={{ alignSelf: "flex-start" }} onClick={() => onGo(r.action.to)}>{r.action.label}</button>}
            </div>
          </div>
        ))}
      </div>
    </Card>
  );
  const sec = (key, name, items, note) => items.length > 0 && (
    <div key={key} data-testid={"sec-" + key}>
      <div className="sp-sec">{name}</div>{note}
      <div className="sp-rows">{items.map((it, i) => (
        <div className="sp-act-row" key={(it.id || it.title) + ":" + i}>
          <span className={"sp-ic " + (key === "alerts" ? "ochre" : key === "questions" ? "slate" : "green")}><Icon name={SECTION_ICON[key]} size={18} /></span>
          <div style={{ minWidth: 0, flex: 1, display: "flex", flexDirection: "column", gap: 4 }}>
            {renderItem(it, key)}
            {key === "alerts" && <button type="button" className="sp-lk" style={{ alignSelf: "flex-start", minHeight: 36 }} data-testid="alert-dismiss" onClick={() => onPause(it)}>Dismiss</button>}
          </div>
        </div>
      ))}</div>
    </div>
  );
  const hasStale = sections.questions.some((q) => q.inlineType === "staleAccount");
  const recordRow = (r) => (
    <div className="sp-act-row" key={r.key} data-testid={"record-" + r.key}>
      <span className={"sp-ic " + (r.outcome === "answered" ? "green" : "slate")}><Icon name={r.outcome === "answered" ? "see" : "ask"} size={18} /></span>
      <div style={{ minWidth: 0, flex: 1, display: "flex", flexDirection: "column", gap: 4 }}>
        <b style={{ fontSize: 15.5 }}>{r.title}</b>
        <span className="sp-soft sp-sm">{r.outcome === "answered" ? "Answered" : "Put off"}{r.at ? " on " + day(r.at) : ""}{r.until ? ", comes back on " + day(r.until) : ""}</span>
        {r.canPutBack && <button type="button" className="sp-lk" style={{ alignSelf: "flex-start", minHeight: 36 }} data-testid={"putback-" + r.key} onClick={() => onPutBack(r)}>Put back in Unread</button>}
      </div>
    </div>
  );
  card.queue = (
    <Card title="Alerts and Questions" icon="alert" tone="ochre" testid="card-queue">
      <div className="sp-tabs" role="group" aria-label="Which items to show">
        {[["unread", "Unread " + counts.unread], ["read", "Read " + counts.read], ["dismissed", "Dismissed " + counts.dismissed]].map(([id, label]) => (
          <button key={id} type="button" className="sp-tgl" aria-pressed={tab === id} data-testid={"act-tab-" + id} onClick={() => setTab(id)}>{label}</button>
        ))}
      </div>
      {counts.done > 0 && (
        <div style={{ display: "flex", flexDirection: "column", gap: 6 }} data-testid="act-progress">
          <div style={{ display: "flex", flexWrap: "wrap", gap: "4px 12px", justifyContent: "space-between" }}><b>{counts.done} of {counts.total} done</b><span className="sp-soft sp-sm">Answered items move to Read, put-off items to Dismissed. Nothing is deleted.</span></div>
          <div className="sp-prog" role="img" aria-label={counts.done + " of " + counts.total + " done"}><i style={{ width: (counts.done / counts.total) * 100 + "%" }} /></div>
        </div>
      )}
      {showTab === "unread" && (
        <>
          {sections.alerts.length + sections.questions.length + sections.steps.length === 0 && <p className="sp-soft" data-testid="act-empty">{hero || counts.unread > 0 ? "Nothing else is waiting here. The rest is in the cards beside this one." : "You are all caught up."}</p>}
          {sec("alerts", "Alerts", sections.alerts)}
          {sec("questions", "Questions", sections.questions, hasStale ? <p className="sp-soft sp-sm" style={{ margin: "2px 0 0" }}>Why we ask: your figures are only as new as your last statements. <button type="button" className="sp-lk" style={{ minHeight: 0 }} onClick={() => onGo("coverage")}>Coverage</button> lists all {coverageTotal || "your"} accounts.</p> : null)}
          {sec("steps", "Next steps", sections.steps)}
        </>
      )}
      {showTab === "read" && (records.read.length ? <div className="sp-rows" data-testid="act-read">{records.read.map(recordRow)}</div> : <p className="sp-soft" data-testid="act-read-empty">Nothing answered yet. Items you answer move here.</p>)}
      {showTab === "dismissed" && (records.dismissed.length ? <div className="sp-rows" data-testid="act-dismissed">{records.dismissed.map(recordRow)}</div> : <p className="sp-soft" data-testid="act-dismissed-empty">Nothing put off. Items you snooze, skip or dismiss move here.</p>)}
    </Card>
  );
  card.sort = (
    <Card title="Sorting" icon="sort" tone="slate" right={sortingMinutes ? <Chip tone="neutral">About {sortingMinutes} min</Chip> : null} testid="card-sort">{sortingNode}</Card>
  );
  const size = Object.fromEntries(ACT_CARDS.map((c) => [c.id, c.size]));
  return (
    <div className="sp-cards" data-testid="act-cards">
      {order.map((id, pos) => {
        const node = card[id]; if (!node || !isShown(ACT_CARDS, saved, id)) return null;
        return <div key={id} className={"sp-it sp-" + size[id]} data-card={id} style={{ order: pos }}>{node}</div>;
      })}
    </div>
  );
}
