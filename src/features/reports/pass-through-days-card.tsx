import { useQuery } from "@tanstack/react-query";
import { type ReactNode, useId, useState } from "react";
import { defineMessages, FormattedMessage, useIntl } from "react-intl";
import { LoadFailed } from "../../components/layout/load-failed.tsx";
import { Card } from "../../components/ui/card/card.tsx";
import {
  pageSize,
  Pagination,
} from "../../components/ui/pagination/pagination.tsx";
import {
  Table,
  TableCell,
  TableHeaderCell,
  TableSkeleton,
} from "../../components/ui/table/table.tsx";
import type { Session } from "../../lib/api/generated/model/index.valibot.ts";
import { formatRupiah, formatWeekdayDate } from "../../lib/format.ts";
import { hasFailed, useRetry } from "../../lib/query-state.ts";
import { columnWidth } from "./column-width.ts";
import { type PassThroughDay, passThroughDaysQuery } from "./item-sales.ts";
import { messages as itemMessages } from "./item-sales-table.tsx";
import type { ReportView } from "./report-view.ts";
import { figureNames } from "./sales-summary.ts";

const messages = defineMessages({
  title: {
    id: "reports.passThroughDays.title",
    defaultMessage: "Uang titipan per hari",
  },
  description: {
    id: "reports.passThroughDays.description",
    defaultMessage:
      "Uang pelanggan yang hanya lewat di toko, tidak termasuk penjualan. Uang yang kembali karena refund sudah dikurangi.",
  },
  service: { id: "reports.passThroughDays.service", defaultMessage: "Layanan" },
  failed: {
    id: "reports.passThroughDays.failed",
    defaultMessage: "Uang titipan per hari belum bisa dibuka",
  },
});

const serviceWidth = 130;

type PassThroughDaysCardProps = {
  session: Session;
  view: ReportView;
  /** Shown when the days are too many to be added up. */
  tooMuch: ReactNode;
};

/** What each service only handed on, on each business day. */
export function PassThroughDaysCard({
  session,
  view,
  tooMuch,
}: PassThroughDaysCardProps) {
  const intl = useIntl();
  const titleId = useId();
  const query = useQuery(passThroughDaysQuery(session, view));
  const { titleRef, retry } = useRetry([query]);
  return (
    <Card
      ref={titleRef}
      title={intl.formatMessage(messages.title)}
      titleId={titleId}
      description={<FormattedMessage {...messages.description} />}
    >
      {renderContent()}
    </Card>
  );

  function renderContent() {
    if (hasFailed(query)) {
      return (
        <LoadFailed
          title={intl.formatMessage(messages.failed)}
          isRetrying={query.isFetching}
          onRetry={() => void retry()}
        />
      );
    }
    if (query.data?.isComplete === false) return tooMuch;
    return <DaysTable aria-labelledby={titleId} days={query.data?.days} />;
  }
}

type DaysTableProps = {
  "aria-labelledby": string;
  /** Undefined while they load. */
  days: PassThroughDay[] | undefined;
};

function DaysTable({ "aria-labelledby": labelledBy, days }: DaysTableProps) {
  const intl = useIntl();
  const [page, setPage] = useState(1);
  const lines = days
    ?.slice((page - 1) * pageSize, page * pageSize)
    .map((day) => ({ ...day, text: formatRupiah(intl, day.amount) }));
  const amountWidth = columnWidth(
    150,
    lines?.map(({ text }) => text) ?? [],
    32,
  );
  return (
    <>
      <Table
        aria-labelledby={labelledBy}
        minWidth={serviceWidth + amountWidth}
        isBusy={!lines}
      >
        <thead>
          <tr>
            <TableHeaderCell>
              <FormattedMessage {...messages.service} />
            </TableHeaderCell>
            <TableHeaderCell align="right" width={amountWidth}>
              <FormattedMessage {...figureNames.passThrough} />
            </TableHeaderCell>
          </tr>
        </thead>
        <tbody>
          {lines ? (
            lines.map(({ date, itemId, name, text }) => (
              <tr key={`${date} ${itemId}`}>
                <TableCell
                  isRowHeader
                  secondary={formatWeekdayDate(intl, date)}
                >
                  {name || intl.formatMessage(itemMessages.noName)}
                </TableCell>
                <TableCell align="right">{text}</TableCell>
              </tr>
            ))
          ) : (
            <TableSkeleton rows={3} columns={2} />
          )}
        </tbody>
      </Table>
      {days && (
        <Pagination page={page} total={days.length} onChange={setPage} />
      )}
    </>
  );
}
