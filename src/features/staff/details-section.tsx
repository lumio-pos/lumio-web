import type { ReactNode, Ref } from "react";
import styles from "./details-section.module.css";

type DetailsSectionProps = {
  title: string;
  /** For a title that takes the focus when a button below it goes away. */
  titleRef?: Ref<HTMLHeadingElement>;
  children: ReactNode;
};

/** One part of the details: what is so, and below it what can be done. */
export function DetailsSection({
  title,
  titleRef,
  children,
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
    </section>
  );
}

export function DetailsText({ children }: { children: ReactNode }) {
  return <p className={`lumio-text-body-m ${styles.text}`}>{children}</p>;
}
