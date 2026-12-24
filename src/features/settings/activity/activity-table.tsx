import { linkOptions } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { defineMessages, FormattedMessage, useIntl } from "react-intl";
import { SkeletonBar } from "../../../components/ui/skeleton-bar/skeleton-bar.tsx";
import {
  Table,
  TableArrowCell,
  TableCell,
  TableHeaderCell,
  TableLinkCell,
  TableMessage,
  TableRow,
  TableSkeleton,
} from "../../../components/ui/table/table.tsx";
import type {
  AuditEvent,
  Session,
} from "../../../lib/api/generated/model/index.valibot.ts";
import { formatShortDateTime } from "../../../lib/format.ts";
import { opensRecord } from "../../../lib/record-in-address.ts";
import { watched } from "./entry-records.ts";
import { describeEntry, describeWay } from "./entry-texts.ts";
import type { EntryContext } from "./entry-values.ts";
import { useNames } from "./use-names.ts";

const messages = defineMessages({
  time: { id: "settings.activity.time", defaultMessage: "Waktu" },
  activity: { id: "settings.activity.activity", defaultMessage: "Aktivitas" },
  way: { id: "settings.activity.way", defaultMessage: "Lewat" },
  open: { id: "settings.activity.open", defaultMessage: "Buka" },
});

const columns = 4;

type ActivityTableProps = {
  "aria-labelledby": string;
  session: Session;
  /** Undefined while they load. */
  entries: AuditEvent[] | undefined;
  isBusy: boolean;
  /** Undefined while the outlets load. */
  zone: EntryContext["zone"] | undefined;
  /** Takes the place of the rows when there is none. */
  children: ReactNode;
};

export function ActivityTable({
  "aria-labelledby": labelledBy,
  session,
  entries,
  isBusy,
  zone,
  children,
}: ActivityTableProps) {
  return (
    <Table aria-labelledby={labelledBy} minWidth={720} isBusy={isBusy}>
      <thead>
        <tr>
          {/* Another year has to fit too, or the name of the zone. */}
          <TableHeaderCell width={zone?.hasZoneLabel ? 180 : 144}>
            <FormattedMessage {...messages.time} />
          </TableHeaderCell>
          <TableHeaderCell>
            <FormattedMessage {...messages.activity} />
          </TableHeaderCell>
          <TableHeaderCell width={150}>
            <FormattedMessage {...messages.way} />
          </TableHeaderCell>
          <TableHeaderCell width={72} isLabelHidden>
            <FormattedMessage {...messages.open} />
          </TableHeaderCell>
        </tr>
      </thead>
      <tbody>{renderBody()}</tbody>
    </Table>
  );

  function renderBody() {
    if (!entries || !zone) return <TableSkeleton rows={6} columns={columns} />;
    if (entries.length === 0) {
      return <TableMessage columns={columns}>{children}</TableMessage>;
    }
    return entries.map((entry) => (
      <EntryRow key={entry.id} entry={entry} session={session} zone={zone} />
    ));
  }
}

type EntryRowProps = {
  entry: AuditEvent;
  session: Session;
  zone: EntryContext["zone"];
};

/** Looks up its names itself, so that one that comes draws no other row. */
function EntryRow({ entry, session, zone }: EntryRowProps) {
  const intl = useIntl();
  const { texts, way } = useNames(session, (lookUp) => {
    const context = { intl, lookUp, zone };
    return {
      texts: watched(context, (watching) => describeEntry(entry, watching)),
      way: watched(context, (watching) => describeWay(entry, watching)),
    };
  });
  const details = linkOptions({
    to: ".",
    search: (last) => ({ ...last, eventId: entry.id }),
    ...opensRecord,
  });
  return (
    <TableRow>
      <TableCell>{formatShortDateTime(intl, entry.at, zone)}</TableCell>
      {texts.isLoading ? (
        <TableCell isRowHeader>
          <SkeletonBar width={280} />
        </TableCell>
      ) : (
        <TableLinkCell {...details} secondary={texts.value.detail}>
          {texts.value.sentence}
        </TableLinkCell>
      )}
      <TableCell>
        {way.isLoading ? <SkeletonBar width={90} /> : way.value}
      </TableCell>
      <TableArrowCell />
    </TableRow>
  );
}
