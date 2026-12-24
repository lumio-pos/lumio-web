import { PackageIcon } from "@phosphor-icons/react";
import { useStore } from "@tanstack/react-form";
import { type KeyboardEvent, memo, type ReactNode, useCallback } from "react";
import {
  defineMessage,
  defineMessages,
  FormattedMessage,
  type IntlShape,
  useIntl,
} from "react-intl";
import { LoadFailed } from "../../components/layout/load-failed.tsx";
import { Toolbar } from "../../components/layout/toolbar.tsx";
import { PendingStatus } from "../../components/pending-status.tsx";
import { Card } from "../../components/ui/card/card.tsx";
import { DecimalField } from "../../components/ui/decimal-field/decimal-field.tsx";
import { EmptyState } from "../../components/ui/empty-state/empty-state.tsx";
import { NoResults } from "../../components/ui/empty-state/no-results.tsx";
import { SearchField } from "../../components/ui/search-field/search-field.tsx";
import { SkeletonBar } from "../../components/ui/skeleton-bar/skeleton-bar.tsx";
import { formatRupiah } from "../../lib/format.ts";
import styles from "./count-lines.module.css";
import { type CountLine, sumUp } from "./count.ts";
import { describeItem } from "./describe-item.ts";
import footStyles from "./goods-in.module.css";
import {
  differenceOf,
  formatDifference,
  formatQuantity,
  parseQuantity,
} from "./quantity.ts";
import type { Ingredients } from "./stock-queries.ts";
import stockStyles from "./stock.module.css";
import type { CountFormApi } from "./use-count-form.ts";
import type { CountStock } from "./use-count-lines.ts";

const messages = defineMessages({
  title: { id: "stock.countLines.title", defaultMessage: "Item" },
  description: {
    id: "stock.countLines.description",
    defaultMessage:
      "Stok tercatat ikut berubah kalau ada penjualan yang masuk sebelum kamu menerapkan opname.",
  },
  search: { id: "stock.countLines.search", defaultMessage: "Cari item" },
  item: { id: "stock.countLines.item", defaultMessage: "Item" },
  recorded: {
    id: "stock.countLines.recorded",
    defaultMessage: "Tercatat sekarang",
  },
  quantity: {
    id: "stock.countLines.quantity",
    defaultMessage: "Jumlah dihitung",
  },
  difference: {
    id: "stock.countLines.difference",
    defaultMessage: "Selisih",
  },
  notCounted: {
    id: "stock.countLines.notCounted",
    defaultMessage: "Tidak dihitung",
  },
  cost: { id: "stock.countLines.cost", defaultMessage: "Selisih nilai" },
  failed: {
    id: "stock.countLines.failed",
    defaultMessage: "Daftar item belum bisa dibuka",
  },
  empty: {
    id: "stock.countLines.empty",
    defaultMessage: "Belum ada item untuk dihitung",
  },
  emptyDescription: {
    id: "stock.countLines.emptyDescription",
    defaultMessage: "Produk dan bahan dengan Lacak stok muncul di sini.",
  },
  notFound: {
    id: "stock.countLines.notFound",
    defaultMessage: "Item tidak ditemukan",
  },
  noneFiltered: {
    id: "stock.countLines.noneFiltered",
    defaultMessage: "Tidak ada item dengan filter ini.",
  },
});
const filledMessage = defineMessage<{ filled: number; all: number }>({
  id: "stock.countLines.filled",
  defaultMessage: "{filled, number} dari {all, number} item diisi",
});
const effectMessage = defineMessage<{ counted: number; others: number }>({
  id: "stock.countLines.effect",
  defaultMessage:
    "{counted, number} item dihitung · {others, number} item tidak diubah",
});
const quantityOfMessage = defineMessage<{ item: string; unit: string }>({
  id: "stock.countLines.quantityOf",
  defaultMessage: "Jumlah {item} ({unit})",
});

type CountLinesProps = {
  form: CountFormApi;
  stock: CountStock;
  search: string;
  /** Another one each time that the form empties the search by itself. */
  searchRound: number;
  onSearch: (text: string) => void;
  canViewCosts: boolean;
  isReadOnly: boolean;
};

/** Every item of the outlet with its recorded stock, and what was counted. */
export function CountLines({ stock, ...props }: CountLinesProps) {
  const intl = useIntl();
  const { lines } = stock;
  return (
    <Card
      ref={stock.titleRef}
      title={intl.formatMessage(messages.title)}
      description={intl.formatMessage(messages.description)}
    >
      <PendingStatus isPending={!stock.hasFailed && !lines} />
      {renderContent()}
    </Card>
  );

  function renderContent() {
    if (stock.hasFailed) {
      return (
        <LoadFailed
          title={intl.formatMessage(messages.failed)}
          isRetrying={stock.isRetrying}
          onRetry={() => void stock.retry()}
        />
      );
    }
    if (!lines) return <SkeletonLines />;
    if (lines.length === 0) {
      return (
        <EmptyState
          icon={PackageIcon}
          title={intl.formatMessage(messages.empty)}
          description={intl.formatMessage(messages.emptyDescription)}
        />
      );
    }
    return <LoadedLines {...props} stock={stock} lines={lines} />;
  }
}

function LoadedLines({
  form,
  stock: { ingredients, findByBarcode, titleRef },
  lines,
  search,
  searchRound,
  onSearch,
  canViewCosts,
  isReadOnly,
}: CountLinesProps & { lines: CountLine[] }) {
  const intl = useIntl();
  const counted = useStore(form.store, ({ values }) => values.counted);
  const fieldMeta = useStore(form.store, (state) => state.fieldMeta);
  const count = useCallback(
    (itemId: string, text: string) =>
      form.setFieldValue(`counted.${itemId}`, text),
    [form],
  );
  const { filled, cost } = sumUp(lines, counted);
  const wanted = search.toLowerCase();
  const scannedId = search && findByBarcode(search);
  const isShown = ({ itemId, itemName }: CountLine) =>
    itemName.toLowerCase().includes(wanted) || itemId === scannedId;
  const hasResult = lines.some(isShown);

  return (
    <>
      <Toolbar
        end={intl.formatMessage(filledMessage, { filled, all: lines.length })}
      >
        <div className={stockStyles.search}>
          <SearchField
            key={searchRound}
            label={intl.formatMessage(messages.search)}
            value={search}
            onChange={onSearch}
          />
        </div>
      </Toolbar>
      {!hasResult && (
        <NoResults
          title={intl.formatMessage(messages.notFound)}
          description={intl.formatMessage(messages.noneFiltered)}
          onClear={() => {
            onSearch("");
            titleRef.current?.focus({ preventScroll: true });
          }}
        />
      )}
      <div hidden={!hasResult} className={styles.table}>
        {/* Every line says it itself. */}
        <div
          aria-hidden
          className={`lumio-text-body-m ${styles.columns} ${styles.head}`}
        >
          <FormattedMessage {...messages.item} tagName="span" />
          <FormattedMessage {...messages.recorded} tagName="span" />
          <FormattedMessage {...messages.quantity} tagName="span" />
          <FormattedMessage {...messages.difference} tagName="span" />
        </div>
        <ul onKeyDown={goToNextLine} className={styles.lines}>
          {lines.map((line) => {
            const { itemId } = line;
            const name = `counted.${itemId}` as const;
            const [error] = (fieldMeta[name]?.errors ?? []) as Error[];
            return (
              // Hidden and not left out, because it takes long to build a
              // thousand lines again.
              <li
                key={itemId}
                hidden={!isShown(line)}
                className={`${styles.columns} ${styles.line}`}
              >
                <Line
                  itemId={itemId}
                  itemName={line.itemName}
                  unit={line.unit}
                  onHand={line.onHand}
                  ingredients={ingredients}
                  value={counted[itemId] ?? ""}
                  error={error?.message}
                  onChange={count}
                  isReadOnly={isReadOnly}
                />
              </li>
            );
          })}
        </ul>
      </div>
      <div className={footStyles.foot}>
        <span className="lumio-text-body-m">
          {intl.formatMessage(effectMessage, {
            counted: filled,
            others: lines.length - filled,
          })}
        </span>
        {canViewCosts && (
          <span className={footStyles.sum}>
            <span className="lumio-text-label">
              <FormattedMessage {...messages.cost} />
            </span>
            <span className={`lumio-text-title-l ${footStyles.amount}`}>
              {formatRupiah(intl, cost, { hasSign: true })}
            </span>
          </span>
        )}
      </div>
    </>
  );
}

/** As in a sheet of numbers. The form keeps Enter from saving anything. */
function goToNextLine({ key, target, currentTarget }: KeyboardEvent) {
  if (key !== "Enter") return;
  const inputs = [
    ...currentTarget.querySelectorAll<HTMLInputElement>(
      "li:not([hidden]) input",
    ),
  ];
  const next = inputs[inputs.indexOf(target as HTMLInputElement) + 1];
  next?.focus();
  next?.select();
}

type LineProps = Pick<CountLine, "itemId" | "itemName" | "unit" | "onHand"> & {
  ingredients: Ingredients | undefined;
  /** As it is typed. */
  value: string;
  error: string | undefined;
  onChange: (itemId: string, text: string) => void;
  isReadOnly: boolean;
};

/**
 * What stands in one line. There can be a thousand of them, and a key changes
 * one. For the same reason none has a field of TanStack Form: that library goes
 * through all fields for each one that it mounts or checks.
 */
const Line = memo(function Line({
  itemId,
  itemName,
  unit,
  onHand,
  ingredients,
  value,
  error,
  onChange,
  isReadOnly,
}: LineProps) {
  const intl = useIntl();
  return (
    <>
      <div className={styles.item}>
        <p className="lumio-text-label">{itemName}</p>
        <p className={`lumio-text-caption ${styles.kind}`}>
          {describeItem(intl, { itemId, unit }, ingredients)}
        </p>
      </div>
      <p className={`lumio-text-body-m ${styles.recorded}`}>
        <Caption>{intl.formatMessage(messages.recorded)}</Caption>{" "}
        <span className={styles.figure}>
          {formatQuantity(intl, onHand, unit)}
        </span>
      </p>
      <div className={styles.counted}>
        <Caption isHidden>{intl.formatMessage(messages.quantity)}</Caption>
        <DecimalField
          label={intl.formatMessage(quantityOfMessage, {
            item: itemName,
            unit,
          })}
          isLabelHidden
          name={`counted.${itemId}`}
          size="small"
          hasThousands
          placeholder={intl.formatMessage(messages.notCounted)}
          value={value}
          onChange={(text) => onChange(itemId, text)}
          error={error}
          isReadOnly={isReadOnly}
        />
      </div>
      <p className={`lumio-text-body-m ${styles.difference}`}>
        <Caption>{intl.formatMessage(messages.difference)}</Caption>{" "}
        <span className={styles.figure}>
          {describeDifference(intl, value, onHand, unit)}
        </span>
      </p>
    </>
  );
});

/** Read out in every line, and shown where a line is too narrow for a head. */
function Caption({
  isHidden,
  children,
}: {
  /** The field beside it has a name of its own. */
  isHidden?: boolean;
  children: ReactNode;
}) {
  return (
    <span
      aria-hidden={isHidden}
      className={`lumio-text-body-m ${styles.caption}`}
    >
      {children}
    </span>
  );
}

function describeDifference(
  intl: IntlShape,
  text: string,
  onHand: string,
  unit: string,
): string {
  const counted = parseQuantity(text);
  return counted === undefined
    ? "—"
    : formatDifference(intl, differenceOf(counted, onHand), unit);
}

function SkeletonLines() {
  return (
    <ul aria-hidden className={styles.lines}>
      {Array.from({ length: 6 }, (_, line) => (
        <li key={line} className={`${styles.line} ${styles.pending}`}>
          <SkeletonBar width={180} />
        </li>
      ))}
    </ul>
  );
}
