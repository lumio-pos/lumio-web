import type { Icon } from "@phosphor-icons/react";
import type { ReactNode } from "react";
import styles from "./empty-state.module.css";

type EmptyStateProps = {
  icon: Icon;
  title: string;
  description?: ReactNode;
  action?: ReactNode;
};

/** Fills a card that has nothing to show, or could not load it. */
export function EmptyState({
  icon: StateIcon,
  title,
  description,
  action,
}: EmptyStateProps) {
  return (
    <div className={styles.state}>
      <div className={styles.circle}>
        <StateIcon aria-hidden className={styles.icon} />
      </div>
      <div className={styles.text}>
        {/* One level below the title of the card. */}
        <h3 className={`lumio-text-title-m ${styles.title}`}>{title}</h3>
        {description && (
          <p className={`lumio-text-body-m ${styles.description}`}>
            {description}
          </p>
        )}
      </div>
      {action}
    </div>
  );
}
