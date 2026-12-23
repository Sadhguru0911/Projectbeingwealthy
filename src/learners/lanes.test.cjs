// Unit tests for src/learners/lanes.js (backlog 310). Run: node src/learners/lanes.test.cjs
(async () => {
const { LANES, STANCE, laneOf, stanceOf } = await import("./lanes.js");
let pass = 0, fail = 0;
const check = (label, got, want) => { const ok = JSON.stringify(got) === JSON.stringify(want); if (ok) pass++; else { fail++; console.log("FAIL:", label, "\n  expected:", JSON.stringify(want), "\n  actual:  ", JSON.stringify(got)); } };

// Learner findings
check("L40 is a threat", laneOf({ learner: "L40", action: { act: "cashflow" } }), "B");
check("L41, L42, L44, L45 are threats", ["L41", "L42", "L44", "L45"].map((l) => laneOf({ learner: l })), ["B", "B", "B", "B"]);
check("idle cash L16 is a threat (user, 17 Oct)", laneOf({ learner: "L16" }), "B");
check("no emergency goal L27 protects", laneOf({ learner: "L27" }), "C");
check("emergency money in the bank L28 protects", laneOf({ learner: "L28" }), "C");
// Candidates without a learner id
check("free cash to park is a threat (idle cash)", laneOf({ inlineType: "freeCash" }), "B");
check("a question answered in place is a question", ["household", "priority", "familyConfirm", "nameConfirm", "profileQ", "staleAccount", "yearlyCheck", "cashBuffer"].map((t) => laneOf({ inlineType: t })), Array(8).fill("questions"));
check("a knowledge item (add a statement) is a question", laneOf({ id: "k1", action: { act: "addStatement" } }), "questions");
check("a cash dip is an alert", laneOf({ why: "lowest" }), "alerts");
check("a card bill due is an alert", laneOf({ why: "card" }), "alerts");
check("a goal behind its plan is a threat", laneOf({ why: "goal" }), "B");
check("an explicit lane wins over every other signal", laneOf({ lane: "alerts", inlineType: "profileQ", learner: "L40" }), "alerts");
check("a candidate it cannot place has no lane (never hidden)", laneOf({ id: null, title: "x" }), null);
check("nothing in, nothing out", laneOf(null), null);
// Stance
check("lane findings are flagged", ["L40", "L27", "L16"].map((l) => stanceOf({ learner: l })), ["flagged", "flagged", "flagged"]);
check("alerts and questions carry no stance", [stanceOf({ why: "lowest" }), stanceOf({ inlineType: "profileQ" }), stanceOf({ id: "k" })], [null, null, null]);
check("a finding that cannot be placed has no stance", stanceOf({ title: "x" }), null);
check("constants", [LANES.BUILD, LANES.THREAT, LANES.PROTECT, STANCE.FLAGGED, STANCE.IN_PLACE, STANCE.NEEDS_HISTORY], ["A", "B", "C", "flagged", "inPlace", "needsHistory"]);

console.log(pass + " passed, " + fail + " failed");
process.exit(fail ? 1 : 0);
})();
