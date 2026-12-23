import styles from "./facts.module.css";

type FactsProps = {
  items: { label: string; value: string }[];
  /** Inside the box of the transfer. */
  isBoxed?: boolean;
};

/** What an invoice says, in lines that stand closer than in a DetailList. */
export function Facts({ items, isBoxed = false }: FactsProps) {
  return (
    <dl
      className={`lumio-text-body-m ${styles.facts} ${isBoxed ? styles.boxed : ""}`}
    >
      {items.map(({ label, value }) => (
        <div key={label} className={styles.item}>
          <dt className={styles.label}>{label}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}
