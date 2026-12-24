import { PlusIcon } from "@phosphor-icons/react";
import { useQuery } from "@tanstack/react-query";
import { useId, useState } from "react";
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
  Category,
  Session,
} from "../../lib/api/generated/model/index.valibot.ts";
import { hasFailed, isLoading, useRetry } from "../../lib/query-state.ts";
import emptyCategories from "./assets/empty-categories.svg";
import { ArchiveCategory } from "./archive-category.tsx";
import { partNames, useCatalogueAccess } from "./catalogue-access.ts";
import { CatalogueHeader } from "./catalogue-header.tsx";
import { CategoryDialog } from "./category-dialog.tsx";
import { categoriesFailedMessage } from "./category-names.ts";
import { useChangeCategory } from "./category-writes.ts";
import { categoriesQuery, productCountsQuery, type Status } from "./queries.ts";
import { StatusBadge, StatusSelect } from "./status.tsx";
import { useTurnOn } from "./use-turn-on.tsx";

const messages = defineMessages({
  documentTitle: {
    id: "products.categories.documentTitle",
    defaultMessage: "Kategori · Lumio",
  },
  category: {
    id: "products.categories.category",
    defaultMessage: "Kategori",
  },
  products: {
    id: "products.categories.products",
    defaultMessage: "Produk aktif",
  },
  status: { id: "products.categories.status", defaultMessage: "Status" },
  actions: { id: "products.categories.actions", defaultMessage: "Aksi" },
  add: { id: "products.categories.add", defaultMessage: "Tambah kategori" },
  rename: { id: "products.categories.rename", defaultMessage: "Ubah nama" },
  show: { id: "products.categories.show", defaultMessage: "Lihat produk" },
  archive: { id: "products.categories.archive", defaultMessage: "Arsipkan" },
  turnOn: { id: "products.categories.turnOn", defaultMessage: "Aktifkan lagi" },
  empty: {
    id: "products.categories.empty",
    defaultMessage: "Belum ada kategori",
  },
  emptyDescription: {
    id: "products.categories.emptyDescription",
    defaultMessage:
      "Kategori jadi tab di kasir, misalnya Kopi, Makanan, atau Minuman kemasan. Produk tanpa kategori tetap bisa dijual.",
  },
  notFound: {
    id: "products.categories.notFound",
    defaultMessage: "Kategori tidak ditemukan",
  },
  noneFiltered: {
    id: "products.categories.noneFiltered",
    defaultMessage: "Tidak ada kategori dengan filter ini.",
  },
});
const countMessage = defineMessage<{ count: number }>({
  id: "products.categories.count",
  defaultMessage: "{count, number} kategori",
});

const columns = 4;

type CategoriesPageProps = {
  session: Session;
  /** Of the address. Undefined for both. */
  status: Status | undefined;
  onStatusChange: (status: Status | undefined) => void;
};

export function CategoriesPage({
  session,
  status,
  onStatusChange,
}: CategoriesPageProps) {
  const intl = useIntl();
  const tableTitleId = useId();
  const { canManage, lacksOutlets } = useCatalogueAccess(session);
  const locked = readOnlyReason(intl, session);
  const list = useQuery(categoriesQuery);
  const counts = useQuery(productCountsQuery);
  const { titleRef, retry } = useRetry([list]);
  // Without a category the form is for a new one.
  const [form, setForm] = useState<{ category?: Category }>();
  const [archived, setArchived] = useState<Category>();
  const { turnOn, failureDialog } = useTurnOn({
    session,
    part: "categories",
    change: useChangeCategory(),
    returnFocusTo: titleRef,
    // The row then leaves this filter, and its menu goes with the focus.
    onDone: status === "archived" ? focusTitle : undefined,
  });

  const isEmpty = list.data?.length === 0;
  const categories = list.data?.filter(
    ({ isActive }) =>
      status === undefined || isActive === (status === "active"),
  );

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
        part="categories"
        lacksOutlets={lacksOutlets}
        actions={canManage && !isEmpty && addButton}
      />
      {hasFailed(list) ? (
        <LoadFailedPage
          title={intl.formatMessage(categoriesFailedMessage)}
          error={list.error}
          isRetrying={list.isFetching}
          onRetry={() => void retry()}
        />
      ) : (
        <>
          <PendingStatus isPending={!categories} />
          {!isEmpty && (
            <Toolbar
              end={
                categories &&
                intl.formatMessage(countMessage, { count: categories.length })
              }
            >
              <StatusSelect status={status} onChange={onStatusChange} />
            </Toolbar>
          )}
          {/* The title of the page is the one of all tabs. */}
          <VisuallyHidden elementType="h2" id={tableTitleId}>
            <FormattedMessage {...partNames.categories} />
          </VisuallyHidden>
          <Table
            aria-labelledby={tableTitleId}
            // Leaves 240 for the names.
            minWidth={622}
            isBusy={!categories}
          >
            <thead>
              <tr>
                <TableHeaderCell>
                  <FormattedMessage {...messages.category} />
                </TableHeaderCell>
                <TableHeaderCell align="right" width={160}>
                  <FormattedMessage {...messages.products} />
                </TableHeaderCell>
                <TableHeaderCell width={150}>
                  <FormattedMessage {...messages.status} />
                </TableHeaderCell>
                <TableHeaderCell width={72} isLabelHidden>
                  <FormattedMessage {...messages.actions} />
                </TableHeaderCell>
              </tr>
            </thead>
            <tbody>{renderRows()}</tbody>
          </Table>
        </>
      )}
      {form && (
        <CategoryDialog
          session={session}
          category={form.category}
          onClose={() => setForm(undefined)}
          returnFocusTo={titleRef}
        />
      )}
      {archived && (
        <ArchiveCategory
          session={session}
          category={archived}
          activeProducts={counts.data?.get(archived.id)}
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

  function renderRows() {
    if (!categories) return <TableSkeleton rows={6} columns={columns} />;
    if (categories.length > 0) return categories.map(renderRow);
    return (
      <TableMessage columns={columns}>
        {isEmpty ? (
          <EmptyState
            illustration={emptyCategories}
            title={intl.formatMessage(messages.empty)}
            description={<FormattedMessage {...messages.emptyDescription} />}
            action={canManage && addButton}
          />
        ) : (
          <NoResults
            title={intl.formatMessage(messages.notFound)}
            description={intl.formatMessage(messages.noneFiltered)}
            onClear={() => {
              onStatusChange(undefined);
              // The button goes away with the filter.
              focusTitle();
            }}
          />
        )}
      </TableMessage>
    );
  }

  function renderRow(category: Category) {
    const { id, name, isActive } = category;
    return (
      <TableRow key={id}>
        <TableCell isRowHeader>{name}</TableCell>
        <TableCell align="right">{renderCount(id)}</TableCell>
        <TableCell>
          <StatusBadge isActive={isActive} />
        </TableCell>
        <TableActionCell>
          <RowMenu name={name} actions={toActions(category)} />
        </TableActionCell>
      </TableRow>
    );
  }

  function renderCount(id: string) {
    if (isLoading(counts)) return <SkeletonBar width={32} />;
    return counts.data ? intl.formatNumber(counts.data.get(id) ?? 0) : "–";
  }

  function toActions(category: Category): MenuAction[] {
    const show: MenuAction = {
      id: "show",
      label: intl.formatMessage(messages.show),
      link: { to: "/products", search: { categoryId: category.id } },
    };
    if (!canManage) return [show];
    return [
      {
        id: "rename",
        label: intl.formatMessage(messages.rename),
        unavailableReason: locked,
        onAction: () => setForm({ category }),
      },
      show,
      category.isActive
        ? {
            id: "archive",
            label: intl.formatMessage(messages.archive),
            unavailableReason: locked,
            onAction: () => setArchived(category),
          }
        : {
            id: "turnOn",
            label: intl.formatMessage(messages.turnOn),
            unavailableReason: locked,
            onAction: () => turnOn(category),
          },
    ];
  }
}
