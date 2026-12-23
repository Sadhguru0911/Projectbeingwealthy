import { useState } from "react";

/**
 * The Coverage screen (backlog 662, DATA_MODEL.md 3.13): every money component, what the app has for it, and where the gap is.
 * Presentational: the rows come from model/coverageView.js, and the answers (add a statement, nothing has changed, closed, later)
 * are performed by the caller through `onAction`. Nothing here decides what is stale.
 */
const LABEL = {
  statements: { upload: "Add a statement" },
  holdings: { upload: "Add a holdings statement" },
  valued: { upload: "Add a document", updateValue: "Update the value" },
  schedule: { upload: "Add a newer schedule", summary: "Share your latest loan summary" },
  policy: { upload: "Add the renewed policy" },
};
const GROUP_NAME = { statements: "Bank and card statements", holdings: "Investment holdings", valued: "Other investments", schedule: "Loans", policy: "Insurance policies" };
const MONTH_COLOUR = { covered: "#2E7D6B", partial: "#D9A441", none: "#C8553D", unknown: "#CFC8B4" };
const MONTH_WORD = { covered: "covered", partial: "partly covered", none: "no statement", unknown: "not known" };
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const card = { border: "1px solid var(--line, #D9D2C0)", borderRadius: 10, padding: "12px 14px", marginBottom: 10, background: "var(--card, transparent)" };
const field = { padding: "6px 8px", borderRadius: 6, border: "1px solid #A9A08A", fontFamily: "inherit", fontSize: 13 };

function Row({ row, today, onAction, onSetLimit }) {
  const [mode, setMode] = useState("choose");
  const [date, setDate] = useState(row.lastUpdated || "");
  const [limit, setLimit] = useState(row.limitDays || "");
  const needs = row.status === "gap" || row.status === "unknown";
  const dot = row.status === "current" ? "#2E7D6B" : row.status === "gap" ? "#C8553D" : row.status === "snoozed" ? "#D9A441" : "#CFC8B4";
  const stateWord = row.status === "current" ? "Up to date" : row.status === "gap" ? "Needs a look" : row.status === "snoozed" ? "Asked later" : "Nothing yet";
  const rule = row.group === "statements" ? "a statement within " + row.limitDays + " days"
    : row.group === "holdings" ? "a reading within " + row.limitDays + " days"
    : row.group === "valued" ? (row.limitDays ? "a value within " + row.limitDays + " days" : "its maturity date")
    : row.group === "schedule" ? (row.loanReading ? "a loan summary within " + row.limitDays + " days" : "the schedule's last month") : "the policy's end date";
  return (
    <div style={card} data-testid={"coverage-row-" + row.accountId}>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 8, flexWrap: "wrap" }}>
        <div>
          <b>{row.nickname}</b>
          {row.kindLabel ? <span style={{ marginLeft: 8, fontSize: 12, opacity: 0.7 }}>{row.kindLabel}</span> : null}
        </div>
        <div style={{ fontSize: 13 }} data-testid={"coverage-state-" + row.accountId}>
          <i style={{ display: "inline-block", width: 9, height: 9, borderRadius: 5, background: dot, marginRight: 6 }} />{stateWord}
        </div>
      </div>
      <div style={{ fontSize: 13, opacity: 0.8, marginTop: 4 }}>
        {row.lastUpdated || row.coveredThrough
          ? (row.loanReading ? "Loan summary as of " + row.lastUpdated : row.group === "schedule" || row.group === "policy" ? "Covered through " + row.coveredThrough : "Last updated " + row.lastUpdated)
          : "Nothing on file yet"}
        {row.nextCheck && row.status === "current" ? " · next check " + row.nextCheck : ""}
      </div>
      {row.loanReading && row.statementSpan && (
        <div data-testid={"coverage-statement-" + row.accountId} style={{ fontSize: 12.5, opacity: 0.8, marginTop: 2 }}>Lender's statement covers {row.statementSpan.from} to {row.statementSpan.to}</div>
      )}
      {row.gapText && row.status !== "current" ? <div style={{ fontSize: 13, marginTop: 4 }} data-testid={"coverage-gap-" + row.accountId}>{row.gapText}</div> : null}
      {row.months.length ? (
        <div style={{ display: "flex", gap: 3, marginTop: 8, flexWrap: "wrap" }} data-testid={"coverage-months-" + row.accountId}>
          {row.months.map((m) => (
            <span key={m.month} title={MONTHS[+m.month.slice(5, 7) - 1] + " " + m.month.slice(0, 4) + ": " + MONTH_WORD[m.state]} data-state={m.state}
              style={{ width: 34, textAlign: "center", fontSize: 10, color: "#fff", background: MONTH_COLOUR[m.state], borderRadius: 4, padding: "3px 0" }}>
              {MONTHS[+m.month.slice(5, 7) - 1]}
            </span>
          ))}
        </div>
      ) : null}
      {mode === "closed" ? (
        <div style={{ marginTop: 10, display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }} data-testid={"coverage-closed-" + row.accountId}>
          <span style={{ fontSize: 13 }}>When did you close it?</span>
          <input type="date" value={date} max={today} onChange={(e) => setDate(e.target.value)} style={field} data-testid={"coverage-date-" + row.accountId} />
          <button className="bw-btn small" data-testid={"coverage-closed-save-" + row.accountId} onClick={() => onAction(row, "closed", date || null)}>Mark as closed</button>
          <button className="bw-btn small ghost" onClick={() => onAction(row, "closed", null)}>I'm not sure of the date</button>
          <button className="bw-btn small ghost" onClick={() => setMode("choose")}>Back</button>
        </div>
      ) : mode === "limit" ? (
        <div style={{ marginTop: 10, display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
          <span style={{ fontSize: 13 }}>Ask me again after</span>
          <input type="number" min="1" value={limit} onChange={(e) => setLimit(e.target.value)} style={{ ...field, width: 80 }} data-testid={"coverage-limit-" + row.accountId} />
          <span style={{ fontSize: 13 }}>days</span>
          <button className="bw-btn small" data-testid={"coverage-limit-save-" + row.accountId} onClick={() => { onSetLimit(row, Number(limit)); setMode("choose"); }}>Save</button>
          <button className="bw-btn small ghost" onClick={() => setMode("choose")}>Back</button>
        </div>
      ) : (
        <div style={{ marginTop: 10, display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
          {(needs || row.status === "snoozed") && row.actions.map((a) => {
            if (a === "later") return <button key={a} className="bw-btn small ghost" data-testid={"coverage-act-" + row.accountId + "-later"} onClick={() => onAction(row, "later")}>Remind me later</button>;
            if (a === "closed") return <button key={a} className="bw-btn small ghost" data-testid={"coverage-act-" + row.accountId + "-closed"} onClick={() => setMode("closed")}>It's closed</button>;
            if (a === "unchanged") return <button key={a} className="bw-btn small ghost" data-testid={"coverage-act-" + row.accountId + "-unchanged"} onClick={() => onAction(row, "unchanged")}>Nothing has changed</button>;
            return <button key={a} className="bw-btn small" data-testid={"coverage-act-" + row.accountId + "-" + a} onClick={() => onAction(row, a)}>{LABEL[row.group][a]}</button>;
          })}
          {row.group !== "schedule" && row.group !== "policy" && !(row.group === "valued" && !row.limitDays) ? (
            <button className="bw-btn small ghost" data-testid={"coverage-setlimit-" + row.accountId} onClick={() => setMode("limit")}>{row.limitIsOwn ? "Your rule: " : "Rule: "}{rule}</button>
          ) : <span style={{ fontSize: 12, opacity: 0.6 }}>Rule: {rule}</span>}
        </div>
      )}
    </div>
  );
}

export default function CoverageScreen({ view, today, onAction, onSetLimit }) {
  const rows = view.rows, s = view.summary;
  const needs = rows.filter((r) => r.status === "gap" || r.status === "unknown");
  const snoozed = rows.filter((r) => r.status === "snoozed");
  const current = rows.filter((r) => r.status === "current");
  const line = rows.length === 0 ? "Nothing to cover yet. Add an account and it appears here."
    : s.gaps + s.unknown === 0 ? "Everything the app tracks is up to date."
    : (s.gaps + s.unknown) + (s.gaps + s.unknown === 1 ? " thing needs" : " things need") + " a look, out of " + s.total + ".";
  const group = (list) => Object.keys(GROUP_NAME).map((g) => ({ g, items: list.filter((r) => r.group === g) })).filter((x) => x.items.length);
  const section = (title, list, testid) => list.length ? (
    <div style={{ marginTop: 18 }} data-testid={testid}>
      <div style={{ fontSize: 12, textTransform: "uppercase", letterSpacing: 0.6, opacity: 0.65, marginBottom: 8 }}>{title}</div>
      {group(list).map(({ g, items }) => (
        <div key={g}>
          <div style={{ fontSize: 13, fontWeight: 600, margin: "10px 0 6px" }}>{GROUP_NAME[g]}</div>
          {items.map((r) => <Row key={r.accountId} row={r} today={today} onAction={onAction} onSetLimit={onSetLimit} />)}
        </div>
      ))}
    </div>
  ) : null;
  return (
    <div data-testid="coverage-screen">
      <h2 className="bw-h2">What the app sees</h2>
      <p style={{ margin: "0 0 4px" }} data-testid="coverage-summary">{line}</p>
      <p style={{ margin: 0, fontSize: 13, opacity: 0.7 }}>Each account is known by a statement, a reading, a value you typed, a schedule or a policy. When what the app has is older than it should be, it shows here.</p>
      {section("Needs a look", needs, "coverage-needs")}
      {section("Asked to remind you later", snoozed, "coverage-snoozed")}
      {section("Up to date", current, "coverage-current")}
    </div>
  );
}
