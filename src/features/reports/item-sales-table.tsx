import type { ReactNode } from "react";
import { defineMessages, FormattedMessage, useIntl } from "react-intl";
import {
  Table,
  TableCell,
  TableHeaderCell,
  TableMessage,
  TableSkeleton,
} from "../../components/ui/table/table.tsx";
import { formatRupiah } from "../../lib/format.ts";
import { columnWidth } from "./column-width.ts";
import type { ProductSales } from "./item-sales.ts";

export const messages = defineMessages({
  product: { id: "reports.items.product", defaultMessage: "Produk" },
  quantity: { id: "reports.items.quantity", defaultMessage: "Terjual" },
  amount: { id: "reports.items.amount", defaultMessage: "Penjualan" },
  discount: { id: "reports.items.discount", defaultMessage: "Diskon" },
  net: { id: "reports.items.net", defaultMessage: "Setelah diskon" },
  passThrough: {
    id: "reports.items.passThrough",
    defaultMessage: "Uang titipan",
  },
  noName: { id: "reports.items.noName", defaultMessage: "Produk tanpa nama" },
});

type ItemSalesTableProps = {
  "aria-labelledby": string;
  /** Of one page. Undefined while they load. */
  products: ProductSales[] | undefined;
  /** Some product of the report, on this page or not, is a service. */
  hasPassThrough: boolean;
  /** Shown in place of the products when there is none. */
  children: ReactNode;
};

export function ItemSalesTable({
  "aria-labelledby": labelledBy,
  products,
  hasPassThrough,
  children,
}: ItemSalesTableProps) {
  const intl = useIntl();
  const passThroughWidth = columnWidth(
    150,
    products?.map(({ passThroughAmount }) =>
      formatRupiah(intl, passThroughAmount),
    ) ?? [],
    32,
  );
  // Names get less room, so that the table still fits a window of 1280.
  const minWidth = hasPassThrough ? 800 + passThroughWidth : 860;
  const columnCount = hasPassThrough ? 6 : 5;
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
          {hasPassThrough && (
            <TableHeaderCell align="right" width={passThroughWidth}>
              <FormattedMessage {...messages.passThrough} />
            </TableHeaderCell>
          )}
        </tr>
      </thead>
      <tbody>
        {products ? (
          products.map((product) => (
            <ProductRow
              key={product.itemId}
              product={product}
              hasPassThrough={hasPassThrough}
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

type ProductRowProps = { product: ProductSales; hasPassThrough: boolean };

function ProductRow({ product, hasPassThrough }: ProductRowProps) {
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
      {hasPassThrough && (
        <TableCell align="right">
          {formatRupiah(intl, product.passThroughAmount)}
        </TableCell>
      )}
    </tr>
  );
}
