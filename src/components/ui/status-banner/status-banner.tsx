import {
  CheckCircleIcon,
  InfoIcon,
  WarningCircleIcon,
  WarningIcon,
  XIcon,
} from "@phosphor-icons/react";
import { type ReactNode, useEffect, useRef } from "react";
import { defineMessage, FormattedMessage } from "react-intl";
import { Button } from "../button/button.tsx";
import styles from "./status-banner.module.css";

const closeMessage = defineMessage({
  id: "ui.statusBanner.close",
  defaultMessage: "Tutup",
});

const icons = {
  error: WarningCircleIcon,
  warning: WarningIcon,
  success: CheckCircleIcon,
  neutral: InfoIcon,
};

type StatusBannerProps = {
  tone: "error" | "warning" | "success" | "neutral";
  title?: string;
  /** At most one: a secondary Button or ButtonLink. */
  action?: ReactNode;
  /** Part of the page from the start, so nothing announces it. */
  isStatic?: boolean;
  /**
   * For a message that the person can put away. The button goes with it, so the
   * parent moves the focus.
   */
  onClose?: () => void;
  id?: string;
  children: ReactNode;
};

export function StatusBanner({
  tone,
  title,
  action,
  isStatic = false,
  onClose,
  id,
  children,
}: StatusBannerProps) {
  const Icon = icons[tone];
  const bannerRef = useRef<HTMLDivElement>(null);

  // On a short screen it can appear above the part of the page that is visible.
  useEffect(() => {
    if (!isStatic) bannerRef.current?.scrollIntoView({ block: "nearest" });
  }, [isStatic]);

  return (
    <div
      ref={bannerRef}
      role={isStatic ? undefined : "alert"}
      id={id}
      className={`${styles.banner} ${styles[tone]}`}
    >
      <Icon className={styles.icon} aria-hidden />
      <div className={styles.content}>
        <div className={styles.text}>
          {title && (
            <p className={`lumio-text-label ${styles.title}`}>{title}</p>
          )}
          <div className="lumio-text-body-m">{children}</div>
        </div>
        {action}
      </div>
      {onClose && (
        <Button variant="ghost" icon={<XIcon />} isIconOnly onPress={onClose}>
          <FormattedMessage {...closeMessage} />
        </Button>
      )}
    </div>
  );
}
