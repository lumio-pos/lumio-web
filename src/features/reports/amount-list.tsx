import type { ReactNode } from "react";
import styles from "./amount-list.module.css";

type AmountListProps = {
  /** Dense below a table that adds up to them, loose where no line is a total. */
  spacing?: "dense" | "loose";
  isBusy?: boolean;
  /** One Amount for each line. */
  children: ReactNode;
};

/** Amounts below each other, with their names at the left. */
export function AmountList({ spacing, isBusy, children }: AmountListProps) {
  return (
    <dl
      aria-busy={isBusy}
      className={`${styles.list} ${spacing ? styles[spacing] : ""}`}
    >
      {children}
    </dl>
  );
}

type AmountProps = {
  label: string;
  /** Adds up what stands above it. */
  isTotal?: boolean;
  /** Somebody wrote it, and it can take several lines. */
  isText?: boolean;
  children: ReactNode;
};

export function Amount({
  label,
  isTotal = false,
  isText = false,
  children,
}: AmountProps) {
  return (
    <div
      className={
        isTotal
          ? `lumio-text-label ${styles.amount} ${styles.total}`
          : `lumio-text-body-m ${styles.amount} ${isText ? styles.text : ""}`
      }
    >
      <dt className={styles.label}>{label}</dt>
      <dd className={styles.value}>{children}</dd>
    </div>
  );
}
