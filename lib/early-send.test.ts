import { test } from "node:test";
import assert from "node:assert/strict";
import { holdEarlySend, takeOver } from "./early-send.ts";

/* The two field classes takeOver() looks for, as far as it uses them. */
class Field extends EventTarget {
  type = "text";
  name = "";
  checked = false;
  #value = "";
  seen: string[] = [];
  get value() { return this.#value; }
  set value(v: string) { this.#value = v; }
  click() { this.checked = !this.checked; this.seen.push(`click ${this.checked}`); }
  dispatchEvent(e: Event) { this.seen.push(`${e.type} ${this.value}`); return true; }
}
class Area extends Field {
  get value() { return super.value; }
  set value(v: string) { super.value = v; }
}
Object.assign(globalThis, { HTMLInputElement: Field, HTMLTextAreaElement: Area });
const field = (over: Partial<Field>) => Object.assign(new Field(), over);
/** Like React: told of one field, it redraws, and every field it wasn't told of is emptied. */
function redrawing(...fields: Field[]) {
  const told = new Set<Field>();
  for (const f of fields)
    for (const how of ["click", "dispatchEvent"] as const) {
      const own = f[how].bind(f) as (e: Event) => boolean;
      f[how] = ((e: Event) => {
        own(e);
        told.add(f);
        for (const o of fields) if (!told.has(o)) Object.assign(o, { value: "", checked: false });
        return true;
      }) as Field["click"] & Field["dispatchEvent"];
    }
  return fields;
}

/** The inline script on a page, with the 15 seconds turned by hand. */
function page() {
  const on: Record<string, (e: object) => void> = {};
  let late = () => {};
  const win = { addEventListener: (type: string, f: (e: object) => void) => (on[type] = f) };
  Object.assign(globalThis, { window: win });
  new Function("window", "setTimeout", holdEarlySend)(win, (f: () => void) => (late = f));
  const sent: string[] = [];
  const makeForm = (dataset: Record<string, string>, ...fields: Field[]) => {
    const form = {
      dataset, isConnected: true, elements: redrawing(...fields), shown: [] as string[],
      querySelector: (q: string) => (q === "[type=submit]" ? { click: () => press(form) } : { scrollIntoView: () => form.shown.push(q) }),
    };
    return form;
  };
  /** Returns whether the press was held. */
  const press = (form: ReturnType<typeof makeForm>) => {
    let held = false;
    on.submit({ target: form, preventDefault: () => (held = true), stopImmediatePropagation() {} });
    if (!held) sent.push(form.elements.map((f) => (f.type === "checkbox" ? f.checked : f.value)).join("|"));
    return held;
  };
  return { sent, makeForm, press, type: (f: Field, form: object, value: string) => { f.value = value; on.input({ target: { form } }); }, late: () => late(), ready: (form: object) => takeOver(form as HTMLFormElement) };
}
const soon = () => new Promise((r) => setTimeout(r, 5));

test("an early press is kept, and after 15 seconds the form says it has not gone", () => {
  const p = page(), form = p.makeForm({ early: "" });
  assert.equal(p.press(form), true);
  assert.equal(form.dataset.early, "held");
  assert.equal(p.press(form), true, "a second press doesn't leave the page either");
  p.late();
  assert.equal(form.dataset.early, "late");
  assert.deepEqual(form.shown, ['[data-early-note="held"]', '[data-early-note="late"]']);
});

test("a form that is ready, or is not ours, is left alone", () => {
  const p = page();
  assert.equal(p.press(p.makeForm({ early: "ready" })), false);
  assert.equal(p.press(p.makeForm({})), false);
  const form = p.makeForm({ early: "" });
  p.press(form);
  form.dataset.early = "ready";
  p.late();
  assert.equal(form.dataset.early, "ready");
});

test("what was typed and ticked is entered again, and a held press goes once", async () => {
  const p = page();
  const name = field({ value: "Pat Example" }), empty = field({}), phone = field({ value: "310-555-0100" });
  const note = Object.assign(new Area(), { type: "textarea", value: "Hello" }), box = field({ type: "checkbox", value: "on", checked: true });
  const form = p.makeForm({ early: "" }, name, empty, phone, note, box);
  p.press(form);
  p.press(form);
  assert.equal(p.ready(form), true);
  phone.value += "9"; // a key pressed just before the fields are entered again
  assert.equal(p.sent.length, 0, "only after the page has taken in the fields");
  await soon();
  assert.deepEqual(p.sent, ["Pat Example||310-555-01009|Hello|true"]);
  assert.equal(form.dataset.early, "ready");
  assert.deepEqual(empty.seen, []);
  assert.deepEqual(box.seen, ["click true"]);
  assert.equal(p.press(form), false, "the next press is the form's own");
});

test("a press after 15 seconds of waiting still goes when the form is ready", async () => {
  const p = page(), form = p.makeForm({ early: "" }, field({ value: "Pat" }));
  p.press(form);
  p.late();
  p.ready(form);
  await soon();
  assert.deepEqual(p.sent, ["Pat"]);
});

test("an untouched form is not sent and counts from now", async () => {
  const p = page(), form = p.makeForm({ early: "" }, field({}));
  assert.equal(p.ready(form), false);
  await soon();
  assert.equal(p.sent.length, 0);
});

test("getting ready twice sends nothing by itself, and a held press only once", async () => {
  const p = page(), untouched = p.makeForm({ early: "" }, field({})), pressed = p.makeForm({ early: "" }, field({ value: "Pat" }));
  p.ready(untouched);
  p.ready(untouched);
  await soon();
  assert.equal(p.sent.length, 0);
  p.press(pressed);
  p.ready(pressed);
  p.ready(pressed);
  await soon();
  assert.deepEqual(p.sent, ["Pat"]);
});

test("a box unticked just before the fields are entered again stays unticked", async () => {
  const p = page(), box = field({ type: "checkbox", value: "on", checked: true });
  const form = p.makeForm({ early: "" }, field({ value: "Pat" }), box);
  p.press(form);
  p.ready(form);
  box.checked = false;
  await soon();
  assert.deepEqual(p.sent, ["Pat|false"]);
});

test("a page drawn anew keeps the words and the tick, and a held press goes once with them", async () => {
  const p = page();
  const fields = () => [field({ name: "full_name" }), field({ type: "checkbox", value: "on" })];
  const old = p.makeForm({ early: "" }, ...fields());
  old.elements[1].checked = true;
  p.type(old.elements[0], old, "Pat");
  p.press(old);
  old.isConnected = false;
  const form = p.makeForm({ early: "" }, ...fields());
  assert.equal(p.ready(form), true);
  assert.equal(form.dataset.early, "held", "the note shows again");
  assert.equal(p.press(form), true, "impatient: still one request");
  await soon();
  assert.deepEqual(p.sent, ["Pat|true"]);
  // The visitor goes on to another page with a form of its own.
  form.isConnected = false;
  const next = p.makeForm({ early: "" }, ...fields());
  assert.equal(p.ready(next), false);
  await soon();
  assert.equal(p.sent.length, 1);
});
