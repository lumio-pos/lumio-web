import { PlusIcon, StackIcon } from "@phosphor-icons/react";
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
  Item,
  Session,
} from "../../lib/api/generated/model/index.valibot.ts";
import { hasFailed, useRetry } from "../../lib/query-state.ts";
import { ArchiveDialog } from "./archive-dialog.tsx";
import { partNames, useCatalogueAccess } from "./catalogue-access.ts";
import { CatalogueHeader } from "./catalogue-header.tsx";
import { IngredientDialog } from "./ingredient-dialog.tsx";
import styles from "./ingredients-page.module.css";
import { useChangeProduct } from "./product-writes.ts";
import { type IngredientFilters, ingredientPageQuery } from "./queries.ts";
import { StatusBadge, StatusSelect } from "./status.tsx";
import { useTurnOn } from "./use-turn-on.tsx";

const messages = defineMessages({
  documentTitle: {
    id: "products.ingredients.documentTitle",
    defaultMessage: "Bahan baku · Lumio",
  },
  hint: {
    id: "products.ingredients.hint",
    defaultMessage:
      "Bahan baku tidak tampil di kasir. Stoknya berkurang lewat resep.",
  },
  noun: { id: "products.ingredients.noun", defaultMessage: "bahan baku" },
  unit: { id: "products.ingredients.unit", defaultMessage: "Satuan" },
  isStocked: {
    id: "products.ingredients.isStocked",
    defaultMessage: "Stok dilacak",
  },
  yes: { id: "products.ingredients.yes", defaultMessage: "Ya" },
  no: { id: "products.ingredients.no", defaultMessage: "Tidak" },
  status: { id: "products.ingredients.status", defaultMessage: "Status" },
  actions: { id: "products.ingredients.actions", defaultMessage: "Aksi" },
  add: { id: "products.ingredients.add", defaultMessage: "Tambah bahan baku" },
  edit: { id: "products.ingredients.edit", defaultMessage: "Ubah bahan baku" },
  archive: { id: "products.ingredients.archive", defaultMessage: "Arsipkan" },
  turnOn: {
    id: "products.ingredients.turnOn",
    defaultMessage: "Aktifkan lagi",
  },
  failed: {
    id: "products.ingredients.failed",
    defaultMessage: "Daftar bahan baku belum bisa dibuka",
  },
  empty: {
    id: "products.ingredients.empty",
    defaultMessage: "Belum ada bahan baku",
  },
  emptyDescription: {
    id: "products.ingredients.emptyDescription",
    defaultMessage:
      "Tambahkan bahan seperti biji kopi atau susu, lalu pakai di resep produk.",
  },
  notFound: {
    id: "products.ingredients.notFound",
    defaultMessage: "Bahan baku tidak ditemukan",
  },
  noneFiltered: {
    id: "products.ingredients.noneFiltered",
    defaultMessage: "Tidak ada bahan baku dengan filter ini.",
  },
});
const countMessage = defineMessage<{ count: number }>({
  id: "products.ingredients.count",
  defaultMessage: "{count, number} bahan baku",
});

type IngredientsPageProps = {
  session: Session;
  filters: IngredientFilters;
  /** Takes only what changes. Without a page the list starts at its first. */
  onFilterChange: (changes: IngredientFilters) => void;
};

export function IngredientsPage({
  session,
  filters,
  onFilterChange,
}: IngredientsPageProps) {
  const intl = useIntl();
  const tableTitleId = useId();
  const { canManage, lacksOutlets } = useCatalogueAccess(session);
  const locked = readOnlyReason(intl, session);
  const list = useQuery(ingredientPageQuery(filters));
  const { titleRef, retry } = useRetry([list]);
  const focusTitle = () => titleRef.current?.focus({ preventScroll: true });
  // Without an ingredient the form is for a new one.
  const [form, setForm] = useState<{ ingredient?: Item }>();
  const [archived, setArchived] = useState<Item>();
  const { turnOn, failureDialog } = useTurnOn({
    session,
    part: "ingredients",
    change: useChangeProduct(),
    returnFocusTo: titleRef,
    // The row then leaves this filter, and its menu goes with the focus.
    onDone: filters.status === "archived" ? focusTitle : undefined,
  });

  const { status, page = 1 } = filters;
  const rows = list.data?.result;
  const total = list.data?.meta.total ?? 0;
  // No rows can also be the answer to the filter of before, or a page after the
  // last one, which the pager leaves by itself.
  const isOutdated = list.isPlaceholderData || total > 0;
  const ingredients = rows?.length === 0 && isOutdated ? undefined : rows;
  const isEmpty = ingredients?.length === 0 && status === undefined;
  const columns = canManage ? 5 : 4;

  const addButton = canManage && (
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
        part="ingredients"
        lacksOutlets={lacksOutlets}
        actions={!isEmpty && addButton}
      />
      {renderContent()}
      {form && (
        <IngredientDialog
          session={session}
          ingredient={form.ingredient}
          onAdded={() => {
            // It could hide the new ingredient.
            if (status) onFilterChange({ status: undefined });
          }}
          onClose={() => setForm(undefined)}
          returnFocusTo={titleRef}
        />
      )}
      {archived && (
        <ArchiveIngredient
          session={session}
          record={archived}
          onClose={() => setArchived(undefined)}
          returnFocusTo={titleRef}
        />
      )}
      {failureDialog}
    </Page>
  );

  function renderContent() {
    if (hasFailed(list)) {
      return (
        <LoadFailedPage
          title={intl.formatMessage(messages.failed)}
          error={list.error}
          isRetrying={list.isFetching}
          onRetry={() => void retry()}
        />
      );
    }
    return (
      <>
        <PendingStatus isPending={!ingredients} />
        {!isEmpty && (
          <Toolbar
            end={
              ingredients && intl.formatMessage(countMessage, { count: total })
            }
          >
            <StatusSelect
              status={status}
              onChange={(next) => onFilterChange({ status: next })}
            />
            <p className={`lumio-text-body-m ${styles.hint}`}>
              <FormattedMessage {...messages.hint} />
            </p>
          </Toolbar>
        )}
        {/* The title of the page is the one of all tabs. */}
        <VisuallyHidden elementType="h2" id={tableTitleId}>
          <FormattedMessage {...partNames.ingredients} />
        </VisuallyHidden>
        <Table
          aria-labelledby={tableTitleId}
          // Leaves 216 for the names, so that a tablet shows all columns.
          minWidth={canManage ? 718 : 646}
          isBusy={!ingredients || list.isPlaceholderData}
        >
          <thead>
            <tr>
              <TableHeaderCell>
                <FormattedMessage {...partNames.ingredients} />
              </TableHeaderCell>
              <TableHeaderCell width={130}>
                <FormattedMessage {...messages.unit} />
              </TableHeaderCell>
              <TableHeaderCell width={150}>
                <FormattedMessage {...messages.isStocked} />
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
    if (!ingredients) return <TableSkeleton rows={6} columns={columns} />;
    if (ingredients.length > 0) return ingredients.map(renderRow);
    return (
      <TableMessage columns={columns}>
        {isEmpty ? (
          <EmptyState
            icon={StackIcon}
            title={intl.formatMessage(messages.empty)}
            description={<FormattedMessage {...messages.emptyDescription} />}
            action={addButton}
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

  function renderRow(ingredient: Item) {
    const { id, name, unit, isStocked, isActive } = ingredient;
    return (
      <TableRow key={id}>
        <TableCell isRowHeader icon={StackIcon}>
          {name}
        </TableCell>
        <TableCell>{unit}</TableCell>
        <TableCell>
          <FormattedMessage {...(isStocked ? messages.yes : messages.no)} />
        </TableCell>
        <TableCell>
          <StatusBadge isActive={isActive} />
        </TableCell>
        {canManage && (
          <TableActionCell>
            <RowMenu name={name} actions={toActions(ingredient)} />
          </TableActionCell>
        )}
      </TableRow>
    );
  }

  function toActions(ingredient: Item): MenuAction[] {
    return [
      {
        id: "edit",
        label: intl.formatMessage(messages.edit),
        unavailableReason: locked,
        onAction: () => setForm({ ingredient }),
      },
      ingredient.isActive
        ? {
            id: "archive",
            label: intl.formatMessage(messages.archive),
            unavailableReason: locked,
            onAction: () => setArchived(ingredient),
          }
        : {
            id: "turnOn",
            label: intl.formatMessage(messages.turnOn),
            unavailableReason: locked,
            onAction: () => turnOn(ingredient),
          },
    ];
  }
}

type ArchiveIngredientProps = Omit<
  ComponentProps<typeof ArchiveDialog>,
  "part" | "change"
>;

/** Has a write of its own, so that no question opens with an old failure. */
function ArchiveIngredient(props: ArchiveIngredientProps) {
  return (
    <ArchiveDialog {...props} part="ingredients" change={useChangeProduct()} />
  );
}
