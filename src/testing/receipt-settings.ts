import type { ReceiptSettings } from "../lib/api/generated/model/index.valibot.ts";

/** What the design draws. */
export function receiptSettings(
  outletId: string,
  changes: Partial<ReceiptSettings> = {},
): ReceiptSettings {
  return {
    outletId,
    headerText: "Kopi Senja · Jl. Jend. Sudirman No. 12",
    footerText: "Terima kasih! Wi-Fi: kopisenja2026",
    paperWidth: "mm58",
    orderTicketEnabled: true,
    updatedAt: "2026-12-19T09:00:00.000Z",
    ...changes,
  };
}
