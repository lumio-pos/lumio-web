import {
  type ReactNode,
  type Ref,
  useEffect,
  useImperativeHandle,
  useRef,
} from "react";
import styles from "./auth-heading.module.css";

type AuthHeadingProps = {
  title: string;
  introId?: string;
  banner?: ReactNode;
  children: ReactNode;
  ref?: Ref<HTMLHeadingElement>;
};

export function AuthHeading({
  title,
  introId,
  banner,
  children,
  ref,
}: AuthHeadingProps) {
  const headingRef = useRef<HTMLHeadingElement>(null);
  useImperativeHandle<HTMLHeadingElement | null, HTMLHeadingElement | null>(
    ref,
    () => headingRef.current,
  );

  // Runs again for a new title: a page that swaps its form for a dead-link
  // message keeps this component mounted, and the form took the focus with it.
  useEffect(() => {
    if (document.activeElement === document.body) {
      headingRef.current?.focus({ preventScroll: true });
    }
  }, [title]);

  return (
    <div className={styles.heading}>
      <div className={styles.text}>
        <h1
          ref={headingRef}
          tabIndex={-1}
          className={`lumio-text-headline ${styles.title}`}
        >
          {title}
        </h1>
        <p id={introId} className={`lumio-text-body-l ${styles.intro}`}>
          {children}
        </p>
      </div>
      {banner}
    </div>
  );
}
