import type { RefObject } from "react";

/**
 * Of the page that is open by then. For parts outside the page that hand the
 * focus on when they go.
 */
export const pageTitle: RefObject<HTMLElement | null> = {
  get current() {
    return document.querySelector<HTMLElement>("#content h1");
  },
};
