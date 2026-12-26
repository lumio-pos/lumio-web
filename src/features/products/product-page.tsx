import { useQuery } from "@tanstack/react-query";
import { useId, useState } from "react";
import {
  defineMessage,
  defineMessages,
  FormattedMessage,
  useIntl,
} from "react-intl";
import emptySearch from "../../assets/empty-search.svg";
import { BackLink } from "../../components/layout/back-link.tsx";
import { LoadFailedPage } from "../../components/layout/load-failed-page.tsx";
import { PageHeader } from "../../components/layout/page-header.tsx";
import { Page } from "../../components/layout/page.tsx";
import { StateCard } from "../../components/layout/state-card.tsx";
import { PendingStatus } from "../../components/pending-status.tsx";
import { ButtonLink } from "../../components/ui/button/button-link.tsx";
import { Button } from "../../components/ui/button/button.tsx";
import { SkeletonBar } from "../../components/ui/skeleton-bar/skeleton-bar.tsx";
import { useToast } from "../../components/ui/toast/toast.tsx";
import { readOnlyReason } from "../../lib/access.ts";
import type {
  Category,
  Item,
  Session,
} from "../../lib/api/generated/model/index.valibot.ts";
import { browserZone, formatDateTime } from "../../lib/format.ts";
import { hasFailed, useRetry } from "../../lib/query-state.ts";
import { ArchiveProduct, useTurnOnProduct } from "./archive-product.tsx";
import {
  partNames,
  sharedReason,
  useAccessAtOpening,
} from "./catalogue-access.ts";
import { categoriesFailedMessage } from "./category-names.ts";
import { changedFields } from "./inputs.ts";
import { useItemPhoto, usePhotoWait } from "./item-photo.ts";
import { ItemPhotoCard } from "./photo-card.tsx";
import {
  isService,
  type ProductFields,
  type ProductInput,
} from "./product-fields.ts";
import { ProductForm, ProductSkeleton } from "./product-form.tsx";
import styles from "./product-page.module.css";
import { GroupsChangedError, useChangeProduct } from "./product-writes.ts";
import { categoriesQuery, itemQuery } from "./queries.ts";
import { StatusBadge } from "./status.tsx";
import { useRecipeForm } from "./use-recipe-form.ts";

const messages = defineMessages({
  failed: {
    id: "products.page.failed",
    defaultMessage: "Produk ini belum bisa dibuka",
  },
  archive: { id: "products.page.archive", defaultMessage: "Arsipkan" },
  turnOn: { id: "products.page.turnOn", defaultMessage: "Aktifkan lagi" },
  save: { id: "products.page.save", defaultMessage: "Simpan perubahan" },
  done: { id: "products.page.done", defaultMessage: "Perubahan disimpan" },
  missingRight: {
    id: "products.page.missingRight",
    defaultMessage:
      "Peranmu tidak lagi bisa mengubah produk. Isianmu tetap ada di sini. Minta pemilik usaha mengubah peranmu, lalu tekan Simpan perubahan lagi.",
  },
  notFoundTitle: {
    id: "products.notFound.title",
    defaultMessage: "Produk tidak ditemukan",
  },
  notFoundDescription: {
    id: "products.notFound.description",
    defaultMessage: "Produk ini tidak ada di usahamu.",
  },
  toList: {
    id: "products.notFound.toList",
    defaultMessage: "Ke daftar produk",
  },
});
const documentTitleMessage = defineMessage<{ page: string }>({
  id: "products.page.documentTitle",
  defaultMessage: "{page} · Lumio",
});
const changedAtMessage = defineMessage<{ time: string }>({
  id: "products.page.changedAt",
  defaultMessage: "Terakhir diubah {time}.",
});

declare module "@tanstack/react-router" {
  interface HistoryState {
    /** The link was about the price of the product that it opened. */
    isPriceFirst?: boolean;
  }
}

type ProductPageProps = {
  session: Session;
  itemId: string;
  /** The person came to change the price. */
  isPriceFirst: boolean;
};

export function ProductPage({
  session,
  itemId,
  isPriceFirst,
}: ProductPageProps) {
  const intl = useIntl();
  const formId = useId();
  const showToast = useToast();
  const { canManage, lacksOutlets } = useAccessAtOpening(session);
  const locked = readOnlyReason(intl, session);
  const item = useQuery(itemQuery(itemId));
  // Read again, or the field is blank for a category that is new elsewhere.
  const categories = useQuery({ ...categoriesQuery, staleTime: 0 });
  const { titleRef, retry } = useRetry([item, categories]);
  const itemPhoto = useItemPhoto(itemId);
  usePhotoWait(item.data?.photo, item.refetch);
  const recipe = useRecipeForm(session, itemId);
  const change = useChangeProduct();
  const isSaving = change.isPending || recipe.isSaving;
  const [isArchiving, setIsArchiving] = useState(false);
  const { turnOn, isTurningOn, failureDialog } = useTurnOnProduct({
    session,
    returnFocusTo: titleRef,
  });

  if (item.data === null || item.data?.isIngredient) {
    return <ProductNotFoundPage />;
  }

  const title = item.data?.name ?? intl.formatMessage(partNames.products);
  return (
    <Page
      documentTitle={intl.formatMessage(documentTitleMessage, { page: title })}
    >
      <PendingStatus
        isPending={!item.data || !categories.data || recipe.isLoading}
      />
      <BackLink to="/products">
        {intl.formatMessage(partNames.products)}
      </BackLink>
      <PageHeader
        ref={titleRef}
        title={title}
        badge={
          item.data?.isActive === false && <StatusBadge isActive={false} />
        }
        subtitle={renderSubtitle()}
        actions={
          (canManage || recipe.canManage) &&
          item.data &&
          categories.data &&
          !recipe.isLoading &&
          renderActions(item.data)
        }
      />
      {renderContent()}
      {isArchiving && item.data && (
        <ArchiveProduct
          session={session}
          product={item.data}
          onClose={() => setIsArchiving(false)}
          returnFocusTo={titleRef}
        />
      )}
      {failureDialog}
    </Page>
  );

  function renderSubtitle() {
    if (lacksOutlets || recipe.lacksOutlets) {
      return sharedReason(intl, "products");
    }
    if (hasFailed(item)) return undefined;
    if (!item.data) return <SkeletonBar width={200} />;
    return intl.formatMessage(changedAtMessage, {
      time: formatDateTime(intl, item.data.updatedAt, {
        timeZone: browserZone(),
      }),
    });
  }

  function renderActions(product: Item) {
    return (
      <div className={styles.actions}>
        {/* One button, so that it keeps the focus when its label changes. */}
        {canManage && (
          <Button
            variant="secondary"
            isPending={isTurningOn}
            unavailableReason={locked}
            onPress={() =>
              product.isActive ? setIsArchiving(true) : turnOn(product)
            }
          >
            <FormattedMessage
              {...(product.isActive ? messages.archive : messages.turnOn)}
            />
          </Button>
        )}
        <Button
          type="submit"
          form={formId}
          isPending={isSaving}
          unavailableReason={locked}
        >
          <FormattedMessage {...messages.save} />
        </Button>
      </div>
    );
  }

  function renderContent() {
    if (hasFailed(item) || hasFailed(categories)) {
      const failed = hasFailed(item) ? item : categories;
      return (
        <LoadFailedPage
          title={intl.formatMessage(
            failed === item ? messages.failed : categoriesFailedMessage,
          )}
          error={failed.error}
          isRetrying={item.isFetching || categories.isFetching}
          onRetry={() => void retry()}
        />
      );
    }
    if (!item.data || !categories.data || recipe.isLoading) {
      return <ProductSkeleton />;
    }
    return renderForm(item.data, categories.data);
  }

  function renderForm(product: Item, allCategories: Category[]) {
    return (
      <ProductForm
        id={formId}
        session={session}
        categories={allCategories}
        stored={product}
        hasRecipe={
          // The product tells it as well, for when its recipe did not come.
          recipe.hasFailed
            ? product.currentRecipeVersionId !== null
            : recipe.lines.length > 0
        }
        recipe={recipe}
        canManage={canManage}
        isReadOnly={!canManage || locked !== undefined || isSaving}
        isPriceFirst={isPriceFirst}
        photoCard={
          <ItemPhotoCard
            session={session}
            product={product}
            itemPhoto={itemPhoto}
            canManage={canManage}
            isReadOnly={locked !== undefined}
          />
        }
        onSave={save}
        failureMessages={{
          "E-110011": intl.formatMessage(messages.missingRight),
          "E-180002": sharedReason(intl, "products"),
        }}
      />
    );
  }

  async function save(input: ProductInput, base: ProductFields) {
    // A try that was refused here has sent nothing.
    const failedTry =
      change.isError && !(change.error instanceof GroupsChangedError)
        ? change.variables
        : undefined;
    const { isTaxed, isStocked, ...others } = input;
    // Nobody turned them off by hand for a service. As changes they would go out
    // again after a refusal, also when the product stays goods.
    const typed = isService(input.saleKind) ? others : input;
    const { result } = await change.mutateAsync({
      id: itemId,
      changes: changedFields(base, typed, failedTry?.changes),
      taxAndStock: { isTaxed, isStocked },
      knownGroupIds: [
        base.modifierGroupIds,
        input.modifierGroupIds,
        ...(failedTry?.knownGroupIds ?? []),
      ],
    });
    // Second, so that a refused recipe leaves the product saved.
    if (await recipe.save()) showToast(intl.formatMessage(messages.done));
    return result;
  }
}

/** For an address without a product behind it. */
export function ProductNotFoundPage() {
  const intl = useIntl();
  const title = intl.formatMessage(messages.notFoundTitle);
  return (
    <Page
      documentTitle={intl.formatMessage(documentTitleMessage, { page: title })}
    >
      <BackLink to="/products">
        {intl.formatMessage(partNames.products)}
      </BackLink>
      <StateCard
        illustration={emptySearch}
        title={title}
        action={
          // Or the router calls the list the open page.
          <ButtonLink to="/products" activeOptions={{ exact: true }}>
            <FormattedMessage {...messages.toList} />
          </ButtonLink>
        }
      >
        <FormattedMessage {...messages.notFoundDescription} />
      </StateCard>
    </Page>
  );
}
