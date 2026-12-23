# Policy reader: prompt (draft 3, 22 Oct 2026)

Purpose: run by hand in Gemini on a real policy document, and the prompt the app sends (#247, src/insurance/policyPrompt.js). The app also sends a fixed answer shape (src/insurance/policySchema.js); a hand run does not need it.

Draft 3 changes (22 Oct, after a real upload came back with bare values and every single field was dropped):
- Every single field must be {"value", "quote", "page"} (rule 2); durations are {"value","unit","quote","page"}.
- No printed number may be added or calculated; a number in value must appear in its quote (rule 10). Total cover is returned only if printed.
- Not applicable, NA, Nil, None returned as printed (rule 11). Placeholder text such as ZZZ returned as printed (rule 12).
- New: cover.inclusions with sub-limits (rule 13) and cover.exclusions with a kind (rule 14), so the Protection page can show what is covered and not covered. other_limits is only for limits not tied to an inclusion.
- The preamble no longer says to ignore the covers and not-covers lists.

Draft 2 (14 Oct): the policy number is read in full, not last 4. Draft 1 to 2 (from the first Gemini run, #262): quotes carry the printed label; list items are plain objects with one quote per item; payment frequency and due month are separate; auto-debit removed; payment method is the printed wording only; people are one list with role, relation and relation-to; a single printed term is the policy term; payout timing keeps the printed words; the schedule pages are named.

## How to run
1. Same model as the app (gemini-3.6-flash unless changed).
2. Attach the whole PDF (or its page images), paste the prompt. Do not edit it between documents.

## Prompt

```
You are reading one insurance document for a personal finance app. Read EVERY page, including the policy wording pages. Ignore hospital lists, ombudsman lists and marketing text, except for anything in them that fits the fields below. Do NOT ignore the lists of what the policy covers and what it does not cover: they are read into "inclusions" and "exclusions" below.

Return ONLY a JSON object, no other text.

RULES
1. Report only what is printed. Never guess, infer, calculate or use outside knowledge. If a field is not printed, its value is null.
2. EVERY single field (every field below that is not a list) is an object {"value": ..., "quote": "...", "page": N}, never a bare value, even when the answer is obvious. "quote" is the exact words copied from the document (at most 25), and MUST include the printed label next to the value (for example "Policy Term: 20 years", not "20"). If the field is not printed: {"value": null, "quote": null, "page": null}. A value that comes without its quote is shown to the person as unchecked. Fields marked D are {"value": N, "unit": "years", "quote": "...", "page": N}.
3. Items inside a list are plain objects: the item's own fields as plain values, plus ONE "quote" and ONE "page" for the whole item. Do not wrap each sub-field.
4. Dates YYYY-MM-DD. Money: plain number in rupees (no commas, no symbol). Percentages: plain number.
5. Policy number: return it in full, exactly as printed (it stays on the person's own device). Registration number: show only the last 4 characters (replace the rest with X), in the value AND the quote.
6. Do NOT return dates of birth, addresses, phone numbers, emails, customer IDs or member numbers.
7. If two places disagree, return the value from the policy schedule or certificate and list the disagreement under "contradictions".
8. Do not decide whether the policy is active, lapsed or paid up. Do not say whether a premium is auto-debited.
9. If only one number is printed under a "term" label, return it as policy_term and leave premium_paying_term null.
10. Never add, subtract or combine printed numbers. total_cover_printed is only a total that is itself printed as a total; if you would have to add numbers to get it, return null. The number in "value" must appear in its "quote".
11. If the document prints "Not applicable", "NA", "Nil" or "None" for a field, return that word exactly as printed as the value (with its quote), not null. null means the document does not mention the field.
12. If a printed name or relation is placeholder text (such as ZZZ or XXXX), return it exactly as printed. Do not tidy it.
13. INCLUSIONS: list every benefit, cover or expense the policy says it covers, one item each, in "inclusions". Put the limit that belongs to an item (a sub-limit) on that item, copied exactly as printed in limit_as_printed. limit_percent_of_sum_insured and limit_max_amount hold only numbers printed for that item; limit_period holds the printed words ("per day", "any one illness", "per policy period"). A waiting period that applies to an item goes in waiting_period_as_printed. Do not repeat a sub-limit under other_limits.
14. EXCLUSIONS: list every exclusion the document prints, one item each, in "exclusions" (do not merge several into one item). kind is "waiting_period" (not covered until a time has passed), "permanent" (never covered), "conditional" (covered only if a stated condition is met) or "other". detail is what the document says, in at most 25 words. Use the document's own grouping and wording; do not judge or rank. Leave out general legal conditions (free look, fraud, cancellation).

JSON SHAPE (F = {"value": ..., "quote": "...", "page": N})
{
 "document_type": "insurance_policy" | "ulip_fund_statement" | "premium_receipt_only" | "renewal_notice_only" | "other" | "unclear",
 "document_type_reason": "one line",
 "pages_in_document": N,
 "pages_with_policy_schedule": [page numbers],
 "identity": {
   "insurer": F, "product_name": F, "variant_or_plan": F, "policy_number": F,
   "insurance_group": F with value "life" | "health" | "general" | "unclear",
   "insurance_type": F with value "term" | "whole_life" | "endowment" | "money_back" | "ulip" | "annuity_or_pension" | "individual_health" | "family_floater" | "top_up" | "critical_illness" | "motor_car" | "motor_two_wheeler" | "home" | "travel" | "personal_accident" | "other",
   "status_as_printed": F (only if a status word is printed)
 },
 "cover": {
   "sum_assured_or_insured": F (the BASE amount), "total_cover_printed": F,
   "structure": F with value "individual" | "floater" | other words as printed,
   "cover_layers": list of {"name","amount","quote","page"},
   "riders_and_add_ons": list of {"name","opted": true|false,"sum_or_benefit","premium","quote","page"} including ones marked Not opted,
   "deductible": F, "co_payment_percent": F, "room_rent_limit": F,
   "waiting_periods": list of {"name","duration","unit","quote","page"},
   "bonus_or_cumulative_additions": list of {"name","amount_or_percent","as_of_date","quote","page"},
   "inclusions": list of {"name","covered": true|false|null (null when conditional),"limit_as_printed","limit_percent_of_sum_insured","limit_max_amount","limit_period","waiting_period_as_printed","section_reference","quote","page"},
   "exclusions": list of {"name","kind","detail","duration","unit","section_reference","quote","page"},
   "other_limits": list of {"name","value","quote","page"} (only limits that belong to no inclusion)
 },
 "premium": {
   "base_premium": F, "tax_total": F, "total_premium": F, "premium_includes_riders": F with value true|false|null,
   "payment_frequency_as_printed": F (the words printed: Annual, Monthly, Single...),
   "premium_due_month_or_day": F (the due month or date printed, if any),
   "next_due_date": F,
   "premium_paying_term": D (a number of years, or the words "single premium"),
   "grace_period": D,
   "last_premium_due_date": F,
   "payment_method_as_printed": F (the printed wording only, for example "Salary Saving scheme", "ECS", "Online"; no interpretation)
 },
 "term": {
   "start_date": F, "end_date_or_renewal_date": F, "policy_term": D,
   "maturity_date": F, "renewable": F (as stated), "lock_in": D (ULIP only)
 },
 "people": list of {
   "name", "role_as_printed" (Applicant, Proposer, Policyholder, Life Assured, Insured, Nominee, Appointee, Self ...),
   "relation_as_printed", "relation_to_as_printed" (relation to whom, in the words printed, if stated),
   "age", "age_basis": "at_entry" | "on_document_date" | "unstated",
   "share_percent", "insured_with_insurer_since", "quote", "page"
 },
 "benefits_that_pay_out": {
   "death_benefit", "maturity_benefit", "guaranteed_part",
   "declared_bonus_to_date": {"amount","as_of_date"},
   "payout_schedule": list of {"when_as_printed","years_from_commencement","amount","percent_of_sum_assured","kind","quote","page"} (use amount for rupees and percent_of_sum_assured for a percentage; the other stays null),
   "surrender_value": {"amount","as_of_date"}, "fund_value": {"amount","as_of_date"}
 },
 "vehicle": {"make","model","registration_last4","insured_declared_value","no_claim_bonus_percent","cover_type"},
 "home": {"property_type","building_sum_insured","contents_sum_insured"},
 "other_printed_terms": up to 10 of {"label","value","quote","page"} for important printed facts that fit no field above,
 "contradictions": list of {"what","place_1","place_2"},
 "not_found": list of the field names above that are not printed anywhere
}
```

## Short classifier prompt
Unchanged from the app (DOCUMENT_CLASSIFY_SCHEMA, 0.9.9.0). First two pages only.
