import { WarningIcon } from "@phosphor-icons/react";
import type { ReactNode } from "react";
import styles from "./badge.module.css";

type BadgeProps = {
  tone: "neutral" | "warning";
  children: ReactNode;
};

export function Badge({ tone, children }: BadgeProps) {
  return (
    <span className={`lumio-text-caption ${styles.badge} ${styles[tone]}`}>
      {tone === "warning" && (
        <WarningIcon aria-hidden className={styles.icon} />
      )}
      {children}
    </span>
  );
}
