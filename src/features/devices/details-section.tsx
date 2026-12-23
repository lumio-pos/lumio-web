import type { ReactNode, Ref } from "react";
import styles from "./details-section.module.css";

type DetailsSectionProps = {
  title: string;
  /** For a title that takes the focus when a button below it goes away. */
  titleRef?: Ref<HTMLHeadingElement>;
  children: ReactNode;
  /** Buttons for what can be done about it. */
  actions?: ReactNode;
};

/** One part of the details. */
export function DetailsSection({
  title,
  titleRef,
  children,
  actions,
}: DetailsSectionProps) {
  return (
    <section className={styles.section}>
      <h3
        ref={titleRef}
        tabIndex={-1}
        className={`lumio-text-title-m ${styles.title}`}
      >
        {title}
      </h3>
      {children}
      {actions && <div className={styles.actions}>{actions}</div>}
    </section>
  );
}

export function DetailsText({ children }: { children: ReactNode }) {
  return <p className={`lumio-text-body-m ${styles.text}`}>{children}</p>;
}
