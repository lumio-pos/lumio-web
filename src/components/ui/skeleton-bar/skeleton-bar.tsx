import styles from "./skeleton-bar.module.css";

/** Stands in for a line of text that loads. The block around it is `aria-busy`. */
export function SkeletonBar({ width }: { width: number }) {
  return <span aria-hidden className={styles.bar} style={{ width }} />;
}
