const { build } = require("../personas/rohan.cjs"), { measure } = require("./engine.cjs");
(async () => { for (const v of ["none", "goal"]) { const l = build({ emergency: v }), m = await measure(l); console.log(v, m.threats.map((f) => f.id + ": " + f.body).join("\n  "), "\n  cover series", JSON.stringify(m.idleSeries.map((x) => [x.date, x.coverMonths]))); } })();
