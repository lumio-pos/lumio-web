import type { ReactNode } from "react";
import styles from "./detail-list.module.css";

type DetailListProps = { items: { label: string; value: ReactNode }[] };

/** The facts of one record, a line for each. */
export function DetailList({ items }: DetailListProps) {
  return (
    <dl className={`lumio-text-body-m ${styles.list}`}>
      {items.map(({ label, value }) => (
        <div key={label} className={styles.item}>
          <dt className={styles.label}>{label}</dt>
          <dd className={styles.value}>{value}</dd>
        </div>
      ))}
    </dl>
  );
}
