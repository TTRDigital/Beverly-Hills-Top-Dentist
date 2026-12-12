/**
 * GoHighLevel lead delivery (lib/ghl.ts) and the rule that no webhook address is ever committed.
 *   npm test
 */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { deliverLead, ghlWebhooks } from "./ghl.ts";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const SELF = relative(ROOT, fileURLToPath(import.meta.url));

/** Webhook addresses that must only ever live in environment variables (Vercel, GitHub secrets). */
const WEBHOOKS: [string, RegExp][] = [
  ["GoHighLevel webhook host", /hooks\.leadconnectorhq\.com/i],
  ["GoHighLevel inbound webhook", /leadconnectorhq\.com\/hooks\//i],
  ["GoHighLevel inbound webhook (old domain)", /(msgsndr|gohighlevel|highlevel)\.com\/hooks\//i],
  ["GoHighLevel webhook trigger path", /\/webhook-trigger\//i],
  ["Zapier webhook", /hooks\.zapier\.com/i],
  ["Make webhook", /hook\.[a-z0-9]+\.make\.com/i],
  ["Slack webhook", /hooks\.slack\.com\/(services|workflows)\//i],
  ["Discord webhook", /discord(app)?\.com\/api\/webhooks\//i],
];

describe("source tree", () => {
  it("has no webhook address anywhere", () => {
    const files = execFileSync("git", ["ls-files", "-z", "--cached", "--others", "--exclude-standard"], { cwd: ROOT, encoding: "utf8", maxBuffer: 64 << 20 })
      .split("\0")
      .filter(Boolean);
    assert.ok(files.length > 100, `only ${files.length} files found under ${ROOT}`);
    const found: string[] = [];
    for (const file of files) {
      if (file === SELF) continue;
      let text: string;
      try {
        if (!statSync(join(ROOT, file)).isFile()) continue;
        text = readFileSync(join(ROOT, file), "latin1");
      } catch {
        continue; // deleted but not yet committed
      }
      for (const [what, re] of WEBHOOKS) {
        const m = re.exec(text);
        // Name the file and line, never the address itself.
        if (m) found.push(`${file}:${text.slice(0, m.index).split("\n").length} (${what})`);
      }
    }
    assert.deepEqual(found, [], `Webhook addresses are secrets: move them to an environment variable.\n${found.join("\n")}`);
  });
});

type Call = { url: string; init: RequestInit };

async function withEnv(env: Record<string, string>, fn: (calls: Call[], logs: string[]) => Promise<void>) {
  const keys = ["GHL_WEBHOOK_URL", "GHL_WEBHOOKS_OVERRIDE", "VERCEL_ENV"];
  const saved = Object.fromEntries(keys.map((k) => [k, process.env[k]]));
  const realFetch = globalThis.fetch;
  const realError = console.error;
  const calls: Call[] = [];
  const logs: string[] = [];
  for (const k of keys) delete process.env[k];
  Object.assign(process.env, env);
  globalThis.fetch = (async (url: string, init: RequestInit) => {
    calls.push({ url: String(url), init });
    return new Response('{"status":"Success"}', { status: 200 });
  }) as typeof fetch;
  console.error = (...a: unknown[]) => void logs.push(a.map(String).join(" "));
  try {
    await fn(calls, logs);
  } finally {
    globalThis.fetch = realFetch;
    console.error = realError;
    for (const k of keys) if (saved[k] === undefined) delete process.env[k];
    else process.env[k] = saved[k];
  }
}

// What app/api/lead builds for an appointment request (that code is unchanged); deliverLead must send exactly this.
const PAYLOAD = {
  source: "Website appointment form",
  submitted_at: "2026-12-12T18:00:00.000Z",
  name: "Pat Q Example",
  first_name: "Pat",
  last_name: "Q Example",
  email: "pat@example.com",
  phone: "+13105550147",
  phone_raw: "(310) 555-0147",
  message: "Cleaning, please",
  consent: true,
  tags: ["website-lead", "appointment-request"],
  spam_check: "ok",
  page_url: "https://beverlyhillstopdentist.com/contact/",
  lead_source: "Direct",
  lead_id: "lead_12345678",
  event_id: "evt_12345678",
};

const A = "https://hooks.test.invalid/a";
const B = "https://hooks.test.invalid/b";

describe("deliverLead", () => {
  it("posts the identical payload, method and headers as before to every webhook in GHL_WEBHOOK_URL", async () => {
    await withEnv({ VERCEL_ENV: "production", GHL_WEBHOOK_URL: ` "${A}", ${B} ,${A}` }, async (calls, logs) => {
      assert.equal(await deliverLead(PAYLOAD, "lead"), true);
      assert.deepEqual(calls.map((c) => c.url), [A, B]); // each once, in order
      for (const c of calls) {
        assert.equal(c.init.method, "POST");
        assert.deepEqual(c.init.headers, { "Content-Type": "application/json", Accept: "application/json" });
        assert.equal(c.init.body, JSON.stringify(PAYLOAD));
      }
      assert.deepEqual(logs, []);
    });
  });

  it("without GHL_WEBHOOK_URL in production: posts nothing, returns false and logs a clear error without any address", async () => {
    await withEnv({ VERCEL_ENV: "production" }, async (calls, logs) => {
      assert.equal(await deliverLead(PAYLOAD, "lead"), false); // the route then answers by TTR OS alone, or "please call us"
      assert.deepEqual(calls, []);
      assert.match(logs.join("\n"), /GHL_WEBHOOK_URL is not set/);
      assert.doesNotMatch(logs.join("\n"), /https?:\/\//);
    });
  });

  it("ignores values that are not https and says so without printing them", async () => {
    await withEnv({ VERCEL_ENV: "production", GHL_WEBHOOK_URL: "http://plain.test.invalid/x" }, async (calls, logs) => {
      assert.deepEqual(ghlWebhooks(), []);
      assert.equal(await deliverLead(PAYLOAD, "lead"), false);
      assert.deepEqual(calls, []);
      assert.match(logs.join("\n"), /set but holds no https URL/);
      assert.doesNotMatch(logs.join("\n"), /plain\.test\.invalid/);
    });
  });

  it("never reaches the real webhooks outside production", async () => {
    await withEnv({ VERCEL_ENV: "preview", GHL_WEBHOOK_URL: A }, async (calls) => {
      assert.deepEqual(ghlWebhooks(), []);
      assert.equal(await deliverLead(PAYLOAD, "lead"), false);
      assert.deepEqual(calls, []);
    });
  });

  it("GHL_WEBHOOKS_OVERRIDE (test runs) still replaces the list", async () => {
    await withEnv({ GHL_WEBHOOKS_OVERRIDE: "http://127.0.0.1:9/mock" }, async (calls) => {
      assert.equal(await deliverLead(PAYLOAD, "lead"), true);
      assert.deepEqual(calls.map((c) => c.url), ["http://127.0.0.1:9/mock"]);
    });
  });
});
