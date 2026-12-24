import { linkOptions } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { defineMessages, FormattedMessage, useIntl } from "react-intl";
import { Avatar } from "../../components/ui/avatar/avatar.tsx";
import { RowMenu } from "../../components/ui/menu/row-menu.tsx";
import {
  Table,
  TableActionCell,
  TableCell,
  TableHeaderCell,
  TableLinkCell,
  TableMessage,
  TableRow,
  TableSkeleton,
} from "../../components/ui/table/table.tsx";
import type {
  Invitation,
  Session,
  Staff,
} from "../../lib/api/generated/model/index.valibot.ts";
import { opensRecord } from "../../lib/record-in-address.ts";
import { profileActions, type StartedAction } from "./profile-actions.ts";
import { AccessBadge, PinBadge } from "./staff-badges.tsx";
import { describeOutlets, outletNames, roleName } from "./staff-names.ts";
import type { StaffNames } from "./staff-queries.ts";

const messages = defineMessages({
  name: { id: "staff.table.name", defaultMessage: "Nama" },
  role: { id: "staff.table.role", defaultMessage: "Peran" },
  outlets: { id: "staff.table.outlets", defaultMessage: "Outlet" },
  pin: { id: "staff.table.pin", defaultMessage: "PIN" },
  access: { id: "staff.table.access", defaultMessage: "Back office" },
  actions: { id: "staff.table.actions", defaultMessage: "Aksi" },
  you: { id: "staff.table.you", defaultMessage: "Kamu" },
  details: { id: "staff.table.details", defaultMessage: "Lihat detail" },
});

const columns = 6;

type StaffTableProps = {
  /** The id of the heading that names the table. */
  "aria-labelledby": string;
  /** Undefined while the rows are still to come. */
  people: Staff[] | undefined;
  /** Other rows are on their way. */
  isBusy: boolean;
  names: StaffNames;
  /** Undefined while nobody can tell. */
  invitations: Invitation[] | undefined;
  session: Session;
  onStart: (action: StartedAction) => void;
  /** What to say below the rows, or in place of them. */
  children?: ReactNode;
};

export function StaffTable({
  "aria-labelledby": labelledBy,
  people,
  isBusy,
  names,
  invitations,
  session,
  onStart,
  children,
}: StaffTableProps) {
  return (
    <Table aria-labelledby={labelledBy} minWidth={968} isBusy={isBusy}>
      <thead>
        <tr>
          <TableHeaderCell>
            <FormattedMessage {...messages.name} />
          </TableHeaderCell>
          <TableHeaderCell width={156}>
            <FormattedMessage {...messages.role} />
          </TableHeaderCell>
          <TableHeaderCell width={216}>
            <FormattedMessage {...messages.outlets} />
          </TableHeaderCell>
          <TableHeaderCell width={166}>
            <FormattedMessage {...messages.pin} />
          </TableHeaderCell>
          <TableHeaderCell width={176}>
            <FormattedMessage {...messages.access} />
          </TableHeaderCell>
          <TableHeaderCell width={72} isLabelHidden>
            <FormattedMessage {...messages.actions} />
          </TableHeaderCell>
        </tr>
      </thead>
      <tbody>
        {people ? (
          people.map((person) => (
            <PersonRow
              key={person.id}
              person={person}
              names={names}
              invitations={invitations}
              session={session}
              onStart={onStart}
            />
          ))
        ) : (
          <TableSkeleton rows={6} columns={columns} />
        )}
        {children && <TableMessage columns={columns}>{children}</TableMessage>}
      </tbody>
    </Table>
  );
}

type PersonRowProps = Pick<
  StaffTableProps,
  "names" | "invitations" | "session" | "onStart"
> & { person: Staff };

function PersonRow({
  person,
  names,
  invitations,
  session,
  onStart,
}: PersonRowProps) {
  const intl = useIntl();
  const outlets = outletNames(intl, person, names.outlets);
  const details = linkOptions({
    to: ".",
    search: (last) => ({ ...last, staffId: person.id }),
    ...opensRecord,
  });
  return (
    <TableRow>
      <TableLinkCell
        {...details}
        avatar={<Avatar name={person.name} size={32} />}
        secondary={
          person.id === session.staffId && (
            <FormattedMessage {...messages.you} />
          )
        }
      >
        {person.name}
      </TableLinkCell>
      <TableCell>{roleName(person, names.roles, session) ?? "–"}</TableCell>
      <TableCell>
        {/* The text is cut when the column is too narrow, or only counts. */}
        <span title={outlets?.join(", ")}>
          {describeOutlets(intl, person, outlets)}
        </span>
      </TableCell>
      <TableCell>
        <PinBadge profile={person} />
      </TableCell>
      <TableCell isMuted>
        <AccessBadge profile={person} invitations={invitations} />
      </TableCell>
      <TableActionCell>
        <RowMenu
          name={person.name}
          actions={[
            {
              id: "details",
              label: intl.formatMessage(messages.details),
              link: details,
            },
            ...profileActions(intl, person, names, session, onStart),
          ]}
        />
      </TableActionCell>
    </TableRow>
  );
}
