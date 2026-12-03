import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getAreaPages, getAreasHub, getCategories, getSeoPages, getServices, getSiteSettings } from "@/lib/content";
import type { AreaPage, SeoPage, Service, ServiceCategory } from "@/lib/types";
import { linkedSitePaths, namedIn, sectionize, splitFaq } from "@/lib/seo-page";
import { pageMetadata } from "@/lib/seo";
import { breadcrumbSchema, faqPageSchema, seoPageSchema } from "@/lib/schema";
import { images } from "@/lib/data/images";
import { AUTHORS, DEFAULT_AUTHOR } from "@/lib/data/blog";
import { JsonLd } from "@/components/ui/JsonLd";
import { AreaHero, Byline, FinalCta, StickyMobileBar, TrustStrip } from "@/components/areas/AreaBlocks";
import { COLUMN, Lead, RelatedPages, Sections, type RelatedLink } from "@/components/areas/SeoPageBlocks";
import { PageTeamPhoto, PageTreatmentPhotos } from "@/components/sections/NewPhotos";
import { Accordion } from "@/components/ui/Accordion";
import { RichText } from "@/components/ui/RichText";

type Props = { params: Promise<{ slug: string }> };

/*
 * City and service pages TTR OS writes into Sanity (TTR-1873, type seoPage), at /<slug>/, in the Areas We Serve design: hero with
 * the H1 and both buttons, Dr. Shir's byline, the trust strip, the text, the call band, the questions, the closing form.
 * Structured data: breadcrumb, WebPage (author, practice, dates) and FAQPage when the text has a questions section.
 *
 * Drafts: TTR OS saves a page as a draft and opens it with a signed preview link (lib/preview.ts, Vercel only). dynamicParams stays
 * at its default (true), like the blog, so a page that was not built yet opens in draft mode, and a page published later shows
 * after /api/revalidate. Anyone without draft mode gets published pages only; an address with no page gets the 404 page. A draft is
 * never indexed: only someone with the preview cookie can see one, and vercel.json sends X-Robots-Tag: noindex to them.
 * The static export only writes the slugs below.
 */

/** Top-level addresses that belong to other parts of the site; a page from TTR OS can never take one. */
const RESERVED = new Set(["about-us", "appointment", "areas-we-serve", "author", "before-after", "blog", "privacy-policy", "services", "sms-terms", "thank-you", "lp", "cms", "api", "_none"]);

export async function generateStaticParams() {
  const pages = (await getSeoPages()).filter((p) => !RESERVED.has(p.slug));
  // A static export needs at least one path. The placeholder renders the 404 page, is not linked anywhere,
  // and public/.htaccess answers it with a real 404.
  return pages.length ? pages.map((p) => ({ slug: p.slug })) : [{ slug: "_none" }];
}

async function load(params: Props["params"]): Promise<SeoPage | null> {
  const { slug } = await params;
  if (RESERVED.has(slug)) return null;
  const page = (await getSeoPages()).find((p) => p.slug === slug);
  return page && page.title ? page : null;
}

const HERO = images.hallwayWide2;

/** The H1 without a trailing "| <practice name>" (TTR OS titles end with it; the SEO title keeps it). */
function heading(title: string, names: string[]): string {
  const esc = (x: string) => x.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const alts = names.filter(Boolean).map(esc).join("|");
  const short = alts ? title.replace(new RegExp(`\\s*[|]\\s*(?:${alts})\\s*$`, "i"), "").trim() : title;
  return short || title;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const page = await load(params);
  return page ? pageMetadata(page.seo, `/${page.slug}/`, page.image ?? HERO) : { robots: { index: false } };
}

/** The service pages this page belongs with: the ones its text links to first, then the ones its heading names. At most three. */
function relatedServices(h1: string, links: string[], categories: ServiceCategory[], services: Service[]): RelatedLink[] {
  const all = [
    ...services.map((s) => ({ href: `/services/${s.category}/${s.slug}/`, page: s })),
    ...categories.map((c) => ({ href: `/services/${c.slug}/`, page: c })),
  ].filter((x) => !/\bhub\b/i.test(x.page.title));
  const linked = links.map((l) => all.find((x) => x.href === l)).filter((x): x is (typeof all)[number] => !!x);
  const named = all.filter((x) => namedIn(h1, x.page.title));
  const out: RelatedLink[] = [];
  for (const x of [...linked, ...named]) {
    if (out.length >= 3 || out.some((o) => o.href === x.href)) continue;
    out.push({ title: x.page.title.replace(/\s+Dentistry$/, ""), href: x.href, text: x.page.seo.description });
  }
  return out;
}

/** The approved area pages this page belongs with: linked from its text, or named in its heading ("West LA" in "West LA & Palms"). */
function relatedAreas(h1: string, links: string[], areas: AreaPage[]): RelatedLink[] {
  return areas
    .filter((a) => a.approved && (links.includes(`/areas-we-serve/${a.slug}/`) || a.name.split("&").some((part) => namedIn(h1, part.trim()))))
    .slice(0, 3)
    .map((a) => ({ title: a.name, href: `/areas-we-serve/${a.slug}/`, text: a.seo.description }));
}

/*
 * Top to bottom (TTR-3307; Kia, Nov 30: "remove the images on the page ... None of them is good. Just keep the homepage banner
 * video on the top"): the homepage banner itself, its video under the H1 and both buttons (the homepage's own still underneath;
 * phones and reduced motion get that still only, components/sections/HeroVideo.tsx), the byline and trust strip, then one centred
 * column: the opening answer in a light card, the sections with thin dividers, related services and areas as text cards, the
 * questions, anything after them; then the one booking block (buttons, hours and form) and the sticky bar on phones.
 * Photos (Kia, Dec 3, replacing the Nov 30 rule): the page's own body photos are still left out, but the new practice photos Dr. Shir sent show on
 * every page: the team photo under the opening answer and two treatment photos after the first sections (components/sections/NewPhotos.tsx).
 */
export default async function SeoPageRoute({ params }: Props) {
  const [page, hub, s, categories, services, areas] = await Promise.all([load(params), getAreasHub(), getSiteSettings(), getCategories(), getServices(), getAreaPages()]);
  if (!page) notFound();
  const path = `/${page.slug}/`;
  const track = `page-${page.slug}`;
  const { before, faq, after } = splitFaq(page.body);
  const h1 = heading(page.title, [s.name, s.legalName]);
  const author = AUTHORS[DEFAULT_AUTHOR];
  const { lead, sections } = sectionize(before);
  const rest = sectionize(after);
  const links = linkedSitePaths(page.body);
  const relServices = relatedServices(h1, links, categories, services);
  const relAreas = relatedAreas(h1, links, areas);
  return (
    <>
      <JsonLd data={breadcrumbSchema([{ name: "Home", path: "/" }, { name: h1, path }])} />
      <JsonLd data={seoPageSchema(page)} />
      {faq ? <JsonLd data={faqPageSchema(faq.items)} /> : null}
      <AreaHero s={s} page={track} heading={h1} subhead={page.subhead} image={images.heroPoster} video />
      <Byline names={[author.name]} url={author.url} />
      <TrustStrip items={s.trustStrip} />
      <article className="bg-white py-12 md:py-16">
        <div className={COLUMN}>
          <Lead items={lead} />
          <PageTeamPhoto />
          <Sections sections={sections} />
          <PageTreatmentPhotos slug={page.slug} />
          <RelatedPages heading="Related services" pages={relServices} />
          <RelatedPages heading="Areas We Serve" pages={relAreas} />
          {faq ? (
            <section className="mt-12 border-t border-line pt-10 md:mt-14 md:pt-12">
              <h2 className="h2 text-black">{faq.heading}</h2>
              <div className="mt-6">
                <Accordion items={faq.items.map((f) => ({ title: f.question, content: <RichText paras={f.answer} /> }))} />
              </div>
            </section>
          ) : null}
          {rest.lead.some((i) => i.kind === "text") ? (
            <RichText paras={rest.lead.flatMap((i) => (i.kind === "text" ? [i.text] : []))} className="mt-12 border-t border-line pt-10 text-[17px] leading-[1.75]" />
          ) : null}
          <Sections sections={rest.sections} />
        </div>
      </article>
      <FinalCta s={s} page={track} heading={hub.ctaHeading} />
      <StickyMobileBar s={s} page={track} />
    </>
  );
}
