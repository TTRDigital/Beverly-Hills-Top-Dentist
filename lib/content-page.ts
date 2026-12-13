/*
 * Page additions (Sanity type "pageAddition", sanity/schemaTypes/pageAddition.ts; TTR-3983, ported from the Alpha and Ideal
 * sites). TTR OS fixes a page it cannot edit as text by saving an addition for the page's address. Made for the 8 pages whose
 * H1 and opening words are built in code (the blog list, Dr. Shir's author page and the six built-in posts in lib/data), and it
 * works the same on a post published in /cms. The site applies it on top of the page's own copy:
 * - the H1 text replaced (`h1`; on a post, its title);
 * - one sentence in the opening words changed (`firstSentence` {from, to}, matched on the visible words, also across **bold**
 *   and [link](/path/) marks; not found: nothing changes, so a stale draft never garbles the page);
 * - a sentence put in front of the opening words (`leadSentence`, after any italic byline or leading "## " heading);
 * - sections added before the page's closing questions and call to action (on a post: joined into the article text, before
 *   its questions or its closing call to action).
 * Nothing changes on the live site until an addition is published (lib/content.ts getPageAddition reads published documents
 * only; a signed TTR OS preview reads the draft). Pure (no Next.js imports) so the tests load it.
 *
 * Text here is the site's paragraph format (components/ui/RichText.tsx): one string per paragraph, "## " and "### " headings,
 * "- " list items, **bold** and [words](/path/) links.
 */
import { bodyItems } from "./seo-page.ts";

type Loose = Record<string, unknown>;

type SectionDoc = {
  _key?: string | null;
  heading?: string | null;
  /** Portable Text (as TTR OS writes it) or plain paragraph strings. */
  body?: unknown;
  bullets?: (string | null)[] | null;
  cards?: { _key?: string | null; title?: string | null; text?: string | null; href?: string | null }[] | null;
};

/** An addition to an existing page (Sanity type "pageAddition"). */
export type PageAdditionDoc = {
  _id?: string;
  path?: string | null;
  h1?: string | null;
  /** In the page's opening words, the exact visible text `from` becomes `to`. Not found: nothing changes. */
  firstSentence?: { from?: string | null; to?: string | null } | null;
  /** A new sentence shown in front of the page's opening words, which stay. */
  leadSentence?: string | null;
  sections?: SectionDoc[] | null;
};

/** GROQ projection for a page addition. */
export const PAGE_ADDITION_FIELDS = `{ _id, path, h1, firstSentence{ from, to }, leadSentence, sections[]{ _key, heading, body, bullets, cards[]{ _key, title, text, href } } }`;
/** The addition for `$path`, newest first. Published only on the live site; in a preview the drafts perspective puts drafts first. */
export const PAGE_ADDITION_QUERY = `*[_type == "pageAddition" && path == $path] | order(_updatedAt desc)[0]${PAGE_ADDITION_FIELDS}`;

/** A page address as the additions store it: "/", or "/a/b/" with both slashes. */
export function additionPath(path: string): string {
  const p = `/${path.replace(/^\/+|\/+$/g, "")}/`;
  return p === "//" ? "/" : p;
}

const SITE = "https://beverlyhillstopdentist.com";
const isHeading = (p: string) => /^#{2,3} /.test(p);
const isListItem = (p: string) => /^(- |\d+\. |\| )/.test(p);
/** An italic byline ("*By Dr. Nushin Shir*" or "_By ..._"), or a plain "By <Name>" line ("By Dr. Nushin Shir, DDS, MPH"). */
const isByline = (p: string) =>
  /^([*_])By\s[^*_]*\1$/.test(p.trim()) || /^By\s+(Dr\.\s+)?[A-Z][\w.'-]*(\s+[A-Z][\w.'-]*){0,4}(,\s*[A-Z][A-Za-z.,\s]*)?$/.test(p.trim());

/** Plain words for a sentence typed by TTR OS: no markup, one line. */
const plainWords = (s: string) => s.replace(/\*\*/g, "").replace(/\s+/g, " ").trim();

/* ---------------- sections ---------------- */

/** The addition's sections as paragraphs: "## heading", its text, "- " bullets, cards as "### " (linked when it is a site page) with a line each. */
export function sectionParas(list: SectionDoc[] | null | undefined): string[][] {
  const out: string[][] = [];
  for (const s of list ?? []) {
    const heading = plainWords(String(s?.heading ?? ""));
    if (!heading) continue;
    const paras: string[] = [`## ${heading}`];
    for (const i of bodyItems(s.body, SITE)) if (i.kind === "text" && !/^## /.test(i.text)) paras.push(i.text);
    for (const b of s.bullets ?? []) if (plainWords(String(b ?? ""))) paras.push(`- ${plainWords(String(b))}`);
    for (const c of s.cards ?? []) {
      const title = plainWords(String(c?.title ?? "")).replace(/[[\]]/g, "");
      if (!title) continue;
      const href = String(c.href ?? "").trim();
      paras.push(`### ${/^\/([a-z0-9-]+\/)*$/.test(href) ? `[${title}](${href})` : title}`);
      const text = plainWords(String(c.text ?? ""));
      if (text) paras.push(text);
    }
    if (paras.length > 1) out.push(paras);
  }
  return out;
}

/** Does this addition change anything? */
export function hasAddition(doc: PageAdditionDoc | null | undefined): doc is PageAdditionDoc {
  return Boolean(
    doc &&
      (doc.h1?.trim() || doc.leadSentence?.trim() || (doc.firstSentence?.from?.trim() && doc.firstSentence.to?.trim()) || sectionParas(doc.sections).length),
  );
}

/* ---------------- text replacement across marks ---------------- */

type Span = { text: string; bold: boolean; href?: string };

/** One paragraph as the spans components/ui/RichText.tsx Inline shows: links first, then **bold** pairs in the text between them. */
export function spans(p: string): Span[] {
  const out: Span[] = [];
  const plain = (t: string) => t.split("**").forEach((x, i) => x && out.push({ text: x, bold: i % 2 === 1 }));
  let last = 0;
  for (const m of p.matchAll(/\[([^\]]+)\]\(([^)\s]+)\)/g)) {
    const at = m.index ?? 0;
    if (at > last) plain(p.slice(last, at));
    out.push({ text: m[1], bold: false, href: m[2] });
    last = at + m[0].length;
  }
  if (last < p.length) plain(p.slice(last));
  return out;
}

const joinSpans = (list: Span[]) => list.map((s) => (s.href ? `[${s.text}](${s.href})` : s.bold && s.text.trim() ? `**${s.text}**` : s.text)).join("");

/**
 * Replaces the first `from` (visible words, whitespace runs count as one space) in one paragraph, also when it crosses bold or
 * link marks. Inside one span the span keeps its mark; across spans the words before and after keep theirs and the new words go
 * between them as plain text. Returns null when `from` is not in the paragraph.
 */
export function replaceInPara(p: string, from: string, to: string): string | null {
  const want = from.replace(/\s+/g, " ").trim();
  if (!want) return null;
  const list = spans(p);
  const chars: { ch: string; span: number; off: number }[] = [];
  list.forEach((s, si) => {
    for (let o = 0; o < s.text.length; o++) {
      const ch = /\s/.test(s.text[o]) ? " " : s.text[o];
      if (ch === " " && chars[chars.length - 1]?.ch === " ") continue;
      chars.push({ ch, span: si, off: o });
    }
  });
  const at = chars.map((c) => c.ch).join("").indexOf(want);
  if (at < 0) return null;
  const a = chars[at];
  const b = chars[at + want.length - 1];
  const words = plainWords(to);
  if (a.span === b.span) {
    const s = list[a.span];
    const text = s.text.slice(0, a.off) + (s.href ? words.replace(/[[\]]/g, "") : words) + s.text.slice(b.off + 1);
    return joinSpans(list.map((x, i) => (i === a.span ? { ...x, text } : x)));
  }
  const before = { ...list[a.span], text: list[a.span].text.slice(0, a.off) };
  const after = { ...list[b.span], text: list[b.span].text.slice(b.off + 1) };
  return joinSpans([...list.slice(0, a.span), before, { text: words, bold: false }, after, ...list.slice(b.span + 1)].filter((s) => s.text));
}

/* ---------------- opening words ---------------- */

/** Where the opening words start: the first paragraph that is not a heading, a list item or an italic byline. -1: none. */
export function openingIndex(paras: string[]): number {
  return paras.findIndex((p) => p.trim() && !isHeading(p) && !isListItem(p) && !isByline(p));
}

/**
 * The opening words with the addition's first-sentence change and lead sentence. `leadAt` picks the paragraph the lead sentence
 * goes in front of (default: the first opening paragraph). Returns the same array when nothing applies.
 */
export function applyOpening(paras: string[], add: PageAdditionDoc | null | undefined, leadAt?: number): string[] {
  if (!hasAddition(add)) return paras;
  const start = openingIndex(paras);
  if (start < 0) return paras;
  let out = paras;
  const from = add.firstSentence?.from?.trim();
  const to = add.firstSentence?.to?.trim();
  if (from && to) {
    for (let i = start; i < out.length; i++) {
      if (isHeading(out[i])) continue;
      const next = replaceInPara(out[i], from, to);
      if (next === null) continue;
      out = out.map((p, j) => (j === i ? next : p));
      break;
    }
  }
  const lead = plainWords(add.leadSentence ?? "");
  const li = leadAt ?? start;
  if (lead && out[li] !== undefined) out = out.map((p, j) => (j === li ? `${lead} ${p}` : p));
  return out;
}

/** One opening paragraph (a page whose words are written in code) with the addition applied. */
export function applyOpeningText(text: string, add: PageAdditionDoc | null | undefined): string {
  return applyOpening([text], add)[0];
}

/** The H1 text: the addition's, or the page's own. */
export function additionH1(own: string, add: PageAdditionDoc | null | undefined): string {
  return add?.h1?.trim() || own;
}

/* ---------------- articles (blog posts) ---------------- */

const CLOSING = /\b(book|schedule|call|contact|appointment|request|ready to|talk with|visit us)\b/i;

/**
 * Where added sections join an article (paragraphs with "## " headings): before its questions (a "## " part holding two or more
 * "### " questions, as lib/blog-post.ts reads it), else before a short closing call to action (its last "## " part, a few lines
 * asking to book or call), else at the end.
 */
export function closingIndex(body: string[]): number {
  const h2s = body.map((p, i) => (p.startsWith("## ") ? i : -1)).filter((i) => i >= 0);
  for (const at of h2s) {
    const end = h2s.find((i) => i > at) ?? body.length;
    const qs = body.slice(at + 1, end).filter((p) => p.startsWith("### "));
    if (qs.length >= 2 && qs.every((q) => q.replace(/\*\*/g, "").trim().endsWith("?"))) return at;
  }
  const last = h2s[h2s.length - 1];
  if (last > 0) {
    const tail = body.slice(last + 1);
    if (tail.length <= 3 && !tail.some(isListItem) && CLOSING.test(tail.join(" "))) return last;
  }
  return body.length;
}

/** A post with the addition applied: the H1 is its title, the opening words its first paragraph, new sections join its text. */
export function applyAdditionToPost<P extends { title: string; body: string[] }>(post: P, add: PageAdditionDoc | null | undefined): P {
  if (!hasAddition(add)) return post;
  let body = applyOpening(post.body, add);
  const extra = sectionParas(add.sections).flat();
  if (extra.length) {
    const at = closingIndex(body);
    body = [...body.slice(0, at), ...extra, ...body.slice(at)];
  }
  return { ...post, title: additionH1(post.title, add), body };
}

/** Raw GROQ result, made safe: anything that is not an addition object is null. */
export function asAddition(raw: unknown): PageAdditionDoc | null {
  return raw && typeof raw === "object" && !Array.isArray(raw) ? (raw as Loose as PageAdditionDoc) : null;
}
