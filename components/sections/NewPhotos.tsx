import Image from "next/image";
import { images } from "@/lib/data/images";

/*
 * The new photos Dr. Shir sent (TTR-3434, Dec 1). Kia, Dec 3: use them on the homepage and on the pages TTR OS writes too (this replaces the Nov 30
 * "no photos" rule for those pages). Real photos of the practice only. No names are written under a photo, because the people in it are not
 * named in the photo files; the captions say only what the photo shows.
 */
const TREATMENT = [images.newTreatmentA, images.newTreatmentC, images.newTreatmentD, images.newTreatmentB] as const;

/** A small stable number from a page's address, so each page picks different treatment photos but a page always shows the same ones. */
function pick(slug: string): number {
  let h = 0;
  for (const ch of slug) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return h % TREATMENT.length;
}

/** The homepage: the team photo beside a short heading, then four treatment photos. Sits right under the intro. */
export function HomeNewPhotos() {
  return (
    <section className="bg-paper px-2.5 py-[60px]" aria-labelledby="home-team">
      <div className="mx-auto grid max-w-[1200px] items-center gap-8 md:grid-cols-2 md:gap-12">
        <div className="relative mx-auto aspect-[1080/1149] w-full max-w-[520px] overflow-hidden rounded-[10px]">
          <Image src={images.newTeamGroup.src} alt={images.newTeamGroup.alt} fill sizes="(min-width: 768px) 520px, 100vw" className="object-cover" />
        </div>
        <div>
          <h2 id="home-team" className="h2 text-ink">Our team</h2>
          <p className="mt-4 text-[17px] leading-[1.7] text-body">The team at Beverly Hills Dental Arts Studio, in our treatment room on Bedford Drive.</p>
        </div>
      </div>
      <ul className="mx-auto mt-10 grid max-w-[1200px] grid-cols-2 gap-3 md:grid-cols-4 md:gap-4">
        {TREATMENT.map((img) => (
          <li key={img.src} className="relative aspect-[3/4] overflow-hidden rounded-[10px]">
            <Image src={img.src} alt={img.alt} fill sizes="(min-width: 768px) 25vw, 50vw" className="object-cover" />
          </li>
        ))}
      </ul>
    </section>
  );
}

/** A TTR OS page: the team photo under the opening answer. */
export function PageTeamPhoto() {
  return (
    <figure className="mt-10 overflow-hidden rounded-[10px] md:mt-12">
      <div className="relative aspect-[4/3] w-full">
        <Image src={images.newTeamGroup.src} alt={images.newTeamGroup.alt} fill sizes="(min-width: 768px) 720px, 100vw" className="object-cover object-top" />
      </div>
      <figcaption className="bg-paper px-4 py-3 text-[15px] text-body">The team at Beverly Hills Dental Arts Studio.</figcaption>
    </figure>
  );
}

/** A TTR OS page: two treatment photos side by side, different on each page. */
export function PageTreatmentPhotos({ slug }: { slug: string }) {
  const n = pick(slug), two = [TREATMENT[n], TREATMENT[(n + 1) % TREATMENT.length]];
  return (
    <ul className="mt-12 grid grid-cols-2 gap-3 md:mt-14 md:gap-4">
      {two.map((img) => (
        <li key={img.src} className="relative aspect-[3/4] overflow-hidden rounded-[10px]">
          <Image src={img.src} alt={img.alt} fill sizes="(min-width: 768px) 350px, 50vw" className="object-cover" />
        </li>
      ))}
    </ul>
  );
}
