/*
 * Leads go to TTR OS, the practice's own record of every request (Kia, Nov 3: no GoHighLevel; TTR-1164). Server to server, form
 * encoded, the same call the TTR OS tracker makes; the site key is public. TTR OS saves the lead (source "form") with the page and
 * the campaign details, and shows it on the Leads page. The visitor's address is forwarded so one visitor's tries are counted as one.
 */
const OS_URL = process.env.TTR_OS_URL || "https://portal.ttrdigitalmarketing.com";
const SITE_KEY = process.env.NEXT_PUBLIC_TTR_SITE_KEY || "upT3tdzrNNsUUjhtnbz_Nw";
const SITE_ORIGIN = "https://beverlyhillstopdentist.com";

export type OsLead = {
  name: string; phone: string; email?: string; service?: string; message?: string;
  pageUrl?: string; landingUrl?: string; referrer?: string; ip?: string; userAgent?: string;
};

const FORM_PATH = "/api/site/form";

/**
 * True only when TTR OS answered 2xx (it answers 204 to a form it saved or deliberately ignored). Any other answer means the
 * lead was not saved there: a 4xx (403 wrong key or origin, 404, 422 refused) is logged and not retried, since sending the same
 * request again cannot change it; a 5xx or a network failure gets one retry. Logs carry the status and path only, never the
 * visitor's details. When this and GoHighLevel both fail, the routes answer 502 and the form shows its "please call us" message.
 */
export async function sendLeadToTtrOs(l: OsLead): Promise<boolean> {
  const path = (() => { try { return new URL(l.pageUrl || "").pathname || "/"; } catch { return "/"; } })();
  const body = new URLSearchParams({ k: SITE_KEY, p: path, r: l.referrer || "", u: l.landingUrl || l.pageUrl || SITE_ORIGIN + path, f_name: l.name, f_phone: l.phone });
  if (l.email) body.set("f_email", l.email);
  if (l.service) body.set("f_service", l.service);
  if (l.message) body.set("f_message", l.message);
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const res = await fetch(`${OS_URL}${FORM_PATH}`, {
        method: "POST",
        headers: { "content-type": "application/x-www-form-urlencoded", "user-agent": l.userAgent || "Mozilla/5.0 (beverlyhillstopdentist.com form)", "x-forwarded-for": l.ip || "", origin: SITE_ORIGIN },
        body, signal: AbortSignal.timeout(8000),
      });
      if (res.status >= 200 && res.status < 300) return true;
      console.error(`[lead] TTR OS answered ${res.status} for ${FORM_PATH} (page ${path}): lead not saved there`);
      if (res.status < 500) return false;
    } catch (error) {
      console.error(`[lead] TTR OS could not be reached at ${FORM_PATH} (page ${path})`, error instanceof Error ? error.name : "");
    }
    await new Promise((r) => setTimeout(r, 600));
  }
  return false;
}
