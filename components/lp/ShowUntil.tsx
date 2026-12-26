"use client";

import { useSyncExternalStore } from "react";

/** Checks again every 30 seconds, and when a visitor comes back to a page left open. */
const subscribe = (check: () => void) => {
  const id = window.setInterval(check, 30_000);
  document.addEventListener("visibilitychange", check);
  return () => { window.clearInterval(id); document.removeEventListener("visibilitychange", check); };
};

/**
 * A box that goes away once `end` (ms) has passed on the visitor's clock. The pages are built at a deploy, so the visitor's browser has to
 * decide: the small script hides the box before it is first painted, and React then takes it out of the page.
 */
export function ShowUntil({ end, className, children }: { end: number; className?: string; children: React.ReactNode }) {
  const over = useSyncExternalStore(subscribe, () => Date.now() > end, () => false);
  if (over) return null;
  return (
    <div className={className} suppressHydrationWarning>
      {children}
      <script dangerouslySetInnerHTML={{ __html: `if(Date.now()>${end})document.currentScript.parentElement.hidden=true` }} />
    </div>
  );
}
