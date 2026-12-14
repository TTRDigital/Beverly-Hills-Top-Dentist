/**
 * What each seed mode may write (lib/seed-plan.ts, scripts/seed.ts). No network: the dataset is described by `existing`.
 *   npm test
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { existingFrom, HELD_BACK, planSeed, SEED_MODES } from "./seed-plan.ts";

const ELEVEN = [
  "areaPage-marina-del-rey", "areaPage-santa-monica", "service-biofilm-therapy", "service-no-drill-cavity-care", "teamMember-dr-jinnu-kim",
  "post-bridge-or-implant-beverly-hills", "post-dental-implants-beverly-hills-what-to-expect", "post-how-long-do-fillings-crowns-implants-veneers-last",
  "post-night-guards-culver-city", "post-night-guards-hollywood", "post-no-drill-cavity-care-biofilm-therapy",
];
const IDS = [...ELEVEN, "homePage", "service-dental-bonding", "areaPage-culver-city", "faq-1"];
const nothing = existingFrom([]);

describe("the 11 held-back documents", () => {
  it("are exactly the ones moved back to drafts on Dec 13", () => assert.deepEqual([...HELD_BACK].sort(), [...ELEVEN].sort()));
  for (const mode of SEED_MODES) {
    it(`${mode}: none is written, as a document or a draft, even when Sanity has none of them`, () => {
      const plan = planSeed(IDS, nothing, mode);
      for (const id of ELEVEN) {
        assert.ok(!plan.write.includes(id) && !plan.write.includes(`drafts.${id}`), `${mode} would write ${id}`);
        assert.ok(plan.skipped.some((s) => s.id === id && s.why === "held back"));
      }
    });
  }
  it("--only cannot bring one back", () => assert.deepEqual(planSeed(["post-night-guards-hollywood"], nothing, "overwrite").write, []));
});

describe("drafts-only", () => {
  it("creates drafts only, never a published id", () => {
    const plan = planSeed(IDS, nothing, "drafts-only");
    assert.deepEqual(plan.write, ["drafts.homePage", "drafts.service-dental-bonding", "drafts.areaPage-culver-city", "drafts.faq-1"]);
    assert.ok(plan.write.every((id) => id.startsWith("drafts.")));
    assert.equal(plan.op, "create");
  });
  it("skips a document whose draft exists, and one that is published", () => {
    const existing = existingFrom(["drafts.service-dental-bonding", "homePage"]);
    const plan = planSeed(IDS, existing, "drafts-only");
    assert.deepEqual(plan.write, ["drafts.areaPage-culver-city", "drafts.faq-1"]);
    assert.ok(plan.skipped.some((s) => s.id === "service-dental-bonding" && s.why === "draft exists"));
    assert.ok(plan.skipped.some((s) => s.id === "homePage" && s.why === "published exists"));
  });
  it("the seed script refuses a published id in drafts-only mode", () => {
    const src = readFileSync(new URL("../scripts/seed.ts", import.meta.url), "utf8");
    assert.match(src, /mode === "drafts-only" && !doc\._id\.startsWith\("drafts\."\)\) throw/);
  });
});

describe("dry-run", () => {
  it("lists exactly what drafts-only would create, by id", () => {
    const existing = existingFrom(["drafts.faq-1", "areaPage-culver-city"]);
    assert.deepEqual(planSeed(IDS, existing, "dry-run").write, planSeed(IDS, existing, "drafts-only").write);
    assert.deepEqual(planSeed(IDS, existing, "dry-run").write, ["drafts.homePage", "drafts.service-dental-bonding"]);
  });
});

describe("add-missing", () => {
  it("never publishes over a document that exists only as a draft", () => {
    const plan = planSeed(IDS, existingFrom(["drafts.areaPage-culver-city"]), "add-missing");
    assert.ok(!plan.write.includes("areaPage-culver-city"));
    assert.deepEqual(plan.write, ["homePage", "service-dental-bonding", "faq-1"]);
  });
});

describe("the workflow", () => {
  const yml = readFileSync(new URL("../.github/workflows/seed-sanity.yml", import.meta.url), "utf8");
  it("defaults to dry-run", () => assert.match(yml, /default: dry-run/));
  it("offers drafts-only by that name", () => {
    assert.match(yml, /options: \[dry-run, drafts-only, add-missing, overwrite\]/);
    assert.match(yml, /drafts-only\) npm run seed -- --drafts-only/);
  });
  it("an unknown or empty mode runs as dry-run", () => assert.match(yml, /\*\) npm run seed -- --dry-run/));
});
