import "server-only";
import { cache } from "react";
import { sanityFetch } from "@/lib/sanity/fetch";
import { merge } from "@/lib/merge";
import { fallbackCases, fallbackFaqs, fallbackMenu, fallbackPosts, fallbackSettings, fallbackTeam, fallbackTestimonials } from "@/lib/data/site";
import {
  fallbackAbout,
  fallbackAppointment,
  fallbackBeforeAfter,
  fallbackHome,
  fallbackPrivacy,
  fallbackThankYou,
} from "@/lib/data/pages";
import { addedServiceItems, addedServiceLinks, fallbackCategories, fallbackServices, fallbackServicesHub } from "@/lib/data/services";
import { fallbackAreaPages, fallbackAreasHub } from "@/lib/data/areas";
import { bodyItems, cleanSlug } from "@/lib/seo-page";
import { additionPath, asAddition, PAGE_ADDITION_QUERY, type PageAdditionDoc } from "@/lib/content-page";
import { mendDescription, mendMapsLink, mendWords } from "@/lib/mends";
import { siteUrl } from "@/lib/site";
import type {
  AboutContent,
  AreaPage,
  AreasHub,
  Img,
  MenuItem,
  Section,
  AppointmentContent,
  BeforeAfterCase,
  BeforeAfterContent,
  Faq,
  HomeContent,
  HubContent,
  LegalContent,
  Post,
  Seo,
  SeoPage,
  Service,
  ServiceCategory,
  SiteSettings,
  TeamMember,
  Testimonial,
  ThankYouContent,
  TreatmentPage,
} from "@/lib/types";

/* ==========================================================================
   Content layer
   Every page reads through these functions. Sanity values win when present;
   anything missing falls back to lib/data, so the site works before the CMS
   is filled in, and an empty field never breaks a page.
   ========================================================================== */

/* ---------- GROQ fragments ---------- */

const IMG = `{ "src": asset->url, "alt": coalesce(alt, asset->altText, asset->title, ""), "width": asset->metadata.dimensions.width, "height": asset->metadata.dimensions.height }`;
const SEO = `seo{ title, description, noIndex, "image": ogImage${IMG} }`;
const LINK = `{ label, href }`;

/** Treatment-template sections: images resolved, nested string lists flattened. */
const SECTIONS = `sections[]{
  "_type": select(_type == "faqSection" => "faq", _type), _key, heading, subheading, text, tone, overlay, overlayOpacity, textMaxWidth,
  "image": image${IMG},
  "link": link${LINK},
  "items": items[]{ title, body, href, text, question, answer, "icon": icon${IMG} },
  "cards": cards[]{ title, text, "image": image${IMG} },
  "blocks": blocks[]{ heading, text },
  "columns": columns[].items,
  "logos": logos[]${IMG},
  "shared": faqs[]->{ question, answer }
}`;

const PAGE = `{ "slug": slug.current, title, order, ${SECTIONS}, ${SEO} }`;

type Loose = Record<string, unknown>;
const arr = <T,>(v: unknown): T[] => (Array.isArray(v) ? (v as T[]) : []);

/**
 * Sections from the CMS, made safe to render: every list a component reads is
 * present (an emptied field comes back missing), and shared FAQs (references)
 * are appended to each FAQ section's own questions.
 */
function normalizeSection(raw: unknown): Section | null {
  const s = (raw ?? {}) as Loose;
  if (typeof s._type !== "string") return null;
  const base = { ...s, text: arr<string>(s.text) };
  switch (s._type) {
    case "hero":
    case "imageBand":
      return { overlay: "none", ...base } as Section;
    case "textBand":
      return { tone: "light", ...base } as Section;
    case "accordionFeature":
      return { tone: "dark", ...base, items: arr<Loose>(s.items).map((it) => ({ ...it, title: String(it.title ?? ""), body: arr<string>(it.body) })) } as Section;
    case "cardPair":
      return { ...base, cards: arr<Loose>(s.cards).map((c) => ({ ...c, title: String(c.title ?? ""), text: arr<string>(c.text) })) } as Section;
    case "steps":
    case "iconFeatures":
      return { ...base, items: arr<Loose>(s.items).map((it) => ({ ...it, title: String(it.title ?? ""), text: String(it.text ?? "") })) } as Section;
    case "faq": {
      const items = [...arr<Loose>(s.items), ...arr<Loose>(s.shared)].map((f) => ({ question: String(f.question ?? ""), answer: arr<string>(f.answer) }));
      const { shared: _shared, ...rest } = base as Loose;
      void _shared;
      return { ...rest, heading: String(s.heading ?? ""), items } as Section;
    }
    case "topics":
      return { ...s, blocks: arr<Loose>(s.blocks).map((b) => ({ heading: String(b.heading ?? ""), text: arr<string>(b.text) })), columns: arr<unknown>(s.columns).map((c) => arr<string>(c)), logos: arr<Img>(s.logos) } as Section;
    default:
      return null;
  }
}

function normalizePage<T>(page: T): T {
  const sections = (page as { sections?: unknown[] } | null)?.sections;
  if (!sections) return page;
  return { ...page, sections: sections.map(normalizeSection).filter(Boolean) };
}

/** CMS documents merge over the matching fallback (same slug); CMS-only documents are added. */
function mergeBySlug<T extends { slug: string; order: number }>(fallback: T[], cms: Partial<T>[] | null, blank: T): T[] {
  if (!cms?.length) return fallback;
  const bySlug = new Map(fallback.map((f) => [f.slug, f]));
  const merged = cms.map((c) => normalizePage(merge(bySlug.get(c.slug ?? "") ?? { ...blank, slug: c.slug ?? "" }, c)));
  const missing = fallback.filter((f) => !cms.some((c) => c.slug === f.slug));
  return [...merged, ...missing].sort((a, b) => a.order - b.order);
}

const blankPage: TreatmentPage = { slug: "", title: "", sections: [], seo: { title: "", description: "" } };

/**
 * Services added after the CMS was loaded (lib/data/services.ts) appear in the menu, the Services hub and their category
 * page even when those were saved in Sanity before the services existed. Nothing is added twice.
 */
function withAddedMenuItems(menu: MenuItem[]): MenuItem[] {
  return menu.map((top) =>
    top.href !== "/services/"
      ? top
      : {
          ...top,
          children: top.children?.map((cat) => {
            const missing = addedServiceLinks.filter((a) => cat.href === `/services/${a.category}/` && !cat.children?.some((c) => c.href === a.href));
            return missing.length ? { ...cat, children: [...(cat.children ?? []), ...missing.map((a) => ({ label: a.title, href: a.href }))] } : cat;
          }),
        },
  );
}

/** Adds the category's new services to the accordion section that matches (the first one when no test is given). */
function withAddedItems(sections: Section[], category: string, matches: (s: Section) => boolean = () => true): Section[] {
  const add = addedServiceItems(category);
  if (!add.length) return sections;
  const at = sections.findIndex((s) => s._type === "accordionFeature" && matches(s));
  if (at < 0) return sections;
  return sections.map((s, i) => {
    if (i !== at || s._type !== "accordionFeature") return s;
    const missing = add.filter((a) => !s.items.some((it) => it.href === a.href));
    return missing.length ? { ...s, items: [...s.items, ...missing] } : s;
  });
}

/* ---------- Settings ---------- */

export const getSiteSettings = cache(async (): Promise<SiteSettings> => {
  const cms = await sanityFetch<Partial<SiteSettings>>(
    `*[_id == "siteSettings"][0]{
      name, legalName, phone, phoneDisplay, street, city, region, postalCode, latitude, longitude, mapsUrl,
      hoursLabel, hours[]{ day, value, opens, closes }, social[]{ network, href }, headerCta${LINK},
      menu[]{ label, href, children[]{ label, href, children[]{ label, href } } },
      privacyPolicyUrl, trustStrip, "logo": logo${IMG}, "footerLogo": footerLogo${IMG}
    }`,
    {},
    ["siteSettings"],
  );
  const s = merge({ ...fallbackSettings, menu: fallbackMenu }, cms);
  // The blog is always in the top menu (Kia, Oct 23), even when the menu saved in Sanity was made before it existed.
  if (!s.menu.some((m) => m.href === "/blog/")) s.menu = [...s.menu, { label: "Blog", href: "/blog/" }];
  s.menu = withAddedMenuItems(s.menu);
  if (s.mapsUrl) s.mapsUrl = mendMapsLink(s.mapsUrl);
  s.social = s.social.map((x) => (x.href ? { ...x, href: mendMapsLink(x.href) } : x));
  // tel: link always follows the displayed phone number.
  const digits = s.phone.replace(/\D/g, "");
  return { ...s, phoneHref: `tel:+${digits.length === 10 ? `1${digits}` : digits}` };
});

/* ---------- Treatment-template pages ---------- */

export const getCategories = cache(async (): Promise<ServiceCategory[]> => {
  const cms = await sanityFetch<Partial<ServiceCategory>[]>(`*[_type == "serviceCategory" && defined(slug.current)] | order(order asc) ${PAGE}`, {}, ["serviceCategory", "faq"]);
  return mergeBySlug(fallbackCategories, cms, { ...blankPage, order: 99 }).map((c) => ({ ...c, sections: withAddedItems(c.sections, c.slug) }));
});

export const getServices = cache(async (): Promise<Service[]> => {
  const cms = await sanityFetch<Partial<Service>[]>(
    `*[_type == "service" && defined(slug.current)] | order(order asc){ "slug": slug.current, "category": category->slug.current, title, order, ${SECTIONS}, ${SEO} }`,
    {},
    ["service", "serviceCategory", "faq"],
  );
  return mergeBySlug(fallbackServices, cms, { ...blankPage, category: "", order: 99 }).map((s) => ({ ...s, seo: { ...s.seo, description: mendDescription(s.seo.description) } }));
});

async function hub(id: string, fallback: HubContent): Promise<HubContent> {
  const cms = await sanityFetch<Partial<HubContent>>(`*[_id == $id][0]{ title, ${SECTIONS}, ${SEO} }`, { id }, [id, "faq"]);
  return normalizePage(merge(fallback, cms));
}

export const getServicesHub = cache(async () => {
  const page = await hub("servicesPage", fallbackServicesHub);
  const categories = [...new Set(addedServiceLinks.map((a) => a.category))];
  const sections = categories.reduce(
    (secs, cat) => withAddedItems(secs, cat, (s) => s._type === "accordionFeature" && s.link?.href === `/services/${cat}/`),
    page.sections,
  );
  return { ...page, sections };
});

/* ---------- Areas We Serve ---------- */

const WHY = `whyItems[]{ title, "text": coalesce(text, "") }`;
const FAQS = `faqs[]{ question, answer }`;

/** Lists a component reads are always present, even when emptied in the CMS. */
function normalizeArea<T>(page: T): T {
  const p = page as Loose;
  const out: Loose = {
    ...p,
    intro: arr<string>(p.intro),
    whyText: arr<string>(p.whyText),
    whyItems: arr<Loose>(p.whyItems).map((w) => ({ title: String(w.title ?? ""), text: String(w.text ?? "") })),
    faqs: arr<Loose>(p.faqs).map((f) => ({ question: String(f.question ?? ""), answer: arr<string>(f.answer) })),
  };
  if ("treatments" in p) {
    out.gettingHere = arr<string>(p.gettingHere);
    out.zips = arr<string>(p.zips);
    out.byline = arr<string>(p.byline);
    out.trustStrip = arr<string>(p.trustStrip);
    out.treatments = arr<Loose>(p.treatments).map((t) => ({ title: String(t.title ?? ""), text: String(t.text ?? ""), links: arr(t.links) }));
  } else {
    out.planText = arr<string>(p.planText);
  }
  return out as T;
}

export const getAreasHub = cache(async (): Promise<AreasHub> => {
  const cms = await sanityFetch<Partial<AreasHub>>(
    `*[_id == "areasPage"][0]{ approved, heading, subhead, "heroImage": heroImage${IMG}, intro, mapEmbedUrl, mapCaption, cardsHeading, whyHeading, ${WHY}, whyText, planHeading, planText, ${FAQS}, zipsHeading, zips, ctaHeading, ctaText, ${SEO} }`,
    {},
    ["areasPage"],
  );
  const hub = normalizeArea(merge(fallbackAreasHub, cms));
  return { ...hub, approved: cms?.approved ?? fallbackAreasHub.approved };
});

export const getAreaPages = cache(async (): Promise<AreaPage[]> => {
  const cms = await sanityFetch<Partial<AreaPage>[]>(
    `*[_type == "areaPage" && defined(slug.current)] | order(order asc){
      "slug": slug.current, order, approved, name, zips, cardLine, heading, subhead, "heroImage": heroImage${IMG},
      intro, gettingHere, mapFrom, mapTitle, treatmentsHeading, treatments[]{ title, text, "links": links[]${LINK} },
      whyHeading, ${WHY}, whyText, ${FAQS}, "reviews": reviews[]->{ quote, name, "rating": coalesce(rating, 5), source }, byline, bylineUrl, related{ title, text, href }, trustStrip, ${SEO}
    }`,
    {},
    ["areaPage", "testimonial"],
  );
  if (!cms?.length) return fallbackAreaPages;
  const bySlug = new Map(fallbackAreaPages.map((f) => [f.slug, f]));
  const blank: AreaPage = { ...fallbackAreaPages[0], slug: "", name: "", treatments: [], faqs: [], reviews: [], approved: false, order: 99 };
  // Treatment links and reviews may be emptied on purpose, so the CMS list replaces the built-in one.
  const merged = cms.map((c) => {
    const base = bySlug.get(c.slug ?? "") ?? { ...blank, slug: c.slug ?? "" };
    const page = normalizeArea(merge(base, c));
    return { ...page, approved: c.approved ?? base.approved, reviews: arr(c.reviews) as AreaPage["reviews"] };
  });
  const missing = fallbackAreaPages.filter((f) => !cms.some((c) => c.slug === f.slug));
  return [...merged, ...missing].sort((a, b) => a.order - b.order);
});

/* ---------- Collections ---------- */

const CODE_ONLY_TEAM = ["Dr. Jinnu Kim"];

export const getTeam = cache(async (): Promise<TeamMember[]> => {
  const cms = await sanityFetch<TeamMember[]>(
    `*[_type == "teamMember"] | order(order asc){ "id": _id, name, heading, bio, order, "photo": photo${IMG} }`,
    {},
    ["teamMember"],
  );
  if (!cms?.length) return fallbackTeam;
  const team = cms.map((m) => merge(fallbackTeam.find((f) => f.name === m.name) ?? { id: m.id, name: m.name, heading: m.heading, bio: [], order: m.order }, m));
  // Added at the client's request, Nov 13: code-only team entries not yet in Sanity are shown right after the entry before them in the fallback list.
  // Once the Sanity teamMember document exists (same name), the CMS copy is used and this adds nothing.
  for (const f of CODE_ONLY_TEAM) {
    if (team.some((m) => m.name === f)) continue;
    const entry = fallbackTeam.find((m) => m.name === f);
    const prev = fallbackTeam[fallbackTeam.findIndex((m) => m.name === f) - 1];
    const at = team.findIndex((m) => m.name === prev?.name);
    if (entry) team.splice(at === -1 ? team.length : at + 1, 0, entry);
  }
  return team;
});

/**
 * Before-and-after photos of Dr. Shir's own patients, by file name: the CMS copy (Sanity keeps the uploaded file name) or
 * the built-in one. Anything else in the CMS is not shown, so other practices' cases can never reach the site from there.
 * To add a case: upload it with the patient's written consent, then add its file name here.
 */
const OWN_CASE_FILES = ["smile-result-1.jpg", "smile-result-2.jpg", "smile-result-3.jpg"];
const isOwnCase = (c: BeforeAfterCase & { file?: string | null }) =>
  OWN_CASE_FILES.some((f) => c.file === f || c.image?.src?.endsWith(`/images/results/${f}`));

export const getCases = cache(async (): Promise<BeforeAfterCase[]> => {
  const cms = await sanityFetch<(BeforeAfterCase & { file?: string | null })[]>(
    `*[_type == "beforeAfterCase" && defined(image.asset)] | order(order asc){ "id": _id, title, groups, order, "image": image${IMG}, "file": image.asset->originalFilename }`,
    {},
    ["beforeAfterCase"],
  );
  const own = (cms ?? []).filter(isOwnCase).map(({ file: _file, ...c }) => (void _file, c));
  return own.length ? own : fallbackCases;
});

/** Every place shows the same own cases, whatever group they were filed under in the CMS. */
export async function getCaseGroup(group: BeforeAfterCase["groups"][number]) {
  void group;
  return getCases();
}

export const getTestimonials = cache(async (): Promise<Testimonial[]> => {
  const cms = await sanityFetch<Testimonial[]>(`*[_type == "testimonial"] | order(_createdAt asc){ quote, name, rating, source }`, {}, ["testimonial"]);
  return cms?.length ? cms.map((t) => ({ ...t, rating: t.rating ?? 5 })) : fallbackTestimonials;
});

export const getFaqs = cache(async (): Promise<Faq[]> => {
  const cms = await sanityFetch<Faq[]>(`*[_type == "faq"] | order(order asc){ question, answer }`, {}, ["faq"]);
  return cms?.length ? cms : fallbackFaqs;
});

/** Body paragraphs as text. A draft made elsewhere (TTR OS's staging check) may send Portable Text blocks instead of strings. */
function bodyText(body: unknown): string[] {
  return arr<unknown>(body).flatMap((b) => {
    if (typeof b === "string") return [b];
    const text = arr<Loose>((b as Loose | null)?.children).map((c) => String(c.text ?? "")).join("");
    return text.trim() ? [text] : [];
  });
}

export const getPosts = cache(async (): Promise<Post[]> => {
  // _updatedAt only stands in for a draft's missing date (a published post always has one), so nothing sorts or shows "undefined".
  const cms = await sanityFetch<(Post & { _updatedAt?: string })[]>(
    `*[_type == "post" && defined(slug.current)] | order(date desc){ "slug": slug.current, title, date, _updatedAt, author, category, service, excerpt, body, "image": image${IMG}, cta,
      "figures": figures[]{ _key, beforeHeading, "image": image${IMG}, caption, position },
      "blocks": blocks[]{ "_type": select(_type == "postFacts" => "facts", _type == "postSteps" => "steps", _type == "postOptions" => "options", _type), _key, beforeHeading, heading, items[]{ icon, label, value, title, text } },
      ${SEO} }`,
    {},
    ["post"],
  );
  if (!cms?.length) return fallbackPosts;
  // A post published in /cms replaces the built-in post with the same slug; built-in posts not yet in /cms stay.
  const published = cms.map(({ _updatedAt, ...p }) => ({
    ...p,
    title: p.title ?? "",
    date: p.date || (_updatedAt ?? new Date().toISOString()).slice(0, 10),
    body: bodyText(p.body).map(mendWords),
    seo: merge({ title: p.title ?? "", description: p.excerpt ?? "" }, p.seo),
  }));
  const slugs = new Set(published.map((p) => p.slug));
  return [...published, ...fallbackPosts.filter((p) => !slugs.has(p.slug))].sort((a, b) => b.date.localeCompare(a.date));
});

/* ---------- Pages from TTR OS (TTR-1873) ---------- */

/**
 * City and service pages TTR OS writes (Sanity type seoPage), shown at /<slug>/. Published pages only, except in a TTR OS draft
 * preview, where the drafts are read too (lib/sanity/fetch.ts). No built-in pages: an empty list when there are none.
 */
export const getSeoPages = cache(async (): Promise<SeoPage[]> => {
  type Raw = { slug?: string; path?: string; title?: string; subhead?: string; image?: Img; body?: unknown; seo?: Partial<Seo> & { publishedTime?: string; modifiedTime?: string }; _updatedAt?: string };
  const cms = await sanityFetch<Raw[]>(
    `*[_type == "seoPage" && (defined(slug.current) || defined(path))] | order(_createdAt asc){
      "slug": slug.current, path, title, subhead,
      "image": select(defined(image.asset) => image${IMG}, defined(mainImage.asset) => mainImage${IMG}),
      "body": body[]{ _type, _key, style, listItem, markDefs, children, alt, "src": asset->url, "width": asset->metadata.dimensions.width, "height": asset->metadata.dimensions.height },
      seo{ title, description, noIndex, "image": ogImage${IMG}, publishedTime, modifiedTime }, _updatedAt }`,
    {},
    ["seoPage"],
  );
  const seen = new Set<string>();
  return arr<Raw>(cms).flatMap((p) => {
    const slug = cleanSlug(p.slug) ?? cleanSlug(p.path);
    if (!slug || seen.has(slug)) return [];
    seen.add(slug);
    const title = String(p.title ?? "").trim();
    return [{
      slug,
      title,
      subhead: String(p.subhead ?? "").trim(),
      image: p.image?.src ? { ...p.image, alt: p.image.alt || title } : undefined,
      body: bodyItems(p.body, siteUrl),
      seo: { title: p.seo?.title || title, description: p.seo?.description ?? "", noIndex: !!p.seo?.noIndex, ...(p.seo?.image?.src ? { image: p.seo.image } : {}) },
      published: p.seo?.publishedTime || null,
      modified: p.seo?.modifiedTime || p._updatedAt || null,
    }];
  });
});

/* ---------- Page additions from TTR OS (TTR-3983) ---------- */

/**
 * The addition TTR OS saved for the page at `path` (lib/content-page.ts), or null. Published only, cached and refreshed by the
 * publish webhook like every other read; in a signed TTR OS preview the drafts are read (lib/sanity/fetch.ts), so a draft
 * addition shows there on the built-in pages too. No addition: the page shows its own copy, unchanged.
 */
export const getPageAddition = cache(async (path: string): Promise<PageAdditionDoc | null> => {
  const p = additionPath(path);
  return asAddition(await sanityFetch<unknown>(PAGE_ADDITION_QUERY, { path: p }, ["pageAddition"]));
});

/* ---------- Page singletons ---------- */

export const getHome = cache(async (): Promise<HomeContent> => {
  const CARDS = `cards[]{ title, text, "image": image${IMG} }`;
  const cms = await sanityFetch<Partial<HomeContent>>(
    `*[_id == "homePage"][0]{
      hero{ heading, tagline, cta${LINK}, "videoMp4": videoMp4.asset->url, "videoWebm": videoWebm.asset->url, "poster": poster${IMG} },
      intro{ heading, text, ${CARDS} },
      story{ heading, text, cta${LINK}, "slides": slides[]${IMG} },
      technology{ heading, text, items[]{ title, text, "image": image${IMG} } },
      work{ heading, text },
      values{ heading, text, cta${LINK}, ${CARDS} },
      ${SEO}
    }`,
    {},
    ["homePage"],
  );
  return merge(fallbackHome, cms);
});

export const getAboutPage = cache(async (): Promise<AboutContent> => {
  const cms = await sanityFetch<Partial<AboutContent>>(
    `*[_id == "aboutPage"][0]{ hero{ heading, text, "image": image${IMG} }, intro{ heading, text }, mission{ heading, text }, ${SEO} }`,
    {},
    ["aboutPage"],
  );
  return merge(fallbackAbout, cms);
});

export const getBeforeAfterPage = cache(async (): Promise<BeforeAfterContent> => {
  const cms = await sanityFetch<Partial<BeforeAfterContent>>(`*[_id == "beforeAfterPage"][0]{ hero{ heading, text, "image": image${IMG} }, gallery{ heading, text }, ${SEO} }`, {}, ["beforeAfterPage"]);
  const page = merge(fallbackBeforeAfter, cms);
  // The hero photo saved in /cms was another practice's (Oct 26, 2026): the practice's own photo is used whatever the CMS
  // holds, until the CMS copy is replaced (docs/photo-swap/SANITY-EDITS.md). It is also the page's share image.
  return { ...page, hero: { ...page.hero, image: fallbackBeforeAfter.hero.image } };
});

export const getAppointmentPage = cache(async (): Promise<AppointmentContent> => {
  const cms = await sanityFetch<Partial<AppointmentContent>>(`*[_id == "appointmentPage"][0]{ heading, "image": image${IMG}, hoursLabel, formButton, ${SEO} }`, {}, ["appointmentPage"]);
  return merge(fallbackAppointment, cms);
});

export const getThankYouPage = cache(async (): Promise<ThankYouContent> => {
  const cms = await sanityFetch<Partial<ThankYouContent>>(`*[_id == "thankYouPage"][0]{ heading, text, ${SEO} }`, {}, ["thankYouPage"]);
  const page = merge(fallbackThankYou, cms);
  return { ...page, seo: { ...page.seo, noIndex: true } };
});

export const getPrivacyPage = cache(async (): Promise<LegalContent> => {
  const cms = await sanityFetch<Partial<LegalContent>>(`*[_id == "privacyPage"][0]{ title, body, ${SEO} }`, {}, ["privacyPage"]);
  return merge(fallbackPrivacy, cms);
});
