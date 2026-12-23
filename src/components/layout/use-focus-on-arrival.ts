import { useRouter } from "@tanstack/react-router";
import { type RefObject, useEffect, useLayoutEffect, useRef } from "react";

/**
 * For the heading of a page beside the sidebar. It takes the focus from the
 * link that opened the page, so that a screen reader says where the person is.
 * After a page load nothing takes the focus, and the first Tab reaches the
 * skip link.
 */
export function useFocusOnArrival(): RefObject<HTMLHeadingElement | null> {
  const headingRef = useRef<HTMLHeadingElement>(null);
  const isFirstPage = useRef(true);
  const router = useRouter();

  // The router marks the first page as resolved right after the layout effects.
  // A passive effect has no fixed place before or after that.
  useLayoutEffect(() => {
    isFirstPage.current = !router.state.resolvedLocation;
    if (!isFirstPage.current) {
      headingRef.current?.focus({ preventScroll: true });
    }
  }, [router]);

  // The dialog that led here keeps the page inert until the passive effects,
  // and an inert heading takes no focus.
  useEffect(() => {
    if (!isFirstPage.current && document.activeElement === document.body) {
      headingRef.current?.focus({ preventScroll: true });
    }
  }, []);

  return headingRef;
}
