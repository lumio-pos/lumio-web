import { SkeletonBar } from "../../components/ui/skeleton-bar/skeleton-bar.tsx";
import styles from "./field-skeleton.module.css";

/** Stands in for a field while its value loads. */
export function FieldSkeleton() {
  return (
    <div className={styles.field}>
      <SkeletonBar width={100} />
      <div className={styles.box}>
        <SkeletonBar width={180} />
      </div>
    </div>
  );
}
