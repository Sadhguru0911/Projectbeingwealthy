// The retirement page's numbers: have at retirement, shortfall, how long it lasts, the by-age series, and the "retire later" fix.
const assert = require("assert"); const path = require("path"); const { execSync } = require("child_process");
const out = "/tmp/ret_view_bundle.cjs";
execSync(`NODE_PATH=/home/claude/.npm-global/lib/node_modules /opt/npm-tools/node_modules/.bin/esbuild ${path.join(__dirname, "retirement.js")} --bundle --format=cjs --platform=node --outfile=${out} --log-level=error`);
const R = require(out); let pass = 0;
const t = (name, fn) => { try { fn(); pass++; console.log("ok  :", name); } catch (e) { console.log("FAIL:", name, e.message); process.exitCode = 1; } };
const base = { age: 35, retireAge: 60, planAge: 90, monthlySpendToday: 60000, inflationPct: 6, returnBeforePct: 10, returnAfterPct: 8, cushion: "medium", savedToday: 1200000, otherIncome: [], oneTimeExpenses: [] };
t("with nothing put in, the money at retirement is what is held, grown", () => { const v = R.retirementView(base, { monthly: 0 }); assert(Math.abs(v.have - 1200000 * Math.pow(1.1, 25)) < 5); });
t("saving the needed monthly amount closes the gap", () => { const v0 = R.retirementView(base, {}); const v = R.retirementView(base, { monthly: v0.needFlat }); assert(v.short < 1, v.short); });
t("a smaller amount leaves a shortfall, which the page reports as behind", () => { const v = R.retirementView(base, { monthly: 1000 }); assert(v.short > 0 && v.behind); });
t("the series runs from now to the planning age without a gap", () => { const v = R.retirementView(base, { monthly: 30000 }); assert.strictEqual(v.points[0].age, 35); assert.strictEqual(v.points[v.points.length - 1].age, 90); for (let i = 1; i < v.points.length; i++) assert.strictEqual(v.points[i].age, v.points[i - 1].age + 1); });
t("money held at retirement age is the pivot of the series", () => { const v = R.retirementView(base, { monthly: 30000 }); const p = v.points.find((x) => x.age === 60); assert(Math.abs(p.v - v.have) < 1); });
t("a small amount of money runs out before the planning age", () => { const v = R.retirementView(base, { monthly: 0 }); assert(v.lasts < 90 && v.runsOut); });
t("retiring later helps: the earliest age where the same monthly amount is enough", () => { const ra = R.laterRetireAge(base, { monthly: 30000 }); assert(ra === null || ra > 60); if (ra) assert(!R.retirementView({ ...base, retireAge: ra }, { monthly: 30000 }).behind && R.retirementView({ ...base, retireAge: ra - 1 }, { monthly: 30000 }).behind); });
t("a yearly raise lets the start be lower", () => { const a = R.retirementView(base, { stepUp: 10 }); assert(a.needStart < a.needFlat); });
t("age now moves on with time and does not go backwards", () => { const g = { createdAt: Date.parse("2020-01-01"), retirement: { ageAtStart: 35 } }; assert.strictEqual(R.ageNowOf(g, "2023-03-01"), 38); assert.strictEqual(R.ageNowOf({ ...g, retirement: { ageAtStart: 40, planMadeOn: "2023-03-01" } }, "2023-03-02"), 40); assert.strictEqual(R.ageNowOf(g, "2019-01-01"), 35); });
console.log(pass + " passed");
