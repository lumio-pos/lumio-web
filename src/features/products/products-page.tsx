import { PackageIcon, PlusIcon } from "@phosphor-icons/react";
import { useQuery } from "@tanstack/react-query";
import { useId, useState } from "react";
import {
  defineMessage,
  defineMessages,
  FormattedMessage,
  useIntl,
} from "react-intl";
import emptySearch from "../../assets/empty-search.svg";
import { LoadFailedPage } from "../../components/layout/load-failed-page.tsx";
import { Page } from "../../components/layout/page.tsx";
import { PendingStatus } from "../../components/pending-status.tsx";
import { ButtonLink } from "../../components/ui/button/button-link.tsx";
import { Button } from "../../components/ui/button/button.tsx";
import { EmptyState } from "../../components/ui/empty-state/empty-state.tsx";
import { NoResults } from "../../components/ui/empty-state/no-results.tsx";
import type { MenuAction } from "../../components/ui/menu/row-menu.tsx";
import { Pagination } from "../../components/ui/pagination/pagination.tsx";
import { readOnlyReason } from "../../lib/access.ts";
import type {
  Item,
  Session,
} from "../../lib/api/generated/model/index.valibot.ts";
import { hasFailed, useRetry } from "../../lib/query-state.ts";
import { ArchiveProduct, useTurnOnProduct } from "./archive-product.tsx";
import { useCatalogueAccess } from "./catalogue-access.ts";
import { CatalogueHeader } from "./catalogue-header.tsx";
import { FirstProductCard } from "./first-product-card.tsx";
import styles from "./product-page.module.css";
import { ProductsTable } from "./products-table.tsx";
import { ProductsToolbar } from "./products-toolbar.tsx";
import { type ProductFilters, productsQuery } from "./queries.ts";

const messages = defineMessages({
  documentTitle: {
    id: "products.list.documentTitle",
    defaultMessage: "Produk · Lumio",
  },
  noun: { id: "products.list.noun", defaultMessage: "produk" },
  import: { id: "products.list.import", defaultMessage: "Impor produk" },
  add: { id: "products.list.add", defaultMessage: "Tambah produk" },
  show: { id: "products.list.show", defaultMessage: "Lihat detail" },
  edit: { id: "products.list.edit", defaultMessage: "Ubah produk" },
  editPrice: { id: "products.list.editPrice", defaultMessage: "Ubah harga" },
  archive: { id: "products.list.archive", defaultMessage: "Arsipkan" },
  turnOn: { id: "products.list.turnOn", defaultMessage: "Aktifkan lagi" },
  failed: {
    id: "products.list.failed",
    defaultMessage: "Daftar produk belum bisa dibuka",
  },
  empty: { id: "products.list.empty", defaultMessage: "Belum ada produk" },
  notFound: {
    id: "products.list.notFound",
    defaultMessage: "Produk tidak ditemukan",
  },
  noneFiltered: {
    id: "products.list.noneFiltered",
    defaultMessage: "Tidak ada produk dengan filter ini.",
  },
  clearSearch: {
    id: "products.list.clearSearch",
    defaultMessage: "Hapus pencarian",
  },
});
const noneFoundMessage = defineMessage<{ search: string }>({
  id: "products.list.noneFound",
  defaultMessage:
    "Tidak ada produk dengan nama atau barcode “{search}”. Coba kata lain.",
});

type ProductsPageProps = {
  session: Session;
  filters: ProductFilters;
  /** Takes only what changes. Without a page the list starts at its first. */
  onFilterChange: (changes: ProductFilters) => void;
};

export function ProductsPage({
  session,
  filters,
  onFilterChange,
}: ProductsPageProps) {
  const intl = useIntl();
  const titleId = useId();
  const { canManage, lacksOutlets } = useCatalogueAccess(session);
  const locked = readOnlyReason(intl, session);
  const list = useQuery(productsQuery(filters));
  const { titleRef, retry } = useRetry([list]);
  const focusTitle = () => titleRef.current?.focus({ preventScroll: true });
  const [archived, setArchived] = useState<Item>();
  const { turnOn, failureDialog } = useTurnOnProduct({
    session,
    returnFocusTo: titleRef,
    hasLinkToProduct: true,
    // The row then leaves this filter, and its menu goes with the focus.
    onDone: filters.status === "archived" ? focusTitle : undefined,
  });

  const { search, categoryId, status, page = 1 } = filters;
  const isFiltered = Boolean(search ?? categoryId ?? status);
  const rows = list.data?.result;
  const total = list.data?.meta.total ?? 0;
  // No rows can also be the answer to the filters of before, or a page after
  // the last one, which the pager leaves by itself.
  const isOutdated = list.isPlaceholderData || total > 0;
  const products = rows?.length === 0 && isOutdated ? undefined : rows;
  const isEmpty = products?.length === 0 && !isFiltered;
  const isFirstRun = isEmpty && canManage;

  return (
    <Page documentTitle={intl.formatMessage(messages.documentTitle)}>
      <CatalogueHeader
        ref={titleRef}
        part="products"
        titleId={titleId}
        lacksOutlets={lacksOutlets}
        actions={
          canManage &&
          !isFirstRun && (
            <div className={styles.actions}>
              <ButtonLink
                to="/products/import"
                variant="secondary"
                unavailableReason={locked}
              >
                <FormattedMessage {...messages.import} />
              </ButtonLink>
              <ButtonLink
                to="/products/new"
                icon={<PlusIcon />}
                unavailableReason={locked}
              >
                <FormattedMessage {...messages.add} />
              </ButtonLink>
            </div>
          )
        }
      />
      {renderContent()}
      {archived && (
        <ArchiveProduct
          session={session}
          product={archived}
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
    if (isFirstRun) return <FirstProductCard unavailableReason={locked} />;
    return (
      <>
        <PendingStatus isPending={!products} />
        {!isEmpty && (
          <ProductsToolbar
            filters={filters}
            onFilterChange={onFilterChange}
            total={products && total}
          />
        )}
        <ProductsTable
          aria-labelledby={titleId}
          session={session}
          products={products}
          isBusy={!products || list.isPlaceholderData}
          toActions={canManage ? toActions : undefined}
        >
          {isEmpty ? (
            <EmptyState
              icon={PackageIcon}
              title={intl.formatMessage(messages.empty)}
              headingLevel={2}
            />
          ) : (
            renderNoResults()
          )}
        </ProductsTable>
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

  function toActions(product: Item): MenuAction[] {
    const link = {
      to: "/products/$itemId",
      params: { itemId: product.id },
    } as const;
    return [
      // Nobody can change it now, but everybody can look at it.
      ...(locked
        ? [{ id: "show", label: intl.formatMessage(messages.show), link }]
        : []),
      {
        id: "edit",
        label: intl.formatMessage(messages.edit),
        unavailableReason: locked,
        link,
      },
      {
        id: "editPrice",
        label: intl.formatMessage(messages.editPrice),
        unavailableReason: locked,
        link: { ...link, state: { isPriceFirst: true } },
      },
      product.isActive
        ? {
            id: "archive",
            label: intl.formatMessage(messages.archive),
            unavailableReason: locked,
            onAction: () => setArchived(product),
          }
        : {
            id: "turnOn",
            label: intl.formatMessage(messages.turnOn),
            unavailableReason: locked,
            onAction: () => turnOn(product),
          },
    ];
  }

  function renderNoResults() {
    // The button goes away with the filters.
    const clear = () => {
      onFilterChange({
        search: undefined,
        categoryId: undefined,
        status: undefined,
      });
      focusTitle();
    };
    if (search === undefined || categoryId || status) {
      return (
        <NoResults
          title={intl.formatMessage(messages.notFound)}
          description={intl.formatMessage(messages.noneFiltered)}
          onClear={clear}
        />
      );
    }
    return (
      <EmptyState
        illustration={emptySearch}
        title={intl.formatMessage(messages.notFound)}
        headingLevel={2}
        description={intl.formatMessage(noneFoundMessage, { search })}
        action={
          <Button variant="secondary" onPress={clear}>
            <FormattedMessage {...messages.clearSearch} />
          </Button>
        }
      />
    );
  }
}
