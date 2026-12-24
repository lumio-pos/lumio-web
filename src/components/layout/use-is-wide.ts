import { useSyncExternalStore } from "react";

/** The width from which app-shell.module.css puts the sidebar beside the page. */
const wideWindow = "(min-width: 1024px)";

/** Whether the window has room for the sidebar beside the page. */
export function useIsWide(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(wideWindow).matches,
  );
}

function subscribe(onChange: () => void): () => void {
  const query = window.matchMedia(wideWindow);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}
