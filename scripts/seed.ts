/**
 * Loads the built-in content (lib/data) and its photos into Sanity, so the
 * CMS starts full instead of empty.
 *
 *   npm run seed -- --dry-run      # write nothing; list the exact ids drafts-only would create (the workflow's default)
 *   npm run seed -- --drafts-only  # create drafts.<id> only where neither the document nor its draft exists; never publishes
 *   npm run seed            # create published documents only where neither the document nor its draft exists
 *   npm run seed -- --force # overwrite everything with the built-in content
 *   npm run seed -- --force --only=areasPage,areaPage-  # only documents whose ID starts with these
 *   npm run seed -- --only=post-night-guards-culver-city --export-docs=docs/ttr-983/post-night-guards-culver-city.json
 *       # export mode: writes the documents to a JSON file. No token, no network, no photo uploads.
 *       # Photos are written as "_sanityAsset": "image@file://./public/..." so `sanity dataset import`
 *       # (run from the repo root) uploads them; a missing photo file stops the export. Document IDs must not contain dots.
 *   npm run seed -- --export=docs/lp-sanity-documents.json  # EXPORT MODE: write the new ad landing pages to a file; no token, no network, no upload
 *   npm run seed -- --only=areaPage-santa-monica --export-docs=docs/ttr-579/areaPage-santa-monica.json  # the same export mode
 *
 * Writes to project q5yxih7t (pinned in sanity/env.ts) / production unless
 * NEXT_PUBLIC_BHD_SANITY_DATASET says otherwise (environment or .env.local). Needs
 * SANITY_WRITE_TOKEN (Editor token from sanity.io/manage > API > Tokens) in
 * .env.local. Without --force, anything an editor already changed is kept, and a document that exists only as a draft
 * is never published over it. The 11 documents held back on Dec 13 (lib/seed-plan.ts HELD_BACK) are skipped in every mode.
 */
import { createReadStream, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
import { createClient } from "@sanity/client";
import type { Img, Link, MenuItem, Section, TreatmentPage } from "../lib/types";
import { fallbackCases, fallbackFaqs, fallbackMenu, fallbackPosts, fallbackSettings, fallbackTeam, fallbackTestimonials } from "../lib/data/site.ts";
import {
  fallbackAbout,
  fallbackAppointment,
  fallbackBeforeAfter,
  fallbackHome,
  fallbackPrivacy,
  fallbackThankYou,
} from "../lib/data/pages.ts";
import { fallbackCategories, fallbackServices, fallbackServicesHub } from "../lib/data/services.ts";
import { fallbackAreaPages, fallbackAreasHub } from "../lib/data/areas.ts";

import { LP_PAGES } from "../lib/lp-pages.ts";
import { existingFrom, planSeed, type Existing, type SeedMode } from "../lib/seed-plan.ts";

const root = new URL("..", import.meta.url).pathname;

/* ---------- export mode: --export=<file> ---------- */
// Writes the ad landing page documents (ID "lpPage-<slug>", no dots) as JSON in the shape of the lpPage type, for loading from TTR OS. Touches nothing else.
const exportFile = process.argv.find((a) => a.startsWith("--export="))?.slice(9);
if (exportFile) {
  const onlyIds = (process.argv.find((a) => a.startsWith("--only="))?.slice(7) ?? "").split(",").map((x) => x.trim()).filter(Boolean);
  const NEW_SLUGS = ["full-mouth-rehabilitation-beverly-hills", "gum-health-beverly-hills"];
  const strip = (v: unknown): unknown =>
    Array.isArray(v) ? v.map(strip) : v && typeof v === "object" ? Object.fromEntries(Object.entries(v).filter(([, x]) => x !== undefined).map(([k, x]) => [k, strip(x)])) : v;
  const lpDocs = LP_PAGES.filter((p) => (onlyIds.length ? onlyIds.some((i) => `lpPage-${p.slug}`.startsWith(i)) : NEW_SLUGS.includes(p.slug))).map((p) => {
    const { slug, ...rest } = p;
    return strip({ _id: `lpPage-${slug}`, _type: "lpPage", slug, ...rest });
  });
  writeFileSync(join(root, exportFile), JSON.stringify(lpDocs, null, 2) + "\n");
  console.log(`Exported ${lpDocs.length} documents to ${exportFile}: ${lpDocs.map((d) => (d as { _id: string })._id).join(", ")}`);
  process.exit(0);
}

// Minimal .env.local reader so the script works without extra packages.
if (existsSync(join(root, ".env.local"))) {
  for (const line of readFileSync(join(root, ".env.local"), "utf8").split("\n")) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
}

// Imported after .env.local is loaded so its values apply.
const { dataset, projectId } = await import("../sanity/env.ts");
const token = process.env.SANITY_WRITE_TOKEN;
const force = process.argv.includes("--force");
const draftsOnly = process.argv.includes("--drafts-only");
const exportTo = process.argv.find((a) => a.startsWith("--export-docs="))?.slice(14);
// Export mode never touches the network, so it behaves like a dry run that also writes the file.
const dryRun = process.argv.includes("--dry-run") || !!exportTo;
// --only=areasPage,areaPage- limits the run to documents whose ID starts with one of these.
const only = (process.argv.find((a) => a.startsWith("--only="))?.slice(7) ?? "").split(",").map((x) => x.trim()).filter(Boolean);
const mode: SeedMode = exportTo || process.argv.includes("--dry-run") ? "dry-run" : draftsOnly ? "drafts-only" : force ? "overwrite" : "add-missing";
if (draftsOnly && force) {
  console.error("--drafts-only and --force cannot be used together.");
  process.exit(1);
}

if (!dryRun && (!projectId || !token)) {
  console.error("Set SANITY_WRITE_TOKEN in .env.local (Editor token from sanity.io/manage > API > Tokens).");
  process.exit(1);
}

const client = createClient({ projectId: projectId || "dry-run", dataset, token, apiVersion: "2025-02-19", useCdn: false });

/* ---------- helpers ---------- */

let keyN = 0;
const key = () => `k${(keyN++).toString(36)}`;
const uploaded = new Map<string, string>();

/*
 * Photos are not uploaded while the documents are built: each reference holds "pending:<kind>:<src>" until the plan says the
 * document will be written (uploadPending), so a run that writes nothing uploads nothing.
 */
const PENDING = "pending:";
async function asset(src: string, kind: "image" | "file" = "image") {
  const file = join(root, "public", src);
  if (!existsSync(file)) throw new Error(`Missing file: ${file}`);
  return `${PENDING}${kind}:${src}`;
}

/** Uploads the photos a document refers to (once each) and puts the real asset ids in. */
async function uploadPending(v: unknown): Promise<unknown> {
  if (Array.isArray(v)) return Promise.all(v.map(uploadPending));
  if (!v || typeof v !== "object") return v;
  const out: Record<string, unknown> = {};
  for (const [k, x] of Object.entries(v)) {
    if (k === "_ref" && typeof x === "string" && x.startsWith(PENDING)) {
      const [, kind, src] = /^pending:(image|file):(.*)$/.exec(x)!;
      if (!uploaded.has(src)) {
        const doc = await client.assets.upload(kind as "image" | "file", createReadStream(join(root, "public", src)), { filename: basename(src) });
        uploaded.set(src, doc._id);
        process.stdout.write(".");
      }
      out[k] = uploaded.get(src);
    } else out[k] = await uploadPending(x);
  }
  return out;
}

async function altImage(img?: Img) {
  if (!img) return undefined;
  if (exportTo) {
    if (!existsSync(join(root, "public", img.src))) throw new Error(`Missing file: public${img.src}`);
    return { _type: "altImage", alt: img.alt, _sanityAsset: `image@file://./public${img.src}` };
  }
  return { _type: "altImage", alt: img.alt, asset: { _type: "reference", _ref: await asset(img.src) } };
}
async function images(list: Img[] = []) {
  return Promise.all(list.map(async (img) => ({ ...(await altImage(img)), _key: key() })));
}
async function fileAsset(src?: string) {
  if (!src) return undefined;
  return { _type: "file", asset: { _type: "reference", _ref: await asset(src, "file") } };
}

const link = (l?: Link) => (l ? { _type: "link", label: l.label, href: l.href } : undefined);
const seo = (s: { title: string; description: string; noIndex?: boolean }) => ({ _type: "seo", title: s.title, description: s.description, noIndex: !!s.noIndex });

async function section(s: Section): Promise<Record<string, unknown>> {
  const base = { _key: key() };
  switch (s._type) {
    case "hero":
      return { ...base, _type: "hero", heading: s.heading, subheading: s.subheading, text: s.text, image: await altImage(s.image), overlay: s.overlay, overlayOpacity: s.overlayOpacity, textMaxWidth: s.textMaxWidth };
    case "textBand":
      return { ...base, _type: "textBand", heading: s.heading, text: s.text, link: link(s.link), tone: s.tone };
    case "accordionFeature":
      return {
        ...base,
        _type: "accordionFeature",
        heading: s.heading,
        text: s.text,
        image: await altImage(s.image),
        items: s.items.map((it) => ({ _key: key(), _type: "accordionItem", title: it.title, body: it.body, href: it.href })),
        link: link(s.link),
        tone: s.tone,
        textMaxWidth: s.textMaxWidth,
      };
    case "cardPair":
      return {
        ...base,
        _type: "cardPair",
        heading: s.heading,
        text: s.text,
        link: link(s.link),
        cards: await Promise.all(s.cards.map(async (c) => ({ _key: key(), _type: "photoCard", title: c.title, text: c.text, image: await altImage(c.image) }))),
      };
    case "steps":
      return {
        ...base,
        _type: "steps",
        heading: s.heading,
        text: s.text,
        link: link(s.link),
        items: await Promise.all(s.items.map(async (it) => ({ _key: key(), _type: "step", title: it.title, text: it.text, icon: await altImage(it.icon) }))),
      };
    case "imageBand":
      return { ...base, _type: "imageBand", heading: s.heading, text: s.text, image: await altImage(s.image), overlay: s.overlay, overlayOpacity: s.overlayOpacity, textMaxWidth: s.textMaxWidth };
    case "faq":
      return { ...base, _type: "faqSection", heading: s.heading, text: s.text, items: s.items.map((f) => ({ _key: key(), _type: "faqItem", question: f.question, answer: f.answer })) };
    case "topics":
      return {
        ...base,
        _type: "topics",
        blocks: s.blocks.map((b) => ({ _key: key(), _type: "topicBlock", heading: b.heading, text: b.text })),
        columns: s.columns.map((items) => ({ _key: key(), _type: "topicColumn", items })),
        logos: await images(s.logos),
      };
    case "iconFeatures":
      return {
        ...base,
        _type: "iconFeatures",
        heading: s.heading,
        text: s.text,
        items: await Promise.all(s.items.map(async (it) => ({ _key: key(), _type: "iconFeature", title: it.title, text: it.text, icon: await altImage(it.icon) }))),
      };
  }
}
const sections = (list: Section[]) => Promise.all(list.map(section));

const pageFields = async (p: TreatmentPage) => ({ title: p.title, slug: { _type: "slug", current: p.slug }, sections: await sections(p.sections), seo: seo(p.seo) });

const menu = (items: MenuItem[]) =>
  items.map((m) => ({
    _key: key(),
    _type: "menuItem",
    label: m.label,
    href: m.href,
    children: m.children?.map((c) => ({ _key: key(), _type: "subMenuItem", label: c.label, href: c.href, children: c.children?.map((g) => ({ _key: key(), ...link(g) })) })),
  }));

const cards = (list: { image?: Img; title: string; text: string[] }[]) =>
  Promise.all(list.map(async (c) => ({ _key: key(), _type: "card", title: c.title, text: c.text, image: await altImage(c.image) })));

/* ---------- documents ---------- */

async function build() {
  const docs: Record<string, unknown>[] = [];
  const s = fallbackSettings;

  docs.push({
    _id: "siteSettings",
    _type: "siteSettings",
    name: s.name,
    legalName: s.legalName,
    phone: s.phone,
    phoneDisplay: s.phoneDisplay,
    street: s.street,
    city: s.city,
    region: s.region,
    postalCode: s.postalCode,
    latitude: s.latitude,
    longitude: s.longitude,
    mapsUrl: s.mapsUrl,
    privacyPolicyUrl: s.privacyPolicyUrl,
    trustStrip: s.trustStrip,
    logo: await altImage(s.logo),
    footerLogo: await altImage(s.footerLogo),
    hoursLabel: s.hoursLabel,
    hours: s.hours.map((h) => ({ _key: key(), _type: "dayHours", ...h })),
    headerCta: link(s.headerCta),
    menu: menu(fallbackMenu),
    social: s.social.map((x) => ({ _key: key(), _type: "socialLink", ...x })),
  });

  const h = fallbackHome;
  docs.push({
    _id: "homePage",
    _type: "homePage",
    hero: { heading: h.hero.heading, tagline: h.hero.tagline, cta: link(h.hero.cta), videoMp4: await fileAsset(h.hero.videoMp4), videoWebm: await fileAsset(h.hero.videoWebm), poster: await altImage(h.hero.poster) },
    intro: { heading: h.intro.heading, text: h.intro.text, cards: await cards(h.intro.cards) },
    story: { heading: h.story.heading, text: h.story.text, cta: link(h.story.cta), slides: await images(h.story.slides) },
    technology: {
      heading: h.technology.heading,
      text: h.technology.text,
      items: await Promise.all(h.technology.items.map(async (it) => ({ _key: key(), _type: "techItem", title: it.title, text: it.text, image: await altImage(it.image) }))),
    },
    work: h.work,
    values: { heading: h.values.heading, text: h.values.text, cta: link(h.values.cta), cards: await cards(h.values.cards) },
    seo: seo(h.seo),
  });

  const a = fallbackAbout;
  docs.push({ _id: "aboutPage", _type: "aboutPage", hero: { ...a.hero, image: await altImage(a.hero.image) }, intro: a.intro, mission: a.mission, seo: seo(a.seo) });

  const b = fallbackBeforeAfter;
  docs.push({ _id: "beforeAfterPage", _type: "beforeAfterPage", hero: { ...b.hero, image: await altImage(b.hero.image) }, gallery: b.gallery, seo: seo(b.seo) });

  const ap = fallbackAppointment;
  docs.push({ _id: "appointmentPage", _type: "appointmentPage", heading: ap.heading, image: await altImage(ap.image), hoursLabel: ap.hoursLabel, formButton: ap.formButton, seo: seo(ap.seo) });

  const t = fallbackThankYou;
  docs.push({ _id: "thankYouPage", _type: "thankYouPage", heading: t.heading, text: t.text, seo: seo(t.seo) });

  const hub = fallbackServicesHub;
  docs.push({ _id: "servicesPage", _type: "servicesPage", title: hub.title, sections: await sections(hub.sections), seo: seo(hub.seo) });

  docs.push({ _id: "privacyPage", _type: "privacyPage", title: fallbackPrivacy.title, body: fallbackPrivacy.body, seo: seo(fallbackPrivacy.seo) });

  const faqItems = (faqs: { question: string; answer: string[] }[]) => faqs.map((f) => ({ _key: key(), _type: "faqItem", question: f.question, answer: f.answer }));
  const whyItems = (items: { title: string; text: string }[]) => items.map((w) => ({ _key: key(), _type: "whyItem", title: w.title, text: w.text }));
  const ah = fallbackAreasHub;
  docs.push({
    _id: "areasPage",
    _type: "areasPage",
    approved: ah.approved,
    heading: ah.heading,
    subhead: ah.subhead,
    heroImage: await altImage(ah.heroImage),
    intro: ah.intro,
    mapEmbedUrl: ah.mapEmbedUrl,
    mapCaption: ah.mapCaption,
    cardsHeading: ah.cardsHeading,
    whyHeading: ah.whyHeading,
    whyItems: whyItems(ah.whyItems),
    whyText: ah.whyText,
    planHeading: ah.planHeading,
    planText: ah.planText,
    faqs: faqItems(ah.faqs),
    zipsHeading: ah.zipsHeading,
    zips: ah.zips,
    ctaHeading: ah.ctaHeading,
    ctaText: ah.ctaText,
    seo: seo(ah.seo),
  });
  for (const a of fallbackAreaPages) {
    docs.push({
      _id: `areaPage-${a.slug}`,
      _type: "areaPage",
      approved: a.approved,
      name: a.name,
      slug: { _type: "slug", current: a.slug },
      order: a.order,
      zips: a.zips,
      cardLine: a.cardLine,
      heading: a.heading,
      subhead: a.subhead,
      heroImage: await altImage(a.heroImage),
      byline: a.byline,
      bylineUrl: a.bylineUrl,
      related: a.related ? { title: a.related.title, text: a.related.text, href: a.related.href } : undefined,
      trustStrip: a.trustStrip,
      intro: a.intro,
      gettingHere: a.gettingHere,
      mapFrom: a.mapFrom,
      mapTitle: a.mapTitle,
      treatmentsHeading: a.treatmentsHeading,
      treatments: a.treatments.map((t) => ({ _key: key(), _type: "areaTreatment", title: t.title, text: t.text, links: t.links.map((l) => ({ _key: key(), ...link(l) })) })),
      whyHeading: a.whyHeading,
      whyItems: whyItems(a.whyItems),
      whyText: a.whyText,
      faqs: faqItems(a.faqs),
      seo: seo(a.seo),
    });
  }

  for (const c of fallbackCategories) docs.push({ _id: `serviceCategory-${c.slug}`, _type: "serviceCategory", order: c.order, ...(await pageFields(c)) });
  for (const sv of fallbackServices)
    docs.push({ _id: `service-${sv.slug}`, _type: "service", order: sv.order, category: { _type: "reference", _ref: `serviceCategory-${sv.category}` }, ...(await pageFields(sv)) });

  for (const m of fallbackTeam) {
    docs.push({ _id: `teamMember-${m.id}`, _type: "teamMember", name: m.name, heading: m.heading, bio: m.bio, photo: await altImage(m.photo), order: m.order });
  }
  for (const c of fallbackCases) docs.push({ _id: `beforeAfterCase-${c.id}`, _type: "beforeAfterCase", title: c.title, image: await altImage(c.image), groups: c.groups, order: c.order });
  fallbackTestimonials.forEach((x, n) => docs.push({ _id: `testimonial-${n + 1}`, _type: "testimonial", ...x }));
  fallbackFaqs.forEach((f, n) => docs.push({ _id: `faq-${n + 1}`, _type: "faq", question: f.question, answer: f.answer, order: n + 1 }));
  for (const p of fallbackPosts)
    docs.push({
      _id: `post-${p.slug}`,
      _type: "post",
      title: p.title,
      slug: { _type: "slug", current: p.slug },
      date: p.date,
      author: p.author,
      category: p.category,
      service: p.service,
      excerpt: p.excerpt,
      body: p.body,
      image: await altImage(p.image),
      cta: p.cta,
      figures: await Promise.all(
        (p.figures ?? []).map(async (f) => ({ _key: key(), _type: "postFigure", beforeHeading: f.beforeHeading, image: await altImage({ ...f.image, alt: f.alt ?? f.image.alt }), caption: f.caption, position: f.position })),
      ),
      blocks: (p.blocks ?? []).map((b) => {
        const t = { facts: "postFacts", steps: "postSteps", options: "postOptions" }[b._type];
        const item = { facts: "postFact", steps: "postStep", options: "postOption" }[b._type];
        return { _key: key(), _type: t, heading: b.heading, beforeHeading: b.beforeHeading, items: b.items.map((i) => ({ _key: key(), _type: item, ...i })) };
      }),
      seo: seo(p.seo),
    });

  return docs;
}

const clean = (v: unknown): unknown =>
  Array.isArray(v)
    ? v.map(clean)
    : v && typeof v === "object"
      ? Object.fromEntries(Object.entries(v).filter(([, x]) => x !== undefined && x !== "").map(([k, x]) => [k, clean(x)]))
      : v;

console.log(`Seeding ${projectId}/${dataset}, mode ${mode}${only.length ? `, only ${only.join(",")}` : ""}.`);
const docs = (await build()).map((d) => clean(d) as { _id: string; _type: string }).filter((d) => !only.length || only.some((p) => d._id.startsWith(p)));
if (exportTo) {
  const bad = docs.filter((d) => d._id.includes("."));
  if (bad.length) throw new Error(`Document IDs must not contain dots: ${bad.map((d) => d._id).join(", ")}`);
  if (!docs.length) throw new Error("Nothing to export: check --only.");
  const file = resolve(exportTo);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, `${JSON.stringify(docs, null, 2)}\n`);
  console.log(`Exported ${docs.length} document(s) to ${file}: ${docs.map((d) => d._id).join(", ")}`);
  process.exit(0);
}

/** Which of these ids exist now, published or as a draft. Needs the token to see drafts; without it (a local dry run) only published ones. */
async function lookup(ids: string[]): Promise<{ existing: Existing; draftsChecked: boolean }> {
  const all = [...ids, ...ids.map((id) => `drafts.${id}`)];
  const reader = token ? client.withConfig({ perspective: "raw" }) : createClient({ projectId, dataset, apiVersion: "2025-02-19", useCdn: false, perspective: "published" });
  const found = await reader.fetch<string[]>(`*[_id in $ids]._id`, { ids: all });
  return { existing: existingFrom(found), draftsChecked: !!token };
}

const { existing, draftsChecked } = await lookup(docs.map((d) => d._id));
const plan = planSeed(docs.map((d) => d._id), existing, mode);
const why = (w: string) => plan.skipped.filter((x) => x.why === w).map((x) => x.id);
console.log(`Skipped, held back (never written): ${why("held back").join(", ") || "none"}`);
if (mode !== "overwrite") {
  console.log(`Skipped, published document exists: ${why("published exists").length}`);
  console.log(`Skipped, draft exists: ${draftsChecked ? why("draft exists").join(", ") || "none" : "not checked (no token: drafts are not visible)"}`);
}

if (mode === "dry-run") {
  console.log(`Dry run, nothing written. drafts-only would create ${plan.write.length} document(s):`);
  for (const id of plan.write) console.log(`  ${id}`);
  process.exit(0);
}

const byId = new Map(docs.map((d) => [d._id, d]));
const toWrite = plan.write.map((id) => ({ ...byId.get(id.replace(/^drafts\./, ""))!, _id: id }));
console.log(`${mode === "drafts-only" ? "Creating drafts" : mode === "overwrite" ? "Replacing" : "Creating"} ${toWrite.length} document(s): ${toWrite.map((d) => d._id).join(", ") || "none"}. Uploading photos`);
// Small transactions keep each request well under Sanity's size limit. "create" fails, rather than overwrites, if an id
// appeared since the lookup; drafts-only only ever writes "drafts." ids, so nothing is published.
for (let i = 0; i < toWrite.length; i += 20) {
  const tx = client.transaction();
  for (const d of toWrite.slice(i, i + 20)) {
    const doc = (await uploadPending(d)) as { _id: string; _type: string };
    if (mode === "drafts-only" && !doc._id.startsWith("drafts.")) throw new Error(`Refusing to publish ${doc._id} in drafts-only mode.`);
    if (plan.op === "createOrReplace") tx.createOrReplace(doc);
    else tx.create(doc);
  }
  await tx.commit({ visibility: "async" });
  process.stdout.write(`${Math.min(i + 20, toWrite.length)}/${toWrite.length} `);
}
console.log(`\nDone. ${uploaded.size} file(s) uploaded. Open /cms to see the content.`);
