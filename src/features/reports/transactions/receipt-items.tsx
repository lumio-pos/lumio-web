import { useId } from "react";
import {
  defineMessage,
  defineMessages,
  FormattedMessage,
  useIntl,
} from "react-intl";
import { Card } from "../../../components/ui/card/card.tsx";
import {
  Table,
  TableCell,
  TableHeaderCell,
  TableSkeleton,
} from "../../../components/ui/table/table.tsx";
import type {
  Sale,
  SaleLineDetail,
} from "../../../lib/api/generated/model/index.valibot.ts";
import { formatRupiah } from "../../../lib/format.ts";
import { Amount, AmountList } from "../amount-list.tsx";
import { SaleStatus } from "./sale-status.tsx";

const messages = defineMessages({
  title: { id: "reports.receipt.items.title", defaultMessage: "Item" },
  quantity: { id: "reports.receipt.items.quantity", defaultMessage: "Jumlah" },
  price: { id: "reports.receipt.items.price", defaultMessage: "Harga" },
  total: { id: "reports.receipt.items.total", defaultMessage: "Total" },
  refunded: {
    id: "reports.receipt.items.refunded",
    defaultMessage: "Direfund",
  },
  subtotal: {
    id: "reports.receipt.items.subtotal",
    defaultMessage: "Subtotal",
  },
  discount: { id: "reports.receipt.items.discount", defaultMessage: "Diskon" },
});
const taxMessage = defineMessage<{ rate: number; isInclusive: string }>({
  id: "reports.receipt.items.tax",
  defaultMessage:
    "PBJT {rate, number}%{isInclusive, select, true { (termasuk di harga)} other {}}",
});

const columns = 5;

/** What was sold, and how it adds up to the total. */
export function ReceiptItems({ sale }: { sale: Sale | undefined }) {
  const intl = useIntl();
  const titleId = useId();
  return (
    <Card
      title={intl.formatMessage(messages.title)}
      titleId={titleId}
      badge={sale && <SaleStatus status={sale.status} />}
    >
      <Table aria-labelledby={titleId} minWidth={670} isBusy={!sale}>
        <thead>
          <tr>
            <TableHeaderCell>
              <FormattedMessage {...messages.title} />
            </TableHeaderCell>
            <TableHeaderCell width={80} align="right">
              <FormattedMessage {...messages.quantity} />
            </TableHeaderCell>
            <TableHeaderCell width={116} align="right">
              <FormattedMessage {...messages.price} />
            </TableHeaderCell>
            <TableHeaderCell width={116} align="right">
              <FormattedMessage {...messages.total} />
            </TableHeaderCell>
            <TableHeaderCell width={140} align="right">
              <FormattedMessage {...messages.refunded} />
            </TableHeaderCell>
          </tr>
        </thead>
        <tbody>
          {sale ? (
            sale.lines.map((line) => (
              <tr key={line.id}>
                <TableCell isRowHeader secondary={describeModifiers(line)}>
                  {line.itemName}
                </TableCell>
                <TableCell align="right">
                  {intl.formatNumber(line.quantity)}
                </TableCell>
                <TableCell align="right">
                  {formatRupiah(intl, unitPrice(line))}
                </TableCell>
                <TableCell align="right">
                  {formatRupiah(intl, line.lineAmount)}
                </TableCell>
                <TableCell align="right">{describeRefunded(line)}</TableCell>
              </tr>
            ))
          ) : (
            <TableSkeleton rows={2} columns={columns} />
          )}
        </tbody>
      </Table>
      {sale && (
        <AmountList spacing="dense">
          <Amount label={intl.formatMessage(messages.subtotal)}>
            {formatRupiah(intl, sale.itemsAmount)}
          </Amount>
          <Amount label={intl.formatMessage(messages.discount)}>
            {formatRupiah(intl, -sale.discountAmount)}
          </Amount>
          {sale.taxes.map((tax) => (
            <Amount
              key={`${tax.taxType} ${tax.ratePercent}`}
              label={intl.formatMessage(taxMessage, {
                rate: Number(tax.ratePercent),
                isInclusive: String(sale.isTaxInclusive),
              })}
            >
              {formatRupiah(intl, tax.amount)}
            </Amount>
          ))}
          <Amount isTotal label={intl.formatMessage(messages.total)}>
            {formatRupiah(intl, sale.totalAmount)}
          </Amount>
        </AmountList>
      )}
    </Card>
  );

  /** "Large +Rp 5.000 · Kurang manis" */
  function describeModifiers({ modifiers }: SaleLineDetail) {
    return modifiers
      .map(({ name, priceDelta }) => {
        if (priceDelta === 0) return name;
        const sign = priceDelta > 0 ? "+" : "";
        return `${name} ${sign}${formatRupiah(intl, priceDelta)}`;
      })
      .join(" · ");
  }

  /** "1 · Rp 28.000" */
  function describeRefunded({
    refundedQuantity,
    refundedAmount,
  }: SaleLineDetail) {
    if (refundedQuantity === 0) return "—";
    const quantity = intl.formatNumber(refundedQuantity);
    return `${quantity} · ${formatRupiah(intl, refundedAmount)}`;
  }
}

/**
 * With the modifiers, so that it times the quantity is the total beside it. The
 * contract takes a sum below 0 as 0.
 */
function unitPrice({ listUnitPrice, modifiers }: SaleLineDetail): number {
  const price = modifiers.reduce(
    (sum, { priceDelta }) => sum + priceDelta,
    listUnitPrice,
  );
  return Math.max(0, price);
}
