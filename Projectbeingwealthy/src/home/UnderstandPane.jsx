/** The Understand page, built to the agreed sketch (backlog 799, "Home redesign sketch", approved 17 Dec). Presentational: every figure arrives worked out (understandModel.js).
 *  A list of cards the person can show, hide and move (homeLayout.js), in the same look and shells as See (SeePane.jsx). Nothing here is a warning, so every card can be hidden. */
import React from "react";
import { UNDERSTAND_CARDS, orderedIds, isShown } from "./homeLayout.js";
import { Card, Chip, Kv, More, Icon, INK, SOFT, GREEN, GREEN_D, OCHRE, SLATE, LINE, LINE2 } from "./SeePane.jsx";

const NECESSARY = GREEN, LIFESTYLE = OCHRE, REC = GREEN_D, IRR = "#7FA99D", ONCE = "#C9C2AE", NOTFILED = "#B9B2A0";
const PART_COLOUR = { necessary: NECESSARY, lifestyle: LIFESTYLE, recurring: REC, irregular: IRR, oneTime: ONCE, noNecessity: NOTFILED, noFrequency: NOTFILED };

/** A card that opens and closes: icon, title, one-line summary, a chip and Show / Hide (the same shell as "What the app worked out for you" on See). */
function Acc({ title, icon, tone = "green", summary, chip, children, testid, anchor }) {
  return (
    <details className="sp-card" style={{ padding: 0 }} data-testid={testid} id={anchor}>
      <summary style={{ listStyle: "none", cursor: "pointer", display: "flex", gap: 12, alignItems: "center", padding: "14px 20px", minHeight: 60 }}>
        <span className={"sp-ic " + tone}><Icon name={icon} /></span>
        <span style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: 2 }}><b style={{ fontSize: 15, color: SOFT }}>{title}</b><span style={{ fontSize: 16, fontWeight: 600, lineHeight: 1.35 }}>{summary}</span></span>
        {chip}
        <span style={{ color: GREEN_D, fontWeight: 600, textDecoration: "underline", textUnderlineOffset: 3, fontSize: 14 }}>Show / Hide</span>
      </summary>
      <div style={{ padding: "0 20px 20px", display: "flex", flexDirection: "column", gap: 12 }}>{children}</div>
    </details>
  );
}

const Stack = ({ parts, label, testid }) => {
  const total = parts.reduce((a, p) => a + Math.max(0, p.value), 0) || 1;
  return <div className="sp-stack" role="img" aria-label={label} style={{ height: 14 }} data-testid={testid}>{parts.map((p) => <div key={p.id} style={{ width: (Math.max(0, p.value) / total) * 100 + "%", background: PART_COLOUR[p.id] || NOTFILED }} />)}</div>;
};
const Legend = ({ items }) => <div className="sp-legend">{items.map((i) => <span key={i.id}><i style={{ background: PART_COLOUR[i.id] || NOTFILED }} />{i.text}</span>)}</div>;
const Row = ({ label, now, usual, chip, inr, testid, children }) => (
  <div className="sp-kv" style={{ alignItems: "center" }} data-testid={testid}>
    <div style={{ minWidth: 0 }}><b>{label}</b><div className="sp-soft sp-num" style={{ fontSize: 14 }}>{inr(now)} {"\u00B7"} usual {inr(usual)}</div></div>
    {chip && <Chip tone={chip.tone}>{chip.label}</Chip>}{children}
  </div>
);

/** Share of each month's income that repeats, as bars with a dashed line at half. */
function ShareBars({ share, aria }) {
  const W = 300, H = 100, padb = 16, padt = 6, slot = W / Math.max(1, share.length), bw = Math.min(26, slot * 0.58), Y = (p) => padt + ((100 - p) / 100) * (H - padb - padt);
  return (
    <svg viewBox={"0 0 " + W + " " + H} width="100%" style={{ maxWidth: 420, display: "block" }} role="img" aria-label={aria} data-testid="income-share-chart">
      <line x1="0" x2={W} y1={Y(0)} y2={Y(0)} stroke={LINE} />
      {share.map((s, i) => { const x = slot * i + (slot - bw) / 2, y = Y(s.pct); return <g key={s.month}><rect x={x} y={y} width={bw} height={Math.max(2, Y(0) - y)} rx="3" fill={i === share.length - 1 ? OCHRE : "#9A917B"} /><text x={x + bw / 2} y={H - 3} textAnchor="middle" fontSize="11" fill={SOFT}>{s.label}</text></g>; })}
      <line x1="0" x2={W} y1={Y(50)} y2={Y(50)} stroke={INK} strokeWidth="1.4" strokeDasharray="4 3" />
    </svg>
  );
}

/** props: layout, period (periodLine), cash (cashMath), structure, where (whereTheMoneyGoes), merch (topGroups), unsure (unsureLines), sure (sureness), forecast (forecastWorked), dip (dipWorked), savings, income, mbm, onGo, goPane, inr, usualMonths */
export default function UnderstandPane({ layout, period, cash, structure, where, merch, unsure, sure, forecast, dip, savings, income, mbm, onGo, inr, usualMonths }) {
  const saved = layout && layout.understand, order = orderedIds(UNDERSTAND_CARDS, saved);
  const jump = (id) => { const el = typeof document !== "undefined" && document.querySelector('[data-testid="understand-cards"] [data-card="' + id + '"] details'); if (el) { el.open = true; el.scrollIntoView({ block: "start" }); } };
  const month = where ? where.month : "";
  const card = {};
  card.guide = (
    <details className="sp-card" style={{ padding: 0 }} data-testid="card-guide">
      <summary style={{ listStyle: "none", cursor: "pointer", display: "flex", gap: 12, alignItems: "center", padding: "10px 20px", minHeight: 52 }}><span className="sp-ic slate"><Icon name="ask" /></span><span style={{ flex: 1, fontSize: 15, color: SOFT, fontWeight: 600 }}>How to read this page</span><span style={{ color: GREEN_D, fontWeight: 600, textDecoration: "underline", textUnderlineOffset: 3, fontSize: 14 }}>Show / Hide</span></summary>
      <div style={{ padding: "0 20px 18px", display: "flex", flexDirection: "column", gap: 10 }}>
        <p style={{ margin: 0 }}>This page shows why the numbers on See look the way they do.</p>
        <div style={{ display: "flex", flexWrap: "wrap", gap: "8px 18px", alignItems: "center" }}>
          <span><Chip tone="good">Green</Chip> <span className="sp-soft sp-sm">fine</span></span><span><Chip tone="attn">Amber</Chip> <span className="sp-soft sp-sm">worth a look</span></span>
          <span><Chip tone="info">Blue</Chip> <span className="sp-soft sp-sm">for your information, not a problem</span></span><span><Chip tone="neutral">Grey</Chip> <span className="sp-soft sp-sm">about as usual</span></span>
        </div>
        <p className="sp-note"><b>Your usual month</b> means the middle value of your last {usualMonths || "few"} complete months, so one odd month does not swing it. Tap <b>Show</b> or <b>How is this worked out?</b> to see how a figure was worked out.</p>
      </div>
    </details>
  );
  card.lens = period && (
    <section className="sp-card" data-testid="card-lens">
      <div style={{ display: "flex", flexWrap: "wrap", gap: "10px 14px", alignItems: "center" }}>
        <span className="sp-soft" style={{ fontWeight: 600 }}>Period</span><Chip tone="neutral" data-testid="period-through">Through {period.through}</Chip><Chip tone="neutral">{period.usualText}</Chip>
        <span className="sp-soft sp-sm">All your accounts. Investing is kept apart from spending.</span>
      </div>
    </section>
  );
  card.cash = cash && (
    <Card title="Cash math" icon="cash" right={<Chip tone="neutral">{usualMonths}-month window</Chip>} testid="card-cash-math">
      <div><div className="sp-soft">Covers about</div><div className="sp-big sp-num" data-testid="cash-math-months">{cash.months} {cash.months === 1 ? "month" : "months"}</div></div>
      <div className="sp-rows">
        <Kv label="Cash in your bank today" value={inr(cash.cash)} />
        {cash.emergency > 0 && <Kv label="+ Emergency money" value={inr(cash.emergency)} />}
        {cash.emergency > 0 && <Kv label="= Counted against your spending" value={inr(cash.total)} />}
        <Kv label={"\u00F7 Essential spending a month"} value={inr(cash.monthly)} testid="cash-math-essential" />
      </div>
      <p className="sp-hl">Your cash and emergency money divided by what you must spend each month.</p>
      {cash.items && cash.items.length > 0 && (() => {
        const SHOW = 8, shown = cash.items.slice(0, SHOW), rest = cash.items.slice(SHOW), restTotal = rest.reduce((t, i) => t + i.monthly, 0), commitments = cash.monthly - cash.variableMonthly;
        return (
          <div data-testid="cash-math-breakdown">
            <div className="sp-soft" style={{ fontWeight: 600 }}>What makes up {inr(cash.monthly)} a month</div>
            <div className="sp-rows">
              {shown.map((i) => <Kv key={i.name} label={i.name + " \u00B7 " + i.frequency.toLowerCase() + (i.frequency === "Monthly" ? "" : ", spread over its months")} value={inr(i.monthly)} />)}
              {rest.length > 0 && <Kv label={rest.length + " smaller commitment" + (rest.length === 1 ? "" : "s")} value={inr(restTotal)} />}
              <Kv label={cash.count + " commitment" + (cash.count === 1 ? "" : "s")} value={inr(commitments)} testid="cash-math-commitments" />
              {cash.variableMonthly > 0 && <Kv label="Necessary everyday spending" value={inr(cash.variableMonthly)} />}
              <Kv label="Essential spending a month" value={inr(cash.monthly)} testid="cash-math-breakdown-total" />
            </div>
          </div>
        );
      })()}
      <More label="How is this worked out?">
        <p className="sp-note">This is the sum behind {"\u201C"}Covers about {cash.months} {cash.months === 1 ? "month" : "months"}{"\u201D"} on See.{cash.setAside > 0 ? " The " + inr(cash.setAside) + " you have set aside is not taken out of it; Free to use on See is the cash in your bank less what is set aside." : ""}</p>
        <p className="sp-note" data-testid="cash-math-detail">Essential spending is {cash.count} commitment{cash.count === 1 ? "" : "s"}{cash.variableMonthly > 0 ? " plus " + inr(cash.variableMonthly) + " of Necessary spending" : ""}, taken from {usualMonths} months of your history. Yearly and part-yearly ones are spread over their months; Lifestyle is not counted.</p>
        <button type="button" className="sp-lk" onClick={() => jump("assume")}>What the forecast assumes {"\u2192"}</button>
      </More>
    </Card>
  );
  card.struct = structure && (
    <Card title={"Spending structure \u00B7 your usual month"} icon="split" right={<Chip tone="neutral">{structure.chip}</Chip>} testid="card-structure">
      <div><div className="sp-soft">Your usual month</div><div className="sp-big sp-num" data-testid="usual-spending">{inr(structure.usual)}</div></div>
      <div className="sp-soft sp-sm" style={{ fontWeight: 600 }}>Necessary and Lifestyle</div>
      <Stack parts={structure.necessity.map((v) => ({ id: v.id, value: v.usual }))} label={structure.necessity.map((v) => v.label + " " + v.pct + " percent").join(", ")} testid="structure-necessity" />
      <Legend items={structure.necessity.map((v) => ({ id: v.id, text: v.label + " " + v.pct + "% \u00B7 " + inr(v.usual) }))} />
      <div className="sp-soft sp-sm" style={{ fontWeight: 600 }}>Recurring, Irregular and One-time</div>
      <Stack parts={structure.how.map((v) => ({ id: v.id, value: v.usual }))} label={structure.how.map((v) => v.label + " " + v.pct + " percent").join(", ")} testid="structure-how" />
      <Legend items={structure.how.map((v) => ({ id: v.id, text: v.label + " " + v.pct + "% \u00B7 " + inr(v.usual) }))} />
      <More label="How are the percentages worked out?"><p className="sp-note">Investments are kept out. Each usual figure is its own middle value of your latest {usualMonths} complete months, so the parts do not add up to {inr(structure.usual)}; the percentages are shares of the parts.</p></More>
    </Card>
  );
  card.matrix = where && (
    <Card title={"Where the money goes \u00B7 " + month} icon="spending" right={<Chip tone="neutral">{month.split(" ")[0]}</Chip>} testid="card-matrix">
      <p className="sp-hl" data-testid="matrix-sentence">{where.sentence}</p>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: 20 }}>
        <div><div className="sp-soft sp-sm" style={{ fontWeight: 600 }}>Necessary and Lifestyle</div><div className="sp-rows">{where.necessity.map((r) => <Row key={r.id} label={r.label} now={r.now} usual={r.usual} chip={r.id === "noNecessity" ? { label: "Not filed yet", tone: "attn" } : r.chip} inr={inr} testid={"where-" + r.id} />)}</div></div>
        <div><div className="sp-soft sp-sm" style={{ fontWeight: 600 }}>How often</div><div className="sp-rows">{where.how.map((r) => <Row key={r.id} label={r.label} now={r.now} usual={r.usual} chip={r.id === "noFrequency" ? { label: "Not filed yet", tone: "attn" } : r.chip} inr={inr} testid={"where-" + r.id} />)}</div></div>
      </div>
      <div><div className="sp-soft sp-sm" style={{ fontWeight: 600 }}>Not spending</div>
        <div className="sp-rows"><Row label="Put into investments" now={where.investing.now} usual={where.investing.usual} chip={{ label: "Not spending", tone: "info" }} inr={inr} testid="where-investing"><button type="button" className="sp-lk" aria-label="Open Investments" onClick={() => onGo("investments")}>{"\u2192"}</button></Row></div></div>
      <More label="What do these words mean?"><p className="sp-note">Below means less than your usual range, Usual means inside it, Above means more. The usual range is where the middle half of your months fall. Necessary is what you cannot skip, Lifestyle is what you choose, Recurring repeats on a schedule, Irregular comes and goes, One-time happens once. Not filed yet is spending that has no label yet.</p></More>
    </Card>
  );
  card.merch = merch && (
    <Card title="Top merchant groups" icon="spending" right={<Chip tone="neutral">{merch.shortSpan}</Chip>} testid="card-merch">
      <p className="sp-hl" data-testid="merch-sentence">{merch.sentence}</p>
      <div className="sp-rows">{merch.rows.map((r) => (
        <div key={r.name} style={{ padding: "6px 0" }} data-testid={"merch-" + r.name}>
          <div style={{ display: "flex", justifyContent: "space-between", gap: 10 }}><b>{r.name}</b><span className="sp-num">{inr(r.total)}</span></div>
          <div style={{ height: 8, borderRadius: 99, background: "#EAE4D2", marginTop: 4 }}><div style={{ width: (r.total / merch.max) * 100 + "%", height: "100%", borderRadius: 99, background: r.kind === "Necessary" ? NECESSARY : LIFESTYLE }} /></div>
        </div>
      ))}</div>
      <div className="sp-legend"><span><i style={{ background: NECESSARY }} />Necessary</span><span><i style={{ background: LIFESTYLE }} />Lifestyle</span><span>{merch.span}</span></div>
    </Card>
  );
  card.unsure = (
    <Card title="What the app is unsure of" icon="ask" tone="ochre" right={unsure.length ? <Chip tone="attn">Review</Chip> : <Chip tone="good">Nothing to check</Chip>} testid="card-unsure">
      <p className="sp-hl">{unsure.length ? "What the app does not know yet changes how far to trust these figures." : "Nothing is waiting for a decision. The figures above rest on what is filed."}</p>
      <div className="sp-rows">{unsure.map((u) => (
        <div key={u.id} style={{ display: "flex", flexWrap: "wrap", gap: 12, alignItems: "center", padding: "10px 0", borderTop: "1px solid " + LINE2 }} data-testid={"unsure-" + u.id}>
          <span className="sp-ic ochre" style={{ width: 32, height: 32 }}><Icon name={u.icon} size={17} /></span>
          <div style={{ flex: "1 1 220px", minWidth: 0 }}><b style={{ display: "block" }}>{u.title}</b><span className="sp-soft sp-sm">{u.text}</span></div>
          <button type="button" className="sp-btn" data-testid={"unsure-go-" + u.id} onClick={() => onGo(u.go)}>{u.action}</button>
        </div>
      ))}</div>
    </Card>
  );
  card.sure = sure && (
    <Acc title="How sure are we?" icon="see" tone={sure.need ? "ochre" : "green"} summary={sure.summary} chip={<Chip tone={sure.need ? "attn" : "good"}>{sure.need ? "Needs a look" : "Up to date"}</Chip>} testid="card-sure">
      <p className="sp-hl" data-testid="sure-headline">{sure.headline}</p>
      <div className="sp-rows">{sure.rows.map((r) => (
        <div key={r.name} style={{ padding: "8px 0", borderTop: "1px solid " + LINE2 }} data-testid={"sure-" + r.name}>
          <div style={{ display: "flex", justifyContent: "space-between", gap: 10, flexWrap: "wrap" }}><b>{r.name}</b><span className="sp-soft sp-sm sp-num">{r.kind} {"\u00B7"} last {r.last} {"\u00B7"} {r.days} days ago</span></div>
          <div style={{ display: "flex", gap: 10, alignItems: "center", marginTop: 6 }}>
            <div style={{ position: "relative", flex: 1, height: 12, borderRadius: 99, background: "#EAE4D2" }}>
              <div style={{ width: Math.min(100, (r.days / sure.max) * 100) + "%", height: "100%", borderRadius: 99, background: r.attn ? OCHRE : GREEN }} />
              {r.limit ? <span style={{ position: "absolute", left: Math.min(100, (r.limit / sure.max) * 100) + "%", top: -4, bottom: -4, width: 2, background: INK }} /> : null}
            </div>
            <Chip tone={r.attn ? "attn" : "good"}>{r.attn ? "Needs a look" : "Up to date"}</Chip>
          </div>
        </div>
      ))}</div>
      <div className="sp-legend"><span><i style={{ background: OCHRE }} />Days since the last statement or reading</span><span><i style={{ background: INK, width: 3, height: 12 }} />The rule for that account</span></div>
      <button type="button" className="sp-lk" onClick={() => onGo("coverage")}>Open Coverage: add the missing statements {"\u2192"}</button>
    </Acc>
  );
  card.assume = forecast && (
    <Acc title="How the forecast was worked out" icon="repeat" summary={forecast.hasForecast ? (dip ? "Why your cash dips, and the " : "") + (forecast.count || "No") + " bills that repeat " + (dip ? "behind the forecast." : "and your usual spending, carried forward from today\u2019s cash.") : "The forecast unlocks with 3 months of history."} testid="card-assume" anchor="understand-assumes">
      {!forecast.hasForecast ? <p className="sp-note">The forecast unlocks with 3 months of history.</p> : (
        <>
          {dip && (
            <div data-testid="assume-dip" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
              <p className="sp-hl" style={{ fontSize: 17 }} data-testid="dip-headline">{dip.headline}</p>
              <p className="sp-note">{dip.text}</p>
              <div className="sp-rows">
                <Kv label="Cash in your bank today" value={inr(dip.start)} testid="dip-start" />
                {dip.rows.map((r) => <Kv key={r.id} label={(r.amount >= 0 ? "+ " : "\u2212 ") + r.label} value={(r.amount >= 0 ? "+" : "") + inr(r.amount)} testid={"dip-" + r.id} />)}
                <Kv label={"= Lowest cash, " + dip.lowDate} value={inr(dip.low)} testid="dip-low" />
                {dip.cushion > 0 && <Kv label="Your cushion" value={inr(dip.cushion)} />}
                {dip.gap > 0 && <Kv label="Short of your cushion" value={inr(dip.gap)} testid="dip-gap" />}
                {dip.spare !== null && <Kv label="Above your cushion by" value={inr(dip.spare)} testid="dip-spare" />}
              </div>
              <p className="sp-note">The everyday spending is your usual month of spending that has no fixed date, spread over each day. Open Cash Flow to change a bill or a planned spend.</p>
              <button type="button" className="sp-lk" onClick={() => onGo("cashflow")}>Open Cash Flow {"\u2192"}</button>
              <hr style={{ border: 0, borderTop: "1px solid " + LINE, margin: "4px 0" }} />
            </div>
          )}
          <p className="sp-hl" style={{ fontSize: 17 }}>The forecast carries your bills that repeat and your usual spending forward from today{"\u2019"}s cash.</p>
          <p className="sp-note">{forecast.cashBuffer ? "Below your " + inr(forecast.cashBuffer) + " cushion (the dashed line) is what \u201Ca dip\u201D means." : "You have not set a cash cushion yet, so there is no line showing what level would be a problem."} Based on {forecast.monthsOfHistory} month{forecast.monthsOfHistory === 1 ? "" : "s"} of your history.</p>
          {forecast.count > 0 && <div className="sp-rows" data-testid="assume-patterns"><Kv label={"Bills that repeat we\u2019ve confirmed"} value={forecast.count} />{forecast.patterns.map((p) => <Kv key={p.name} label={p.name + " \u00B7 " + p.text} value={p.amount != null ? inr(p.amount) : ""} />)}</div>}
          {forecast.month && (
            <div data-testid="assume-month">
              <div className="sp-soft" style={{ fontWeight: 600 }}>{forecast.month.partial ? "Expected for the rest of " : "Expected in "}{forecast.month.label}</div>
              <div className="sp-rows">
                <Kv label="Income" value={(forecast.month.income >= 0 ? "+" : "") + inr(forecast.month.income)} />
                <Kv label={"Expense" + (forecast.month.largest ? " (" + forecast.month.largest.name + " " + inr(-forecast.month.largest.amount) + " is the largest)" : "")} value={inr(forecast.month.expense)} />
                {forecast.month.debt !== 0 && <Kv label="Debt payment" value={inr(forecast.month.debt)} />}
                <Kv label="Total" value={inr(forecast.month.total)} testid="assume-total" />
              </div>
            </div>
          )}
          <button type="button" className="sp-lk" onClick={() => onGo("cashflow")}>Open Cash Flow {"\u2192"}</button>
        </>
      )}
    </Acc>
  );
  card.sav = savings && (
    <Acc title="How Savings was worked out" icon="savings" tone={savings.left < 0 ? "ochre" : "green"} summary={savings.sentence} testid="card-sav">
      <p className="sp-hl" style={{ fontSize: 17 }}>{savings.sentence}</p>
      <div className="sp-rows">{savings.lines.map(([l, v]) => <Kv key={l} label={l} value={inr(v)} />)}<Kv label="= left after spending" value={inr(savings.left)} testid="savings-left" /></div>
      {savings.invested !== 0 && <Chip tone="info">Put into investments {inr(savings.invested)}: investing is not counted as spending</Chip>}
    </Acc>
  );
  card.inc = income && (
    <Acc title="Income by source" icon="income" summary={income.sentence} chip={income.profile.label ? <Chip tone="neutral">{income.profile.label.split(",")[0]}</Chip> : null} testid="card-inc">
      <p className="sp-hl" style={{ fontSize: 17 }}>{income.sentence}{income.profile.label ? " The income profile is " + income.profile.label.split(",")[0] + "." : ""}</p>
      {income.share.length > 0 && <><ShareBars share={income.share} aria={"Share of each month\u2019s income that repeats, " + income.share.map((s) => s.label + " " + s.pct + " percent").join(", ") + ". The dashed line is half."} /><div className="sp-legend"><span><i style={{ background: INK, height: 2, verticalAlign: 3 }} />More than half repeats</span><span>Share of income from payments that repeat, %</span></div></>}
      <div className="sp-rows">{income.sources.length === 0 ? <p className="sp-note">No income this month.</p> : income.sources.map((x) => <Kv key={x.source} label={x.source} value={inr(x.amount)} />)}</div>
      <p className="sp-note" data-testid="income-profile-working">{income.noteLine}</p>
    </Acc>
  );
  card.mbm = mbm && (
    <Acc title="Month by month" icon="split" tone="slate" summary={"Income, Spending, Savings and Investments, " + mbm.span + "."} testid="card-mbm">
      <div style={{ overflowX: "auto" }}>
        <table style={{ borderCollapse: "collapse", width: "100%", fontSize: 14 }} data-testid="mbm-table">
          <thead><tr><th style={{ textAlign: "left", padding: "6px 8px" }}>Month by month</th>{mbm.labels.map((l) => <th key={l} style={{ textAlign: "right", padding: "6px 8px" }}>{l}</th>)}<th style={{ textAlign: "right", padding: "6px 8px" }}>Your usual month</th></tr></thead>
          <tbody>{mbm.rows.map((r) => <tr key={r.id} style={{ borderTop: "1px solid " + LINE2 }}><td style={{ padding: "6px 8px" }}>{r.label}</td>{r.values.map((v, i) => <td key={i} className="sp-num" style={{ textAlign: "right", padding: "6px 8px" }}>{inr(v)}</td>)}<td className="sp-num sp-b" style={{ textAlign: "right", padding: "6px 8px" }}>{inr(r.usual)}</td></tr>)}</tbody>
        </table>
      </div>
      <p className="sp-note">Your usual month is the middle value of your latest {mbm.used} complete months. Investments is what you put in, after money taken out.</p>
    </Acc>
  );
  const size = Object.fromEntries(UNDERSTAND_CARDS.map((c) => [c.id, c.size]));
  return (
    <div className="sp-cards" data-testid="understand-cards">
      {order.map((id, pos) => {
        const node = card[id]; if (!node || !isShown(UNDERSTAND_CARDS, saved, id)) return null;
        return <div key={id} className={"sp-it sp-" + size[id]} data-card={id} style={{ order: pos }}>{node}</div>;
      })}
    </div>
  );
}
