/**
 * When a swollen face is an emergency. In rare cases a tooth infection closes the airway, so wherever a service page
 * describes swelling or an abscess, it also says when to go to an emergency room. The sentence is the studio's own, from its page
 * /dentist-near-malibu/.
 *
 * Text in Sanity wins over lib/data, so these exact old words are changed as Sanity is read (lib/sanity/fetch.ts). A text
 * that already mentions an emergency room is shown as it was saved in /cms.
 */
const EMERGENCY =
  "If you have swelling spreading into your face or neck, a fever, or trouble swallowing or breathing, go to an emergency room or call 911. Do not wait for a routine dental call.";

const after = (words: string): [string, string] => [words, `${words} ${EMERGENCY}`];

/** The words in Sanity → the words shown. */
export const EMERGENCY_WORDS: [string, string][] = [
  // Tooth extractions: "Emergency Tooth Extractions" and "Swelling or Abscess"
  after("removing the tooth once the tissue is calmer, and that decision is made on the day."),
  after("Antibiotics may settle the surrounding tissue temporarily but do not address the source."),
  // Root canals: "Swelling or a Recurring Bump on the Gum"
  after("This needs prompt attention rather than watchful waiting."),
  // Wisdom teeth: "Pain, Swelling or a Bad Taste at the Back". A swollen cheek is a swollen face, so it can't ask for an examination here and for an emergency room in the next sentence.
  [
    "swelling in the cheek or jaw, or a persistent bad taste from that area all warrant an examination. These are the everyday symptoms patients notice before anything more serious develops.",
    `a swollen gum there, or a persistent bad taste from that area all warrant an examination. ${EMERGENCY}`,
  ],
];

/** Anything read from Sanity, with the words above in place. */
export function withEmergencyWords<T>(value: T): T {
  if (typeof value === "string") {
    if (/emergency room/i.test(value)) return value;
    return EMERGENCY_WORDS.reduce((text, [old, now]) => text.replace(old, now), value as string) as T;
  }
  if (Array.isArray(value)) return value.map(withEmergencyWords) as T;
  if (value && typeof value === "object") return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, withEmergencyWords(v)])) as T;
  return value;
}
