import type { ReactNode, Ref } from "react";
import styles from "./details-section.module.css";

type DetailsSectionProps = {
  title: string;
  /** For a title that takes the focus when a button below it goes away. */
  titleRef?: Ref<HTMLHeadingElement>;
  /** At the other end of the line, such as a count. */
  aside?: ReactNode;
  children: ReactNode;
  /** Buttons for what can be done about it. */
  actions?: ReactNode;
};

/** One part of the details. */
export function DetailsSection({
  title,
  titleRef,
  aside,
  children,
  actions,
}: DetailsSectionProps) {
  return (
    <section className={styles.section}>
      <div className={styles.head}>
        <h3
          ref={titleRef}
          tabIndex={-1}
          className={`lumio-text-title-m ${styles.title}`}
        >
          {title}
        </h3>
        {aside && <DetailsText>{aside}</DetailsText>}
      </div>
      {children}
      {actions && <div className={styles.actions}>{actions}</div>}
    </section>
  );
}

export function DetailsText({ children }: { children: ReactNode }) {
  return <p className={`lumio-text-body-m ${styles.text}`}>{children}</p>;
}
