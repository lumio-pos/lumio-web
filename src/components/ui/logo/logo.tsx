import styles from "./logo.module.css";

type LogoProps = {
  /** The flat sizes of the design system. From 48 up the mark has a bevel. */
  size: 32 | 40;
};

/** The Lumio mark. Only for the eyes: the name stands beside it. */
export function Logo({ size }: LogoProps) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 40 40"
      width={size}
      height={size}
      className={styles.logo}
    >
      <rect width="40" height="40" rx="9.6" className={styles.tile} />
      <circle cx="11.5" cy="11.5" r="2.5" />
      <circle cx="11.5" cy="20" r="2.5" />
      <circle cx="11.5" cy="28.5" r="2.5" />
      <circle cx="20" cy="28.5" r="2.5" />
      <circle cx="28.5" cy="28.5" r="2.5" />
      <circle cx="28.5" cy="11.5" r="2" className={styles.lit} />
    </svg>
  );
}
