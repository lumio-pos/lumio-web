import type { Icon } from "@phosphor-icons/react";
import type { ReactNode } from "react";
import { SkeletonBar } from "../skeleton-bar/skeleton-bar.tsx";
import styles from "./metric-tile.module.css";

type MetricTilesProps = {
  /** The figures are still to come. */
  isBusy?: boolean;
  /** One MetricTile each. In a wide window they share one row. */
  children: ReactNode;
};

export function MetricTiles({ isBusy, children }: MetricTilesProps) {
  return (
    <dl aria-busy={isBusy || undefined} className={styles.tiles}>
      {children}
    </dl>
  );
}

type MetricTileProps = {
  label: string;
  /** While this or the caption is missing, a bar stands there. */
  figure?: string;
  caption?: string;
  /** Makes the figure smaller, as the tiles with an icon are drawn. */
  icon?: Icon;
  /** The colour of the icon. */
  tone?: "neutral" | "warning" | "error";
};

export function MetricTile({
  label,
  figure,
  caption,
  icon: LeadingIcon,
  tone = "neutral",
}: MetricTileProps) {
  return (
    <div className={`${styles.tile} ${LeadingIcon ? styles.withIcon : ""}`}>
      <dt className={`lumio-text-body-m ${styles.secondary}`}>
        {LeadingIcon && (
          <LeadingIcon
            aria-hidden
            className={`${styles.icon} ${styles[tone]}`}
          />
        )}
        {label}
      </dt>
      <dd
        className={`${LeadingIcon ? "lumio-text-title-l" : "lumio-text-headline"} ${styles.figure}`}
      >
        {/* Intl writes a no-break space after "Rp". An amount that is too long
            for the tile has to break there. */}
        {figure?.replace(/\s/, " ") ?? <span className={styles.skeleton} />}
      </dd>
      <dd className={`lumio-text-caption ${styles.secondary}`}>
        {caption ?? <SkeletonBar width={120} />}
      </dd>
    </div>
  );
}
