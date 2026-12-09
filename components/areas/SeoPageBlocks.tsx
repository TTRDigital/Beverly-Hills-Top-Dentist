import Link from "next/link";
import type { BodyItem, BodySection } from "@/lib/seo-page";
import { RichText } from "@/components/ui/RichText";
import { ArrowRight } from "@/components/ui/Icons";

/*
 * Blocks for the pages TTR OS writes (seoPage, TTR-3307). Content first and calm (Kia, Nov 30: "remove the images on the
 * page ... Just keep the homepage banner video on the top"): one centred column, no photos, quiet dividers between sections.
 * No words are added here: headings and text all come from the page, and the related cards use the titles and descriptions
 * of the site's own pages. Photos: since Dec 3 (Kia) the new practice photos show on the page (NewPhotos.tsx); the page's own body photos are still left out.
 */

/** The reading column: 680 to 720 px wide, centred. */
export const COLUMN = "mx-auto w-full max-w-[720px] px-4 sm:px-6";

/** The page's text only: photos in the body are left out on purpose. */
function Text({ items, className = "" }: { items: BodyItem[]; className?: string }) {
  const paras = items.flatMap((i) => (i.kind === "text" ? [i.text] : []));
  return paras.length ? <RichText paras={paras} className={className} /> : null;
}

/** The opening answer: a light card with the brand bar. */
export function Lead({ items }: { items: BodyItem[] }) {
  if (!items.some((i) => i.kind === "text")) return null;
  return (
    <div className="rounded-[10px] border border-line border-l-4 border-l-brand bg-paper px-6 py-5 text-[18px] leading-[1.65] text-ink md:px-7 md:py-6">
      <Text items={items} />
    </div>
  );
}

/** One section per "## " heading, each opened by a thin divider. */
export function Sections({ sections }: { sections: BodySection[] }) {
  return (
    <>
      {sections.map((s, n) => (
        <section key={n} className="mt-12 border-t border-line pt-10 md:mt-14 md:pt-12">
          <h2 className="h2 text-black">{s.heading}</h2>
          <Text items={s.items} className="mt-5 text-[17px] leading-[1.75]" />
        </section>
      ))}
    </>
  );
}

export type RelatedLink = { title: string; href: string; text?: string };

/** Text cards for the site's own pages this page belongs with: title, the page's description and a link. */
export function RelatedPages({ heading, pages }: { heading: string; pages: RelatedLink[] }) {
  if (!pages.length) return null;
  return (
    <section className="mt-12 border-t border-line pt-10 md:mt-14 md:pt-12">
      <h2 className="h2 text-black">{heading}</h2>
      <ul className="mt-6 grid gap-4">
        {pages.map((p) => (
          <li key={p.href}>
            <Link href={p.href} className="group block rounded-[10px] border border-line bg-white p-5 transition-colors duration-200 hover:border-brand md:p-6">
              <span className="flex items-center justify-between gap-4">
                <span className="text-h3 font-semibold text-black">{p.title}</span>
                <ArrowRight className="h-5 w-5 shrink-0 text-brand transition-transform group-hover:translate-x-1" />
              </span>
              {p.text ? <span className="mt-2 block text-[16px] leading-[1.6] text-body">{p.text}</span> : null}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
