import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { mendDescription, mendMapsLink, mendWords } from "./mends.ts";
import {
  additionH1,
  additionPath,
  applyAdditionToPost,
  applyOpening,
  applyOpeningText,
  closingIndex,
  hasAddition,
  openingIndex,
  PAGE_ADDITION_QUERY,
  replaceInPara,
  sectionParas,
  type PageAdditionDoc,
} from "./content-page.ts";

const post = {
  title: "Night Guards Hollywood",
  body: [
    "Hollywood patients can get a **custom night guard** at [Beverly Hills Dental Arts Studio](/about-us/), close to home.",
    "## What is a night guard?",
    "A thin mouthpiece worn at night.",
    "## Night guard questions",
    "### Do I need one?",
    "Maybe.",
    "### How long does it last?",
    "Years.",
    "[Request an appointment](/appointment/).",
  ],
};

describe("no addition changes nothing", () => {
  for (const add of [null, undefined, {}, { h1: "  " }, { firstSentence: { from: "x" } }, { sections: [{ heading: "" }] }] as (PageAdditionDoc | null | undefined)[]) {
    it(JSON.stringify(add ?? null), () => {
      assert.equal(hasAddition(add), false);
      assert.equal(applyAdditionToPost(post, add), post);
      assert.equal(applyOpeningText("Plain answers.", add), "Plain answers.");
      assert.equal(additionH1("Own", add), "Own");
    });
  }
});

describe("replaceInPara", () => {
  it("inside one span keeps its mark", () => assert.equal(replaceInPara("A **big smile** today.", "big smile", "bright smile"), "A **bright smile** today."));
  it("across bold and link spans", () =>
    assert.equal(
      replaceInPara(post.body[0], "a custom night guard at Beverly Hills", "a night guard made for you at Beverly Hills"),
      "Hollywood patients can get a night guard made for you at Beverly Hills[ Dental Arts Studio](/about-us/), close to home.",
    ));
  it("whole paragraph across marks", () => assert.equal(replaceInPara("**Bold** and [link](/x/).", "Bold and link.", "New words."), "New words."));
  it("whitespace runs count as one space", () => assert.equal(replaceInPara("One  two\nthree", "One two three", "Four"), "Four"));
  it("not found", () => assert.equal(replaceInPara("Hello.", "Goodbye", "x"), null));
  it("keeps link text free of brackets", () => assert.equal(replaceInPara("[Old](/a/)", "Old", "[New]"), "[New](/a/)"));
});

describe("opening words", () => {
  it("skips a leading H2, a list and an italic byline", () => {
    assert.equal(openingIndex(["## Intro", "*By Dr. Nushin Shir*", "First."]), 2);
    assert.equal(openingIndex(["By Dr. Nushin Shir", "First."]), 1);
    assert.equal(openingIndex(["- item", "First."]), 1);
  });
  it("lead sentence goes in front, after the byline", () =>
    assert.deepEqual(applyOpening(["*By Dr. Shir*", "First words."], { leadSentence: "New lead." }), ["*By Dr. Shir*", "New lead. First words."]));
  it("lead sentence at a chosen paragraph", () => assert.deepEqual(applyOpening(["Role line", "Bio."], { leadSentence: "Lead." }, 1), ["Role line", "Lead. Bio."]));
  it("first sentence found in a later opening paragraph", () =>
    assert.deepEqual(applyOpening(["Role line", "Bio starts here."], { firstSentence: { from: "Bio starts", to: "Her bio starts" } }), ["Role line", "Her bio starts here."]));
  it("a stale first sentence changes nothing", () => assert.deepEqual(applyOpening(["Words."], { firstSentence: { from: "Gone", to: "New" } }), ["Words."]));
  it("one paragraph written in code", () => assert.equal(applyOpeningText("Plain answers to questions.", { firstSentence: { from: "Plain answers", to: "Clear answers" } }), "Clear answers to questions."));
});

describe("sections", () => {
  it("heading, Portable Text body, bullets and cards", () =>
    assert.deepEqual(
      sectionParas([
        {
          heading: "Caring for your guard",
          body: [{ _type: "block", _key: "b", style: "normal", markDefs: [], children: [{ _type: "span", _key: "s", text: "Rinse it.", marks: ["strong"] }] }],
          bullets: ["Brush it", "", null],
          cards: [{ title: "Night guards", text: "Custom fit.", href: "/services/preventive-dentistry/night-guards/" }, { title: "Elsewhere", href: "https://x.com" }, { title: "" }],
        },
        { heading: "Empty section" },
        { heading: "" },
      ]),
      [["## Caring for your guard", "**Rinse it.**", "- Brush it", "### [Night guards](/services/preventive-dentistry/night-guards/)", "Custom fit.", "### Elsewhere"]],
    ));
  it("plain string bodies pass through", () => assert.deepEqual(sectionParas([{ heading: "H", body: ["One.", "Two."] }]), [["## H", "One.", "Two."]]));
});

describe("posts", () => {
  it("closing: before the questions", () => assert.equal(closingIndex(post.body), 3));
  it("closing: before a short call to action", () => assert.equal(closingIndex(["Intro.", "## Part", "Text.", "## Ready to smile?", "Call us to book."]), 3));
  it("closing: the end when neither", () => assert.equal(closingIndex(["Intro.", "## Part", "Text."]), 3));
  it("H1, opening words and sections", () => {
    const out = applyAdditionToPost(post, {
      h1: "Custom Night Guards in Hollywood",
      leadSentence: "Grinding at night can wear teeth down.",
      sections: [{ heading: "Caring for your guard", body: ["Rinse it each morning."] }],
    });
    assert.equal(out.title, "Custom Night Guards in Hollywood");
    assert.ok(out.body[0].startsWith("Grinding at night can wear teeth down. Hollywood patients"));
    assert.deepEqual(out.body.slice(3, 6), ["## Caring for your guard", "Rinse it each morning.", "## Night guard questions"]);
    assert.equal(out.body.length, post.body.length + 2);
    assert.equal(post.body.length, 9, "the post itself is not changed");
  });
});

describe("addresses and query", () => {
  it("normalizes", () => {
    assert.equal(additionPath("blog"), "/blog/");
    assert.equal(additionPath("/blog/x"), "/blog/x/");
    assert.equal(additionPath("/"), "/");
  });
  it("reads one addition by path", () => assert.match(PAGE_ADDITION_QUERY, /_type == "pageAddition" && path == \$path/));
});

describe("old words and links that Sanity may still hold (lib/mends.ts)", () => {
  const cut = "https://www.google.com/maps/place/Beverly+Hills+Dental+Arts+Studio/@34.0684016,-118.4050211,15z/data=!4m6!3m5!1s0x80c2bb639f83cb85:0xfacde87966461c7f!8m2!3d34.0684016!4d-118.4050211";
  it("gives the map link its last piece, once, and leaves every other link alone", () => {
    assert.equal(mendMapsLink(cut), `${cut}!16s%2Fg%2F11jy9j48sc`);
    assert.equal(mendMapsLink(mendMapsLink(cut)), mendMapsLink(cut));
    assert.equal(mendMapsLink(`${cut}?entry=ttu`), `${cut}!16s%2Fg%2F11jy9j48sc?entry=ttu`);
    for (const other of ["https://maps.app.goo.gl/abc", "https://www.facebook.com/beverlyhillstopdentist/", ""]) assert.equal(mendMapsLink(other), other);
  });
  it("cuts the remark about the website and keeps the advice", () => {
    const advice = "Coverage depends on your own plan, so check your benefits.";
    assert.equal(mendWords(`The studio does not list night guard insurance details or fees online. ${advice}`), advice);
    assert.equal(mendWords(`The studio does not list night guard insurance details online. ${advice}`), advice);
    assert.equal(mendWords(advice), advice);
  });
  it("ends the description that was cut off, and no other", () => {
    assert.equal(mendDescription("A non-surgical option, completed in a few weeks rather than a"), "A non-surgical option, completed in a few weeks.");
    const whole = "A non-surgical option, completed in a few weeks rather than a few months.";
    assert.equal(mendDescription(whole), whole);
  });
});
