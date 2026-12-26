import type { ReactNode } from "react";
import styles from "./toolbar.module.css";

type ToolbarProps = {
  /**
   * How many rows the filters leave, as in "48 produk". Undefined while they
   * load, and left out on a page that does not count them.
   */
  end?: string;
  /** The filters, each as wide as the page draws it. */
  children: ReactNode;
};

/** Stands between the header of a page and its list. */
export function Toolbar({ children, ...count }: ToolbarProps) {
  return (
    <div className={styles.toolbar}>
      {children}
      {/* There from the start, or a screen reader would miss its first text. */}
      {"end" in count && (
        <p aria-live="polite" className={`lumio-text-body-m ${styles.end}`}>
          {count.end}
        </p>
      )}
    </div>
  );
}
