import type { ReactNode } from "react";
import {
  defineMessage,
  defineMessages,
  FormattedMessage,
  useIntl,
} from "react-intl";
import { Badge } from "../../components/ui/badge/badge.tsx";
import {
  type MenuAction,
  RowMenu,
} from "../../components/ui/menu/row-menu.tsx";
import {
  Table,
  TableActionCell,
  TableCell,
  TableHeaderCell,
  TableMessage,
  TableSkeleton,
} from "../../components/ui/table/table.tsx";
import type { Discount } from "../../lib/api/generated/model/index.valibot.ts";
import { formatDecimal } from "../../lib/decimal.ts";
import { formatRupiah } from "../../lib/format.ts";
import {
  discountStatus,
  formatDiscountDays,
  type Today,
} from "./discount-days.ts";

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
  waiting: { id: "discounts.table.waiting", defaultMessage: "Belum mulai" },
  over: { id: "discounts.table.over", defaultMessage: "Berakhir" },
  actions: { id: "discounts.table.actions", defaultMessage: "Aksi" },
});
const buyGetMessage = defineMessage<
  Pick<Discount, "buyQuantity" | "getQuantity">
>({
  id: "discounts.table.buyGet",
  defaultMessage: "Beli {buyQuantity, number} gratis {getQuantity, number}",
});

const itemsMessage = defineMessage<{ count: number }>({
  id: "discounts.table.items",
  defaultMessage: "{count, number} produk",
});

type DiscountsTableProps = {
  /** The id of the heading that names the table. */
  "aria-labelledby": string;
  /** Undefined while they load. */
  discounts: Discount[] | undefined;
  today: Today;
  /** What the person can do with a discount. Undefined without the right. */
  toActions?: (discount: Discount) => MenuAction[];
  /** Takes the place of the rows when there is none. */
  children: ReactNode;
};

export function DiscountsTable({
  "aria-labelledby": labelledBy,
  discounts,
  today,
  toActions,
  children,
}: DiscountsTableProps) {
  const columns = toActions ? 5 : 4;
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
          {toActions && (
            <TableHeaderCell width={72} isLabelHidden>
              <FormattedMessage {...messages.actions} />
            </TableHeaderCell>
          )}
        </tr>
      </thead>
      <tbody>
        {!discounts && <TableSkeleton rows={6} columns={columns} />}
        {discounts?.length === 0 && (
          <TableMessage columns={columns}>{children}</TableMessage>
        )}
        {discounts?.map((discount) => (
          <DiscountRow
            key={discount.id}
            discount={discount}
            today={today}
            actions={toActions?.(discount)}
          />
        ))}
      </tbody>
    </Table>
  );
}

type DiscountRowProps = {
  discount: Discount;
  today: Today;
  /** Undefined when the table has no column for them. */
  actions: MenuAction[] | undefined;
};

function DiscountRow({ discount, today, actions }: DiscountRowProps) {
  const intl = useIntl();
  const { name, percent, amount, scope, requiresBeneficiary, itemIds } =
    discount;
  const status = discountStatus(discount, today);
  const facts = [
    requiresBeneficiary && intl.formatMessage(messages.hasBeneficiary),
    formatDiscountDays(intl, discount),
  ].filter(Boolean);
  return (
    <tr>
      <TableCell isRowHeader secondary={facts.join(" · ")}>
        {name}
      </TableCell>
      <TableCell>
        {itemIds ? (
          <FormattedMessage
            {...itemsMessage}
            values={{ count: itemIds.length }}
          />
        ) : (
          <FormattedMessage {...messages[scope]} />
        )}
      </TableCell>
      <TableCell align="right">
        {/* A discount has a percent, an amount or the two quantities. */}
        {percent !== null && `${formatDecimal(intl, percent)}%`}
        {amount !== null && formatRupiah(intl, amount)}
        {discount.kind === "buy_get" && (
          <FormattedMessage {...buyGetMessage} values={discount} />
        )}
      </TableCell>
      <TableCell>
        <Badge tone={status === "active" ? "success" : "neutral"}>
          <FormattedMessage {...messages[status]} />
        </Badge>
      </TableCell>
      {actions && (
        <TableActionCell>
          <RowMenu name={name} actions={actions} />
        </TableActionCell>
      )}
    </tr>
  );
}
