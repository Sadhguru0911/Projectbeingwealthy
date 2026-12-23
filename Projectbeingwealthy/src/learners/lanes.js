/** Which Act lane a Home finding belongs to, and what it says about the person's position (backlog 310, 318). Pure.
 *  Lanes: "alerts" and "questions" are the live strip on top of Act (not part of the inbox); "A" is what is building wealth, "B" what is threatening it, "C" what is protecting it.
 *  A finding goes where it says, never judged against an outside benchmark.
 *  Stance: a finding that reaches Home is one a check flagged, so every lane finding is "flagged". The other two results of a check (in place, needs history) belong to the progress line (backlog 318) and are not made here.
 *  Alerts and questions carry no stance. */
export const LANES = { ALERTS: "alerts", QUESTIONS: "questions", BUILD: "A", THREAT: "B", PROTECT: "C" };
export const STANCE = { FLAGGED: "flagged", IN_PLACE: "inPlace", NEEDS_HISTORY: "needsHistory" };

/** The learner findings. L44 mixes income and payment changes in one card, so it stays in B until it is split (the income side goes to A, decided 17 Oct). */
export const LEARNER_LANE = { L16: LANES.THREAT, L27: LANES.PROTECT, L28: LANES.PROTECT, L40: LANES.THREAT, L41: LANES.THREAT, L42: LANES.THREAT, L44: LANES.THREAT, L45: LANES.THREAT };

const LIVE_WHY = { lowest: true, card: true }; // a cash dip and a card bill due come from the live forecast

/** c: a Home candidate ({ lane?, learner?, inlineType?, id?, why?, action? }). Returns a lane, or null when it cannot be placed (the caller must not hide such a finding). */
export function laneOf(c) {
  if (!c) return null;
  if (c.lane) return c.lane;
  if (c.learner && LEARNER_LANE[c.learner]) return LEARNER_LANE[c.learner];
  if (c.inlineType === "freeCash") return LANES.THREAT; // free cash the person could park: idle cash is a threat (decided 17 Oct)
  if (c.inlineType) return LANES.QUESTIONS; // anything answered in place is a question
  if (c.id) return LANES.QUESTIONS; // a knowledge item: add a statement, a policy, an account
  if (c.why === "goal") return LANES.THREAT; // a goal running behind its own plan
  if (c.why && LIVE_WHY[c.why]) return LANES.ALERTS;
  return null;
}

export function stanceOf(c) {
  const l = laneOf(c);
  return l === LANES.BUILD || l === LANES.THREAT || l === LANES.PROTECT ? STANCE.FLAGGED : null;
}
