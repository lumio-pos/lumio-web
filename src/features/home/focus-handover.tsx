import { type ReactNode, type RefObject, useLayoutEffect, useRef } from "react";

type FocusHandoverProps = {
  /** Of the page. */
  titleRef: RefObject<HTMLHeadingElement | null>;
  className: string;
  children: ReactNode;
};

/**
 * Holds a part that the page can take away while the focus is in it. The title
 * takes the focus over.
 */
export function FocusHandover({
  titleRef,
  className,
  children,
}: FocusHandoverProps) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const part = ref.current;
    const title = titleRef.current;
    return () => {
      if (!part?.contains(document.activeElement)) return;
      // By then a title that went away with the whole page takes no focus from
      // the next one.
      queueMicrotask(() => title?.focus({ preventScroll: true }));
    };
  }, [titleRef]);
  return (
    <div ref={ref} className={className}>
      {children}
    </div>
  );
}
