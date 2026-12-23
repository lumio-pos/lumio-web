import type { Icon } from "@phosphor-icons/react";
import type { ReactNode } from "react";
import styles from "./empty-state.module.css";

type EmptyStateProps = {
  icon: Icon;
  title: string;
  titleId?: string;
  /** 2 in a card without a title of its own. */
  headingLevel?: 2 | 3;
  description?: ReactNode;
  action?: ReactNode;
};

/** Fills a card that has nothing to show, or could not load it. */
export function EmptyState({
  icon: StateIcon,
  title,
  titleId,
  headingLevel = 3,
  description,
  action,
}: EmptyStateProps) {
  const Title = `h${headingLevel}` as const;
  return (
    <div className={styles.state}>
      <div className={styles.circle}>
        <StateIcon aria-hidden className={styles.icon} />
      </div>
      <div className={styles.text}>
        <Title id={titleId} className={`lumio-text-title-m ${styles.title}`}>
          {title}
        </Title>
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
