import Image from "next/image";
import Link from "next/link";
import type { Img } from "@/lib/types";
import type { BodyItem, BodySection } from "@/lib/seo-page";
import { RichText } from "@/components/ui/RichText";
import { ArrowRight } from "@/components/ui/Icons";

/*
 * Blocks for the pages TTR OS writes (seoPage, TTR-3307): the page's own text laid out like the site's service and area pages,
 * in section blocks with the office photos beside them. No words are added here: headings and text all come from the page,
 * and the related cards use the titles and descriptions of the site's own pages.
 */

/** Text and photos in order: paragraphs through RichText, photos full width with rounded corners. */
function Flow({ items, className = "" }: { items: BodyItem[]; className?: string }) {
  const runs: ({ kind: "text"; paras: string[] } | Extract<BodyItem, { kind: "image" }>)[] = [];
  for (const i of items) {
    const last = runs[runs.length - 1];
    if (i.kind === "image") runs.push(i);
    else if (last?.kind === "text") last.paras.push(i.text);
    else runs.push({ kind: "text", paras: [i.text] });
  }
  return (
    <div className={className}>
      {runs.map((r, n) =>
        r.kind === "text" ? (
          <RichText key={n} paras={r.paras} />
        ) : (
          <figure key={n} className="my-8">
            <Image src={r.image.src} alt={r.image.alt} width={r.image.width} height={r.image.height} sizes="(min-width: 900px) 860px, 100vw" className="h-auto w-full rounded-[12px]" />
          </figure>
        ),
      )}
    </div>
  );
}

/** The opening answer: larger type in a card with the brand bar, right under the trust strip. */
export function Lead({ items }: { items: BodyItem[] }) {
  if (!items.length) return null;
  return (
    <section className="bg-paper py-12 md:py-16">
      <div className="container-x max-w-[900px]">
        <div className="rounded-[12px] border-l-4 border-brand bg-white p-6 text-[18px] leading-[1.65] text-ink shadow-[0_1px_2px_rgb(33_29_29/0.04),0_6px_20px_rgb(33_29_29/0.05)] md:p-8 md:text-[20px]" data-reveal>
          <Flow items={items} />
        </div>
      </div>
    </section>
  );
}

/**
 * One block per "## " section, white and paper by turns. Every other block without photos of its own gets an office photo
 * beside the text (above it on phones), on alternating sides, so a long page reads like the service pages and not one column.
 */
export function Sections({ sections, photos, startTone = 0 }: { sections: BodySection[]; photos: Img[]; startTone?: number }) {
  let used = 0;
  return (
    <>
      {sections.map((s, n) => {
        const tone = (n + startTone) % 2 ? "bg-paper" : "bg-white";
        const ownPhotos = s.items.some((i) => i.kind === "image");
        const photo = !ownPhotos && n % 2 === 1 && photos.length ? photos[used++ % photos.length] : null;
        const left = used % 2 === 0;
        return (
          <section key={n} className={`${tone} py-14 md:py-20`}>
            {photo ? (
              <div className="container-x grid gap-8 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:items-start lg:gap-14">
                <div className={`min-w-0 ${left ? "lg:order-2" : ""}`}>
                  <h2 className="h2 text-black">{s.heading}</h2>
                  <Flow items={s.items} className="mt-5 text-[17px] leading-[1.7]" />
                </div>
                <figure className={`relative order-first aspect-[4/3] overflow-hidden rounded-[12px] bg-beige lg:sticky lg:top-28 lg:aspect-[4/5] ${left ? "lg:order-1" : "lg:order-2"}`} data-reveal>
                  <Image src={photo.src} alt={photo.alt} fill sizes="(min-width: 1024px) 40vw, 100vw" className="object-cover" />
                </figure>
              </div>
            ) : (
              <div className="container-x max-w-[860px]">
                <h2 className="h2 text-black">{s.heading}</h2>
                <Flow items={s.items} className="mt-5 text-[17px] leading-[1.7]" />
              </div>
            )}
          </section>
        );
      })}
    </>
  );
}

export type RelatedLink = { title: string; href: string; text?: string; image?: Img };

/** Cards for the site's own pages this page belongs with: photo, title, the page's description and a link. */
export function RelatedPages({ heading, pages, tone = "bg-white" }: { heading: string; pages: RelatedLink[]; tone?: string }) {
  if (!pages.length) return null;
  return (
    <section className={`${tone} py-14 md:py-20`}>
      <div className="container-x">
        <h2 className="h2 text-black md:text-center">{heading}</h2>
        <ul className={`mt-10 grid gap-6 sm:grid-cols-2 ${pages.length >= 3 ? "lg:grid-cols-3" : "lg:mx-auto lg:max-w-[900px]"}`}>
          {pages.map((p) => (
            <li key={p.href} data-reveal>
              <Link href={p.href} className="group flex h-full flex-col overflow-hidden rounded-[12px] border border-line bg-paper transition-[border-color,box-shadow,translate] duration-300 hover:-translate-y-1 hover:border-brand hover:shadow-[0_18px_40px_rgb(33_29_29/0.12)]">
                {p.image ? (
                  <span className="relative block aspect-[16/10] bg-beige">
                    <Image src={p.image.src} alt="" fill sizes="(min-width: 1024px) 380px, (min-width: 640px) 50vw, 100vw" className="object-cover" />
                  </span>
                ) : null}
                <span className="flex flex-1 flex-col p-6">
                  <span className="block text-h3 font-semibold text-black">{p.title}</span>
                  {p.text ? <span className="mt-2 block flex-1 leading-[1.65]">{p.text}</span> : null}
                  <span className="text-cta mt-4 inline-flex items-center gap-2 self-start font-semibold text-brand">
                    Learn more<span className="sr-only"> about {p.title}</span>
                    <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
