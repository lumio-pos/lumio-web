import { defineMessages, FormattedMessage, useIntl } from "react-intl";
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
  TableLinkCell,
  TableRow,
  TableSkeleton,
} from "../../components/ui/table/table.tsx";
import { readOnlyReason } from "../../lib/access.ts";
import type {
  Role,
  Session,
} from "../../lib/api/generated/model/index.valibot.ts";
import type { Holders } from "./holders.ts";
import { summarize } from "./role-summary.ts";

const messages = defineMessages({
  role: { id: "roles.table.role", defaultMessage: "Peran" },
  permissions: { id: "roles.table.permissions", defaultMessage: "Izin" },
  holders: { id: "roles.table.holders", defaultMessage: "Dipakai" },
  holdersInScope: {
    id: "roles.table.holdersInScope",
    defaultMessage: "Staf di outletmu",
  },
  actions: { id: "roles.table.actions", defaultMessage: "Aksi" },
  allPermissions: {
    id: "roles.table.allPermissions",
    defaultMessage: "Semua izin",
  },
  nobody: { id: "roles.table.nobody", defaultMessage: "Belum dipakai" },
  view: { id: "roles.table.view", defaultMessage: "Lihat izin" },
  edit: { id: "roles.table.edit", defaultMessage: "Ubah izin" },
  copy: { id: "roles.table.copy", defaultMessage: "Salin peran" },
  delete: { id: "roles.table.delete", defaultMessage: "Hapus peran" },
});
const countMessages = defineMessages<{
  permissions: { count: number };
  holders: { count: number };
}>({
  permissions: {
    id: "roles.table.permissionCount",
    defaultMessage: "{count, number} izin",
  },
  holders: {
    id: "roles.table.holderCount",
    defaultMessage: "{count, number} staf",
  },
});

type RowProps = {
  holders: Holders;
  session: Session;
  onCopy: (role: Role) => void;
  onDelete: (role: Role) => void;
};

type RolesTableProps = RowProps & {
  titleId: string;
  /** Undefined while they load. */
  roles: Role[] | undefined;
};

export function RolesTable({ titleId, roles, ...rowProps }: RolesTableProps) {
  const { holders } = rowProps;
  return (
    // Leaves 184 for the names.
    <Table
      aria-labelledby={titleId}
      minWidth={holders.canView ? 816 : 456}
      isBusy={!roles || holders.isLoading}
    >
      <thead>
        <tr>
          <TableHeaderCell>
            <FormattedMessage {...messages.role} />
          </TableHeaderCell>
          <TableHeaderCell width={200}>
            <FormattedMessage {...messages.permissions} />
          </TableHeaderCell>
          {holders.canView && (
            <TableHeaderCell width={360}>
              <FormattedMessage
                {...(holders.isScoped
                  ? messages.holdersInScope
                  : messages.holders)}
              />
            </TableHeaderCell>
          )}
          <TableHeaderCell width={72} isLabelHidden>
            <FormattedMessage {...messages.actions} />
          </TableHeaderCell>
        </tr>
      </thead>
      <tbody>
        {roles ? (
          roles.map((role) => (
            <RoleRow key={role.id} role={role} {...rowProps} />
          ))
        ) : (
          <TableSkeleton rows={6} columns={holders.canView ? 4 : 3} />
        )}
      </tbody>
    </Table>
  );
}

type RoleRowProps = RowProps & { role: Role };

function RoleRow({ role, holders, session, onCopy, onDelete }: RoleRowProps) {
  const intl = useIntl();
  const page = { to: "/roles/$roleId", params: { roleId: role.id } } as const;
  const unavailableReason = readOnlyReason(intl, session);
  const canManage = session.permissions.includes("roles.manage");
  const canChange = canManage && !role.isOwner;
  const actions: MenuAction[] = [];
  if (!canChange || unavailableReason !== undefined) {
    actions.push({
      id: "view",
      label: intl.formatMessage(messages.view),
      link: page,
    });
  }
  if (canChange) {
    actions.push({
      id: "edit",
      label: intl.formatMessage(messages.edit),
      unavailableReason,
      link: page,
    });
  }
  if (canManage) {
    actions.push({
      id: "copy",
      label: intl.formatMessage(messages.copy),
      unavailableReason,
      onAction: () => onCopy(role),
    });
  }
  if (canChange) {
    actions.push({
      id: "delete",
      label: intl.formatMessage(messages.delete),
      unavailableReason,
      onAction: () => onDelete(role),
    });
  }
  return (
    <TableRow>
      <TableLinkCell {...page} secondary={summarize(intl, role)}>
        {role.name}
      </TableLinkCell>
      <TableCell>
        {role.isOwner
          ? intl.formatMessage(messages.allPermissions)
          : intl.formatMessage(countMessages.permissions, {
              count: role.permissions.length,
            })}
      </TableCell>
      {holders.canView && <HoldersCell role={role} holders={holders} />}
      <TableActionCell>
        <RowMenu name={role.name} actions={actions} />
      </TableActionCell>
    </TableRow>
  );
}

function HoldersCell({
  role,
  holders,
}: Pick<RoleRowProps, "role" | "holders">) {
  const intl = useIntl();
  const names = holders.namesOf(role);
  if (holders.isLoading) {
    return (
      <TableCell>
        <SkeletonBar width={90} />
      </TableCell>
    );
  }
  if (!names) return <TableCell>–</TableCell>;
  if (names.length === 0) {
    return (
      <TableCell>
        {holders.isScoped ? "—" : intl.formatMessage(messages.nobody)}
      </TableCell>
    );
  }
  return (
    <TableCell secondary={names.join(", ")}>
      {intl.formatMessage(countMessages.holders, { count: names.length })}
    </TableCell>
  );
}
