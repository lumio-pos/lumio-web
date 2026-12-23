import { StorefrontIcon } from "@phosphor-icons/react";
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
import { SkeletonBar } from "../../components/ui/skeleton-bar/skeleton-bar.tsx";
import {
  Table,
  TableActionCell,
  TableCell,
  TableHeaderCell,
  TableMessage,
  TableSkeleton,
} from "../../components/ui/table/table.tsx";
import type {
  LegalEntity,
  Outlet,
} from "../../lib/api/generated/model/index.valibot.ts";
import { zoneLabels } from "../../lib/outlets.ts";
import { isLoading } from "../../lib/query-state.ts";
import { formatCutoff, waitingChangeOf } from "./business-day.ts";

const messages = defineMessages({
  name: { id: "outlets.table.name", defaultMessage: "Nama" },
  zone: { id: "outlets.table.zone", defaultMessage: "Zona waktu" },
  cutoff: { id: "outlets.table.cutoff", defaultMessage: "Pergantian hari" },
  legalEntity: {
    id: "outlets.table.legalEntity",
    defaultMessage: "Badan usaha",
  },
  status: { id: "outlets.table.status", defaultMessage: "Status" },
  active: { id: "outlets.table.active", defaultMessage: "Aktif" },
  archived: { id: "outlets.table.archived", defaultMessage: "Diarsipkan" },
  notLoaded: { id: "outlets.table.notLoaded", defaultMessage: "Belum termuat" },
  actions: { id: "outlets.table.actions", defaultMessage: "Aksi" },
});
const changeMessage = defineMessage<{ date: string }>({
  id: "outlets.table.change",
  defaultMessage: "Berlaku mulai {date}",
});

type LegalEntities = {
  /** Undefined while they load and after they failed. */
  data: LegalEntity[] | undefined;
  errorUpdateCount: number;
};

type OutletsTableProps = {
  /** The id of the heading that names the table. */
  "aria-labelledby": string;
  /** Undefined while they load. */
  outlets: Outlet[] | undefined;
  legalEntities: LegalEntities;
  /** What the person can do with an outlet. Undefined without the right. */
  toActions?: (outlet: Outlet) => MenuAction[];
  /** Takes the place of the rows when there is none. */
  children: ReactNode;
};

export function OutletsTable({
  "aria-labelledby": labelledBy,
  outlets,
  legalEntities,
  toActions,
  children,
}: OutletsTableProps) {
  // Nothing brings an archived outlet back, so its row has no menu.
  const hasActions =
    toActions !== undefined &&
    (!outlets || outlets.some(({ isActive }) => isActive));
  const columns = hasActions ? 6 : 5;
  return (
    <Table aria-labelledby={labelledBy} minWidth={960} isBusy={!outlets}>
      <thead>
        <tr>
          <TableHeaderCell>
            <FormattedMessage {...messages.name} />
          </TableHeaderCell>
          <TableHeaderCell width={110}>
            <FormattedMessage {...messages.zone} />
          </TableHeaderCell>
          <TableHeaderCell width={180}>
            <FormattedMessage {...messages.cutoff} />
          </TableHeaderCell>
          <TableHeaderCell width={220}>
            <FormattedMessage {...messages.legalEntity} />
          </TableHeaderCell>
          <TableHeaderCell width={150}>
            <FormattedMessage {...messages.status} />
          </TableHeaderCell>
          {hasActions && (
            <TableHeaderCell width={72} isLabelHidden>
              <FormattedMessage {...messages.actions} />
            </TableHeaderCell>
          )}
        </tr>
      </thead>
      <tbody>
        {!outlets && <TableSkeleton rows={6} columns={columns} />}
        {outlets?.length === 0 && (
          <TableMessage columns={columns}>{children}</TableMessage>
        )}
        {outlets?.map((outlet) => (
          <OutletRow
            key={outlet.id}
            outlet={outlet}
            legalEntities={legalEntities}
          >
            {hasActions && (
              <TableActionCell>
                <RowMenu
                  name={outlet.name}
                  actions={outlet.isActive ? toActions(outlet) : []}
                />
              </TableActionCell>
            )}
          </OutletRow>
        ))}
      </tbody>
    </Table>
  );
}

type OutletRowProps = {
  outlet: Outlet;
  legalEntities: LegalEntities;
  /** The last cell, when there is a column of actions. */
  children: ReactNode;
};

function OutletRow({ outlet, legalEntities, children }: OutletRowProps) {
  const intl = useIntl();
  const { name, address, timeZone, businessDayCutoff, isActive } = outlet;
  const change = waitingChangeOf(outlet);
  return (
    <tr>
      <TableCell isRowHeader icon={StorefrontIcon} secondary={address}>
        {name}
      </TableCell>
      <TableCell>{zoneLabels[timeZone]}</TableCell>
      <TableCell
        secondary={
          change &&
          intl.formatMessage(changeMessage, {
            date: intl.formatDate(change, {
              timeZone,
              day: "numeric",
              month: "short",
            }),
          })
        }
      >
        {formatCutoff(businessDayCutoff)}
      </TableCell>
      <LegalEntityCell
        id={outlet.legalEntityId}
        legalEntities={legalEntities}
      />
      <TableCell>
        <Badge tone={isActive ? "success" : "neutral"}>
          <FormattedMessage
            {...(isActive ? messages.active : messages.archived)}
          />
        </Badge>
      </TableCell>
      {children}
    </tr>
  );
}

type LegalEntityCellProps = {
  id: string | null;
  legalEntities: LegalEntities;
};

function LegalEntityCell({ id, legalEntities }: LegalEntityCellProps) {
  const intl = useIntl();
  if (id === null) return <TableCell isMuted>—</TableCell>;
  const entity = legalEntities.data?.find((each) => each.id === id);
  if (entity) return <TableCell>{entity.name}</TableCell>;
  return (
    <TableCell isMuted>
      {isLoading(legalEntities) ? (
        <SkeletonBar width={120} />
      ) : (
        intl.formatMessage(messages.notLoaded)
      )}
    </TableCell>
  );
}
