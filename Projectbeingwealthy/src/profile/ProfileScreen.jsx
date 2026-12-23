import { useState } from "react";
import { HOUSE, ChoiceGrid, OnbStyle, PriorityPicker } from "../onboarding/OnboardingFlow.jsx";
import ProfileQuestion from "./ProfileQuestion.jsx";
import { fmtDate } from "./view.js";

/** Settings > Your profile (backlog #278). Shows every built profile question with the answer, where it came from, when, and its status.
 *  A question is answered, changed or removed here with the same card Home uses; a stopped or snoozed question can be answered at any time.
 *  Pure presentation: App passes `view` (from profileView) and the handlers. */
const CARD = "#F9F7F1", INK = "#21262B", INK_SOFT = "#57616B", LINE = "#D3CAB5", LINE_STRONG = "#A9A08A", TEAL = "#2E6659", OCHRE = "#A8703A";
const PILL = { answered: "Answered", confirmed: "Confirmed", worked_out: "Worked out from your data", waiting_confirm: "Waiting for your confirmation", stopped: "You chose not to be asked", snoozed: "Asking again later", waiting: "Not answered yet", not_yet: "Not asked yet", not_enough: "Not enough data yet" };
const RELATIONS = [["partner", "Partner or spouse"], ["children", "Child"], ["parents", "Parent"], ["other", "Someone else"]];
const PRESETS = [50000, 100000, 200000, 300000];

function CushionEditor({ onSave }) {
  const [custom, setCustom] = useState("");
  return (
    <div style={{ marginTop: 6 }}>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 8 }}>
        {PRESETS.map((p) => <button key={p} className="hv2-chip" onClick={() => onSave(p)}>{"₹" + p.toLocaleString("en-IN")}</button>)}
      </div>
      <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
        <input type="number" data-testid="pcushion-input" placeholder="A different amount" value={custom} onChange={(e) => setCustom(e.target.value)} style={{ flex: 1, padding: "8px 10px", borderRadius: 6, border: "1px solid " + LINE_STRONG, fontFamily: "inherit", fontSize: 13, background: CARD }} />
        <button className="hv2-btn" style={{ marginTop: 0 }} data-testid="pcushion-set" onClick={() => { const v = Number(custom); if (v > 0) onSave(v); }}>Set</button>
      </div>
    </div>
  );
}

function Row({ row, open, setOpen, h, household }) {
  const [sel, setSel] = useState(row.value || []);
  const [hh, setHh] = useState(household || { me: true });
  const isOpen = open === row.k, close = () => setOpen(null);
  const stat = row.status, askLabel = stat === "answered" || stat === "confirmed" || stat === "worked_out" ? "Change" : stat === "waiting_confirm" ? "Review" : "Answer";
  const fromGoal = row.source === "goal";
  let editor = null;
  if (isOpen && row.kind === "question") editor = <ProfileQuestion item={row.item} onAnswer={(raw) => { h.onAnswer(row.item, raw); close(); }} onCancel={close} />;
  if (isOpen && row.kind === "household") editor = (
    <div><div className="onb-root embed"><OnbStyle /><ChoiceGrid options={HOUSE} isSelected={(k) => !!hh[k]} disabledKey="me" onToggle={(k) => setHh({ ...hh, [k]: !hh[k] })} /></div>
      <button className="hv2-btn" data-testid="phh-save" onClick={() => { h.onSetHousehold(hh); h.onConfirmHousehold(); close(); }}>Save</button> <button className="hv2-link" onClick={close}>Cancel</button></div>
  );
  if (isOpen && row.kind === "priorities") editor = (
    <div><div className="onb-root embed"><OnbStyle /><PriorityPicker value={sel} onChange={setSel} /></div>
      <button className="hv2-btn" data-testid="pprio-save" disabled={!sel.length} onClick={() => { h.onSetPriorities(sel); close(); }}>Save</button> <button className="hv2-link" onClick={close}>Cancel</button></div>
  );
  if (isOpen && row.kind === "cushion") editor = <div><CushionEditor onSave={(n) => { h.onSetCashBuffer(n); close(); }} /><button className="hv2-link" onClick={close}>Cancel</button></div>;
  const canEdit = row.kind === "question" || row.kind === "household" || row.kind === "priorities" || row.kind === "cushion";
  return (
    <div style={{ padding: "12px 0", borderTop: "1px solid " + LINE }} data-testid={"prow-" + row.k} data-status={stat}>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
        <div style={{ flex: "1 1 260px", minWidth: 0 }}>
          <div style={{ fontSize: 14.5, fontWeight: 600 }}>{row.num && <span data-testid={"pnum-" + row.k} style={{ fontSize: 12, fontWeight: 600, color: INK_SOFT, marginRight: 8, letterSpacing: 0.3 }}>{row.num}</span>}{row.title}</div>
          <div style={{ fontSize: 14, marginTop: 3, color: row.answer ? INK : INK_SOFT }} data-testid={"pans-" + row.k}>{row.answer || (row.kind === "names" ? "None confirmed yet" : "No answer yet")}</div>
          <div style={{ fontSize: 12, color: INK_SOFT, marginTop: 3 }}>
            {[row.sourceText, row.at && stat !== "snoozed" ? fmtDate(row.at) : null, stat === "snoozed" ? "Asking again on " + fmtDate(row.at) : null, row.because].filter(Boolean).join(" · ")}
          </div>
          {row.printed && <div style={{ fontSize: 12, color: INK_SOFT, marginTop: 2 }}>Printed as &ldquo;{row.printed}&rdquo; on your policy</div>}
        </div>
        <div style={{ textAlign: "right" }}>
          <span className="hv2-pill" data-testid={"pstat-" + row.k} style={stat === "waiting_confirm" || stat === "worked_out" ? { color: OCHRE, borderColor: OCHRE } : stat === "answered" || stat === "confirmed" ? { color: TEAL, borderColor: TEAL } : undefined}>{PILL[stat]}</span>
        </div>
      </div>
      {!isOpen && (
        <div style={{ display: "flex", gap: 14, marginTop: 6, flexWrap: "wrap", alignItems: "center" }}>
          {canEdit && !fromGoal && <button className="hv2-btn" style={{ marginTop: 0, padding: "6px 12px" }} data-testid={"popen-" + row.k} onClick={() => setOpen(row.k)}>{askLabel}</button>}
          {row.kind === "question" && row.canRemove && <button className="hv2-link" data-testid={"premove-" + row.k} onClick={() => h.onRemove(row.k)}>Remove my answer</button>}
          {row.kind === "names" && (row.candidates || []).map((n) => (
            <span key={n} style={{ display: "inline-flex", gap: 8, alignItems: "center", fontSize: 13 }}>Is {n} your name?
              <button className="hv2-chip" data-testid={"pname-yes-" + n} onClick={() => h.onNameAnswer(n, true)}>Yes</button>
              <button className="hv2-chip" data-testid={"pname-no-" + n} onClick={() => h.onNameAnswer(n, false)}>No, someone else</button></span>
          ))}
          {row.kind === "person" && (
            <span style={{ display: "inline-flex", gap: 8, alignItems: "center", flexWrap: "wrap", fontSize: 13 }}>
              {stat === "waiting_confirm" && !row.doubt && <button className="hv2-chip" data-testid={"pperson-yes-" + row.id} onClick={() => h.onFamilyConfirm(row.id)}>Yes, that is right</button>}
              {row.doubt || stat === "confirmed" ? <span>Related to you as:</span> : <span>or:</span>}
              {RELATIONS.map(([r, l]) => <button key={r} className={"hv2-chip" + (row.relation === r && stat === "confirmed" ? " sel" : "")} data-testid={"pperson-" + r + "-" + row.id} onClick={() => h.onFamilyRelation(row.id, r)}>{l}</button>)}
            </span>
          )}
        </div>
      )}
      {editor && <div style={{ marginTop: 8 }} data-testid={"peditor-" + row.k}>{editor}</div>}
    </div>
  );
}

export default function ProfileScreen({ view, household, handlers }) {
  const [open, setOpen] = useState(null);
  const c = view.counts;
  return (
    <div className="profile-v2" data-testid="profile-screen">
      <style>{`
        .profile-v2 .hv2-btn { font-family: inherit; font-size: 13px; font-weight: 600; padding: 9px 16px; border-radius: 6px; border: 1px solid ${INK}; background: ${INK}; color: ${CARD}; cursor: pointer; margin-top: 10px; }
        .profile-v2 .hv2-btn:hover { background: ${TEAL}; border-color: ${TEAL}; }
        .profile-v2 .hv2-btn:disabled { opacity: 0.45; cursor: default; }
        .profile-v2 .hv2-chip { font-family: inherit; font-size: 12.5px; padding: 6px 12px; border-radius: 16px; border: 1px solid ${LINE_STRONG}; background: ${CARD}; color: ${INK}; cursor: pointer; }
        .profile-v2 .hv2-chip:hover { border-color: ${TEAL}; color: ${TEAL}; }
        .profile-v2 .hv2-chip.sel { background: ${TEAL}; border-color: ${TEAL}; color: ${CARD}; }
        .profile-v2 .hv2-link { background: none; border: none; padding: 4px 0; font: inherit; font-size: 13px; color: ${TEAL}; text-decoration: underline; cursor: pointer; }
        .profile-v2 .hv2-pill { display: inline-block; font-size: 12px; padding: 3px 11px; border-radius: 16px; border: 1px solid ${LINE_STRONG}; color: ${INK_SOFT}; }
        .profile-v2 .pv-card { background: ${CARD}; border: 1px solid ${LINE}; border-radius: 12px; padding: 18px 22px; margin-bottom: 16px; }
      `}</style>
      <p style={{ fontSize: 14, color: INK_SOFT, margin: "0 0 14px" }} data-testid="profile-summary">
        Everything the app has learned about you, other than your money. {c.answered} answered, {c.waiting_confirm} waiting for your confirmation, {c.worked_out} worked out from your data, {c.open} not answered yet. It stays on this device.
      </p>
      {view.sections.map((s) => (
        <div className="pv-card" key={s.id} data-testid={"psec-" + s.id}>
          <h3 style={{ fontFamily: "'Fraunces', serif", fontSize: 18, margin: "0 0 4px" }}>{s.title}</h3>
          {s.rows.length === 0 && <p style={{ fontSize: 13, color: INK_SOFT, margin: "6px 0 0" }}>Nothing to ask here yet.</p>}
          {s.rows.map((r) => <Row key={r.k + (r.kind === "priorities" ? (r.value || []).join(",") : "")} row={r} open={open} setOpen={setOpen} h={handlers} household={household} />)}
        </div>
      ))}
    </div>
  );
}
