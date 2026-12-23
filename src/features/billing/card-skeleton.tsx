import { SkeletonBar } from "../../components/ui/skeleton-bar/skeleton-bar.tsx";
import styles from "./card.module.css";

/** Holds the place of a card while it loads. */
export function CardSkeleton() {
  return (
    <div aria-busy className={`${styles.card} ${styles.skeleton}`}>
      <SkeletonBar width={80} />
      <SkeletonBar width={240} />
      <SkeletonBar width={320} />
    </div>
  );
}
