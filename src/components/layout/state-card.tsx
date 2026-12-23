import type { ReactNode } from "react";
import styles from "./state-card.module.css";
import { useFocusOnArrival } from "./use-focus-on-arrival.ts";

type StateCardProps = {
  illustration: string;
  title: string;
  /** 2 under a page header, whose title is the heading of the page then. */
  headingLevel?: 1 | 2;
  action?: ReactNode;
  children: ReactNode;
};

/** Takes the place of the content of a page that cannot be shown. */
export function StateCard({
  illustration,
  title,
  headingLevel = 1,
  action,
  children,
}: StateCardProps) {
  const titleRef = useFocusOnArrival();
  const Title = `h${headingLevel}` as const;
  return (
    <div className={styles.card}>
      <img src={illustration} alt="" width={160} height={160} />
      <Title
        {...(headingLevel === 1 && { ref: titleRef, tabIndex: -1 })}
        className={`lumio-text-title-l ${styles.title}`}
      >
        {title}
      </Title>
      <p className={`lumio-text-body-m ${styles.description}`}>{children}</p>
      {action}
    </div>
  );
}
