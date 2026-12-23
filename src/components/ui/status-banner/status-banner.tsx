import {
  CheckCircleIcon,
  WarningCircleIcon,
  WarningIcon,
} from "@phosphor-icons/react";
import { type ReactNode, useEffect, useRef } from "react";
import styles from "./status-banner.module.css";

const icons = {
  error: WarningCircleIcon,
  warning: WarningIcon,
  success: CheckCircleIcon,
};

type StatusBannerProps = {
  tone: "error" | "warning" | "success";
  id?: string;
  children: ReactNode;
};

export function StatusBanner({ tone, id, children }: StatusBannerProps) {
  const Icon = icons[tone];
  const bannerRef = useRef<HTMLDivElement>(null);

  // On a short screen it can appear above the part of the page that is visible.
  useEffect(() => {
    bannerRef.current?.scrollIntoView({ block: "nearest" });
  }, []);

  return (
    <div
      ref={bannerRef}
      role="alert"
      id={id}
      className={`${styles.banner} ${styles[tone]}`}
    >
      <Icon className={styles.icon} aria-hidden />
      <div className="lumio-text-body-m">{children}</div>
    </div>
  );
}
