import type { Icon } from "@phosphor-icons/react";
import type { ReactNode } from "react";
import styles from "./table.module.css";

type TableProps = {
  /** The id of the heading that names the table. */
  "aria-labelledby": string;
  /** Below this width the table scrolls sideways inside its frame. */
  minWidth?: number;
  /** A plain thead and tbody, with the cells below in their rows. */
  children: ReactNode;
};

export function Table({
  "aria-labelledby": labelledBy,
  minWidth,
  children,
}: TableProps) {
  return (
    <div
      className={styles.frame}
      // Chrome and Firefox let Tab reach a frame that scrolls, Safari does not.
      {...(minWidth !== undefined && {
        role: "region",
        "aria-labelledby": labelledBy,
        tabIndex: 0,
      })}
    >
      <table
        className={styles.table}
        aria-labelledby={labelledBy}
        style={{ minWidth }}
      >
        {children}
      </table>
    </div>
  );
}

type TableHeaderCellProps = {
  /** Right for numbers and money. */
  align?: "left" | "right";
  /** The columns without a width share what is left. */
  width?: number;
  children: ReactNode;
};

export function TableHeaderCell({
  align = "left",
  width,
  children,
}: TableHeaderCellProps) {
  return (
    <th
      scope="col"
      className={`lumio-text-caption ${styles.headerCell} ${styles[align]}`}
      style={{ width }}
    >
      {children}
    </th>
  );
}

type TableCellProps = {
  /** Names the row, for the cell that says what the row is about. */
  isRowHeader?: boolean;
  /** Right for numbers and money. */
  align?: "left" | "right";
  icon?: Icon;
  secondary?: ReactNode;
  children: ReactNode;
};

export function TableCell({
  isRowHeader = false,
  align = "left",
  icon: CellIcon,
  secondary,
  children,
}: TableCellProps) {
  const Cell = isRowHeader ? "th" : "td";
  return (
    <Cell
      scope={isRowHeader ? "row" : undefined}
      className={`${styles.cell} ${styles[align]}`}
    >
      <div className={styles.content}>
        {CellIcon && (
          <span className={styles.tile}>
            <CellIcon aria-hidden className={styles.icon} />
          </span>
        )}
        <div className={styles.lines}>
          <div
            className={`lumio-text-body-m ${styles.line}`}
            // The line is cut when the column is too narrow.
            title={typeof children === "string" ? children : undefined}
          >
            {children}
          </div>
          {secondary && (
            <div
              className={`lumio-text-caption ${styles.line} ${styles.secondary}`}
            >
              {secondary}
            </div>
          )}
        </div>
      </div>
    </Cell>
  );
}
