import assert from "node:assert/strict";
import { test } from "node:test";
import { trackLead } from "./ads-tracking.ts";

test("one generate_lead with the form and page, and nothing else", () => {
  const sent: unknown[][] = [], dataLayer: unknown[] = [];
  Object.assign(globalThis, { window: { gtag: (...a: unknown[]) => sent.push(a), dataLayer } });
  trackLead({ form: "area", page: "dentist-near-malibu" });
  trackLead({ form: "appointment" });
  assert.deepEqual(sent, [["event", "generate_lead", { form: "area", page: "dentist-near-malibu" }], ["event", "generate_lead", { form: "appointment" }]]);
  assert.deepEqual(dataLayer, [{ event: "generate_lead", form: "area", page: "dentist-near-malibu" }, { event: "generate_lead", form: "appointment" }]);
});
