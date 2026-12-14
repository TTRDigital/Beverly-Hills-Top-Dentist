import type { Img } from "@/lib/types";
import { images } from "@/lib/data/images";

/*
 * Photos for the pages TTR OS writes (seoPage). Real photos of the practice only.
 * - Beside the text: the new photos Dr. Shir sent (TTR-3434, Dec 1; Kia, Dec 3: use them on these pages). Not on the homepage:
 *   Kia, Dec 3, "don't touch the home page".
 * - Full-width bands: the office photos of the homepage's "Thirty Years" slideshow, landscape ones first (TTR-4316).
 * lib/seo-page-layout.ts rotates both lists from each page's address, so neighbouring pages show different photos in each spot.
 */
// Treatment A and D are similar scenes, so they are never next to each other in the rotation.
export const PAGE_PHOTOS: Img[] = [images.newTreatmentA, images.newTeamGroup, images.newTreatmentD, images.newTreatmentB];

export const PAGE_BANDS: Img[] = [images.hallwayWide2, images.cosmeticDentistrySign, images.hallwayRoundTable, images.receptionDesk, images.hallwayFlowers, images.imagingArea];

/** The team photo keeps the caption it had on these pages before (TTR-3434); the treatment photos have none. */
export const photoCaption = (img: Img) => (img.src === images.newTeamGroup.src ? "The team at Beverly Hills Dental Arts Studio." : undefined);
