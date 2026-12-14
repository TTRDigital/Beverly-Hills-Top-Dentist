/*
 * What `npm run seed` (scripts/seed.ts, .github/workflows/seed-sanity.yml) may write to Sanity, per mode. Pure, so the tests
 * prove it without a network or a token.
 *
 * Dec 13, 2026: a seed run published 11 documents that were not approved to be live; Ben moved them back to drafts. They are
 * held back here: no mode creates, publishes or replaces them, whatever --only says. To release one, remove it from HELD_BACK
 * in a reviewed PR.
 */

/** Documents no seed mode may write (published or draft). */
export const HELD_BACK: ReadonlySet<string> = new Set([
  "areaPage-marina-del-rey",
  "areaPage-santa-monica",
  "service-biofilm-therapy",
  "service-no-drill-cavity-care",
  "teamMember-dr-jinnu-kim",
  "post-bridge-or-implant-beverly-hills",
  "post-dental-implants-beverly-hills-what-to-expect",
  "post-how-long-do-fillings-crowns-implants-veneers-last",
  "post-night-guards-culver-city",
  "post-night-guards-hollywood",
  "post-no-drill-cavity-care-biofilm-therapy",
]);

/**
 * - dry-run: writes nothing; lists the ids drafts-only would create.
 * - drafts-only: creates drafts.<id> only where neither the published document nor its draft exists. Never publishes.
 * - add-missing: creates the published document only where neither it nor its draft exists.
 * - overwrite: replaces every document with the built-in copy (held-back ones excepted).
 */
export const SEED_MODES = ["dry-run", "drafts-only", "add-missing", "overwrite"] as const;
export type SeedMode = (typeof SEED_MODES)[number];

/** What is in the dataset now. `drafts` holds published ids that have a draft (without the "drafts." prefix). */
export type Existing = { published: ReadonlySet<string>; drafts: ReadonlySet<string> };

export type SeedPlan = {
  /** Ids written, as written (drafts-only and dry-run: "drafts.<id>"). */
  write: string[];
  /** The write call per id: create fails if the id appeared meanwhile; createOrReplace replaces it. */
  op: "create" | "createOrReplace";
  skipped: { id: string; why: "held back" | "published exists" | "draft exists" }[];
};

/** Plain id of a document id: drafts.x and versions.<release>.x are x. */
export const baseId = (id: string) => id.replace(/^drafts\./, "").replace(/^versions\.[^.]+\./, "");

/** The plan for `ids` (the built-in documents, already narrowed by --only) in `mode`. */
export function planSeed(ids: string[], existing: Existing, mode: SeedMode): SeedPlan {
  const write: string[] = [];
  const skipped: SeedPlan["skipped"] = [];
  for (const id of ids) {
    if (HELD_BACK.has(baseId(id))) {
      skipped.push({ id, why: "held back" });
      continue;
    }
    if (mode !== "overwrite") {
      if (existing.published.has(id)) {
        skipped.push({ id, why: "published exists" });
        continue;
      }
      if (existing.drafts.has(id)) {
        skipped.push({ id, why: "draft exists" });
        continue;
      }
    }
    write.push(mode === "drafts-only" || mode === "dry-run" ? `drafts.${id}` : id);
  }
  return { write, op: mode === "overwrite" ? "createOrReplace" : "create", skipped };
}

/** Sorts the ids Sanity returned for a lookup of `ids` and their drafts into published and drafts. */
export function existingFrom(found: string[]): Existing {
  const published = new Set<string>();
  const drafts = new Set<string>();
  for (const id of found) (id.startsWith("drafts.") ? drafts : published).add(baseId(id));
  return { published, drafts };
}
