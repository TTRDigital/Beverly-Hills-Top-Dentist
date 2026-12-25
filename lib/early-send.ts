/*
 * The appointment form can be filled in seconds before the page's scripts are ready, on a slow phone or a weak signal.
 * holdEarlySend is an inline script that has to come before the form: it keeps a press on the button that comes too early
 * and shows the form's waiting note, then, after 15 seconds, the note with the phone number (both are in the form's markup,
 * components/forms/AppointmentForm.tsx). takeOver() is the form's side, once it is ready.
 *
 * A page that was changed before its scripts came (a browser's translator does that) is drawn anew by React, with an empty
 * form. The script therefore remembers the form that was typed in, and takeOver() reads that one.
 *
 * No imports, so `node --experimental-strip-types` can run the tests.
 */

export const holdEarlySend = `(function(w){function early(e){var f=e.target.form||e.target,d=f.dataset;return d&&d.early!==undefined&&d.early!=="ready"&&(w.__earlyForm=f)}function say(f,s){f.dataset.early=s;f.querySelector('[data-early-note="'+s+'"]').scrollIntoView({block:"center"})}w.addEventListener("input",early,true);w.addEventListener("submit",function(e){var f=early(e);if(!f)return;e.preventDefault();e.stopImmediatePropagation();if(f.dataset.early)return;say(f,"held");setTimeout(function(){if(f.dataset.early==="held")say(f,"late")},15000)},true)})(window)`;

type Field = HTMLInputElement | HTMLTextAreaElement;
/** The form that was typed in or sent before the scripts came. */
type Win = { __earlyForm?: HTMLFormElement };

/** Every field of `from` that holds something: the same field of `to` (the same form, or the same form drawn anew), and what it holds. */
const filledFields = (from: HTMLFormElement, to: HTMLFormElement) =>
  Array.from(from.elements).flatMap((el, i): [Field, string][] => {
    if (!(el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement)) return [];
    const same = to.elements[i] as Field | undefined;
    const filled = el.type === "checkbox" ? (el as HTMLInputElement).checked : el.value;
    return filled && same?.name === el.name ? [[same, el.value]] : [];
  });

/**
 * Called once when the form is ready. React does not know what was typed before it started and would wipe it, so
 * every filled field is entered again for React to see. A held press is then sent as a normal one.
 * Returns whether someone had already begun, so the fill time can be counted from the page's start.
 */
export function takeOver(form: HTMLFormElement): boolean {
  const w = window as unknown as Win;
  const redrawn = !!w.__earlyForm && !w.__earlyForm.isConnected;
  const typedIn = redrawn ? w.__earlyForm! : form;
  const before = filledFields(typedIn, form);
  const state = typedIn.dataset.early;
  form.dataset.early = state; // on a form drawn anew: the note shows again, and a second press is held too
  // Not inside React's own effect, where it would put off the redraw and read the fields after emptying them.
  setTimeout(() => {
    // Read again for a key pressed since, and all before the first event: React redraws after each one, and that
    // wipes the fields it wasn't told about yet. A box counts only as it is now: one just unticked stays unticked.
    for (const [el, value] of new Map([...before.filter(([el]) => redrawn || el.type !== "checkbox"), ...filledFields(form, form)])) {
      if (el.type === "checkbox") {
        (el as HTMLInputElement).checked = false;
        el.click();
      } else {
        el.value = "";
        // The prototype's setter, because React watches the element's own.
        Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), "value")!.set!.call(el, value);
        el.dispatchEvent(new Event("input", { bubbles: true }));
      }
    }
    const held = form.dataset.early === "held" || form.dataset.early === "late"; // not "ready": React may run its effect twice
    form.dataset.early = "ready";
    delete w.__earlyForm;
    if (held) form.querySelector<HTMLButtonElement>("[type=submit]")!.click();
  }, 0);
  return !!state || before.length > 0;
}
