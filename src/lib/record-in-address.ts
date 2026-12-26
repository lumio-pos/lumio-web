import { useRouter } from "@tanstack/react-router";
import { useRef } from "react";

declare module "@tanstack/react-router" {
  interface HistoryState {
    /** The entry before this one is the list that opened the record. */
    isFromList?: boolean;
  }
}

/** For the link that opens a record above its list. The list keeps its place. */
export const opensRecord = {
  state: { isFromList: true },
  resetScroll: false,
} as const;

/**
 * Closes the record that stands in the address of its list. Goes back to the
 * list that opened it, so that Back leads out of the list after any number of
 * records. A record that was opened by its address has no list before it, and
 * `takeOff` replaces that address.
 */
export function useCloseRecord(takeOff: () => void): () => void {
  const router = useRouter();
  // A step back takes a moment. A second press meanwhile would leave the list.
  const isGoingBack = useRef(false);
  return () => {
    if (isGoingBack.current) return;
    if (router.state.location.state.isFromList) {
      isGoingBack.current = true;
      const stop = router.history.subscribe(() => {
        stop();
        isGoingBack.current = false;
      });
      // The record has asked about unsaved input already.
      router.history.back({ ignoreBlocker: true });
    } else {
      takeOff();
    }
  };
}
