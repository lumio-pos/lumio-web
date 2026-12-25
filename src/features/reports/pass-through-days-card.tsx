import { useId, useState } from "react";
import { defineMessages, FormattedMessage, useIntl } from "react-intl";
import { Card } from "../../components/ui/card/card.tsx";
import {
  pageSize,
  Pagination,
} from "../../components/ui/pagination/pagination.tsx";
import {
  Table,
  TableCell,
  TableHeaderCell,
} from "../../components/ui/table/table.tsx";
import { formatRupiah, formatWeekdayDate } from "../../lib/format.ts";
import { columnWidth } from "./column-width.ts";
import type { PassThroughDay } from "./item-sales.ts";
import { messages as itemMessages } from "./item-sales-table.tsx";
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
});

const serviceWidth = 130;

/** What each service only handed on, on each business day. */
export function PassThroughDaysCard({ days }: { days: PassThroughDay[] }) {
  const intl = useIntl();
  const titleId = useId();
  const [page, setPage] = useState(1);
  const lines = days
    .slice((page - 1) * pageSize, page * pageSize)
    .map((day) => ({ ...day, text: formatRupiah(intl, day.amount) }));
  const amountWidth = columnWidth(
    150,
    lines.map(({ text }) => text),
    32,
  );
  return (
    <Card
      title={intl.formatMessage(messages.title)}
      titleId={titleId}
      description={<FormattedMessage {...messages.description} />}
    >
      <Table aria-labelledby={titleId} minWidth={serviceWidth + amountWidth}>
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
          {lines.map(({ date, itemId, name, text }) => (
            <tr key={`${date} ${itemId}`}>
              <TableCell isRowHeader secondary={formatWeekdayDate(intl, date)}>
                {name || intl.formatMessage(itemMessages.noName)}
              </TableCell>
              <TableCell align="right">{text}</TableCell>
            </tr>
          ))}
        </tbody>
      </Table>
      <Pagination page={page} total={days.length} onChange={setPage} />
    </Card>
  );
}
