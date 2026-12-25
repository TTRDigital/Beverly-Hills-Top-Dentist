/**
 * The two form endpoints (app/api/lead, app/api/lp-lead): a sender is thanked only when the lead was delivered. fetch is
 * replaced, so nothing leaves this machine.
 */
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { afterEach, beforeEach, test } from "node:test";

// "@/" imports, and next/server's after(), which only works inside a running Next.js server.
registerHooks({
  resolve(spec, ctx, next) {
    if (spec === "next/server") return { url: "data:text/javascript,export const after = (fn) => void fn();", shortCircuit: true };
    return next(spec.startsWith("@/") ? new URL(`../${spec.slice(2)}.ts`, import.meta.url).href : spec, ctx);
  },
});
process.env.TTR_OS_URL = "https://ttr-os.test";
const forms = {
  lead: (await import("../app/api/lead/route.vercel.ts")).POST,
  "lp-lead": (await import("../app/api/lp-lead/route.vercel.ts")).POST,
};

const HOST = "beverlyhillstopdentist.com";
const PERSON = { full_name: "Pat Example", email: "pat@example.com", phone: "310-555-0100", comment: "Is Tuesday possible?", consent: true, page_key: "gum-health", website_url: "", elapsed_ms: 9000, page_url: `https://${HOST}/appointment/`, lead_id: "abcd1234-lead", event_id: "lead_abcd1234-lead" };
const real = { fetch: globalThis.fetch, warn: console.warn, error: console.error, env: { ...process.env } };
let calls: { host: string; body: string }[] = [];
let status = 204;

beforeEach(() => {
  calls = [];
  status = 204;
  Object.assign(process.env, { VERCEL_ENV: "production", GHL_WEBHOOK_URL: "https://hook.test/a", OPENAI_ADS_CAPI_KEY: "left-over", NEXT_PUBLIC_CHATGPT_PIXEL: "left-over" }); // the last two: no longer read
  console.warn = console.error = () => {};
  globalThis.fetch = (async (url: string, init: RequestInit) => {
    calls.push({ host: new URL(url).host, body: String(init.body) });
    return new Response(null, { status });
  }) as typeof fetch;
});
afterEach(() => {
  globalThis.fetch = real.fetch;
  console.warn = real.warn;
  console.error = real.error;
  process.env = { ...real.env };
});

let visitor = 0;
async function send(form: keyof typeof forms, extra: Record<string, unknown> = {}) {
  const headers = { "content-type": "application/json", host: HOST, origin: `https://${HOST}`, "user-agent": "UA", "x-forwarded-for": `203.0.113.${++visitor}` };
  const res = await forms[form](new Request(`https://${HOST}/api/${form}/`, { method: "POST", headers, body: JSON.stringify({ ...PERSON, ...extra }) }));
  return { status: res.status, body: (await res.json()) as { ok: boolean; delivered?: boolean } };
}

for (const form of ["lead", "lp-lead"] as const) {
  test(`${form}: a request goes to GoHighLevel and TTR OS, nowhere else, and is thanked`, async () => {
    assert.deepEqual(await send(form), { status: 200, body: { ok: true, delivered: true } });
    assert.deepEqual(calls.map((c) => c.host).sort(), ["hook.test", "ttr-os.test"]);
    for (const c of calls) assert.match(c.body, /Is(%20|\+| )Tuesday/);
  });

  test(`${form}: what the spam check stops is not sent and not thanked, and a second press goes through, marked`, async () => {
    const first = await send(form, { website_url: "https://example.com", elapsed_ms: 1400 });
    assert.deepEqual([first.status, first.body.ok, calls.length], [400, false, 0]);
    assert.equal((await send(form, { website_url: "https://example.com", elapsed_ms: 4000 })).body.delivered, true);
    assert.match(calls.find((c) => c.host === "hook.test")!.body, /suspected-spam/);
  });

  test(`${form}: one sign of spam alone is delivered, marked`, async () => {
    assert.equal((await send(form, { elapsed_ms: 1400 })).body.delivered, true);
    assert.match(calls.find((c) => c.host === "hook.test")!.body, /suspected-spam/);
  });

  test(`${form}: a request nobody took is not thanked`, async () => {
    status = 400;
    const r = await send(form);
    assert.deepEqual([r.status, r.body.ok], [502, false]);
  });
}
