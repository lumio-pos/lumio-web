import { useQuery } from "@tanstack/react-query";
import { useId } from "react";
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
import { EmptyState } from "../../components/ui/empty-state/empty-state.tsx";
import { NoResults } from "../../components/ui/empty-state/no-results.tsx";
import { SkeletonBar } from "../../components/ui/skeleton-bar/skeleton-bar.tsx";
import {
  Table,
  TableCell,
  TableHeaderCell,
  TableMessage,
  TableRow,
  TableSkeleton,
} from "../../components/ui/table/table.tsx";
import type {
  Category,
  Session,
} from "../../lib/api/generated/model/index.valibot.ts";
import { hasFailed, isLoading, useRetry } from "../../lib/query-state.ts";
import emptyCategories from "./assets/empty-categories.svg";
import { partNames, useCatalogueAccess } from "./catalogue-access.ts";
import { CatalogueHeader } from "./catalogue-header.tsx";
import { categoriesQuery, productCountsQuery, type Status } from "./queries.ts";
import { StatusBadge, StatusSelect } from "./status.tsx";

const messages = defineMessages({
  documentTitle: {
    id: "products.categories.documentTitle",
    defaultMessage: "Kategori · Lumio",
  },
  failed: {
    id: "products.categories.failed",
    defaultMessage: "Daftar kategori belum bisa dibuka",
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

const columns = 3;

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
  const { lacksOutlets } = useCatalogueAccess(session);
  const list = useQuery(categoriesQuery);
  const { titleRef, retry } = useRetry([list]);

  const isEmpty = list.data?.length === 0;
  const categories = list.data?.filter(
    ({ isActive }) =>
      status === undefined || isActive === (status === "active"),
  );

  return (
    <Page documentTitle={intl.formatMessage(messages.documentTitle)}>
      <CatalogueHeader
        ref={titleRef}
        part="categories"
        lacksOutlets={lacksOutlets}
      />
      {hasFailed(list) ? (
        <LoadFailedPage
          title={intl.formatMessage(messages.failed)}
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
            minWidth={550}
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
              </tr>
            </thead>
            <tbody>{renderRows()}</tbody>
          </Table>
        </>
      )}
    </Page>
  );

  function renderRows() {
    if (!categories) return <TableSkeleton rows={6} columns={columns} />;
    if (categories.length > 0) {
      return categories.map((category) => (
        <CategoryRow key={category.id} category={category} />
      ));
    }
    return (
      <TableMessage columns={columns}>
        {isEmpty ? (
          <EmptyState
            illustration={emptyCategories}
            title={intl.formatMessage(messages.empty)}
            description={<FormattedMessage {...messages.emptyDescription} />}
          />
        ) : (
          <NoResults
            title={intl.formatMessage(messages.notFound)}
            description={intl.formatMessage(messages.noneFiltered)}
            onClear={() => {
              onStatusChange(undefined);
              // The button goes away with the filter.
              titleRef.current?.focus({ preventScroll: true });
            }}
          />
        )}
      </TableMessage>
    );
  }
}

function CategoryRow({ category }: { category: Category }) {
  const intl = useIntl();
  const counts = useQuery(productCountsQuery);
  const { id, name, isActive } = category;
  return (
    <TableRow>
      <TableCell isRowHeader>{name}</TableCell>
      <TableCell align="right">{renderCount()}</TableCell>
      <TableCell>
        <StatusBadge isActive={isActive} />
      </TableCell>
    </TableRow>
  );

  function renderCount() {
    if (isLoading(counts)) return <SkeletonBar width={32} />;
    return counts.data ? intl.formatNumber(counts.data.get(id) ?? 0) : "–";
  }
}
