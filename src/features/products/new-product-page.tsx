import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useId, useState } from "react";
import { defineMessages, FormattedMessage, useIntl } from "react-intl";
import { BackLink } from "../../components/layout/back-link.tsx";
import { LoadFailedPage } from "../../components/layout/load-failed-page.tsx";
import { NoAccessPage } from "../../components/layout/no-access-page.tsx";
import { PageHeader } from "../../components/layout/page-header.tsx";
import { Page } from "../../components/layout/page.tsx";
import { useListLink } from "../../components/layout/use-list-link.ts";
import { PendingStatus } from "../../components/pending-status.tsx";
import { ButtonLink } from "../../components/ui/button/button-link.tsx";
import { Button } from "../../components/ui/button/button.tsx";
import { useToast } from "../../components/ui/toast/toast.tsx";
import { readOnlyReason } from "../../lib/access.ts";
import type { Session } from "../../lib/api/generated/model/index.valibot.ts";
import { hasFailed, useRetry } from "../../lib/query-state.ts";
import {
  partNames,
  sharedReason,
  useAccessAtOpening,
} from "./catalogue-access.ts";
import { categoriesFailedMessage } from "./category-names.ts";
import { newProduct } from "./product-fields.ts";
import { ProductForm, ProductSkeleton } from "./product-form.tsx";
import styles from "./product-page.module.css";
import { useCreateProduct } from "./product-writes.ts";
import { categoriesQuery } from "./queries.ts";

const messages = defineMessages({
  documentTitle: {
    id: "products.new.documentTitle",
    defaultMessage: "Tambah produk · Lumio",
  },
  title: { id: "products.new.title", defaultMessage: "Tambah produk" },
  subtitle: {
    id: "products.new.subtitle",
    defaultMessage: "Produk baru muncul di kasir setelah tablet sinkron.",
  },
  cancel: { id: "products.new.cancel", defaultMessage: "Batal" },
  save: { id: "products.new.save", defaultMessage: "Simpan produk" },
  done: { id: "products.new.done", defaultMessage: "Produk disimpan" },
  missingRight: {
    id: "products.new.missingRight",
    defaultMessage:
      "Peranmu tidak lagi bisa menambah produk. Isianmu tetap ada di sini. Minta pemilik usaha mengubah peranmu, lalu tekan Simpan produk lagi.",
  },
  savedBefore: {
    id: "products.new.savedBefore",
    defaultMessage:
      "Produk ini sudah tersimpan dengan isian sebelumnya. Kembali ke daftar, lalu ubah dari sana.",
  },
});

export function NewProductPage({ session }: { session: Session }) {
  const intl = useIntl();
  const formId = useId();
  const navigate = useNavigate();
  const showToast = useToast();
  const listLink = useListLink("/products");
  const { canManage, lacksOutlets } = useAccessAtOpening(session);
  const locked = readOnlyReason(intl, session);
  const categories = useQuery(categoriesQuery);
  const { titleRef, retry } = useRetry([categories]);
  // The same for every try. The API knows a repeat by it, so an answer that got
  // lost never makes a second product.
  const [id] = useState(() => crypto.randomUUID());
  const create = useCreateProduct();

  if (!canManage) {
    return (
      <NoAccessPage
        name={messages.title}
        reason={lacksOutlets ? sharedReason(intl, "products") : undefined}
      />
    );
  }
  return (
    <Page documentTitle={intl.formatMessage(messages.documentTitle)}>
      <PendingStatus isPending={!categories.data} />
      <BackLink to="/products">
        {intl.formatMessage(partNames.products)}
      </BackLink>
      <PageHeader
        ref={titleRef}
        title={intl.formatMessage(messages.title)}
        subtitle={intl.formatMessage(messages.subtitle)}
        actions={
          categories.data && (
            <div className={styles.actions}>
              <ButtonLink {...listLink} variant="secondary">
                <FormattedMessage {...messages.cancel} />
              </ButtonLink>
              <Button
                type="submit"
                form={formId}
                isPending={create.isPending}
                unavailableReason={locked}
              >
                <FormattedMessage {...messages.save} />
              </Button>
            </div>
          )
        }
      />
      {renderForm()}
    </Page>
  );

  function renderForm() {
    if (hasFailed(categories)) {
      return (
        <LoadFailedPage
          title={intl.formatMessage(categoriesFailedMessage)}
          error={categories.error}
          isRetrying={categories.isFetching}
          onRetry={() => void retry()}
        />
      );
    }
    if (!categories.data) return <ProductSkeleton />;
    return (
      <ProductForm
        id={formId}
        session={session}
        categories={categories.data}
        stored={newProduct}
        canManage
        isReadOnly={locked !== undefined || create.isPending}
        onSave={async (input) => {
          const { result } = await create.mutateAsync({
            id,
            ...input,
            isIngredient: false,
            isActive: true,
          });
          showToast(intl.formatMessage(messages.done));
          return result;
        }}
        // Without the filters of before, which could hide the new product. Back
        // must not lead to an empty form.
        onSaved={() =>
          void navigate({ to: "/products", replace: true, ignoreBlocker: true })
        }
        failureMessages={{
          "E-100009": intl.formatMessage(messages.savedBefore),
          "E-110011": intl.formatMessage(messages.missingRight),
          "E-180002": sharedReason(intl, "products"),
        }}
      />
    );
  }
}
