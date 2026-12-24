import { PlusIcon } from "@phosphor-icons/react";
import { useQuery } from "@tanstack/react-query";
import { type ComponentProps, useId, useState } from "react";
import { VisuallyHidden } from "react-aria-components";
import {
  defineMessage,
  defineMessages,
  FormattedMessage,
  useIntl,
} from "react-intl";
import { LoadFailedPage } from "../../components/layout/load-failed-page.tsx";
import { Page } from "../../components/layout/page.tsx";
import { Toolbar } from "../../components/layout/toolbar.tsx";
import { PendingStatus } from "../../components/pending-status.tsx";
import { Button } from "../../components/ui/button/button.tsx";
import { EmptyState } from "../../components/ui/empty-state/empty-state.tsx";
import { NoResults } from "../../components/ui/empty-state/no-results.tsx";
import {
  type MenuAction,
  RowMenu,
} from "../../components/ui/menu/row-menu.tsx";
import { Pagination } from "../../components/ui/pagination/pagination.tsx";
import { SkeletonBar } from "../../components/ui/skeleton-bar/skeleton-bar.tsx";
import {
  Table,
  TableActionCell,
  TableCell,
  TableHeaderCell,
  TableMessage,
  TableRow,
  TableSkeleton,
} from "../../components/ui/table/table.tsx";
import { readOnlyReason } from "../../lib/access.ts";
import type {
  ModifierGroup,
  Session,
} from "../../lib/api/generated/model/index.valibot.ts";
import { hasFailed, isLoading, useRetry } from "../../lib/query-state.ts";
import { ArchiveDialog } from "./archive-dialog.tsx";
import emptyOptionGroups from "./assets/empty-option-groups.svg";
import { partNames, useCatalogueAccess } from "./catalogue-access.ts";
import { CatalogueHeader } from "./catalogue-header.tsx";
import { OptionGroupDrawer } from "./option-group-drawer.tsx";
import { useChangeOptionGroup } from "./option-group-writes.ts";
import {
  describeOptions,
  describeRule,
  optionGroupsFailedMessage,
} from "./option-groups.ts";
import {
  ingredientsQuery,
  type OptionGroupFilters,
  optionGroupCountsQuery,
  optionGroupsPageQuery,
} from "./queries.ts";
import { StatusBadge, StatusSelect } from "./status.tsx";
import styles from "./toolbar-hint.module.css";
import { useTurnOn } from "./use-turn-on.tsx";

const messages = defineMessages({
  documentTitle: {
    id: "products.optionGroups.documentTitle",
    defaultMessage: "Grup pilihan · Lumio",
  },
  add: {
    id: "products.optionGroups.add",
    defaultMessage: "Buat grup pilihan",
  },
  hint: {
    id: "products.optionGroups.hint",
    defaultMessage: "Pasang grup ke produk dari halaman produknya.",
  },
  noun: { id: "products.optionGroups.noun", defaultMessage: "grup pilihan" },
  group: { id: "products.optionGroups.group", defaultMessage: "Grup" },
  rule: { id: "products.optionGroups.rule", defaultMessage: "Aturan" },
  usedIn: { id: "products.optionGroups.usedIn", defaultMessage: "Dipakai di" },
  unused: {
    id: "products.optionGroups.unused",
    defaultMessage: "Belum dipakai",
  },
  status: { id: "products.optionGroups.status", defaultMessage: "Status" },
  actions: { id: "products.optionGroups.actions", defaultMessage: "Aksi" },
  edit: {
    id: "products.optionGroups.edit",
    defaultMessage: "Ubah grup pilihan",
  },
  archive: { id: "products.optionGroups.archive", defaultMessage: "Arsipkan" },
  turnOn: {
    id: "products.optionGroups.turnOn",
    defaultMessage: "Aktifkan lagi",
  },
  empty: {
    id: "products.optionGroups.empty",
    defaultMessage: "Belum ada grup pilihan",
  },
  emptyDescription: {
    id: "products.optionGroups.emptyDescription",
    defaultMessage:
      "Buat grup seperti Ukuran, Suhu, atau Level gula, lalu pasang ke produk. Kasir memilihnya setiap kali produk dijual.",
  },
  notFound: {
    id: "products.optionGroups.notFound",
    defaultMessage: "Grup pilihan tidak ditemukan",
  },
  noneFiltered: {
    id: "products.optionGroups.noneFiltered",
    defaultMessage: "Tidak ada grup pilihan dengan filter ini.",
  },
});
const countMessage = defineMessage<{ count: number }>({
  id: "products.optionGroups.count",
  defaultMessage: "{count, number} grup pilihan",
});
const productsMessage = defineMessage<{ count: number }>({
  id: "products.optionGroups.products",
  defaultMessage: "{count, number} produk",
});

type OptionGroupsPageProps = {
  session: Session;
  filters: OptionGroupFilters;
  /** Takes only what changes. Without a page the list starts at its first. */
  onFilterChange: (changes: OptionGroupFilters) => void;
};

export function OptionGroupsPage({
  session,
  filters: { status, page = 1 },
  onFilterChange,
}: OptionGroupsPageProps) {
  const intl = useIntl();
  const tableTitleId = useId();
  const { canManage, lacksOutlets } = useCatalogueAccess(session);
  const locked = readOnlyReason(intl, session);
  const list = useQuery(optionGroupsPageQuery({ status, page }));
  const counts = useQuery(optionGroupCountsQuery);
  // For the drawer, whose options grow a row when they have come.
  useQuery({ ...ingredientsQuery, enabled: canManage });
  const { titleRef, retry } = useRetry([list]);
  // Without a group the form is for a new one.
  const [form, setForm] = useState<{ group?: ModifierGroup }>();
  const [archived, setArchived] = useState<ModifierGroup>();
  const { turnOn, failureDialog } = useTurnOn({
    session,
    part: "optionGroups",
    change: useChangeOptionGroup(),
    returnFocusTo: titleRef,
    // The row then leaves this filter, and its menu goes with the focus.
    onDone: status === "archived" ? focusTitle : undefined,
  });

  const rows = list.data?.result;
  const total = list.data?.meta.total ?? 0;
  // No rows can also be the answer to the filter of before, or a page after the
  // last one, which the pager leaves by itself.
  const isOutdated = list.isPlaceholderData || total > 0;
  const groups = rows?.length === 0 && isOutdated ? undefined : rows;
  const isEmpty = groups?.length === 0 && status === undefined;
  const columns = canManage ? 5 : 4;

  const addButton = (
    <Button
      icon={<PlusIcon />}
      unavailableReason={locked}
      onPress={() => setForm({})}
    >
      <FormattedMessage {...messages.add} />
    </Button>
  );

  return (
    <Page documentTitle={intl.formatMessage(messages.documentTitle)}>
      <CatalogueHeader
        ref={titleRef}
        part="optionGroups"
        lacksOutlets={lacksOutlets}
        actions={canManage && !isEmpty && addButton}
      />
      {hasFailed(list) ? (
        <LoadFailedPage
          title={intl.formatMessage(optionGroupsFailedMessage)}
          error={list.error}
          isRetrying={list.isFetching}
          onRetry={() => void retry()}
        />
      ) : (
        renderList()
      )}
      {form && (
        <OptionGroupDrawer
          session={session}
          group={form.group}
          onAdded={() => {
            // It could hide the new group.
            if (status) onFilterChange({ status: undefined });
          }}
          onClose={() => setForm(undefined)}
          returnFocusTo={titleRef}
        />
      )}
      {archived && (
        <ArchiveOptionGroup
          session={session}
          record={archived}
          onClose={() => setArchived(undefined)}
          returnFocusTo={titleRef}
        />
      )}
      {failureDialog}
    </Page>
  );

  function focusTitle() {
    titleRef.current?.focus({ preventScroll: true });
  }

  function renderList() {
    return (
      <>
        <PendingStatus isPending={!groups} />
        {!isEmpty && (
          <Toolbar
            end={groups && intl.formatMessage(countMessage, { count: total })}
          >
            <StatusSelect
              status={status}
              onChange={(next) => onFilterChange({ status: next })}
            />
            {canManage && (
              <p className={`lumio-text-body-m ${styles.hint}`}>
                <FormattedMessage {...messages.hint} />
              </p>
            )}
          </Toolbar>
        )}
        {/* The title of the page is the one of all tabs. */}
        <VisuallyHidden elementType="h2" id={tableTitleId}>
          <FormattedMessage {...partNames.optionGroups} />
        </VisuallyHidden>
        <Table
          aria-labelledby={tableTitleId}
          // Leaves 240 for the names.
          minWidth={canManage ? 822 : 750}
          isBusy={!groups || list.isPlaceholderData}
        >
          <thead>
            <tr>
              <TableHeaderCell>
                <FormattedMessage {...messages.group} />
              </TableHeaderCell>
              <TableHeaderCell width={200}>
                <FormattedMessage {...messages.rule} />
              </TableHeaderCell>
              <TableHeaderCell align="right" width={160}>
                <FormattedMessage {...messages.usedIn} />
              </TableHeaderCell>
              <TableHeaderCell width={150}>
                <FormattedMessage {...messages.status} />
              </TableHeaderCell>
              {canManage && (
                <TableHeaderCell width={72} isLabelHidden>
                  <FormattedMessage {...messages.actions} />
                </TableHeaderCell>
              )}
            </tr>
          </thead>
          <tbody>{renderRows()}</tbody>
        </Table>
        {/* Without a total every page but the first would be past the end. */}
        {list.data && (
          <Pagination
            page={page}
            total={total}
            noun={intl.formatMessage(messages.noun)}
            onChange={(next) => onFilterChange({ page: next })}
          />
        )}
      </>
    );
  }

  function renderRows() {
    if (!groups) return <TableSkeleton rows={6} columns={columns} />;
    if (groups.length > 0) return groups.map(renderRow);
    return (
      <TableMessage columns={columns}>
        {isEmpty ? (
          <EmptyState
            illustration={emptyOptionGroups}
            title={intl.formatMessage(messages.empty)}
            description={
              // It says what to do.
              canManage && <FormattedMessage {...messages.emptyDescription} />
            }
            action={canManage && addButton}
          />
        ) : (
          <NoResults
            title={intl.formatMessage(messages.notFound)}
            description={intl.formatMessage(messages.noneFiltered)}
            onClear={() => {
              onFilterChange({ status: undefined });
              // The button goes away with the filter.
              focusTitle();
            }}
          />
        )}
      </TableMessage>
    );
  }

  function renderRow(group: ModifierGroup) {
    const { id, name, isActive } = group;
    return (
      <TableRow key={id}>
        <TableCell isRowHeader secondary={describeOptions(intl, group)}>
          {name}
        </TableCell>
        <TableCell>{describeRule(intl, group)}</TableCell>
        <TableCell align="right">{renderCount(id)}</TableCell>
        <TableCell>
          <StatusBadge isActive={isActive} />
        </TableCell>
        {canManage && (
          <TableActionCell>
            <RowMenu name={name} actions={toActions(group)} />
          </TableActionCell>
        )}
      </TableRow>
    );
  }

  function renderCount(id: string) {
    if (isLoading(counts)) return <SkeletonBar width={64} />;
    if (!counts.data) return "–";
    const count = counts.data.get(id);
    return count === undefined
      ? intl.formatMessage(messages.unused)
      : intl.formatMessage(productsMessage, { count });
  }

  function toActions(group: ModifierGroup): MenuAction[] {
    return [
      {
        id: "edit",
        label: intl.formatMessage(messages.edit),
        unavailableReason: locked,
        onAction: () => setForm({ group }),
      },
      group.isActive
        ? {
            id: "archive",
            label: intl.formatMessage(messages.archive),
            unavailableReason: locked,
            onAction: () => setArchived(group),
          }
        : {
            id: "turnOn",
            label: intl.formatMessage(messages.turnOn),
            unavailableReason: locked,
            onAction: () => turnOn(group),
          },
    ];
  }
}

function ArchiveOptionGroup(
  props: Omit<ComponentProps<typeof ArchiveDialog>, "part" | "change">,
) {
  // Here and not on the page, or the error of one would show at the next.
  const change = useChangeOptionGroup();
  return <ArchiveDialog {...props} part="optionGroups" change={change} />;
}
