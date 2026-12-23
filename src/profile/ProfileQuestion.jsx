import { useState } from "react";

/** One profile question card body (backlog #189). The title and the "why we ask" line are shown by the Home card around it;
 *  this renders the input for the question's form and returns a plain answer: {dob}|{age}|{untilDate}|{untilAge}|{year}|{choice}. Reuses Home's hv2 styles. */
const field = { padding: "8px 10px", borderRadius: 6, border: "1px solid #A9A08A", fontFamily: "inherit", fontSize: 14 };

export default function ProfileQuestion({ item, onAnswer, onSkip, onNever, onCancel }) {
  const f = item.form, t = f.input.type;
  const [mode, setMode] = useState(f.form === "confirm" ? "confirm" : "enter");
  const [a, setA] = useState(""), [d, setD] = useState(""), [useAge, setUseAge] = useState(false), [picked, setPicked] = useState([]), [d2, setD2] = useState(""), [stopping, setStopping] = useState(false);
  const save = (raw) => onAnswer(raw);
  let body = null;
  if (f.form === "confirm" && mode === "confirm") {
    body = (
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        <button className="hv2-btn" style={{ marginTop: 0 }} data-testid="pq-yes" onClick={() => (t === "choice" ? save({ choice: f.suggestion }) : save(f.suggestion))}>Yes</button>
        <button className="hv2-chip" data-testid="pq-change" onClick={() => setMode("enter")}>{f.changeLabel || "No"}</button>
      </div>
    );
  } else if (t === "choice") {
    body = <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>{f.input.options.map((o) => <button key={o.id} className="hv2-chip" data-testid={"pq-" + o.id} onClick={() => save({ choice: o.id })}>{o.label}</button>)}</div>;
  } else {
    const num = (v, lo, hi) => { const n = Number(v); return Number.isFinite(n) && n >= lo && n <= hi ? Math.round(n) : null; };
    const row = (input, ok, raw) => (
      <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>{input}<button className="hv2-btn" style={{ marginTop: 0 }} data-testid="pq-save" disabled={!ok} onClick={() => ok && save(raw)}>Save</button></div>
    );
    if (t === "dobOrAge") {
      body = (
        <div>
          {useAge
            ? row(<input data-testid="pq-age" type="number" placeholder="Your age" value={a} onChange={(e) => setA(e.target.value)} style={{ ...field, width: 110 }} />, num(a, 18, 100) !== null, { age: num(a, 18, 100) })
            : row(<input data-testid="pq-dob" type="date" value={d} max={new Date().toISOString().slice(0, 10)} onChange={(e) => setD(e.target.value)} style={field} />, !!d, { dob: d })}
          <button className="hv2-link" style={{ fontSize: 12, marginTop: 6 }} onClick={() => setUseAge(!useAge)}>{useAge ? "Use my date of birth" : "I'd rather give my age"}</button>
        </div>
      );
    } else if (t === "age") {
      body = row(<input data-testid="pq-age" type="number" placeholder={f.input.suggestion ? "e.g. " + f.input.suggestion : "Age"} value={a} onChange={(e) => setA(e.target.value)} style={{ ...field, width: 110 }} />, num(a, 18, 100) !== null, f.id === "P21" ? { untilAge: num(a, 18, 100) } : { age: num(a, 18, 100) });
    } else if (t === "multi") {
      const toggle = (o) => setPicked((cur) => (o.exclusive ? (cur.includes(o.id) ? [] : [o.id]) : cur.includes(o.id) ? cur.filter((x) => x !== o.id) : [...cur.filter((x) => !f.input.options.find((y) => y.id === x && y.exclusive), ), o.id]));
      body = (
        <div>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>{f.input.options.map((o) => <button key={o.id} className="hv2-chip" aria-pressed={picked.includes(o.id)} style={picked.includes(o.id) ? { background: "var(--ink)", color: "var(--paper)" } : undefined} data-testid={"pq-" + o.id} onClick={() => toggle(o)}>{o.label}</button>)}</div>
          <button className="hv2-btn" style={{ marginTop: 8 }} data-testid="pq-save" disabled={!picked.length} onClick={() => save({ choices: picked })}>Save</button>
        </div>
      );
    } else if (t === "twoDays") {
      const day = (v) => { const n = Number(v); return Number.isInteger(n) && n >= 1 && n <= 31 ? n : null; };
      body = (
        <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
          <input data-testid="pq-billday" type="number" placeholder="Bill date (1-31)" value={a} onChange={(e) => setA(e.target.value)} style={{ ...field, width: 150 }} />
          <input data-testid="pq-dueday" type="number" placeholder="Due date (1-31)" value={d2} onChange={(e) => setD2(e.target.value)} style={{ ...field, width: 150 }} />
          <button className="hv2-btn" style={{ marginTop: 0 }} data-testid="pq-save" disabled={day(a) === null || day(d2) === null} onClick={() => save({ statementDay: day(a), dueDay: day(d2) })}>Save</button>
        </div>
      );
    } else if (t === "year") {
      body = row(<input data-testid="pq-year" type="number" placeholder="Year, e.g. 2018" value={a} onChange={(e) => setA(e.target.value)} style={{ ...field, width: 150 }} />, num(a, 1980, 2100) !== null, { year: num(a, 1980, 2100) });
    } else if (t === "dateOrAge") {
      body = (
        <div>
          {useAge
            ? row(<input data-testid="pq-age" type="number" placeholder="Age" value={a} onChange={(e) => setA(e.target.value)} style={{ ...field, width: 110 }} />, num(a, 18, 100) !== null, { untilAge: num(a, 18, 100) })
            : row(<input data-testid="pq-date" type="date" value={d} onChange={(e) => setD(e.target.value)} style={field} />, !!d, { untilDate: d })}
          <button className="hv2-link" style={{ fontSize: 12, marginTop: 6 }} onClick={() => setUseAge(!useAge)}>{useAge ? "Give a date instead" : "Give an age instead"}</button>
        </div>
      );
    }
  }
  return (
    <div style={{ marginTop: 4 }} data-testid={"pq-" + item.k}>
      {body}
      {onCancel ? (
        <div style={{ display: "flex", gap: 14, marginTop: 8 }}><button className="hv2-link" style={{ fontSize: 12 }} data-testid="pq-cancel" onClick={onCancel}>Cancel</button></div>
      ) : stopping ? (
        <div style={{ marginTop: 10, padding: 10, border: "1px solid #A9A08A", borderRadius: 6 }} data-testid="pq-stop-box">
          <div style={{ fontSize: 13 }}><strong>Why we ask:</strong> {item.form.why}</div>
          <div style={{ fontSize: 13, marginTop: 6 }}>You can answer this any time in Settings, under Your profile.</div>
          <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
            <button className="hv2-chip" data-testid="pq-keep" onClick={() => setStopping(false)}>Keep asking</button>
            <button className="hv2-chip" data-testid="pq-stop" onClick={onNever}>Stop asking</button>
          </div>
        </div>
      ) : (
        <div style={{ display: "flex", gap: 14, marginTop: 8 }}>
          <button className="hv2-link" style={{ fontSize: 12 }} data-testid="pq-skip" onClick={onSkip}>Skip for now</button>
          {(item.skips || 0) >= 2 && <button className="hv2-link" style={{ fontSize: 12 }} data-testid="pq-never" onClick={() => setStopping(true)}>Stop asking</button>}
        </div>
      )}
    </div>
  );
}
