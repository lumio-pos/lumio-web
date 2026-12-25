import { ArrowRightIcon, type Icon } from "@phosphor-icons/react";
import { Link, type LinkProps } from "@tanstack/react-router";
import type { MouseEvent, ReactNode } from "react";
import { VisuallyHidden } from "react-aria-components";
import { SkeletonBar } from "../skeleton-bar/skeleton-bar.tsx";
import styles from "./table.module.css";

type TableProps = {
  /** Below this width the table scrolls sideways inside its frame. */
  minWidth?: number;
  /** The rows are still to come, or come again. */
  isBusy?: boolean;
  /** A plain thead and tbody, with the cells below in their rows. */
  children: ReactNode;
} & (
  | {
      /** The id of the heading that names the table. */
      "aria-labelledby": string;
      "aria-label"?: undefined;
    }
  // In a dialog or a drawer, whose title has no id to refer to.
  | { "aria-label": string; "aria-labelledby"?: undefined }
);

export function Table({ minWidth, isBusy, children, ...name }: TableProps) {
  return (
    <div
      className={styles.frame}
      // Chrome and Firefox let Tab reach a frame that scrolls, Safari does not.
      {...(minWidth !== undefined && {
        role: "region",
        ...name,
        tabIndex: 0,
      })}
    >
      <table
        {...name}
        className={styles.table}
        aria-busy={isBusy}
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
  /** Read by screen readers only, for a column of buttons. */
  isLabelHidden?: boolean;
  /** The rows stand in the order of this column, the highest first. */
  isDescending?: boolean;
  children: ReactNode;
};

export function TableHeaderCell({
  align = "left",
  width,
  isLabelHidden = false,
  isDescending = false,
  children,
}: TableHeaderCellProps) {
  return (
    <th
      scope="col"
      aria-sort={isDescending ? "descending" : undefined}
      className={`lumio-text-caption ${styles.headerCell} ${styles[align]}`}
      style={{ width }}
    >
      {isLabelHidden ? <VisuallyHidden>{children}</VisuallyHidden> : children}
      {isDescending && <span aria-hidden> ↓</span>}
    </th>
  );
}

/**
 * With a TableLinkCell in it, a press anywhere on the row opens the link. The
 * link is not stretched over the row: a fault in Safari lets it cover the whole
 * table.
 */
export function TableRow({ children }: { children: ReactNode }) {
  return (
    <tr className={styles.row} onClick={openLink}>
      {children}
    </tr>
  );
}

function openLink(event: MouseEvent<HTMLTableRowElement>) {
  const row = event.currentTarget;
  const target = event.target as Element;
  // React also passes on what happens in a menu or a dialog that the row
  // renders, although they stand elsewhere in the page.
  if (!row.contains(target) || target.closest("a, button")) return;
  const isForNewTab = event.metaKey || event.ctrlKey;
  // Firefox selects the cell on a press with Ctrl.
  if (!isForNewTab && window.getSelection()?.toString()) return;
  const link = row.querySelector<HTMLAnchorElement>("th a[href]");
  if (!link) return;
  // Safari ignores the keys on a click that comes from a script.
  if (isForNewTab) {
    window.open(link.href, "_blank", "noopener");
  } else {
    link.click();
  }
}

type CellContentProps = {
  icon?: Icon;
  /** Of a person, in place of the icon. */
  avatar?: ReactNode;
  secondary?: ReactNode;
};

function CellContent({
  icon: CellIcon,
  avatar,
  secondary,
  isWrapped = false,
  children,
}: CellContentProps & { isWrapped?: boolean; children: ReactNode }) {
  return (
    <div className={styles.content}>
      {avatar && <span className={styles.avatar}>{avatar}</span>}
      {CellIcon && (
        <span className={`${styles.avatar} ${styles.tile}`}>
          <CellIcon aria-hidden className={styles.icon} />
        </span>
      )}
      <div className={`${styles.lines} ${isWrapped ? styles.wrapped : ""}`}>
        {children}
        {secondary && (
          <div
            className={`lumio-text-caption ${styles.line} ${styles.secondary}`}
            title={fullText(secondary)}
          >
            {secondary}
          </div>
        )}
      </div>
    </div>
  );
}

type TableCellProps = CellContentProps & {
  /** Names the row, for the cell that says what the row is about. */
  isRowHeader?: boolean;
  /** Right for numbers and money. */
  align?: "left" | "right";
  isMuted?: boolean;
  /** Of the row in a tfoot that adds up the others. */
  isTotal?: boolean;
  /** A long text goes on in the next line instead of being cut. */
  isWrapped?: boolean;
  children: ReactNode;
};

export function TableCell({
  isRowHeader = false,
  align = "left",
  isMuted = false,
  isTotal = false,
  children,
  ...content
}: TableCellProps) {
  const Cell = isRowHeader ? "th" : "td";
  return (
    <Cell
      scope={isRowHeader ? "row" : undefined}
      className={`${styles.cell} ${styles[align]}`}
    >
      <CellContent {...content}>
        <div
          className={`${isTotal ? "lumio-text-label" : "lumio-text-body-m"} ${styles.line} ${isMuted ? styles.secondary : ""}`}
          title={fullText(children)}
        >
          {children}
        </div>
      </CellContent>
    </Cell>
  );
}

type TableLinkCellProps = CellContentProps &
  Omit<LinkProps, "children"> & { children: ReactNode };

/** Names the row and leads to what it is about. */
export function TableLinkCell({
  icon,
  avatar,
  secondary,
  children,
  ...link
}: TableLinkCellProps) {
  return (
    <th scope="row" className={`${styles.cell} ${styles.left}`}>
      <CellContent {...{ icon, avatar, secondary }}>
        <Link
          {...link}
          className={`lumio-text-body-m ${styles.line} ${styles.link}`}
          title={fullText(children)}
        >
          {children}
        </Link>
      </CellContent>
    </th>
  );
}

/** A line is cut when its column is too narrow, and the mouse shows all of it. */
function fullText(children: ReactNode): string | undefined {
  return typeof children === "string" ? children : undefined;
}

/** For the RowMenu, in a column of 72. */
export function TableActionCell({ children }: { children: ReactNode }) {
  return (
    <td className={styles.cell}>
      <div className={styles.action}>{children}</div>
    </td>
  );
}

/**
 * Shows that a TableRow opens a page of its own, in a column of 72. Only for the
 * eye: the link stands in the cell that names the row.
 */
export function TableArrowCell() {
  return (
    <td className={styles.cell}>
      <ArrowRightIcon
        aria-hidden
        className={`${styles.icon} ${styles.arrow}`}
      />
    </td>
  );
}

type TableSkeletonProps = { rows: number; columns: number };

/** Stands in for the rows while they load. The table is `isBusy`. */
export function TableSkeleton({ rows, columns }: TableSkeletonProps) {
  return Array.from({ length: rows }, (_, row) => (
    <tr key={row} aria-hidden>
      {Array.from({ length: columns }, (__, column) => (
        <td key={column} className={styles.cell}>
          <SkeletonBar width={column === 0 ? 180 : 90} />
        </td>
      ))}
    </tr>
  ));
}

type TableMessageProps = { columns: number; children: ReactNode };

/** Takes the place of the rows when there is none to show. */
export function TableMessage({ columns, children }: TableMessageProps) {
  return (
    <tr>
      <td colSpan={columns} className={styles.messageCell}>
        <div className={styles.message}>{children}</div>
      </td>
    </tr>
  );
}
