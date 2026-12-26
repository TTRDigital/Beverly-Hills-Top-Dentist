/**
 * Old words and links that Sanity may still hold, mended as they are read (lib/content.ts), because a value in Sanity wins
 * over lib/data. Only these exact ones: any other text saved in /cms stays as it is.
 */

/** The studio's Google listing without its last piece opens an empty map: Google finds the listing by it. */
const LISTING = "!1s0x80c2bb639f83cb85:0xfacde87966461c7f!8m2!3d34.0684016!4d-118.4050211";
const LISTING_ID = "!16s%2Fg%2F11jy9j48sc";

export const mendMapsLink = (href: string) => (href.includes(LISTING) && !href.includes("!16s") ? href.replace(LISTING, LISTING + LISTING_ID) : href);

const WORDS: [string, string][] = [
  // /blog/night-guards-hollywood/: remarks about this website, not for patients.
  ["The studio does not list night guard insurance details or fees online. Coverage", "Coverage"],
  ["The studio does not list night guard insurance details online. Coverage", "Coverage"],
];

export const mendWords = (text: string) => WORDS.reduce((t, [from, to]) => t.replace(from, to), text);

/** The Dental Bridges description was cut off in the middle of a sentence. It also shows as the line in the blog's related-page box. */
const CUT_OFF = "completed in a few weeks rather than a";

export const mendDescription = (text: string) => (text.trimEnd().endsWith(CUT_OFF) ? `${text.trimEnd().slice(0, -" rather than a".length)}.` : text);
