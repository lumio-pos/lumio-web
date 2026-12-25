import { useQueries } from "@tanstack/react-query";
import { useId } from "react";
import {
  defineMessage,
  defineMessages,
  FormattedMessage,
  useIntl,
} from "react-intl";
import { LoadFailed } from "../../../components/layout/load-failed.tsx";
import { PendingStatus } from "../../../components/pending-status.tsx";
import { Badge } from "../../../components/ui/badge/badge.tsx";
import { Card } from "../../../components/ui/card/card.tsx";
import { SkeletonBar } from "../../../components/ui/skeleton-bar/skeleton-bar.tsx";
import {
  Table,
  TableCell,
  TableHeaderCell,
} from "../../../components/ui/table/table.tsx";
import { getGetRefundQueryOptions } from "../../../lib/api/generated/endpoints.ts";
import type {
  Outlet,
  Refund,
  RefundLine,
  RefundSummary,
} from "../../../lib/api/generated/model/index.valibot.ts";
import { formatRupiah, formatShortDateTime } from "../../../lib/format.ts";
import { hasFailed, isLoading, useRetry } from "../../../lib/query-state.ts";
import { checkMessage, describeFlag, reasonMessages } from "./labels.ts";
import { zoneOf } from "./outlet-zone.ts";
import styles from "./receipt-refunds.module.css";
import type { SellerNames } from "./seller-names.ts";

const messages = defineMessages({
  title: { id: "reports.receipt.refunds.title", defaultMessage: "Refund" },
  failed: {
    id: "reports.receipt.refunds.failed",
    defaultMessage: "Rincian refund belum bisa dibuka",
  },
  time: { id: "reports.receipt.refunds.time", defaultMessage: "Waktu" },
  item: { id: "reports.receipt.refunds.item", defaultMessage: "Item" },
  tender: {
    id: "reports.receipt.refunds.tender",
    defaultMessage: "Dibayar lewat",
  },
  reason: { id: "reports.receipt.refunds.reason", defaultMessage: "Alasan" },
  by: { id: "reports.receipt.refunds.by", defaultMessage: "Oleh" },
  amount: { id: "reports.receipt.refunds.amount", defaultMessage: "Jumlah" },
  backOffice: {
    id: "reports.receipt.refunds.backOffice",
    defaultMessage: "Back office",
  },
});
const itemMessage = defineMessage<{ item: string; quantity: number }>({
  id: "reports.receipt.refunds.itemAndQuantity",
  defaultMessage: "{item} × {quantity, number}",
});
const referenceMessage = defineMessage<{ number: string }>({
  id: "reports.receipt.refunds.reference",
  defaultMessage: "Ref. {number}",
});
const stockMessages: Record<
  RefundLine["stockAction"],
  { id: string; defaultMessage: string }
> = defineMessages({
  waste: {
    id: "reports.receipt.refunds.waste",
    defaultMessage: "Dibuang, stok tidak kembali",
  },
  return_to_stock: {
    id: "reports.receipt.refunds.returned",
    defaultMessage: "Stok dikembalikan",
  },
});

type ReceiptRefundsProps = {
  /** At least one. */
  refunds: RefundSummary[];
  /** Where it was sold. */
  outlet: Outlet;
  names: SellerNames;
};

/** What was paid back so far. The receipt has only the amounts of it. */
export function ReceiptRefunds({
  refunds,
  outlet,
  names,
}: ReceiptRefundsProps) {
  const intl = useIntl();
  const titleId = useId();
  const details = useQueries({
    queries: refunds.map(({ id }) =>
      getGetRefundQueryOptions(id, { query: { staleTime: 60 * 1000 } }),
    ),
  });
  const failed = details.filter(hasFailed);
  const { titleRef, retry } = useRetry(failed);
  const isPending = details.some(isLoading);

  return (
    <Card
      ref={titleRef}
      title={intl.formatMessage(messages.title)}
      titleId={titleId}
    >
      <PendingStatus isPending={isPending} />
      {failed.length > 0 ? (
        <LoadFailed
          title={intl.formatMessage(messages.failed)}
          isRetrying={failed.some(({ isFetching }) => isFetching)}
          onRetry={() => void retry()}
        />
      ) : (
        <Table aria-labelledby={titleId} minWidth={904} isBusy={isPending}>
          <thead>
            <tr>
              <TableHeaderCell width={144}>
                <FormattedMessage {...messages.time} />
              </TableHeaderCell>
              <TableHeaderCell>
                <FormattedMessage {...messages.item} />
              </TableHeaderCell>
              <TableHeaderCell width={148}>
                <FormattedMessage {...messages.tender} />
              </TableHeaderCell>
              <TableHeaderCell width={198}>
                <FormattedMessage {...messages.reason} />
              </TableHeaderCell>
              <TableHeaderCell width={148}>
                <FormattedMessage {...messages.by} />
              </TableHeaderCell>
              <TableHeaderCell width={132} align="right">
                <FormattedMessage {...messages.amount} />
              </TableHeaderCell>
            </tr>
          </thead>
          <tbody>
            {refunds.map((refund, index) =>
              renderRow(refund, details[index].data?.result),
            )}
          </tbody>
        </Table>
      )}
    </Card>
  );

  function renderRow(
    { id, createdAt, reason, flags, totalAmount }: RefundSummary,
    detail: Refund | undefined,
  ) {
    const zone = zoneOf(intl, createdAt, outlet.timeZone);
    return (
      <tr key={id}>
        <TableCell isRowHeader>
          {formatShortDateTime(intl, createdAt, zone)}
        </TableCell>
        <TableCell>
          {detail ? (
            <ul className={styles.lines}>{detail.lines.map(renderLine)}</ul>
          ) : (
            <SkeletonBar width={180} />
          )}
        </TableCell>
        <TableCell
          secondary={
            detail?.referenceNumber &&
            intl.formatMessage(referenceMessage, {
              number: detail.referenceNumber,
            })
          }
        >
          {detail ? detail.tenderName : <SkeletonBar width={120} />}
        </TableCell>
        <TableCell isWrapped secondary={renderRemarks(flags, detail?.note)}>
          {intl.formatMessage(reasonMessages[reason])}
        </TableCell>
        <TableCell secondary={detail && describePlace(detail)}>
          {detail ? detail.staffName : <SkeletonBar width={90} />}
        </TableCell>
        <TableCell align="right">{formatRupiah(intl, -totalAmount)}</TableCell>
      </tr>
    );
  }

  /** The note of the person, and why the owner should look at the refund. */
  function renderRemarks(
    flags: RefundSummary["flags"],
    note: string | null | undefined,
  ) {
    if (flags.length === 0) return note;
    return (
      <>
        {note}
        <div className={styles.check}>
          <Badge tone="warning">
            <FormattedMessage {...checkMessage} />
          </Badge>
          {intl.formatList(flags.map((flag) => describeFlag(intl, flag)))}
        </div>
      </>
    );
  }

  function renderLine(line: RefundLine) {
    const item = intl.formatMessage(itemMessage, {
      item: line.itemName,
      quantity: line.quantity,
    });
    return (
      <li key={line.saleLineId}>
        {item}
        <div className={`lumio-text-caption ${styles.stock}`}>
          <FormattedMessage {...stockMessages[line.stockAction]} />
        </div>
      </li>
    );
  }

  function describePlace({ deviceId }: Refund): string | undefined {
    return deviceId === null
      ? intl.formatMessage(messages.backOffice)
      : names.tills?.get(deviceId);
  }
}
