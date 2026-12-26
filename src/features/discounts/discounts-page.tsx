import { PlusIcon } from "@phosphor-icons/react";
import { useQuery } from "@tanstack/react-query";
import { useId, useState } from "react";
import {
  defineMessage,
  defineMessages,
  FormattedMessage,
  useIntl,
} from "react-intl";
import { LoadFailedPage } from "../../components/layout/load-failed-page.tsx";
import { PageHeader } from "../../components/layout/page-header.tsx";
import { Page } from "../../components/layout/page.tsx";
import { Toolbar } from "../../components/layout/toolbar.tsx";
import { PendingStatus } from "../../components/pending-status.tsx";
import { SaveFailed } from "../../components/save-failed.tsx";
import { Button } from "../../components/ui/button/button.tsx";
import { EmptyState } from "../../components/ui/empty-state/empty-state.tsx";
import { NoResults } from "../../components/ui/empty-state/no-results.tsx";
import type { MenuAction } from "../../components/ui/menu/row-menu.tsx";
import { Select } from "../../components/ui/select/select.tsx";
import { useToast } from "../../components/ui/toast/toast.tsx";
import { readOnlyReason } from "../../lib/access.ts";
import type {
  Discount,
  Session,
} from "../../lib/api/generated/model/index.valibot.ts";
import { hasFailed, isLoading, useRetry } from "../../lib/query-state.ts";
import emptyDiscounts from "./assets/empty-discounts.svg";
import { CreateDiscount } from "./create-discount.tsx";
import { useOutletsToday } from "./discount-days.ts";
import styles from "./discounts-page.module.css";
import { discountsQuery } from "./discounts-query.ts";
import { DiscountsTable } from "./discounts-table.tsx";
import { EditDiscount } from "./edit-discount.tsx";
import { everyOutletMessage } from "./every-outlet-message.ts";
import { TurnOffDiscount } from "./turn-off-discount.tsx";
import { useChangeDiscount } from "./use-change-discount.ts";

const messages = defineMessages({
  documentTitle: {
    id: "discounts.page.documentTitle",
    defaultMessage: "Diskon · Lumio",
  },
  title: { id: "discounts.page.title", defaultMessage: "Diskon" },
  subtitle: {
    id: "discounts.page.subtitle",
    defaultMessage:
      "Diskon yang bisa dipilih kasir saat jualan. Berlaku di semua outlet.",
  },
  kind: { id: "discounts.page.kind", defaultMessage: "Jenis" },
  allKinds: { id: "discounts.page.allKinds", defaultMessage: "Semua jenis" },
  percent: { id: "discounts.page.percent", defaultMessage: "Persen" },
  amount: { id: "discounts.page.amount", defaultMessage: "Potongan harga" },
  status: { id: "discounts.page.status", defaultMessage: "Status" },
  allStatuses: {
    id: "discounts.page.allStatuses",
    defaultMessage: "Semua status",
  },
  active: { id: "discounts.page.active", defaultMessage: "Aktif" },
  inactive: { id: "discounts.page.inactive", defaultMessage: "Nonaktif" },
  failed: {
    id: "discounts.page.failed",
    defaultMessage: "Daftar diskon belum bisa dibuka",
  },
  notFoundTitle: {
    id: "discounts.page.notFoundTitle",
    defaultMessage: "Diskon tidak ditemukan",
  },
  notFound: {
    id: "discounts.page.notFound",
    defaultMessage: "Tidak ada diskon dengan filter ini.",
  },
  noneTitle: {
    id: "discounts.page.noneTitle",
    defaultMessage: "Belum ada diskon",
  },
  createFirst: {
    id: "discounts.page.createFirst",
    defaultMessage:
      "Buat diskon yang sering dipakai, seperti diskon karyawan atau member, supaya kasir tinggal memilih.",
  },
  noneYet: {
    id: "discounts.page.noneYet",
    defaultMessage: "Diskon yang bisa dipilih kasir tampil di sini.",
  },
  create: { id: "discounts.page.create", defaultMessage: "Buat diskon" },
  edit: { id: "discounts.page.edit", defaultMessage: "Ubah diskon" },
  notEditable: {
    id: "discounts.page.notEditable",
    defaultMessage: "Diskon jenis ini belum bisa diubah.",
  },
  turnOff: { id: "discounts.page.turnOff", defaultMessage: "Nonaktifkan" },
  turnOn: { id: "discounts.page.turnOn", defaultMessage: "Aktifkan lagi" },
});
const turnOnMessages = defineMessages<{
  done: { name: string };
  failed: { name: string };
}>({
  done: {
    id: "discounts.page.turnedOn",
    defaultMessage: "{name} aktif lagi",
  },
  failed: {
    id: "discounts.page.notTurnedOn",
    defaultMessage: "{name} belum aktif lagi",
  },
});
const countMessage = defineMessage<{ count: number }>({
  id: "discounts.page.count",
  defaultMessage: "{count, number} diskon",
});

type Filters = {
  kind?: "percent" | "amount";
  status?: "active" | "inactive";
};

type DiscountsPageProps = {
  session: Session;
  /** Of the address. */
  filters: Filters;
  onFilterChange: (changes: Filters) => void;
};

/** The form or question above the list. */
type Layer =
  | { kind: "create" }
  // The discount stays as it was when the form opened, whatever the list reads.
  | { kind: "edit" | "turnOff"; discount: Discount };

const all = "all";

export function DiscountsPage({
  session,
  filters,
  onFilterChange,
}: DiscountsPageProps) {
  const intl = useIntl();
  const titleId = useId();
  const discountList = useQuery(discountsQuery);
  const { titleRef, retry } = useRetry([discountList]);
  const focusTitle = () => titleRef.current?.focus({ preventScroll: true });
  const [layer, setLayer] = useState<Layer>();
  const closeLayer = () => setLayer(undefined);
  const [turnOnFailure, setTurnOnFailure] = useState<{
    id: string;
    name: string;
    error: Error;
  }>();
  const hasRight = session.permissions.includes("discounts.manage");
  const worksInSome = !session.hasAllOutlets;
  const canManage = hasRight && !worksInSome;
  const locked = readOnlyReason(intl, session);
  const showToast = useToast();
  const update = useChangeDiscount();
  const discounts = discountList.data;
  const today = useOutletsToday(session, discounts);
  const isOnAfterAll = discounts?.some(
    ({ id, isActive }) => isActive && id === turnOnFailure?.id,
  );
  // The change can be stored although no answer came, and the list knows.
  if (isOnAfterAll) setTurnOnFailure(undefined);
  const rows = discounts?.filter(
    ({ kind, isActive }) =>
      (!filters.kind || kind === filters.kind) &&
      (!filters.status || isActive === (filters.status === "active")),
  );

  return (
    <Page documentTitle={intl.formatMessage(messages.documentTitle)}>
      <PageHeader
        ref={titleRef}
        title={intl.formatMessage(messages.title)}
        titleId={titleId}
        subtitle={intl.formatMessage(
          hasRight && worksInSome ? everyOutletMessage : messages.subtitle,
        )}
        actions={canManage && renderCreateButton("primary")}
      />
      <PendingStatus isPending={isLoading(discountList)} />
      {renderContent()}
      {renderLayer()}
    </Page>
  );

  // Not tied to the rights of now: a form that is open stays, with all that is
  // typed in it, when the person loses the right.
  function renderLayer() {
    if (!layer) return null;
    if (layer.kind === "create") {
      return (
        <CreateDiscount
          session={session}
          discounts={discounts}
          onCreated={() => {
            closeLayer();
            // They could hide the new discount.
            if (filters.kind || filters.status) clearFilters();
          }}
          onClose={closeLayer}
          returnFocusTo={titleRef}
        />
      );
    }
    const { discount } = layer;
    if (layer.kind === "turnOff") {
      return (
        <TurnOffDiscount
          session={session}
          discount={discount}
          onTurnedOff={closeLayer}
          onClose={closeLayer}
          returnFocusTo={titleRef}
        />
      );
    }
    return (
      <EditDiscount
        session={session}
        discount={discount}
        discounts={discounts}
        onTurnOn={() => {
          closeLayer();
          void turnOn(discount);
        }}
        onClose={closeLayer}
        returnFocusTo={titleRef}
      />
    );
  }

  /** Asks nothing first, and says above the list why it failed. */
  async function turnOn({ id, name }: Discount) {
    setTurnOnFailure(undefined);
    try {
      await update.mutateAsync({ discountId: id, data: { isActive: true } });
    } catch (error) {
      setTurnOnFailure({ id, name, error: error as Error });
      return;
    }
    showToast(intl.formatMessage(turnOnMessages.done, { name }));
    // The filter hides the row now, and the focus would go with it.
    if (
      filters.status === "inactive" &&
      document.activeElement?.closest("table")
    ) {
      focusTitle();
    }
  }

  function toActions(discount: Discount): MenuAction[] {
    const hasForm = discount.kind === "percent" || discount.kind === "amount";
    return [
      {
        id: "edit",
        label: intl.formatMessage(messages.edit),
        unavailableReason: hasForm
          ? locked
          : intl.formatMessage(messages.notEditable),
        onAction: () => setLayer({ kind: "edit", discount }),
      },
      discount.isActive
        ? {
            id: "turnOff",
            label: intl.formatMessage(messages.turnOff),
            unavailableReason: locked,
            onAction: () => setLayer({ kind: "turnOff", discount }),
          }
        : {
            id: "turnOn",
            label: intl.formatMessage(messages.turnOn),
            unavailableReason: locked,
            onAction: () => void turnOn(discount),
          },
    ];
  }

  function clearFilters() {
    onFilterChange({ kind: undefined, status: undefined });
  }

  function renderCreateButton(variant: "primary" | "secondary") {
    return (
      <Button
        variant={variant}
        icon={<PlusIcon />}
        unavailableReason={locked}
        onPress={() => setLayer({ kind: "create" })}
      >
        <FormattedMessage {...messages.create} />
      </Button>
    );
  }

  function renderContent() {
    if (hasFailed(discountList)) {
      return (
        <LoadFailedPage
          title={intl.formatMessage(messages.failed)}
          error={discountList.error}
          isRetrying={discountList.isFetching}
          onRetry={() => void retry()}
        />
      );
    }
    return (
      <>
        {renderToolbar()}
        {turnOnFailure && (
          <SaveFailed
            error={turnOnFailure.error}
            session={session}
            title={intl.formatMessage(turnOnMessages.failed, turnOnFailure)}
            messages={{ "E-180002": intl.formatMessage(everyOutletMessage) }}
          />
        )}
        <DiscountsTable
          aria-labelledby={titleId}
          discounts={rows}
          today={today}
          toActions={canManage ? toActions : undefined}
        >
          {discounts?.length === 0 ? (
            <EmptyState
              illustration={emptyDiscounts}
              title={intl.formatMessage(messages.noneTitle)}
              headingLevel={2}
              description={intl.formatMessage(
                canManage ? messages.createFirst : messages.noneYet,
              )}
              action={canManage && renderCreateButton("secondary")}
            />
          ) : (
            <NoResults
              title={intl.formatMessage(messages.notFoundTitle)}
              description={intl.formatMessage(messages.notFound)}
              onClear={() => {
                clearFilters();
                // The button that was pressed goes away.
                focusTitle();
              }}
            />
          )}
        </DiscountsTable>
      </>
    );
  }

  function renderToolbar() {
    return (
      <Toolbar
        end={rows && intl.formatMessage(countMessage, { count: rows.length })}
      >
        <div className={styles.kind}>
          <Select
            label={intl.formatMessage(messages.kind)}
            value={filters.kind ?? all}
            onChange={(id) =>
              onFilterChange({
                kind: id === "percent" || id === "amount" ? id : undefined,
              })
            }
            isDisabled={!discounts}
            options={[
              { id: all, name: intl.formatMessage(messages.allKinds) },
              { id: "percent", name: intl.formatMessage(messages.percent) },
              { id: "amount", name: intl.formatMessage(messages.amount) },
            ]}
          />
        </div>
        <div className={styles.status}>
          <Select
            label={intl.formatMessage(messages.status)}
            value={filters.status ?? all}
            onChange={(id) =>
              onFilterChange({
                status: id === "active" || id === "inactive" ? id : undefined,
              })
            }
            isDisabled={!discounts}
            options={[
              { id: all, name: intl.formatMessage(messages.allStatuses) },
              { id: "active", name: intl.formatMessage(messages.active) },
              { id: "inactive", name: intl.formatMessage(messages.inactive) },
            ]}
          />
        </div>
      </Toolbar>
    );
  }
}
