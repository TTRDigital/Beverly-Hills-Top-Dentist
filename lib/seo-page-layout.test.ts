import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { cardRun, midpoint, planSections, seed } from "./seo-page-layout.ts";
import type { BodyItem, BodySection } from "./seo-page.ts";

const t = (text: string): BodyItem => ({ kind: "text", text });
const sec = (heading: string, ...texts: string[]): BodySection => ({ heading, items: texts.map(t) });

describe("cardRun", () => {
  it("finds a run of short questions with the text around it", () => {
    const r = cardRun([t("These questions can help:"), t("Is an implant right for me?"), t("What other options do I have?"), t("Who does each stage?"), t("Clear answers are a good sign.")]);
    assert.deepEqual(r, { before: [t("These questions can help:")], cards: ["Is an implant right for me?", "What other options do I have?", "Who does each stage?"], numbered: false, after: [t("Clear answers are a good sign.")] });
  });
  it("bullets lose their marker, steps stay numbered", () => {
    assert.deepEqual(cardRun([t("- One"), t("- Two"), t("- Three")])?.cards, ["One", "Two", "Three"]);
    const steps = cardRun([t("1. Exam"), t("2. Scan"), t("3. Plan")]);
    assert.deepEqual([steps?.cards, steps?.numbered], [["Exam", "Scan", "Plan"], true]);
  });
  it("needs three in a row", () => assert.equal(cardRun([t("Is it safe?"), t("Does it hurt?"), t("Text.")]), null));
  it("long paragraphs ending in a question are not cards", () => assert.equal(cardRun([t(`${"word ".repeat(40)}?`), t(`${"word ".repeat(40)}?`), t(`${"word ".repeat(40)}?`)]), null));
  it("keeps every item: before + cards + after is the whole section", () => {
    const items = [t("A."), t("- x"), t("- y"), t("- z"), t("B.")];
    const r = cardRun(items)!;
    assert.equal(r.before.length + r.cards.length + r.after.length, items.length);
  });
});

describe("planSections", () => {
  const sections = [sec("One", "Short."), sec("Two", "Short."), sec("Three", "Short."), sec("Four", "Short."), sec("Qs", "Ask:", "A?", "B?", "C?"), sec("Five", "x".repeat(900))];
  it("rhythm: photo right, tinted, photo left, band, cards for lists, tinted when too long for a band", () => {
    const kinds = planSections(sections, "page", 4, 6).map((l) => (l.kind === "photo" ? `photo-${l.side}` : l.kind));
    assert.deepEqual(kinds, ["photo-right", "tinted", "photo-left", "band", "cards", "photo-right"]);
  });
  it("photos rotate from the page's address, so pages differ", () => {
    const first = (slug: string) => {
      const l = planSections(sections, slug, 4, 6)[0];
      return l.kind === "photo" ? l.photo : -1;
    };
    assert.equal(first("dental-implants-culver-city"), seed("dental-implants-culver-city") % 4);
    assert.notDeepEqual(new Set(["dental-implants", "dental-implants-culver-city", "dental-implants-west-la", "dentist-near-malibu"].map(first)).size, 1);
  });
  it("same page, same photos", () => assert.deepEqual(planSections(sections, "a", 4, 6), planSections(sections, "a", 4, 6)));
  it("midpoint", () => {
    assert.equal(midpoint(7), 4);
    assert.equal(midpoint(8), 4);
    assert.equal(midpoint(1), 1);
  });
});
