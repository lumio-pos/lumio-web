import { linkOptions } from "@tanstack/react-router";
import { defineMessages, FormattedMessage, useIntl } from "react-intl";
import {
  Table,
  TableArrowCell,
  TableCell,
  TableHeaderCell,
  TableLinkCell,
  TableRow,
  TableSkeleton,
} from "../../../components/ui/table/table.tsx";
import type { SupportAccessRequest } from "../../../lib/api/generated/model/index.valibot.ts";
import { opensRecord } from "../../../lib/record-in-address.ts";
import {
  formatHours,
  formatStartDate,
  outcomeOf,
  type PageZone,
} from "./request-texts.ts";

const messages = defineMessages({
  when: { id: "settings.support.when", defaultMessage: "Kapan" },
  who: { id: "settings.support.who", defaultMessage: "Siapa" },
  reason: { id: "settings.support.reason", defaultMessage: "Alasan" },
  status: { id: "settings.support.status", defaultMessage: "Status" },
  open: { id: "settings.support.open", defaultMessage: "Buka" },
  team: { id: "settings.support.team", defaultMessage: "Tim Lumio" },
});

type HistoryTableProps = {
  "aria-labelledby": string;
  /** Those of one page. Undefined while they load. */
  requests: SupportAccessRequest[] | undefined;
  /** Undefined while the outlets load. */
  zone: PageZone | undefined;
};

/** The requests that are over. */
export function HistoryTable({
  "aria-labelledby": labelledBy,
  requests,
  zone,
}: HistoryTableProps) {
  const isWaiting = !requests || !zone;
  return (
    <Table aria-labelledby={labelledBy} minWidth={720} isBusy={isWaiting}>
      <thead>
        <tr>
          <TableHeaderCell width={200}>
            <FormattedMessage {...messages.when} />
          </TableHeaderCell>
          <TableHeaderCell width={176}>
            <FormattedMessage {...messages.who} />
          </TableHeaderCell>
          <TableHeaderCell>
            <FormattedMessage {...messages.reason} />
          </TableHeaderCell>
          <TableHeaderCell width={120}>
            <FormattedMessage {...messages.status} />
          </TableHeaderCell>
          <TableHeaderCell width={72} isLabelHidden>
            <FormattedMessage {...messages.open} />
          </TableHeaderCell>
        </tr>
      </thead>
      <tbody>
        {isWaiting ? (
          <TableSkeleton rows={3} columns={5} />
        ) : (
          requests.map((request) => (
            <HistoryRow key={request.id} request={request} zone={zone} />
          ))
        )}
      </tbody>
    </Table>
  );
}

type HistoryRowProps = { request: SupportAccessRequest; zone: PageZone };

function HistoryRow({ request, zone }: HistoryRowProps) {
  const intl = useIntl();
  const { status, by } = outcomeOf(intl, request);
  const details = linkOptions({
    to: ".",
    search: (last) => ({ ...last, requestId: request.id }),
    ...opensRecord,
  });
  return (
    <TableRow>
      <TableLinkCell {...details} secondary={formatHours(intl, request, zone)}>
        {formatStartDate(intl, request, zone)}
      </TableLinkCell>
      <TableCell secondary={intl.formatMessage(messages.team)}>
        {request.staffName}
      </TableCell>
      <TableCell>{request.reason}</TableCell>
      <TableCell secondary={by}>{status}</TableCell>
      <TableArrowCell />
    </TableRow>
  );
}
