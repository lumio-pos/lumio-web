import { type ReactNode, type Ref, useImperativeHandle } from "react";
import styles from "./page-header.module.css";
import { useFocusOnArrival } from "./use-focus-on-arrival.ts";

type PageHeaderProps = {
  title: string;
  /** For a table that the title names. */
  titleId?: string;
  /** Beside the title: the status of a record. */
  badge?: ReactNode;
  subtitle?: ReactNode;
  /** Beside the title, or below it in a narrow window. */
  actions?: ReactNode;
  ref?: Ref<HTMLHeadingElement>;
};

export function PageHeader({
  title,
  titleId,
  badge,
  subtitle,
  actions,
  ref,
}: PageHeaderProps) {
  const titleRef = useFocusOnArrival();
  useImperativeHandle<HTMLHeadingElement | null, HTMLHeadingElement | null>(
    ref,
    () => titleRef.current,
  );
  return (
    <div className={styles.header}>
      <div className={styles.text}>
        {/* Around every title, or it would lose the focus when a badge comes
            or goes. */}
        <div className={styles.titleLine}>
          <h1
            ref={titleRef}
            id={titleId}
            tabIndex={-1}
            className={`lumio-text-headline ${styles.title}`}
          >
            {title}
          </h1>
          {badge}
        </div>
        {subtitle && (
          <p className={`lumio-text-body-m ${styles.subtitle}`}>{subtitle}</p>
        )}
      </div>
      {actions}
    </div>
  );
}
