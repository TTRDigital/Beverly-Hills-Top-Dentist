import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { emailText } from "./lead-alerts.ts";

describe("lead alert with the optional comment", () => {
  const base = { name: "Jane Doe", phone: "3105550100", email: "", page: "Gum health and gum disease treatment", pageUrl: "https://beverlyhillstopdentist.com/lp/gum-health-beverly-hills/" };
  it("no Comment line when the comment is empty", () => {
    for (const comment of ["", "   ", undefined]) assert.ok(!/Comment/.test(emailText({ ...base, comment }).text));
  });
  it("a comment still shows", () => assert.match(emailText({ ...base, comment: "Bleeding gums" }).text, /Comment:\nBleeding gums/));
});
