/**
 * Lead forwarding to TTR OS (lib/ttr-os-lead.ts): only a 2xx answer counts as delivered, and the log never carries the visitor's details.
 *   npm test
 */
import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it } from "node:test";
import { sendLeadToTtrOs, type OsLead } from "./ttr-os-lead.ts";

const LEAD: OsLead = { name: "Visitor Name", phone: "310-555-0100", email: "visitor@example.com", message: "A private note", pageUrl: "https://beverlyhillstopdentist.com/appointment/" };
const realFetch = globalThis.fetch;
const realError = console.error;
let calls = 0;
let logs: string[] = [];

/** TTR OS answers each attempt with the next status in the list (a thrown error for "net"). */
function answer(...statuses: (number | "net")[]) {
  globalThis.fetch = (async () => {
    const s = statuses[Math.min(calls++, statuses.length - 1)];
    if (s === "net") throw new TypeError("fetch failed");
    return new Response(null, { status: s });
  }) as typeof fetch;
}

beforeEach(() => {
  calls = 0;
  logs = [];
  console.error = (...args: unknown[]) => void logs.push(args.map(String).join(" "));
});
afterEach(() => {
  globalThis.fetch = realFetch;
  console.error = realError;
});

const noVisitorData = () => {
  for (const line of logs) for (const v of [LEAD.name, LEAD.phone, LEAD.email!, LEAD.message!]) assert.ok(!line.includes(v), `log shows visitor data: ${line}`);
};

describe("sendLeadToTtrOs", () => {
  for (const ok of [200, 204]) {
    it(`${ok} is delivered`, async () => {
      answer(ok);
      assert.equal(await sendLeadToTtrOs(LEAD), true);
      assert.equal(calls, 1);
      assert.deepEqual(logs, []);
    });
  }
  for (const refused of [403, 404, 422]) {
    it(`${refused} is not delivered, is logged with status and path, and is not retried`, async () => {
      answer(refused);
      assert.equal(await sendLeadToTtrOs(LEAD), false);
      assert.equal(calls, 1);
      assert.equal(logs.length, 1);
      assert.match(logs[0], new RegExp(`answered ${refused} for /api/site/form \\(page /appointment/\\)`));
      noVisitorData();
    });
  }
  it("500 twice is not delivered, after one retry", async () => {
    answer(500, 500);
    assert.equal(await sendLeadToTtrOs(LEAD), false);
    assert.equal(calls, 2);
    assert.equal(logs.length, 2);
    assert.match(logs[0], /answered 500 for \/api\/site\/form/);
    noVisitorData();
  });
  it("500 then 204 is delivered on the retry", async () => {
    answer(500, 204);
    assert.equal(await sendLeadToTtrOs(LEAD), true);
    assert.equal(calls, 2);
  });
  it("a network failure is retried once and logged without visitor data", async () => {
    answer("net", "net");
    assert.equal(await sendLeadToTtrOs(LEAD), false);
    assert.equal(calls, 2);
    assert.match(logs[0], /could not be reached at \/api\/site\/form/);
    noVisitorData();
  });
});
