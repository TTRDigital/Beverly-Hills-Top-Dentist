/*
 * GoHighLevel inbound webhooks that receive every website lead (appointment form and landing pages).
 * They come ONLY from the GHL_WEBHOOK_URL environment variable (Vercel, comma-separated; each lead is posted to all of them).
 * Never write a webhook address in the code: the repository is public (lib/ghl.test.ts fails on any webhook address).
 * public/api/lead.php (SiteGround) gets the same list from the GHL_WEBHOOK_URL GitHub secret (.github/workflows/deploy-siteground.yml).
 */

/** True only on the live site's production deployment (Vercel sets VERCEL_ENV). */
export const isProduction = () => process.env.VERCEL_ENV === "production";

/** True when a request must be accepted but nothing real may be sent: not production, and no test mock set up. */
export const isSandbox = () => !isProduction() && !(process.env.GHL_WEBHOOKS_OVERRIDE ?? "").trim();

/** The webhooks in GHL_WEBHOOK_URL, https only, without duplicates. */
export function ghlWebhooks(): string[] {
  // Test runs only: GHL_WEBHOOKS_OVERRIDE replaces the whole list (so a local mock gets the lead and the real webhooks never do). Never set in production.
  const only = (process.env.GHL_WEBHOOKS_OVERRIDE ?? "").split(/[\s,]+/).map((u) => u.trim()).filter((u) => /^https?:\/\//.test(u));
  if (only.length) return only;
  // The real webhooks (GHL_WEBHOOK_URL) are only used by the live site. Previews, localhost and test runs never reach them.
  if (!isProduction()) return [];
  const fromEnv = (process.env.GHL_WEBHOOK_URL ?? "").split(/[\s,]+/).map((u) => u.trim().replace(/^["']|["']$/g, ""));
  const urls = [...new Set(fromEnv)].filter((u) => u.startsWith("https://"));
  if (!urls.length) {
    // Loud on purpose, and never the value: without it no lead reaches GoHighLevel (TTR OS still gets it, see app/api/lead).
    console.error(`[ghl] GHL_WEBHOOK_URL is ${fromEnv.some(Boolean) ? "set but holds no https URL" : "not set"}: leads are NOT sent to GoHighLevel. Set it in Vercel (Project Settings > Environment Variables, Production).`);
  }
  return urls;
}

/** Posts one webhook, with one retry for rate limits, server errors and network failures. */
async function post(url: string, body: string, label: string): Promise<boolean> {
  for (let attempt = 0; attempt < 2; attempt++) {
    let status = 0;
    try {
      const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json" }, body, signal: AbortSignal.timeout(8000) });
      status = res.status;
      if (res.ok) return true;
      console.error(`[${label}] GoHighLevel webhook ${url.slice(-20)} answered ${status}`);
    } catch (error) {
      console.error(`[${label}] GoHighLevel webhook ${url.slice(-20)} failed`, error);
    }
    if (status !== 0 && status !== 429 && status < 500) break;
    await new Promise((r) => setTimeout(r, 600));
  }
  return false;
}

/** Sends the lead to every webhook at once. True when at least one accepted it (the lead is saved). */
export async function deliverLead(payload: Record<string, unknown>, label: string): Promise<boolean> {
  const urls = ghlWebhooks();
  if (!urls.length) return false;
  const body = JSON.stringify(payload);
  const results = await Promise.all(urls.map((u) => post(u, body, label)));
  return results.some(Boolean);
}
