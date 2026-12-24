import type { QueryClient } from "@tanstack/react-query";
import type { KeyboardEvent } from "react";
import { defineMessages, type IntlShape } from "react-intl";
import { invalidateReads } from "../../lib/api/invalidate.ts";
import { ApiError, type ErrorCode } from "../../lib/api/request.ts";
import { readStockAgain } from "./stock-queries.ts";

const messages = defineMessages({
  savedBefore: {
    id: "stock.write.savedBefore",
    defaultMessage:
      "Catatan ini sudah tersimpan dengan isian sebelumnya. Cek stoknya di daftar sebelum mencatat lagi.",
  },
  missingRight: {
    id: "stock.write.missingRight",
    defaultMessage:
      "Peranmu tidak lagi bisa mencatat stok. Isianmu tetap ada di sini. Minta pemilik usaha mengubah peranmu.",
  },
  archivedOutlet: {
    id: "stock.write.archivedOutlet",
    defaultMessage:
      "Outlet ini sudah diarsipkan, jadi stoknya tidak bisa diubah.",
  },
  itemNotFound: {
    id: "stock.write.itemNotFound",
    defaultMessage: "Item ini tidak ditemukan lagi.",
  },
  itemUntracked: {
    id: "stock.write.itemUntracked",
    defaultMessage:
      "Item ini tidak dilacak stoknya. Nyalakan Lacak stok di halaman Produk.",
  },
});

/** Why the API refused a write to the stock, for the banner of its form. */
export function stockFailures(
  intl: IntlShape,
): Partial<Record<ErrorCode, string>> {
  return {
    "E-100009": intl.formatMessage(messages.savedBefore),
    "E-110011": intl.formatMessage(messages.missingRight),
    "E-180004": intl.formatMessage(messages.archivedOutlet),
    "E-220001": intl.formatMessage(messages.itemNotFound),
    "E-220002": intl.formatMessage(messages.itemUntracked),
  };
}

/** What every write to the stock of an outlet does with its answer. */
export function stockWrite(queryClient: QueryClient) {
  return {
    // After a failure too: the API can have stored what it gave no answer to.
    // Not awaited, or the form would stay open until the lists have answered.
    onSettled: (
      _answer: unknown,
      _error: Error | null,
      { outletId }: { outletId: string },
    ) => void readStockAgain(queryClient, outletId),
    onError: (error: Error) => {
      if (!(error instanceof ApiError)) return;
      if (error.hasCode("E-180004")) {
        void invalidateReads(queryClient, "/api/outlets");
      }
      if (error.hasCode("E-220001") || error.hasCode("E-220002")) {
        void invalidateReads(queryClient, "/api/items");
      }
    },
  };
}

/**
 * For a form whose entry nobody can take back. Enter is also what a scanner
 * types and what many press after a number.
 */
export function keepFromSaving(event: KeyboardEvent) {
  if (event.key === "Enter" && event.target instanceof HTMLInputElement) {
    event.preventDefault();
  }
}
