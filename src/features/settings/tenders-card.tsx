import { PlusIcon } from "@phosphor-icons/react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useId, useState } from "react";
import {
  defineMessage,
  defineMessages,
  FormattedMessage,
  useIntl,
} from "react-intl";
import { LoadFailed } from "../../components/layout/load-failed.tsx";
import { SaveFailed } from "../../components/save-failed.tsx";
import { Badge } from "../../components/ui/badge/badge.tsx";
import { Button } from "../../components/ui/button/button.tsx";
import { Card } from "../../components/ui/card/card.tsx";
import {
  type MenuAction,
  RowMenu,
} from "../../components/ui/menu/row-menu.tsx";
import { StatusBanner } from "../../components/ui/status-banner/status-banner.tsx";
import {
  Table,
  TableActionCell,
  TableCell,
  TableHeaderCell,
  TableSkeleton,
} from "../../components/ui/table/table.tsx";
import { readOnlyReason, useWorksInAllOutlets } from "../../lib/access.ts";
import { useUpdateTender } from "../../lib/api/generated/endpoints.ts";
import type {
  Session,
  Tender,
} from "../../lib/api/generated/model/index.valibot.ts";
import { hasFailed, useRetry } from "../../lib/query-state.ts";
import { AddTender } from "./add-tender.tsx";
import { EditTender } from "./edit-tender.tsx";
import { everyOutletMessage } from "./every-outlet-message.ts";
import styles from "./payments-page.module.css";
import { tenderKinds } from "./tender-kinds.ts";
import { readTendersAgain, tendersQuery } from "./tender-queries.ts";
import { TurnOffTender } from "./turn-off-tender.tsx";

const messages = defineMessages({
  title: { id: "settings.tenders.title", defaultMessage: "Metode bayar" },
  description: {
    id: "settings.tenders.description",
    defaultMessage:
      "Berlaku untuk semua outlet. Kasir mengonfirmasi pembayaran sendiri, tidak tersambung ke bank.",
  },
  loadFailed: {
    id: "settings.tenders.loadFailed",
    defaultMessage: "Metode bayar belum bisa dibuka",
  },
  name: { id: "settings.tenders.name", defaultMessage: "Nama" },
  status: { id: "settings.tenders.status", defaultMessage: "Status" },
  actions: { id: "settings.tenders.actions", defaultMessage: "Aksi" },
  active: { id: "settings.tenders.active", defaultMessage: "Aktif" },
  inactive: { id: "settings.tenders.inactive", defaultMessage: "Nonaktif" },
  rename: { id: "settings.tenders.rename", defaultMessage: "Ubah nama" },
  turnOff: { id: "settings.tenders.turnOff", defaultMessage: "Nonaktifkan" },
  turnOn: { id: "settings.tenders.turnOn", defaultMessage: "Aktifkan" },
  add: { id: "settings.tenders.add", defaultMessage: "Tambah metode bayar" },
});
const turnedOnMessage = defineMessage<{ name: string }>({
  id: "settings.tenders.turnedOn",
  defaultMessage:
    "{name} aktif lagi, tapi belum dipakai di outlet mana pun. Centang di tiap outlet yang menerimanya.",
});
const notTurnedOnMessage = defineMessage<{ name: string }>({
  id: "settings.tenders.notTurnedOn",
  defaultMessage: "{name} belum aktif lagi",
});

/** The dialog above the page. */
type Layer =
  | { kind: "add" }
  // The method stays as it was when the dialog opened, whatever the list reads.
  | { kind: "edit" | "turnOff"; tender: Tender };

/** The method that was turned on last, or could not be. */
export type TurnedOn = { name: string; error: Error | null };

type TendersCardProps = {
  session: Session;
  turnedOn: TurnedOn | undefined;
  onTurnedOn: (turnedOn: TurnedOn | undefined) => void;
};

/** The payment methods of the whole business. */
export function TendersCard({
  session,
  turnedOn,
  onTurnedOn,
}: TendersCardProps) {
  const intl = useIntl();
  const titleId = useId();
  const queryClient = useQueryClient();
  const tenderList = useQuery(tendersQuery);
  const tenders = tenderList.data;
  const { titleRef, retry } = useRetry([tenderList]);
  const [layer, setLayer] = useState<Layer>();
  const update = useUpdateTender({
    mutation: { onSettled: () => void readTendersAgain(queryClient) },
  });
  const hasRight = session.permissions.includes("tenders.manage");
  // While nobody can tell, the API decides.
  const worksInSome = useWorksInAllOutlets(session) === false;
  const canManage = hasRight && !worksInSome;
  const locked = readOnlyReason(intl, session);

  return (
    <>
      {turnedOn && (
        <div className={styles.banner}>
          {turnedOn.error ? (
            <SaveFailed
              error={turnedOn.error}
              session={session}
              title={intl.formatMessage(notTurnedOnMessage, turnedOn)}
              messages={{ "E-180002": intl.formatMessage(everyOutletMessage) }}
            />
          ) : (
            <StatusBanner
              tone="success"
              onClose={() => {
                onTurnedOn(undefined);
                titleRef.current?.focus({ preventScroll: true });
              }}
            >
              <FormattedMessage {...turnedOnMessage} values={turnedOn} />
            </StatusBanner>
          )}
        </div>
      )}
      <Card
        ref={titleRef}
        title={intl.formatMessage(messages.title)}
        titleId={titleId}
        description={
          <FormattedMessage
            {...(hasRight && worksInSome
              ? everyOutletMessage
              : messages.description)}
          />
        }
      >
        {hasFailed(tenderList) ? (
          <LoadFailed
            title={intl.formatMessage(messages.loadFailed)}
            isRetrying={tenderList.isFetching}
            onRetry={() => void retry()}
          />
        ) : (
          <>
            {renderTable()}
            {canManage && (
              <Button
                variant="secondary"
                icon={<PlusIcon />}
                unavailableReason={locked}
                onPress={() => openLayer({ kind: "add" })}
              >
                <FormattedMessage {...messages.add} />
              </Button>
            )}
          </>
        )}
      </Card>
      {renderLayer()}
    </>
  );

  // Not tied to the rights of now: a form that is open stays, with all that is
  // typed in it, when the person loses the right.
  function renderLayer() {
    if (!layer) return null;
    const layerProps = {
      session,
      onClose: () => setLayer(undefined),
      returnFocusTo: titleRef,
    };
    if (layer.kind === "add") {
      return <AddTender {...layerProps} tenders={tenders} />;
    }
    const { kind, tender } = layer;
    return kind === "edit" ? (
      <EditTender {...layerProps} tender={tender} tenders={tenders} />
    ) : (
      <TurnOffTender {...layerProps} tender={tender} />
    );
  }

  function openLayer(next: Layer) {
    // What it says can be wrong in a moment.
    onTurnedOn(undefined);
    setLayer(next);
  }

  function renderTable() {
    const columns = canManage ? 3 : 2;
    return (
      <Table aria-labelledby={titleId} minWidth={360} isBusy={!tenders}>
        <thead>
          <tr>
            <TableHeaderCell>
              <FormattedMessage {...messages.name} />
            </TableHeaderCell>
            <TableHeaderCell width={130}>
              <FormattedMessage {...messages.status} />
            </TableHeaderCell>
            {canManage && (
              <TableHeaderCell width={72} isLabelHidden>
                <FormattedMessage {...messages.actions} />
              </TableHeaderCell>
            )}
          </tr>
        </thead>
        <tbody>
          {tenders ? (
            tenders.map(renderRow)
          ) : (
            <TableSkeleton rows={6} columns={columns} />
          )}
        </tbody>
      </Table>
    );
  }

  function renderRow(tender: Tender) {
    const { id, kind, name, isActive } = tender;
    return (
      <tr key={id}>
        <TableCell
          isRowHeader
          icon={tenderKinds[kind].icon}
          secondary={intl.formatMessage(tenderKinds[kind].name)}
        >
          {name}
        </TableCell>
        <TableCell>
          <Badge tone={isActive ? "success" : "neutral"}>
            <FormattedMessage
              {...(isActive ? messages.active : messages.inactive)}
            />
          </Badge>
        </TableCell>
        {canManage && (
          <TableActionCell>
            <RowMenu name={name} actions={toActions(tender)} />
          </TableActionCell>
        )}
      </tr>
    );
  }

  function toActions(tender: Tender): MenuAction[] {
    const actions: MenuAction[] = [
      {
        id: "rename",
        label: intl.formatMessage(messages.rename),
        unavailableReason: locked,
        onAction: () => openLayer({ kind: "edit", tender }),
      },
    ];
    // Cash is always on.
    if (tender.kind === "cash") return actions;
    actions.push(
      tender.isActive
        ? {
            id: "turnOff",
            label: intl.formatMessage(messages.turnOff),
            unavailableReason: locked,
            onAction: () => openLayer({ kind: "turnOff", tender }),
          }
        : {
            id: "turnOn",
            label: intl.formatMessage(messages.turnOn),
            unavailableReason: locked,
            onAction: () => turnOn(tender),
          },
    );
    return actions;
  }

  function turnOn({ id, name }: Tender) {
    onTurnedOn(undefined);
    // Callbacks given to `mutate` would only run for the last of two calls.
    update.mutateAsync({ tenderId: id, data: { isActive: true } }).then(
      () => onTurnedOn({ name, error: null }),
      (error: Error) => onTurnedOn({ name, error }),
    );
  }
}
