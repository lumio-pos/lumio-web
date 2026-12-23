import type { ReactNode } from "react";
import { defineMessages, FormattedMessage, useIntl } from "react-intl";
import { Avatar } from "../../components/ui/avatar/avatar.tsx";
import {
  Table,
  TableCell,
  TableHeaderCell,
  TableLinkCell,
  TableMessage,
  TableRow,
  TableSkeleton,
} from "../../components/ui/table/table.tsx";
import type {
  Session,
  Staff,
} from "../../lib/api/generated/model/index.valibot.ts";
import { opensRecord } from "../../lib/record-in-address.ts";
import { AccessBadge, PinBadge } from "./staff-badges.tsx";
import { describeOutlets, outletNames, roleName } from "./staff-names.ts";
import type { StaffNames } from "./staff-queries.ts";

const messages = defineMessages({
  name: { id: "staff.table.name", defaultMessage: "Nama" },
  role: { id: "staff.table.role", defaultMessage: "Peran" },
  outlets: { id: "staff.table.outlets", defaultMessage: "Outlet" },
  pin: { id: "staff.table.pin", defaultMessage: "PIN" },
  access: { id: "staff.table.access", defaultMessage: "Back office" },
  you: { id: "staff.table.you", defaultMessage: "Kamu" },
});

const columns = 5;

type StaffTableProps = {
  /** The id of the heading that names the table. */
  "aria-labelledby": string;
  /** Undefined while the rows are still to come. */
  people: Staff[] | undefined;
  /** Other rows are on their way. */
  isBusy: boolean;
  names: StaffNames;
  session: Session;
  /** What to say when there is no row. */
  children: ReactNode;
};

export function StaffTable({
  "aria-labelledby": labelledBy,
  people,
  isBusy,
  names,
  session,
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
        </tr>
      </thead>
      <tbody>
        {people ? (
          people.map((person) => (
            <PersonRow
              key={person.id}
              person={person}
              names={names}
              session={session}
            />
          ))
        ) : (
          <TableSkeleton rows={6} columns={columns} />
        )}
        {people?.length === 0 && (
          <TableMessage columns={columns}>{children}</TableMessage>
        )}
      </tbody>
    </Table>
  );
}

type PersonRowProps = {
  person: Staff;
  names: StaffNames;
  session: Session;
};

function PersonRow({ person, names, session }: PersonRowProps) {
  const intl = useIntl();
  const outlets = outletNames(intl, person, names.outlets);
  return (
    <TableRow>
      <TableLinkCell
        to="/staff"
        search={(last) => ({ ...last, staffId: person.id })}
        {...opensRecord}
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
      <TableCell isMuted={!person.hasBackOfficeAccess}>
        {person.hasBackOfficeAccess ? <AccessBadge profile={person} /> : "—"}
      </TableCell>
    </TableRow>
  );
}
