import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import type { Img } from "@/lib/types";
import type { Author } from "@/lib/data/blog";
import type { BodyItem, BodySection } from "@/lib/seo-page";
import type { CardRun, SectionLayout } from "@/lib/seo-page-layout";
import { RichText, Inline } from "@/components/ui/RichText";
import { SideCta } from "@/components/blog/PostHeader";

/*
 * The design of the pages TTR OS writes (seoPage, TTR-4316; Kia, Dec 14: same template, images and words, a better design).
 * Built only from the site's own blocks (TTR-3657, no new design): the home "Technology and Innovation" photo-beside-text
 * rows, the home "Thirty Years" photo band, the home card grid and the paper tint, the treatment pages' photo cards and the
 * blog's side box. No words are added here except the site's own (the author's name and credentials, the side box).
 */

/** The page's text only: photos inside the body are left out, as before. */
function Text({ items, className = "" }: { items: BodyItem[]; className?: string }) {
  const paras = items.flatMap((i) => (i.kind === "text" ? [i.text] : []));
  return paras.length ? <RichText paras={paras} className={className} /> : null;
}

/** Dr. Shir's byline as a small card: her photo, name (linking to her author page), credentials and role. */
export function AuthorCard({ author }: { author: Author }) {
  return (
    <section aria-label="Byline" className="inline-flex max-w-full items-center gap-4 rounded-[12px] bg-white p-3 pr-5 ring-1 ring-black/5">
      <Image src={author.image.src} alt={author.image.alt} width={56} height={56} sizes="56px" className="h-14 w-14 shrink-0 rounded-full object-cover object-top" />
      <p className="text-[15px] leading-snug text-body">
        By{" "}
        <Link href={author.url} className="font-semibold text-brand">
          {author.name}
        </Link>
        , {author.credentials}
        <span className="block text-ink/70">{author.jobTitle}</span>
      </p>
    </section>
  );
}

/** The opening answer as a wide band under the trust strip, with the author card above it. */
export function IntroBand({ items, author }: { items: BodyItem[]; author: Author }) {
  return (
    <section className="bg-paper py-10 md:py-16">
      <div className="container-x max-w-[1000px]">
        <AuthorCard author={author} />
        <Text items={items} className="mt-7 text-[18px] leading-[1.65] text-ink md:text-[21px] md:leading-[1.6]" />
      </div>
    </section>
  );
}

/** The page's column with the blog's "talk it through" box beside it on desktop, sticky while the column scrolls. */
export function WithAside({ phone, phoneHref, children, className = "" }: { phone: string; phoneHref: string; children: ReactNode; className?: string }) {
  return (
    <div className={`container-x grid gap-12 lg:grid-cols-[minmax(0,1fr)_280px] lg:gap-14 ${className}`}>
      <div className="min-w-0">{children}</div>
      <aside className="hidden lg:block">
        <div className="sticky top-28">
          <SideCta phone={phone} phoneHref={phoneHref} />
        </div>
      </aside>
    </div>
  );
}

const H2 = "h2 text-black";
const BODY = "mt-5 text-[17px] leading-[1.75]";

/** One "## " section of the page, in the layout planSections chose for it. */
export function SectionBlock({ section, layout, photo, caption, band }: { section: BodySection; layout: SectionLayout; photo?: Img; caption?: string; band?: Img }) {
  if (layout.kind === "cards") return <CardsSection heading={section.heading} run={layout.run} />;
  if (layout.kind === "band" && band) {
    return (
      <section className="relative flex min-h-[440px] flex-col justify-end overflow-hidden rounded-[12px] p-6 text-white md:min-h-[480px] md:p-12">
        <Image src={band.src} alt={band.alt} fill sizes="(min-width: 1024px) 900px, 92vw" className="object-cover" />
        <div aria-hidden="true" className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/60 to-black/40 md:from-black/75 md:via-black/45 md:to-black/15" />
        <div className="relative md:max-w-[680px]">
          <h2 className="h2">{section.heading}</h2>
          <Text items={section.items} className={BODY} />
        </div>
      </section>
    );
  }
  if (layout.kind === "photo" && photo) {
    return (
      <section className="grid items-center gap-8 md:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] md:gap-10">
        <figure className={`overflow-hidden rounded-[12px] ${layout.side === "right" ? "order-last" : "order-last md:order-first"}`}>
          <div className="relative aspect-[4/3] md:aspect-[4/5]">
            <Image src={photo.src} alt={photo.alt} fill sizes="(min-width: 1024px) 400px, (min-width: 768px) 45vw, 92vw" className="object-cover object-top" />
          </div>
          {caption ? <figcaption className="bg-paper px-4 py-3 text-[15px] text-body">{caption}</figcaption> : null}
        </figure>
        <div>
          <h2 className={H2}>{section.heading}</h2>
          <Text items={section.items} className={BODY} />
        </div>
      </section>
    );
  }
  return (
    <section className="rounded-[12px] bg-paper px-5 py-8 md:px-10 md:py-10">
      <h2 className={H2}>{section.heading}</h2>
      <Text items={section.items} className={BODY} />
    </section>
  );
}

/** A section that lists questions or steps: its text, then the items as the home's card grid (1, 2 or 3 columns). */
function CardsSection({ heading, run }: { heading: string; run: CardRun }) {
  const List = run.numbered ? "ol" : "ul";
  return (
    <section className="rounded-[12px] bg-paper px-5 py-8 md:px-10 md:py-10">
      <h2 className={H2}>{heading}</h2>
      <Text items={run.before} className={BODY} />
      <List className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {run.cards.map((c, i) => (
          <li key={i} className="flex gap-3 rounded-[10px] bg-white p-5 text-[16px] leading-[1.6] text-ink ring-1 ring-black/5" data-reveal style={{ "--i": i } as React.CSSProperties}>
            {run.numbered ? (
              <span aria-hidden="true" className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-brand text-[14px] font-semibold text-white">
                {i + 1}
              </span>
            ) : null}
            <span>
              <Inline text={c} />
            </span>
          </li>
        ))}
      </List>
      <Text items={run.after} className={BODY} />
    </section>
  );
}

export type RelatedImageLink = { title: string; href: string; text?: string; image?: Img };

/** Related pages as the treatment pages' photo cards: photo, title and the page's own description, all one link. */
export function RelatedImageCards({ heading, pages }: { heading: string; pages: RelatedImageLink[] }) {
  if (!pages.length) return null;
  return (
    <section>
      <h2 className={H2}>{heading}</h2>
      <ul className="mt-6 grid gap-8 sm:grid-cols-2 xl:grid-cols-3 sm:gap-5">
        {pages.map((p) => (
          <li key={p.href}>
            <Link href={p.href} className="group block">
              {p.image ? (
                <span className="relative block h-[220px] overflow-hidden rounded-[10px]">
                  <Image src={p.image.src} alt={p.image.alt || p.title} fill sizes="(min-width: 1280px) 280px, (min-width: 640px) 45vw, 92vw" className="object-cover transition-transform duration-500 group-hover:scale-[1.03]" />
                </span>
              ) : null}
              <span className="mt-4 block text-h3 font-semibold uppercase text-black transition-colors group-hover:text-brand">{p.title}</span>
              {p.text ? <span className="mt-2 block text-[16px] leading-[1.6] text-body">{p.text}</span> : null}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
