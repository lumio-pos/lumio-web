import { CircleNotchIcon, FileCsvIcon } from "@phosphor-icons/react";
import { type DragEvent, useState } from "react";
import { FileTrigger } from "react-aria-components";
import {
  defineMessage,
  defineMessages,
  FormattedMessage,
  useIntl,
} from "react-intl";
import { Button } from "../../components/ui/button/button.tsx";
import { Card } from "../../components/ui/card/card.tsx";
import { StatusBanner } from "../../components/ui/status-banner/status-banner.tsx";
import { readOnlyReason } from "../../lib/access.ts";
import type { Session } from "../../lib/api/generated/model/index.valibot.ts";
import { useRetry } from "../../lib/query-state.ts";
import dropStyles from "./file-drop.module.css";
import { ImportFailed } from "./import-failed.tsx";
import styles from "./import-page.module.css";
import { countStatus, type ImportResult } from "./import-results.ts";
import type { useProductImport } from "./use-product-import.ts";

const messages = defineMessages({
  title: { id: "products.import.file.title", defaultMessage: "File produk" },
  drop: {
    id: "products.import.file.drop",
    defaultMessage: "Seret file ke sini",
  },
  limits: {
    id: "products.import.file.limits",
    defaultMessage: "File CSV, maks. 5 MB.",
  },
  choose: { id: "products.import.file.choose", defaultMessage: "Pilih file" },
  change: { id: "products.import.file.change", defaultMessage: "Ganti file" },
  retry: { id: "products.import.file.retry", defaultMessage: "Coba lagi" },
  columns: {
    id: "products.import.file.columns",
    defaultMessage:
      "Baris pertama berisi nama kolom: Nama, Barcode, Kategori, Harga jual, Harga modal, Satuan, Stok, PBJT, dan Jenis. Cukup Nama dan Harga jual, kolom lain boleh tidak ada.",
  },
  unreadable: {
    id: "products.import.file.unreadable",
    defaultMessage: "File tidak bisa dibaca",
  },
  stopped: {
    id: "products.import.file.stopped",
    defaultMessage: "Pemeriksaan belum selesai",
  },
  withoutCosts: {
    id: "products.import.file.withoutCosts",
    defaultMessage:
      "Harga modal di file ini tidak ikut diimpor, karena peranmu tidak bisa melihat modal.",
  },
});
const problems = defineMessages({
  empty: {
    id: "products.import.problem.empty",
    defaultMessage: "File ini tidak berisi produk. Pilih file lain.",
  },
  noNames: {
    id: "products.import.problem.noNames",
    defaultMessage:
      "Kolom Nama tidak ada di baris pertama. Tambahkan nama kolomnya, lalu pilih file ini lagi.",
  },
  workbook: {
    id: "products.import.problem.workbook",
    defaultMessage:
      "Ini file Excel. Simpan dulu sebagai CSV, lalu pilih file CSV-nya.",
  },
  tooLarge: {
    id: "products.import.problem.tooLarge",
    defaultMessage: "File ini lebih dari 5 MB. Bagi jadi beberapa file.",
  },
  unopened: {
    id: "products.import.problem.unopened",
    defaultMessage: "File ini tidak bisa dibuka. Pilih lagi filenya.",
  },
});
const progressMessages = defineMessages<
  Record<"running" | "stopped", { done: number; count: number }>
>({
  running: {
    id: "products.import.file.checking",
    defaultMessage: "Memeriksa {done, number} dari {count, number} baris",
  },
  stopped: {
    id: "products.import.file.soFar",
    defaultMessage: "Berhenti di {done, number} dari {count, number} baris",
  },
});
const checkedMessage = defineMessage<
  Record<"created" | "updated" | "skipped", number>
>({
  id: "products.import.file.checked",
  defaultMessage:
    "Pemeriksaan selesai. {created, number} baru, {updated, number} berubah, {skipped, number} dilewati.",
});
const unreadColumnsMessage = defineMessage<{ names: string }>({
  id: "products.import.file.unreadColumns",
  defaultMessage:
    "Kolom ini tidak dibaca: {names}. Kalau perlu, ganti nama kolomnya di file, lalu pilih file lagi.",
});

type ImportFileCardProps = {
  session: Session;
  productImport: ReturnType<typeof useProductImport>;
  results: ImportResult[];
};

/** Takes the file, by its button or dropped on the card, and says what is in it. */
export function ImportFileCard({
  session,
  productImport,
  results,
}: ImportFileCardProps) {
  const intl = useIntl();
  const { file, current, error, isChecking, isImporting, openFile, resume } =
    productImport;
  const { titleRef, retry } = useRetry([{ refetch: resume }]);
  const [isFileOver, setIsFileOver] = useState(false);
  const unavailableReason = readOnlyReason(intl, session);
  const canChoose = !isImporting && unavailableReason === undefined;
  const hasStopped = current?.phase === "checking" && !isChecking;

  function handleDragOver(event: DragEvent) {
    if (!event.dataTransfer.types.includes("Files")) return;
    // Or the browser opens the file in place of the page.
    event.preventDefault();
    if (canChoose) setIsFileOver(true);
  }

  function handleDrop(event: DragEvent) {
    event.preventDefault();
    setIsFileOver(false);
    const dropped = event.dataTransfer.files[0];
    if (dropped && canChoose) void openFile(dropped);
  }

  const StatusIcon = isChecking ? CircleNotchIcon : FileCsvIcon;
  const chooseButton = (
    <Button
      variant="secondary"
      size="small"
      isDisabled={isImporting}
      unavailableReason={unavailableReason}
    >
      <FormattedMessage {...(file ? messages.change : messages.choose)} />
    </Button>
  );
  return (
    <Card ref={titleRef} title={intl.formatMessage(messages.title)}>
      {renderProblem()}
      <div
        className={`${dropStyles.drop} ${isFileOver ? dropStyles.over : ""}`}
        onDragOver={handleDragOver}
        onDragLeave={() => setIsFileOver(false)}
        onDrop={handleDrop}
      >
        <div className={dropStyles.message}>
          <StatusIcon
            className={`${dropStyles.icon} ${isChecking ? dropStyles.spinner : ""}`}
            aria-hidden
          />
          <p className={`lumio-text-label ${styles.fileName}`}>
            {file?.name ?? <FormattedMessage {...messages.drop} />}
          </p>
          {/* There from the start, or a screen reader would miss its texts. */}
          <p role="status" className={`lumio-text-caption ${dropStyles.hint}`}>
            {describeCheck()}
          </p>
        </div>
        <div className={dropStyles.actions}>
          {hasStopped && (
            <Button
              variant="secondary"
              size="small"
              onPress={() => void retry()}
            >
              <FormattedMessage {...messages.retry} />
            </Button>
          )}
          {/* It opens the files whatever its button says. */}
          {unavailableReason === undefined ? (
            <FileTrigger
              acceptedFileTypes={[
                ".csv",
                ".tsv",
                ".txt",
                "text/csv",
                // Only to say what to do with one.
                ".xlsx",
                ".xls",
              ]}
              onSelect={(files) => {
                const chosen = files?.[0];
                if (chosen) void openFile(chosen);
              }}
            >
              {chooseButton}
            </FileTrigger>
          ) : (
            chooseButton
          )}
        </div>
      </div>
      {renderNotes()}
      <p className={`lumio-text-body-m ${styles.hint}`}>
        <FormattedMessage {...messages.columns} />
      </p>
    </Card>
  );

  /** Why the file cannot be read, or its check has stopped. */
  function renderProblem() {
    if (file?.content && "problem" in file.content) {
      return (
        <StatusBanner
          tone="error"
          title={intl.formatMessage(messages.unreadable)}
        >
          <FormattedMessage {...problems[file.content.problem]} />
        </StatusBanner>
      );
    }
    return (
      hasStopped && (
        <ImportFailed
          error={error}
          session={session}
          title={intl.formatMessage(messages.stopped)}
        />
      )
    );
  }

  function describeCheck(): string {
    if (!current) return intl.formatMessage(messages.limits);
    const { phase, total, left } = current;
    if (phase === "checking") {
      return intl.formatMessage(
        progressMessages[isChecking ? "running" : "stopped"],
        { done: total - left.length, count: total },
      );
    }
    return intl.formatMessage(checkedMessage, {
      created: countStatus(results, "created"),
      updated: countStatus(results, "updated"),
      skipped: countStatus(results, "skipped"),
    });
  }

  /** What stays out of the file. */
  function renderNotes() {
    if (!file?.content || "problem" in file.content) return null;
    const { unreadColumns, leavesOutCosts } = file.content;
    return (
      <>
        {unreadColumns.length > 0 && (
          <p className={`lumio-text-body-m ${styles.note}`}>
            {intl.formatMessage(unreadColumnsMessage, {
              names: unreadColumns.join(", "),
            })}
          </p>
        )}
        {leavesOutCosts && (
          <p className={`lumio-text-body-m ${styles.note}`}>
            <FormattedMessage {...messages.withoutCosts} />
          </p>
        )}
      </>
    );
  }
}
