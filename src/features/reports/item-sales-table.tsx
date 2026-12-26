import type { ReactNode } from "react";
import {
  defineMessages,
  FormattedMessage,
  type IntlShape,
  useIntl,
} from "react-intl";
import {
  Table,
  TableCell,
  TableHeaderCell,
  TableMessage,
  TableSkeleton,
} from "../../components/ui/table/table.tsx";
import { formatDecimal } from "../../lib/decimal.ts";
import { formatRupiah } from "../../lib/format.ts";
import { columnWidth } from "./column-width.ts";
import {
  isIncomplete,
  noProfit,
  profitNames,
  roundProfit,
} from "./gross-profit.ts";
import type { ProductSales } from "./item-sales.ts";
import { figureNames } from "./sales-summary.ts";

export const messages = defineMessages({
  product: { id: "reports.items.product", defaultMessage: "Produk" },
  quantity: { id: "reports.items.quantity", defaultMessage: "Terjual" },
  amount: { id: "reports.items.amount", defaultMessage: "Penjualan" },
  discount: { id: "reports.items.discount", defaultMessage: "Diskon" },
  net: { id: "reports.items.net", defaultMessage: "Setelah diskon" },
  noName: { id: "reports.items.noName", defaultMessage: "Produk tanpa nama" },
});

const extraNames = { ...profitNames, passThrough: figureNames.passThrough };
type ExtraColumn = keyof typeof extraNames;

/** The columns that not every shop and role has. */
export function extraColumnsFor(products: ProductSales[]): ExtraColumn[] {
  const columns: ExtraColumn[] = [];
  if (products.some(({ profit }) => isIncomplete(profit))) {
    columns.push("uncosted");
  }
  if (products.some(({ profit }) => profit)) columns.push("cost", "profit");
  if (products.some(({ passThroughAmount }) => passThroughAmount !== 0)) {
    columns.push("passThrough");
  }
  return columns;
}

type ExtraTexts = Record<ExtraColumn, string>;

function toExtraTexts(
  intl: IntlShape,
  { passThroughAmount, profit = noProfit }: ProductSales,
): ExtraTexts {
  const { uncosted, cost, profit: gross } = roundProfit(profit);
  return {
    uncosted: formatRupiah(intl, uncosted),
    cost: formatRupiah(intl, cost),
    profit: formatRupiah(intl, gross),
    passThrough: formatRupiah(intl, passThroughAmount),
  };
}

type ItemSalesTableProps = {
  "aria-labelledby": string;
  /** Of one page. Undefined while they load. */
  products: ProductSales[] | undefined;
  /** Those that the report has something for, on this page or not. */
  extraColumns: ExtraColumn[];
  /** Shown in place of the products when there is none. */
  children: ReactNode;
};

export function ItemSalesTable({
  "aria-labelledby": labelledBy,
  products,
  extraColumns,
  children,
}: ItemSalesTableProps) {
  const intl = useIntl();
  const rows = products?.map((product) => ({
    product,
    texts: toExtraTexts(intl, product),
  }));
  const extras = extraColumns.map((id) => ({
    id,
    width: columnWidth(150, rows?.map(({ texts }) => texts[id]) ?? [], 32),
  }));
  // Names get less room, so that one more column still fits a window of 1280.
  const minWidth =
    extras.length === 0
      ? 860
      : extras.reduce((sum, { width }) => sum + width, 800);
  const columnCount = 5 + extras.length;
  return (
    <Table aria-labelledby={labelledBy} minWidth={minWidth} isBusy={!products}>
      <thead>
        <tr>
          <TableHeaderCell>
            <FormattedMessage {...messages.product} />
          </TableHeaderCell>
          <TableHeaderCell align="right" width={130}>
            <FormattedMessage {...messages.quantity} />
          </TableHeaderCell>
          <TableHeaderCell align="right" width={180} isDescending>
            <FormattedMessage {...messages.amount} />
          </TableHeaderCell>
          <TableHeaderCell align="right" width={150}>
            <FormattedMessage {...messages.discount} />
          </TableHeaderCell>
          <TableHeaderCell align="right" width={180}>
            <FormattedMessage {...messages.net} />
          </TableHeaderCell>
          {extras.map(({ id, width }) => (
            <TableHeaderCell key={id} align="right" width={width}>
              <FormattedMessage {...extraNames[id]} />
            </TableHeaderCell>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows ? (
          rows.map(({ product, texts }) => (
            <ProductRow
              key={product.itemId}
              product={product}
              extras={extraColumns.map((id) => ({ id, text: texts[id] }))}
            />
          ))
        ) : (
          <TableSkeleton rows={6} columns={columnCount} />
        )}
        {products?.length === 0 && (
          <TableMessage columns={columnCount}>{children}</TableMessage>
        )}
      </tbody>
    </Table>
  );
}

type ProductRowProps = {
  product: ProductSales;
  extras: { id: ExtraColumn; text: string }[];
};

function ProductRow({ product, extras }: ProductRowProps) {
  const intl = useIntl();
  const { name, quantity, itemsAmount, discountAmount } = product;
  return (
    <tr>
      <TableCell isRowHeader>
        {name || intl.formatMessage(messages.noName)}
      </TableCell>
      <TableCell align="right">
        {formatDecimal(intl, String(quantity))}
      </TableCell>
      <TableCell align="right">{formatRupiah(intl, itemsAmount)}</TableCell>
      <TableCell align="right">{formatRupiah(intl, discountAmount)}</TableCell>
      <TableCell align="right">
        {formatRupiah(intl, itemsAmount - discountAmount)}
      </TableCell>
      {extras.map(({ id, text }) => (
        <TableCell key={id} align="right">
          {text}
        </TableCell>
      ))}
    </tr>
  );
}
