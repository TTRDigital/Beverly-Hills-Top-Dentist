/* Browser side of the lead count: Google Analytics and the dataLayer get the form's name and the page, never anything personal. */

type W = { gtag?: (...a: unknown[]) => void; dataLayer?: unknown[] };

/** A lead id (not personal) and an event id made from it, kept with the lead in GoHighLevel. */
export function newLeadIds() {
  const id = typeof crypto.randomUUID === "function" ? crypto.randomUUID() : `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 12)}`;
  return { leadId: id, eventId: `lead_${id}` };
}

/** After the server accepted a lead: one generate_lead. */
export function trackLead(o: { form: string; page?: string }) {
  const w = window as unknown as W;
  const params = { form: o.form, ...(o.page ? { page: o.page } : {}) };
  w.gtag?.("event", "generate_lead", params);
  w.dataLayer?.push({ event: "generate_lead", ...params });
}
