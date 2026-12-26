import type { BodyItem } from "@/lib/seo-page";
/* Content types shared by lib/data (built-in content), lib/content.ts (Sanity) and the components. */

export type Img = { src: string; alt: string; width: number; height: number };
export type Link = { label: string; href: string };
export type Seo = { title: string; description: string; noIndex?: boolean; image?: Img };

/** Paragraphs are plain strings; **double asterisks** mark bold text, [text](/path/) is a link, and a paragraph starting "## " or "### " is a heading (see components/ui/RichText.tsx). */
export type Paragraphs = string[];

/* ---------- Sections of the treatment template (services, categories, McLean and root pages) ---------- */

export type Overlay = "none" | "dark" | "left";

export type HeroSection = {
  _type: "hero";
  _key?: string;
  heading: string;
  subheading?: string;
  text: Paragraphs;
  image?: Img;
  overlay: Overlay;
  overlayOpacity?: number;
  /** Optional maximum width of the text, in px (some pages use a narrower column). */
  textMaxWidth?: number;
};

export type TextBandSection = { _type: "textBand"; _key?: string; heading: string; text: Paragraphs; link?: Link; tone: "light" | "dark" };

export type AccordionFeatureSection = {
  _type: "accordionFeature";
  _key?: string;
  heading: string;
  text: Paragraphs;
  image?: Img;
  /** "dark" (default, as on the old treatment pages) or "light" (off-white band). */
  tone?: "dark" | "light";
  /** Each item can link to its own page (the services hub uses this). */
  items: { title: string; body: Paragraphs; href?: string }[];
  link?: Link;
  textMaxWidth?: number;
};

export type CardPairSection = {
  _type: "cardPair";
  _key?: string;
  heading: string;
  text: Paragraphs;
  link?: Link;
  cards: { image?: Img; title: string; text: Paragraphs }[];
};

export type StepsSection = {
  _type: "steps";
  _key?: string;
  heading: string;
  text: Paragraphs;
  link?: Link;
  items: { icon?: Img; title: string; text: string }[];
};

export type ImageBandSection = { _type: "imageBand"; _key?: string; heading: string; text: Paragraphs; image?: Img; overlay: Overlay; overlayOpacity?: number; textMaxWidth?: number };

export type Faq = { question: string; answer: Paragraphs };

export type FaqSection = { _type: "faq"; _key?: string; heading: string; text: Paragraphs; items: Faq[] };

export type TopicsSection = {
  _type: "topics";
  _key?: string;
  blocks: { heading: string; text: Paragraphs }[];
  columns: string[][];
  logos: Img[];
};

export type IconFeaturesSection = {
  _type: "iconFeatures";
  _key?: string;
  heading: string;
  text: Paragraphs;
  items: { icon?: Img; title: string; text: string }[];
};

export type Section =
  | HeroSection
  | TextBandSection
  | AccordionFeatureSection
  | CardPairSection
  | StepsSection
  | ImageBandSection
  | FaqSection
  | TopicsSection
  | IconFeaturesSection;

/** A page built from treatment-template sections. */
export type TreatmentPage = { slug: string; title: string; sections: Section[]; seo: Seo };

export type ServiceCategory = TreatmentPage & { order: number };
export type Service = TreatmentPage & { category: string; order: number };

/** McLean treatment pages and the other location-style pages, keyed by the folder they live in. */
/* ---------- Site ---------- */

export type MenuItem = { label: string; href: string; children?: MenuItem[] };

export type Hours = { day: string; value: string; opens?: string; closes?: string };

export type SiteSettings = {
  name: string;
  legalName: string;
  phone: string;
  phoneDisplay: string;
  phoneHref: string;
  street: string;
  city: string;
  region: string;
  postalCode: string;
  latitude?: number;
  longitude?: number;
  mapsUrl?: string;
  hours: Hours[];
  hoursLabel: string;
  social: { network: "facebook" | "instagram" | "google" | "yelp" | "youtube" | "tiktok" | "x" | "linkedin"; href: string }[];
  headerCta: Link;
  menu: MenuItem[];
  logo: Img;
  footerLogo: Img;
  privacyPolicyUrl: string;
  /** Short trust points shown under the call-to-action buttons (area pages). */
  trustStrip: string[];
};

export type TeamMember = {
  id: string;
  name: string;
  heading: string;
  /** Phones show a shorter heading and bio for some members, exactly as on the old site. */
  bio: Paragraphs;
  photo?: Img;
  order: number;
};

export type BeforeAfterCase = {
  id: string;
  title: string;
  image: Img;
  /** results: home and thank-you carousel; gallery: before/after page grid (desktop); galleryMobile: before/after page carousel (phones). */
  groups: ("results" | "gallery" | "galleryMobile")[];
  order: number;
};

export type Testimonial = { quote: string; name: string; rating: number; source?: string };

/** A photo inside a blog post, shown above the H2 whose text is beforeHeading (as written in the body, without "## "), with a caption. position is an optional CSS object-position for the crop, for example "center 30%". */
export type PostFigure = { _key?: string; beforeHeading: string; image: Img; caption: string; position?: string; alt?: string };

/**
 * A visual block inside a blog post, built in HTML so Google and AI tools read every word: quick facts (label and value),
 * numbered steps, or option cards with a line icon by name (components/blog/BlogIcons.tsx). It sits above the H2 named in
 * beforeHeading; a block without one, or whose heading is not found, sits under the opening answer.
 */
export type PostBlock =
  | { _type: "facts"; _key?: string; beforeHeading?: string; heading?: string; items: { icon?: string; label: string; value: string }[] }
  | { _type: "steps"; _key?: string; beforeHeading?: string; heading?: string; items: { title: string; text: string }[] }
  | { _type: "options"; _key?: string; beforeHeading?: string; heading?: string; items: { icon?: string; title: string; text: string }[] };

export type Post = {
  slug: string;
  title: string;
  date: string;
  author?: string;
  category?: string;
  service?: string;
  excerpt?: string;
  /** The approved text, paragraph by paragraph. The design around it (photos, blocks) lives in the fields below. */
  body: Paragraphs;
  image?: Img;
  /** Optional: where a tall or wide photo is cropped in the banner and the card (CSS object-position, e.g. "50% 58%"). */
  imagePosition?: string;
  /** Photos between the sections, each above the heading it names. */
  figures?: PostFigure[];
  /** Quick facts, numbered steps and option cards between the sections. */
  blocks?: PostBlock[];
  /** One sentence for the call-to-action band in the middle of the article. */
  cta?: string;
  /** Optional: false leaves out the "More from the blog" cards, whose photos come from the other posts. */
  moreFromBlog?: boolean;
  seo: Seo;
};

/* ---------- Page singletons ---------- */

export type Card = { image?: Img; title: string; text: Paragraphs };

export type HomeContent = {
  hero: { heading: string; tagline: string; cta: Link; videoMp4?: string; videoWebm?: string; poster?: Img };
  intro: { heading: string; text: string; cards: Card[] };
  story: { heading: string; text: Paragraphs; cta: Link; slides: Img[] };
  technology: { heading: string; text: Paragraphs; items: { title: string; text: string; image?: Img }[] };
  work: { heading: string; text: string };
  values: { heading: string; text: string; cta: Link; cards: Card[] };
  seo: Seo;
};

export type AboutContent = {
  hero: { heading: string; text: string; image?: Img };
  intro: { heading: string; text: string };
  mission: { heading: string; text: string };
  seo: Seo;
};

export type BeforeAfterContent = { hero: { heading: string; text: string; image?: Img }; gallery: { heading: string; text: string }; seo: Seo };

export type AppointmentContent = { heading: string; image?: Img; hoursLabel: string; formButton: string; seo: Seo };

export type ThankYouContent = { heading: string; text: string; seo: Seo };

export type HubContent = { title: string; sections: Section[]; seo: Seo };

export type LegalContent = { title: string; body: Paragraphs; seo: Seo };

/* ---------- Areas We Serve ---------- */

export type AreaTreatment = { title: string; text: string; links: Link[] };
export type AreaWhyItem = { title: string; text: string };

/** One neighborhood page under /areas-we-serve/. approved: false = noindex, out of the sitemap. */
export type AreaPage = {
  slug: string;
  /** Plays the site hero video over the hero photo (large screens only). Built-in setting, not edited in the CMS. */
  heroVideo?: boolean;
  order: number;
  approved: boolean;
  name: string;
  zips: string[];
  /** The line on this area's hub card. */
  cardLine: string;
  heading: string;
  subhead: string;
  heroImage?: Img;
  intro: Paragraphs;
  gettingHere: Paragraphs;
  /** Start point of the route map; the end point is the office. */
  mapFrom: string;
  mapTitle: string;
  treatmentsHeading: string;
  treatments: AreaTreatment[];
  whyHeading: string;
  whyItems: AreaWhyItem[];
  whyText: Paragraphs;
  faqs: Faq[];
  /** Shown only when real reviews with written permission are added. */
  reviews: Testimonial[];
  /** Optional: the dentists named in the byline under the hero (names as in lib/data/blog.ts AUTHORS). */
  byline?: string[];
  /** Optional: where the byline names link (default: each dentist's page in lib/data/blog.ts). */
  bylineUrl?: string;
  /** Optional: one related page of the site, shown as a card before the FAQ. */
  related?: AreaRelated;
  /** Optional: this page's own trust strip; empty or missing shows the site-wide one. */
  trustStrip?: string[];
  /** Optional: a long-form article (headings, lists, links) shown after the intro, instead of the route, treatments and why-row blocks. */
  article?: Paragraphs;
  /** Optional: closing invitation shown after the questions. */
  closing?: Paragraphs;
  seo: Seo;
};

export type AreaRelated = { title: string; text: string; href: string };

export type AreasHub = {
  approved: boolean;
  heading: string;
  subhead: string;
  heroImage?: Img;
  intro: Paragraphs;
  /** Optional custom map (e.g. Google My Maps with the six areas shaded); otherwise the office pin. */
  mapEmbedUrl?: string;
  mapCaption: string;
  cardsHeading: string;
  whyHeading: string;
  whyItems: AreaWhyItem[];
  whyText: Paragraphs;
  planHeading: string;
  planText: Paragraphs;
  faqs: Faq[];
  zipsHeading: string;
  zips: string;
  ctaHeading: string;
  ctaText: string;
  seo: Seo;
};

/* ---------- Pages from TTR OS (TTR-1873): Sanity type seoPage, at /<slug>/ ---------- */

export type SeoPage = {
  slug: string;
  title: string;
  subhead: string;
  image?: Img;
  /** Paragraphs in the site's format and photos, in order (lib/seo-page.ts). */
  body: BodyItem[];
  seo: Seo;
  /** ISO dates from TTR OS, for the structured data. */
  published: string | null;
  modified: string | null;
};
