import { type ReactNode, type Ref, useImperativeHandle } from "react";
import styles from "./page-header.module.css";
import { useFocusOnArrival } from "./use-focus-on-arrival.ts";

type PageHeaderProps = {
  title: string;
  subtitle?: ReactNode;
  /** Beside the title, or below it in a narrow window. */
  actions?: ReactNode;
  ref?: Ref<HTMLHeadingElement>;
};

export function PageHeader({ title, subtitle, actions, ref }: PageHeaderProps) {
  const titleRef = useFocusOnArrival();
  useImperativeHandle<HTMLHeadingElement | null, HTMLHeadingElement | null>(
    ref,
    () => titleRef.current,
  );
  return (
    <div className={styles.header}>
      <div className={styles.text}>
        <h1
          ref={titleRef}
          tabIndex={-1}
          className={`lumio-text-headline ${styles.title}`}
        >
          {title}
        </h1>
        {subtitle && (
          <p className={`lumio-text-body-m ${styles.subtitle}`}>{subtitle}</p>
        )}
      </div>
      {actions}
    </div>
  );
}
