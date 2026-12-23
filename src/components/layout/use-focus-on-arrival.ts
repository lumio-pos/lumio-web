import { useRouter } from "@tanstack/react-router";
import { type RefObject, useLayoutEffect, useRef } from "react";

/**
 * For the heading of a page beside the sidebar. It takes the focus from the
 * link that opened the page, so that a screen reader says where the person is.
 * After a page load nothing takes the focus, and the first Tab reaches the
 * skip link.
 */
export function useFocusOnArrival(): RefObject<HTMLHeadingElement | null> {
  const headingRef = useRef<HTMLHeadingElement>(null);
  const router = useRouter();

  // The router marks the first page as resolved right after the layout effects.
  // A passive effect has no fixed place before or after that.
  useLayoutEffect(() => {
    if (router.state.resolvedLocation) {
      headingRef.current?.focus({ preventScroll: true });
    }
  }, [router]);

  return headingRef;
}
