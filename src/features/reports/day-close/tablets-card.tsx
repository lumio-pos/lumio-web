import { DeviceTabletIcon } from "@phosphor-icons/react";
import { useId } from "react";
import {
  defineMessage,
  defineMessages,
  FormattedMessage,
  useIntl,
} from "react-intl";
import { Badge } from "../../../components/ui/badge/badge.tsx";
import { Card } from "../../../components/ui/card/card.tsx";
import {
  Table,
  TableCell,
  TableHeaderCell,
  TableSkeleton,
} from "../../../components/ui/table/table.tsx";
import type { DayCloseReport } from "../../../lib/api/generated/model/index.valibot.ts";
import styles from "./cards.module.css";
import cellStyles from "./cells.module.css";
import { isRunning } from "./day-query.ts";
import { formatMoment } from "./moments.ts";

const messages = defineMessages({
  title: { id: "reports.tablets.title", defaultMessage: "Tablet" },
  data: { id: "reports.tablets.data", defaultMessage: "Data" },
  complete: { id: "reports.tablets.complete", defaultMessage: "Lengkap" },
  behind: { id: "reports.tablets.behind", defaultMessage: "Tertinggal" },
  running: { id: "reports.tablets.running", defaultMessage: "Berjalan" },
  neverSynced: {
    id: "reports.tablets.neverSynced",
    defaultMessage: "Belum pernah sinkron",
  },
  none: {
    id: "reports.tablets.none",
    defaultMessage: "Tidak ada tablet di hari ini.",
  },
});
const syncedMessage = defineMessage<{ time: string }>({
  id: "reports.tablets.synced",
  defaultMessage: "Sinkron {time}",
});

type TabletsCardProps = {
  /** Undefined while it loads. */
  day: DayCloseReport | undefined;
};

/** The tills of a day, and whether all their sales have arrived. */
export function TabletsCard({ day }: TabletsCardProps) {
  const intl = useIntl();
  const titleId = useId();
  return (
    <Card title={intl.formatMessage(messages.title)} titleId={titleId}>
      {day?.devices.length === 0 ? (
        <p className={`lumio-text-body-m ${styles.note}`}>
          <FormattedMessage {...messages.none} />
        </p>
      ) : (
        <Table aria-labelledby={titleId} isBusy={!day}>
          <thead>
            <tr>
              <TableHeaderCell>
                <FormattedMessage {...messages.title} />
              </TableHeaderCell>
              <TableHeaderCell width={130}>
                <FormattedMessage {...messages.data} />
              </TableHeaderCell>
            </tr>
          </thead>
          <tbody>{renderBody()}</tbody>
        </Table>
      )}
    </Card>
  );

  function renderBody() {
    if (!day) return <TableSkeleton rows={2} columns={2} />;
    return day.devices.map(
      ({ deviceId, deviceName, lastSyncAt, mayHavePendingSales }) => (
        <tr key={deviceId}>
          <TableCell
            isRowHeader
            icon={DeviceTabletIcon}
            secondary={
              <span className={cellStyles.wrapped}>
                {lastSyncAt === null
                  ? intl.formatMessage(messages.neverSynced)
                  : intl.formatMessage(syncedMessage, {
                      time: formatMoment(intl, lastSyncAt, day.timeZone),
                    })}
              </span>
            }
          >
            {deviceName}
          </TableCell>
          <TableCell>{renderBadge(mayHavePendingSales)}</TableCell>
        </tr>
      ),
    );
  }

  function renderBadge(isBehind: boolean) {
    // Every tablet is behind until the day is over.
    if (day && isRunning(day)) {
      return (
        <Badge tone="neutral">
          <FormattedMessage {...messages.running} />
        </Badge>
      );
    }
    return isBehind ? (
      <Badge tone="warning">
        <FormattedMessage {...messages.behind} />
      </Badge>
    ) : (
      <Badge tone="success">
        <FormattedMessage {...messages.complete} />
      </Badge>
    );
  }
}
