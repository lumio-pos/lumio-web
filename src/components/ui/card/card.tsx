import { type ReactNode, type Ref, useId } from "react";
import styles from "./card.module.css";

type CardProps = {
  title: string;
  /** Names a table in the card with `aria-labelledby`. */
  titleId?: string;
  description?: ReactNode;
  /** Beside the title, or below it in a narrow card. */
  action?: ReactNode;
  children: ReactNode;
  /** The title, which takes the focus when a button in the card goes away. */
  ref?: Ref<HTMLHeadingElement>;
};

/** One part of a page. What stands in it keeps 16 of space between its blocks. */
export function Card({
  title,
  titleId,
  description,
  action,
  children,
  ref,
}: CardProps) {
  const ownTitleId = useId();
  const headingId = titleId ?? ownTitleId;
  return (
    <section aria-labelledby={headingId} className={styles.card}>
      <div className={styles.head}>
        <div className={styles.text}>
          <h2
            ref={ref}
            id={headingId}
            tabIndex={-1}
            className={`lumio-text-title-m ${styles.title}`}
          >
            {title}
          </h2>
          {description && (
            <p className={`lumio-text-body-m ${styles.description}`}>
              {description}
            </p>
          )}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}
