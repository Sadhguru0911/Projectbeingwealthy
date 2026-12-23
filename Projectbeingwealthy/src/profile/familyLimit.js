/**
 * Whose accounts the app will hold (A5; decision D13, 14 Dec 2026).
 * The free plan holds one person: the one using the app. Another person's accounts are a premium feature, and the Family plan is
 * not sold until the profile switcher ships, so for now nobody can add a second person. When it ships, this is the one place to change.
 * Pure.
 */
export const FAMILY_PROFILES_AVAILABLE = false;

/** May another person's accounts be added on this plan? `tier` is "free", "licensed" or "premium". */
export function canAddAnotherPerson(tier) { return FAMILY_PROFILES_AVAILABLE && tier === "premium"; }
