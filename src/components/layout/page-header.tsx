import type { ReactNode } from "react";
import styles from "./page-header.module.css";
import { useFocusOnArrival } from "./use-focus-on-arrival.ts";

type PageHeaderProps = { title: string; subtitle?: ReactNode };

export function PageHeader({ title, subtitle }: PageHeaderProps) {
  const titleRef = useFocusOnArrival();
  return (
    <div className={styles.header}>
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
  );
}
