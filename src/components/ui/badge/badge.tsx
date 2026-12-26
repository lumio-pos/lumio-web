import {
  CheckCircleIcon,
  WarningIcon,
  XCircleIcon,
} from "@phosphor-icons/react";
import type { ReactNode } from "react";
import styles from "./badge.module.css";

// Nobody has to tell the tones apart by their colour alone.
const icons = {
  neutral: undefined,
  success: CheckCircleIcon,
  warning: WarningIcon,
  error: XCircleIcon,
};

type BadgeProps = {
  tone: keyof typeof icons;
  children: ReactNode;
};

export function Badge({ tone, children }: BadgeProps) {
  const ToneIcon = icons[tone];
  return (
    <span className={`lumio-text-caption ${styles.badge} ${styles[tone]}`}>
      {ToneIcon && <ToneIcon aria-hidden className={styles.icon} />}
      {children}
    </span>
  );
}
