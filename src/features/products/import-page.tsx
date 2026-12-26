import type { ReactNode } from "react";
import { defineMessages, useIntl } from "react-intl";
import { DiscardGuard } from "../../components/discard-guard.tsx";
import { BackLink } from "../../components/layout/back-link.tsx";
import { NoAccessPage } from "../../components/layout/no-access-page.tsx";
import { PageHeader } from "../../components/layout/page-header.tsx";
import { Page } from "../../components/layout/page.tsx";
import type {
  Session,
  StockCountCreate,
} from "../../lib/api/generated/model/index.valibot.ts";
import {
  partNames,
  sharedReason,
  useAccessAtOpening,
} from "./catalogue-access.ts";
import { ImportFileCard } from "./import-file-card.tsx";
import { ImportResultsCard } from "./import-results-card.tsx";
import { newOrChanged, toResults, toStockLines } from "./import-results.ts";
import { ImportTable } from "./import-table.tsx";
import { ImportTiles } from "./import-tiles.tsx";
import { useProductImport } from "./use-product-import.ts";

const messages = defineMessages({
  documentTitle: {
    id: "products.import.documentTitle",
    defaultMessage: "Impor produk · Lumio",
  },
  title: { id: "products.import.title", defaultMessage: "Impor produk" },
  subtitle: {
    id: "products.import.subtitle",
    defaultMessage:
      "Tambah atau ubah banyak produk sekaligus dari file CSV. Belum ada yang berubah sebelum kamu menekan Impor.",
  },
});

type ImportPageProps = {
  session: Session;
  /** Shows what the file says about the stock, once its products are in. */
  renderStock: (lines: StockCountCreate["lines"]) => ReactNode;
};

/** Brings many products in at once from a CSV file. */
export function ImportPage({ session, renderStock }: ImportPageProps) {
  const intl = useIntl();
  const { canManage, lacksOutlets } = useAccessAtOpening(session);
  const productImport = useProductImport(session);

  if (!canManage) {
    return (
      <NoAccessPage
        name={messages.title}
        reason={lacksOutlets ? sharedReason(intl, "products") : undefined}
      />
    );
  }

  const { current, error, isImporting } = productImport;
  const phase = current?.phase;
  const results = current ? toResults(current) : [];
  const isDone =
    phase === "imported" ||
    (phase === "checked" && newOrChanged(results).length === 0);
  const stockLines = isDone ? toStockLines(results) : [];

  return (
    <Page documentTitle={intl.formatMessage(messages.documentTitle)}>
      <DiscardGuard isDirty={isImporting} isBusy />
      <BackLink to="/products">
        {intl.formatMessage(partNames.products)}
      </BackLink>
      <PageHeader
        title={intl.formatMessage(messages.title)}
        subtitle={intl.formatMessage(messages.subtitle)}
      />
      <ImportFileCard
        session={session}
        productImport={productImport}
        results={results}
      />
      {current && phase !== "checking" && (
        <>
          {phase !== "imported" && <ImportTiles results={results} />}
          <ImportResultsCard
            session={session}
            current={current}
            results={results}
            error={error}
            isImporting={isImporting}
            onTakeShortBarcodes={productImport.takeShortBarcodes}
            onImport={productImport.importRows}
            onResume={productImport.resume}
          />
          {stockLines.length > 0 && renderStock(stockLines)}
          <ImportTable results={results} />
        </>
      )}
    </Page>
  );
}
