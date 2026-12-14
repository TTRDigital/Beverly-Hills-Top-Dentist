/*
 * How a TTR OS page (seoPage, app/(site)/[slug]/page.tsx) lays out its sections (TTR-4316, Kia, Dec 14: same words, a richer
 * design from the site's own home and about blocks). Pure, so the tests can check it. Nothing here changes a word: it only
 * decides where each section's own text sits and which of the practice's photos goes beside it.
 */
import type { BodyItem, BodySection } from "./seo-page.ts";

/** A run of short items shown as cards (the home card grid): questions, steps or list items. */
export type CardRun = { before: BodyItem[]; cards: string[]; numbered: boolean; after: BodyItem[] };

const LIST = /^- /;
const NUMBER = /^\d+\. /;
/** A short question on its own line, as TTR OS writes "Questions worth asking" lists. */
const isQuestion = (t: string) => t.length <= 180 && /\?\s*$/.test(t) && !/^#{2,3} /.test(t) && !LIST.test(t) && !NUMBER.test(t);

/**
 * The section's longest run of three or more short questions, bullet items or numbered steps, with the text before and after
 * it, or null. Card text is the item's own words (a bullet's "- " or a step's "1. " marker is dropped; steps keep their order).
 */
export function cardRun(items: BodyItem[]): CardRun | null {
  let best: { at: number; len: number; kind: "q" | "ul" | "ol" } | null = null;
  const kindOf = (i: BodyItem): "q" | "ul" | "ol" | null =>
    i.kind !== "text" ? null : LIST.test(i.text) ? "ul" : NUMBER.test(i.text) ? "ol" : isQuestion(i.text) ? "q" : null;
  for (let at = 0; at < items.length; ) {
    const kind = kindOf(items[at]);
    if (!kind) {
      at++;
      continue;
    }
    let end = at + 1;
    while (end < items.length && kindOf(items[end]) === kind) end++;
    if (end - at >= 3 && (!best || end - at > best.len)) best = { at, len: end - at, kind };
    at = end;
  }
  if (!best) return null;
  const run = items.slice(best.at, best.at + best.len) as { kind: "text"; text: string }[];
  return {
    before: items.slice(0, best.at),
    cards: run.map((i) => i.text.replace(LIST, "").replace(NUMBER, "")),
    numbered: best.kind === "ol",
    after: items.slice(best.at + best.len),
  };
}

export type SectionLayout =
  | { kind: "cards"; run: CardRun }
  | { kind: "photo"; side: "left" | "right"; photo: number }
  | { kind: "band"; photo: number }
  | { kind: "tinted" };

/** A small stable number from a page's address: neighbouring pages start their photo rotation at different photos. */
export function seed(slug: string): number {
  let h = 0;
  for (const ch of slug) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return h;
}

const textOf = (items: BodyItem[]) => items.map((i) => (i.kind === "text" ? i.text : "")).join(" ");
/** Short enough to read over a photo, like the home "Thirty Years" band: no lists, under about 650 characters. */
const fitsBand = (items: BodyItem[]) => items.every((i) => i.kind === "text" && !LIST.test(i.text) && !NUMBER.test(i.text) && !/^#{2,3} /.test(i.text)) && textOf(items).length <= 650;

/**
 * Each section's layout, in order: lists of questions or steps as cards; the others in a steady rhythm of photo beside the
 * text (right, then left), a light tinted band, and a full-width photo band (when the text is short enough to sit on a photo;
 * otherwise tinted). `photos` and `bands` are how many side photos and band photos there are; both rotate from the page's seed.
 */
export function planSections(sections: BodySection[], slug: string, photos: number, bands: number): SectionLayout[] {
  const s = seed(slug);
  let n = 0;
  let photo = photos ? s % photos : 0;
  let band = bands ? (s >> 3) % bands : 0;
  const PATTERN = ["photo-right", "tinted", "photo-left", "band"] as const;
  return sections.map((sec) => {
    const run = cardRun(sec.items);
    if (run) return { kind: "cards", run };
    const step = PATTERN[n++ % PATTERN.length];
    if (step === "tinted" || (step === "band" && (!bands || !fitsBand(sec.items)))) return { kind: "tinted" };
    if (step === "band") return { kind: "band", photo: band++ % bands };
    if (!photos) return { kind: "tinted" };
    return { kind: "photo", side: step === "photo-left" ? "left" : "right", photo: photo++ % photos };
  });
}

/** Where the page splits for the "Our Work" strip: after about half of its sections (never before the first). */
export const midpoint = (count: number) => Math.max(1, Math.ceil(count / 2));
