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
import { formatRupiah } from "../../lib/format.ts";
import { columnWidth } from "./column-width.ts";
import { noProfit, profitNames, roundProfit } from "./gross-profit.ts";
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
  if (products.some(({ profit }) => profit && profit.uncosted !== 0)) {
    columns.push("uncosted");
  }
  if (products.some(({ profit }) => profit)) columns.push("cost", "profit");
  if (products.some(({ passThroughAmount }) => passThroughAmount !== 0)) {
    columns.push("passThrough");
  }
  return columns;
}

function formatExtra(
  intl: IntlShape,
  { passThroughAmount, profit = noProfit }: ProductSales,
  column: ExtraColumn,
): string {
  const amounts = {
    ...roundProfit(profit),
    passThrough: passThroughAmount,
  };
  return formatRupiah(intl, amounts[column]);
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
  const extras = extraColumns.map((id) => ({
    id,
    width: columnWidth(
      150,
      products?.map((product) => formatExtra(intl, product, id)) ?? [],
      32,
    ),
  }));
  // With one more column names get less room, and the table still fits a window
  // of 1280.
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
        {products ? (
          products.map((product) => (
            <ProductRow
              key={product.itemId}
              product={product}
              extraColumns={extraColumns}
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
  extraColumns: ExtraColumn[];
};

function ProductRow({ product, extraColumns }: ProductRowProps) {
  const intl = useIntl();
  const { name, quantity, itemsAmount, discountAmount } = product;
  return (
    <tr>
      <TableCell isRowHeader>
        {name || intl.formatMessage(messages.noName)}
      </TableCell>
      <TableCell align="right">{intl.formatNumber(quantity)}</TableCell>
      <TableCell align="right">{formatRupiah(intl, itemsAmount)}</TableCell>
      <TableCell align="right">{formatRupiah(intl, discountAmount)}</TableCell>
      <TableCell align="right">
        {formatRupiah(intl, itemsAmount - discountAmount)}
      </TableCell>
      {extraColumns.map((id) => (
        <TableCell key={id} align="right">
          {formatExtra(intl, product, id)}
        </TableCell>
      ))}
    </tr>
  );
}
