import type { ReactNode } from "react";
import { defineMessages, FormattedMessage, useIntl } from "react-intl";
import { Badge } from "../../components/ui/badge/badge.tsx";
import {
  Table,
  TableCell,
  TableHeaderCell,
  TableMessage,
  TableSkeleton,
} from "../../components/ui/table/table.tsx";
import type { Discount } from "../../lib/api/generated/model/index.valibot.ts";
import { formatDecimal } from "../../lib/decimal.ts";
import { formatRupiah } from "../../lib/format.ts";

const messages = defineMessages({
  name: { id: "discounts.table.name", defaultMessage: "Nama" },
  scope: { id: "discounts.table.scope", defaultMessage: "Berlaku untuk" },
  value: { id: "discounts.table.value", defaultMessage: "Nilai" },
  status: { id: "discounts.table.status", defaultMessage: "Status" },
  hasBeneficiary: {
    id: "discounts.table.hasBeneficiary",
    defaultMessage: "Kasir memilih staf penerima",
  },
  line: { id: "discounts.table.line", defaultMessage: "Per produk" },
  order: { id: "discounts.table.order", defaultMessage: "Per pesanan" },
  active: { id: "discounts.table.active", defaultMessage: "Aktif" },
  inactive: { id: "discounts.table.inactive", defaultMessage: "Nonaktif" },
});

type DiscountsTableProps = {
  /** The id of the heading that names the table. */
  "aria-labelledby": string;
  /** Undefined while they load. */
  discounts: Discount[] | undefined;
  /** Takes the place of the rows when there is none. */
  children: ReactNode;
};

export function DiscountsTable({
  "aria-labelledby": labelledBy,
  discounts,
  children,
}: DiscountsTableProps) {
  const columns = 4;
  return (
    <Table aria-labelledby={labelledBy} minWidth={900} isBusy={!discounts}>
      <thead>
        <tr>
          <TableHeaderCell>
            <FormattedMessage {...messages.name} />
          </TableHeaderCell>
          <TableHeaderCell width={170}>
            <FormattedMessage {...messages.scope} />
          </TableHeaderCell>
          <TableHeaderCell width={140} align="right">
            <FormattedMessage {...messages.value} />
          </TableHeaderCell>
          <TableHeaderCell width={150}>
            <FormattedMessage {...messages.status} />
          </TableHeaderCell>
        </tr>
      </thead>
      <tbody>
        {!discounts && <TableSkeleton rows={6} columns={columns} />}
        {discounts?.length === 0 && (
          <TableMessage columns={columns}>{children}</TableMessage>
        )}
        {discounts?.map((discount) => (
          <DiscountRow key={discount.id} discount={discount} />
        ))}
      </tbody>
    </Table>
  );
}

function DiscountRow({ discount }: { discount: Discount }) {
  const intl = useIntl();
  const { name, percent, amount, scope, requiresBeneficiary, isActive } =
    discount;
  return (
    <tr>
      <TableCell
        isRowHeader
        secondary={
          requiresBeneficiary && intl.formatMessage(messages.hasBeneficiary)
        }
      >
        {name}
      </TableCell>
      <TableCell>
        <FormattedMessage {...messages[scope]} />
      </TableCell>
      <TableCell align="right">
        {/* A discount has one of the two. */}
        {percent !== null && `${formatDecimal(intl, percent)}%`}
        {amount !== null && formatRupiah(intl, amount)}
      </TableCell>
      <TableCell>
        <Badge tone={isActive ? "success" : "neutral"}>
          <FormattedMessage
            {...(isActive ? messages.active : messages.inactive)}
          />
        </Badge>
      </TableCell>
    </tr>
  );
}
