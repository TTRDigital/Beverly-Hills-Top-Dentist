/* Constants for the appointment form. public/api/lead.php repeats the field rules: keep them in sync. */

export const attributionKeys = ["utm_source", "utm_medium", "utm_campaign", "utm_term", "utm_content", "gclid", "fbclid"] as const;

export const ATTRIBUTION_STORAGE_KEY = "bh_attribution";

/** Minimum time a human needs to fill the form. Faster submits are treated as suspect. */
export const MIN_FILL_MS = 2500;

/** Where a lead came from, in one word, from the UTM source. */
export function leadSource(utmSource: string, referrer: string): string {
  const s = utmSource.toLowerCase();
  if (s === "chatgpt" || s === "openai") return "chatgpt_ads";
  if (s === "google" || s === "adwords") return "google";
  if (s) return s.slice(0, 40);
  if (/google\./i.test(referrer)) return "google";
  return referrer ? "referral" : "direct";
}
