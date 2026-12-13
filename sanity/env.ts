/**
 * Beverly Hills Dental Sanity project. The project ID is public (it is in every image URL). It is pinned on purpose
 * (TTR-3983, as on the Ideal site): a shared or empty NEXT_PUBLIC_SANITY_PROJECT_ID must never point this site at another
 * project or at none, so the site always reads this dataset. Set NEXT_PUBLIC_BHD_SANITY_DATASET to use another dataset
 * (e.g. staging).
 */
export const projectId = "q5yxih7t";
export const dataset = process.env.NEXT_PUBLIC_BHD_SANITY_DATASET || "production";
export const apiVersion = "2025-02-19";
