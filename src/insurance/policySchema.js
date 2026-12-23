/** The shape Gemini is asked to answer in (structured output), so every single field arrives as {value, quote, page}. Pure data.
 *  Values are strings or numbers as the document prints them; readPolicy cleans them (money, dates, durations) and drops what is the wrong kind.
 *  If Gemini refuses this schema (HTTP 400) the reader sends the same prompt without it (see PolicyReader.jsx), so a schema fault never stops a read. */
const n = (type, extra) => ({ type, nullable: true, ...(extra || {}) });
const STR = n("STRING"), NUM = n("NUMBER"), INT = n("INTEGER"), BOOL = n("BOOLEAN");
const obj = (properties) => ({ type: "OBJECT", nullable: true, properties });
const arr = (properties) => ({ type: "ARRAY", nullable: true, items: { type: "OBJECT", properties } });
const F = obj({ value: STR, quote: STR, page: INT });          // a single field
const D = obj({ value: STR, unit: STR, quote: STR, page: INT }); // a duration
const Q = { quote: STR, page: INT };                            // what every list item carries

export const POLICY_SCHEMA = {
  type: "OBJECT",
  properties: {
    document_type: STR, document_type_reason: STR, pages_in_document: INT, pages_with_policy_schedule: { type: "ARRAY", nullable: true, items: { type: "INTEGER" } },
    identity: obj({ insurer: F, product_name: F, variant_or_plan: F, policy_number: F, insurance_group: F, insurance_type: F, status_as_printed: F }),
    cover: obj({
      sum_assured_or_insured: F, total_cover_printed: F, structure: F, deductible: F, co_payment_percent: F, room_rent_limit: F,
      cover_layers: arr({ name: STR, amount: NUM, ...Q }),
      riders_and_add_ons: arr({ name: STR, opted: BOOL, sum_or_benefit: STR, premium: NUM, ...Q }),
      waiting_periods: arr({ name: STR, duration: STR, unit: STR, ...Q }),
      bonus_or_cumulative_additions: arr({ name: STR, amount_or_percent: STR, as_of_date: STR, ...Q }),
      inclusions: arr({ name: STR, covered: BOOL, limit_as_printed: STR, limit_percent_of_sum_insured: NUM, limit_max_amount: NUM, limit_period: STR, waiting_period_as_printed: STR, section_reference: STR, ...Q }),
      exclusions: arr({ name: STR, kind: STR, detail: STR, duration: STR, unit: STR, section_reference: STR, ...Q }),
      other_limits: arr({ name: STR, value: STR, ...Q }),
    }),
    premium: obj({ base_premium: F, tax_total: F, total_premium: F, premium_includes_riders: F, payment_frequency_as_printed: F, premium_due_month_or_day: F, next_due_date: F, premium_paying_term: D, grace_period: D, last_premium_due_date: F, payment_method_as_printed: F }),
    term: obj({ start_date: F, end_date_or_renewal_date: F, policy_term: D, maturity_date: F, renewable: F, lock_in: D }),
    people: arr({ name: STR, role_as_printed: STR, relation_as_printed: STR, relation_to_as_printed: STR, age: INT, age_basis: STR, share_percent: NUM, insured_with_insurer_since: STR, ...Q }),
    benefits_that_pay_out: obj({
      death_benefit: STR, maturity_benefit: STR, guaranteed_part: STR,
      declared_bonus_to_date: obj({ amount: NUM, as_of_date: STR }), surrender_value: obj({ amount: NUM, as_of_date: STR }), fund_value: obj({ amount: NUM, as_of_date: STR }),
      payout_schedule: arr({ when_as_printed: STR, years_from_commencement: NUM, amount: NUM, percent_of_sum_assured: NUM, kind: STR, ...Q }),
    }),
    vehicle: obj({ make: STR, model: STR, registration_last4: STR, insured_declared_value: NUM, no_claim_bonus_percent: NUM, cover_type: STR }),
    home: obj({ property_type: STR, building_sum_insured: NUM, contents_sum_insured: NUM }),
    other_printed_terms: arr({ label: STR, value: STR, ...Q }),
    contradictions: arr({ what: STR, place_1: STR, place_2: STR }),
    not_found: { type: "ARRAY", nullable: true, items: { type: "STRING" } },
  },
};
