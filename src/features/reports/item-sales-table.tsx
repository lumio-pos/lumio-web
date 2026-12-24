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
import type { ProductSales } from "./item-sales.ts";

const messages = defineMessages({
  product: { id: "reports.items.product", defaultMessage: "Produk" },
  quantity: { id: "reports.items.quantity", defaultMessage: "Terjual" },
  amount: { id: "reports.items.amount", defaultMessage: "Penjualan" },
  discount: { id: "reports.items.discount", defaultMessage: "Diskon" },
  net: { id: "reports.items.net", defaultMessage: "Setelah diskon" },
  noName: { id: "reports.items.noName", defaultMessage: "Produk tanpa nama" },
});

type ItemSalesTableProps = {
  "aria-labelledby": string;
  /** Of one page. Undefined while they load. */
  products: ProductSales[] | undefined;
  /** Shown in place of the products when there is none. */
  children: ReactNode;
};

export function ItemSalesTable({
  "aria-labelledby": labelledBy,
  products,
  children,
}: ItemSalesTableProps) {
  return (
    <Table aria-labelledby={labelledBy} minWidth={860} isBusy={!products}>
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
        </tr>
      </thead>
      <tbody>
        {products ? (
          products.map((product) => (
            <ProductRow key={product.itemId} product={product} />
          ))
        ) : (
          <TableSkeleton rows={6} columns={5} />
        )}
        {products?.length === 0 && (
          <TableMessage columns={5}>{children}</TableMessage>
        )}
      </tbody>
    </Table>
  );
}

function ProductRow({ product }: { product: ProductSales }) {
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
    </tr>
  );
}
