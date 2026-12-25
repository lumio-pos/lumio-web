import { useRef, useState } from "react";
import {
  defineMessage,
  defineMessages,
  FormattedMessage,
  type IntlShape,
  useIntl,
} from "react-intl";
import { ButtonLink } from "../../components/ui/button/button-link.tsx";
import { Button } from "../../components/ui/button/button.tsx";
import { Card } from "../../components/ui/card/card.tsx";
import { Checkbox } from "../../components/ui/checkbox/checkbox.tsx";
import { OptionCards } from "../../components/ui/option-cards/option-cards.tsx";
import { StatusBanner } from "../../components/ui/status-banner/status-banner.tsx";
import { readOnlyReason } from "../../lib/access.ts";
import type { Session } from "../../lib/api/generated/model/index.valibot.ts";
import { useRetry } from "../../lib/query-state.ts";
import { ImportFailed } from "./import-failed.tsx";
import styles from "./import-page.module.css";
import type { FileRow } from "./import-file.ts";
import {
  countStatus,
  type ImportResult,
  lacksTax,
  newOrChanged,
  toSentRows,
} from "./import-results.ts";
import type { ProductImport, RunResult } from "./use-product-import.ts";

const messages = defineMessages({
  checked: {
    id: "products.import.results.checked",
    defaultMessage: "Hasil pemeriksaan",
  },
  imported: {
    id: "products.import.results.imported",
    defaultMessage: "Hasil impor",
  },
  asNumber: {
    id: "products.import.results.asNumber",
    defaultMessage:
      "Kode aslinya tidak bisa dibaca lagi dari file ini. Buka file Excel aslinya, ubah format kolom Barcode jadi Angka tanpa desimal dan tanpa pemisah ribuan, lalu simpan lagi sebagai CSV. Jangan buka CSV itu di Excel.",
  },
  sameName: {
    id: "products.import.results.sameName",
    defaultMessage:
      "Kalau diimpor, produknya jadi dobel. Cek dulu di daftar bawah, di pilihan Perlu dicek.",
  },
  shortBarcodesHint: {
    id: "products.import.results.shortBarcodesHint",
    defaultMessage: "Centang kalau kode itu memang buatan tokomu.",
  },
  tax: {
    id: "products.import.results.tax",
    defaultMessage: "Produk baru kena PBJT?",
  },
  taxMissing: {
    id: "products.import.results.taxMissing",
    defaultMessage: "Pilih salah satu dulu.",
  },
  taxed: {
    id: "products.import.results.taxed",
    defaultMessage: "Kena PBJT",
  },
  taxedHint: {
    id: "products.import.results.taxedHint",
    defaultMessage:
      "Makanan dan minuman yang disajikan, seperti di kafe atau warung makan.",
  },
  untaxed: {
    id: "products.import.results.untaxed",
    defaultMessage: "Tidak kena PBJT",
  },
  untaxedHint: {
    id: "products.import.results.untaxedHint",
    defaultMessage:
      "Barang jualan toko, seperti sembako, rokok, dan minuman kemasan.",
  },
  stopped: {
    id: "products.import.results.stopped",
    defaultMessage: "Impor belum selesai",
  },
  resume: {
    id: "products.import.results.resume",
    defaultMessage: "Lanjutkan impor",
  },
  undo: {
    id: "products.import.results.undo",
    defaultMessage:
      "Isi yang salah bisa diperbaiki dengan mengimpor file yang benar. Produk yang salah hanya bisa diarsipkan satu per satu.",
  },
  nothingNew: {
    id: "products.import.results.nothingNew",
    defaultMessage: "Tidak ada yang perlu diimpor",
  },
  nothingFits: {
    id: "products.import.results.nothingFits",
    defaultMessage: "Tidak ada baris yang bisa diimpor",
  },
  nothingFitsHint: {
    id: "products.import.results.nothingFitsHint",
    defaultMessage:
      "Lihat alasannya di bawah, perbaiki filenya, lalu pilih file lagi.",
  },
  fixSkipped: {
    id: "products.import.results.fixSkipped",
    defaultMessage:
      "Perbaiki baris yang dilewati di file, lalu pilih file lagi. Baris yang tidak kamu ubah tidak jadi dobel.",
  },
  toProducts: {
    id: "products.import.results.toProducts",
    defaultMessage: "Lihat produk",
  },
});
const countMessages = defineMessages<
  Record<
    | "start"
    | "asNumberTitle"
    | "sameNameTitle"
    | "shortBarcodes"
    | "taxHint"
    | "unchanged"
    | "otherNames",
    { count: number }
  >
>({
  start: {
    id: "products.import.results.start",
    defaultMessage: "Impor {count, number} produk",
  },
  asNumberTitle: {
    id: "products.import.results.asNumberTitle",
    defaultMessage: "{count, number} barcode diubah Excel",
  },
  sameNameTitle: {
    id: "products.import.results.sameNameTitle",
    defaultMessage:
      "{count, number} produk baru punya nama yang sama dengan produk di Lumio",
  },
  shortBarcodes: {
    id: "products.import.results.shortBarcodes",
    defaultMessage:
      "Impor juga {count, number} produk yang barcodenya sepertinya kehilangan angka 0 di depan",
  },
  taxHint: {
    id: "products.import.results.taxHint",
    defaultMessage:
      "Kolom PBJT kosong atau tidak dikenal untuk {count, number} produk baru. PBJT adalah pajak daerah untuk makanan dan minuman. Kamu bisa mengubahnya nanti di tiap produk.",
  },
  unchanged: {
    id: "products.import.results.unchanged",
    defaultMessage:
      "{count, number} produk di file ini sudah ada di Lumio dan isinya sama.",
  },
  otherNames: {
    id: "products.import.results.otherNames",
    defaultMessage: "{count, number} lainnya",
  },
});
const progressMessages = defineMessages<
  Record<"running" | "stopped", { done: number; count: number }>
>({
  running: {
    id: "products.import.results.progress",
    defaultMessage:
      "Mengimpor {done, number} dari {count, number} produk. Jangan tutup halaman ini.",
  },
  stopped: {
    id: "products.import.results.soFar",
    defaultMessage: "{done, number} dari {count, number} produk sudah masuk.",
  },
});
const newCategoriesMessage = defineMessage<{ count: number; names: string }>({
  id: "products.import.results.newCategories",
  defaultMessage: "{count, number} kategori baru: {names}.",
});
const doneMessage = defineMessage<{ imported: number; skipped: number }>({
  id: "products.import.results.done",
  defaultMessage:
    "Impor selesai. {imported, number} produk masuk{skipped, plural, =0 {} other {, {skipped, number} baris dilewati}}. Produk muncul di kasir setelah tablet sinkron.",
});

// More of them would push the button out of sight.
const mostNames = 4;

function listNames(intl: IntlShape, names: string[]): string {
  const count = names.length - mostNames;
  // One more name takes no more room than "1 lainnya".
  if (count <= 1) return intl.formatList(names);
  return intl.formatList([
    ...names.slice(0, mostNames),
    intl.formatMessage(countMessages.otherNames, { count }),
  ]);
}

type ImportResultsCardProps = {
  session: Session;
  current: ProductImport;
  results: ImportResult[];
  /** Why the import has stopped. */
  error: Error | null;
  isImporting: boolean;
  onTakeShortBarcodes: (takesThem: boolean) => void;
  onImport: (rows: FileRow[]) => Promise<RunResult>;
  onResume: () => Promise<RunResult>;
};

/** What the person has to know and say before the import, and how it ended. */
export function ImportResultsCard({
  session,
  current: { phase, rows, takesShortBarcodes, total, left, newCategories },
  results,
  error,
  isImporting,
  onTakeShortBarcodes,
  onImport,
  onResume,
}: ImportResultsCardProps) {
  const intl = useIntl();
  const taxRef = useRef<HTMLDivElement>(null);
  const [tax, setTax] = useState<string | null>(null);
  const [isTaxMissing, setIsTaxMissing] = useState(false);
  const hasBegun = phase !== "checked";
  const wanted = newOrChanged(results).length;
  const withoutTax = results.filter(lacksTax).length;
  const { titleRef, retry: send } = useRetry([
    {
      refetch: () =>
        hasBegun ? onResume() : onImport(toSentRows(results, tax === "taxed")),
    },
  ]);

  return (
    <Card
      ref={titleRef}
      title={intl.formatMessage(
        phase === "imported" ? messages.imported : messages.checked,
      )}
    >
      {phase === "imported" ? renderEnd() : renderChecked()}
    </Card>
  );

  function start() {
    if (withoutTax > 0 && tax === null) {
      setIsTaxMissing(true);
      taxRef.current?.querySelector("input")?.focus();
      return;
    }
    void send();
  }

  function renderEnd() {
    const skipped = countStatus(results, "skipped");
    return (
      <>
        <StatusBanner
          tone="success"
          action={
            // Or the router calls the list the open page.
            <ButtonLink
              to="/products"
              activeOptions={{ exact: true }}
              variant="secondary"
            >
              <FormattedMessage {...messages.toProducts} />
            </ButtonLink>
          }
        >
          {intl.formatMessage(doneMessage, {
            imported: wanted,
            skipped,
          })}
        </StatusBanner>
        {skipped > 0 && (
          <p className={`lumio-text-body-m ${styles.note}`}>
            <FormattedMessage {...messages.fixSkipped} />
          </p>
        )}
        {renderAsNumber()}
      </>
    );
  }

  function renderChecked() {
    const shortBarcodes = results.filter(({ isShort }) => isShort).length;
    const sameName = results.filter(({ doubts }) =>
      doubts.some(({ reason }) => reason === "sameName"),
    ).length;
    return (
      <>
        {renderAsNumber()}
        {sameName > 0 && (
          <StatusBanner
            tone="warning"
            title={intl.formatMessage(countMessages.sameNameTitle, {
              count: sameName,
            })}
            isStatic
          >
            <FormattedMessage {...messages.sameName} />
          </StatusBanner>
        )}
        {shortBarcodes > 0 && (
          <Checkbox
            label={intl.formatMessage(countMessages.shortBarcodes, {
              count: shortBarcodes,
            })}
            description={intl.formatMessage(messages.shortBarcodesHint)}
            value={takesShortBarcodes}
            onChange={onTakeShortBarcodes}
            isReadOnly={hasBegun}
          />
        )}
        {wanted > 0 ? renderStart() : renderNothing()}
      </>
    );
  }

  /** The reasons in the table refer to it, after the import too. */
  function renderAsNumber() {
    const count = rows.filter(
      ({ fault }) => fault?.reason === "barcodeAsNumber",
    ).length;
    return (
      count > 0 && (
        <StatusBanner
          tone="error"
          title={intl.formatMessage(countMessages.asNumberTitle, { count })}
          isStatic
        >
          <FormattedMessage {...messages.asNumber} />
        </StatusBanner>
      )
    );
  }

  function renderNothing() {
    const count = countStatus(results, "unchanged");
    return count > 0 ? (
      <StatusBanner
        tone="neutral"
        title={intl.formatMessage(messages.nothingNew)}
        isStatic
      >
        {intl.formatMessage(countMessages.unchanged, { count })}
      </StatusBanner>
    ) : (
      <StatusBanner
        tone="warning"
        title={intl.formatMessage(messages.nothingFits)}
        isStatic
      >
        <FormattedMessage {...messages.nothingFitsHint} />
      </StatusBanner>
    );
  }

  function renderStart() {
    const progress = { done: total - left.length, count: total };
    return (
      <>
        {newCategories.length > 0 && (
          <p className={`lumio-text-body-m ${styles.note}`}>
            {intl.formatMessage(newCategoriesMessage, {
              count: newCategories.length,
              names: listNames(intl, newCategories),
            })}
          </p>
        )}
        {withoutTax > 0 && (
          <div ref={taxRef}>
            <OptionCards
              label={intl.formatMessage(messages.tax)}
              value={tax}
              onChange={setTax}
              description={intl.formatMessage(countMessages.taxHint, {
                count: withoutTax,
              })}
              error={
                isTaxMissing && tax === null
                  ? intl.formatMessage(messages.taxMissing)
                  : undefined
              }
              // What came in before has the first answer.
              isReadOnly={hasBegun}
              options={[
                {
                  id: "taxed",
                  title: intl.formatMessage(messages.taxed),
                  description: intl.formatMessage(messages.taxedHint),
                },
                {
                  id: "untaxed",
                  title: intl.formatMessage(messages.untaxed),
                  description: intl.formatMessage(messages.untaxedHint),
                },
              ]}
            />
          </div>
        )}
        <ImportFailed
          error={error}
          session={session}
          title={intl.formatMessage(messages.stopped)}
        />
        <div className={styles.start}>
          <Button
            isPending={isImporting}
            unavailableReason={readOnlyReason(intl, session)}
            onPress={start}
          >
            {hasBegun && !isImporting
              ? intl.formatMessage(messages.resume)
              : intl.formatMessage(countMessages.start, {
                  count: hasBegun ? total : wanted,
                })}
          </Button>
          <p role="status" className={`lumio-text-caption ${styles.hint}`}>
            {hasBegun
              ? intl.formatMessage(
                  progressMessages[isImporting ? "running" : "stopped"],
                  progress,
                )
              : intl.formatMessage(messages.undo)}
          </p>
        </div>
      </>
    );
  }
}
