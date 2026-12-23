import type { ReactNode } from "react";
import styles from "./state-card.module.css";
import { useFocusOnArrival } from "./use-focus-on-arrival.ts";

type StateCardProps = {
  illustration: string;
  title: string;
  action?: ReactNode;
  children: ReactNode;
};

/** Takes the place of the content of a page that cannot be shown. */
export function StateCard({
  illustration,
  title,
  action,
  children,
}: StateCardProps) {
  const titleRef = useFocusOnArrival();
  return (
    <div className={styles.card}>
      <img src={illustration} alt="" width={160} height={160} />
      <h1
        ref={titleRef}
        tabIndex={-1}
        className={`lumio-text-title-l ${styles.title}`}
      >
        {title}
      </h1>
      <p className={`lumio-text-body-m ${styles.description}`}>{children}</p>
      {action}
    </div>
  );
}
