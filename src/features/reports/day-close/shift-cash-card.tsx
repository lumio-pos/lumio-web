import { defineMessages, useIntl } from "react-intl";
import type {
  Shift,
  ShiftReport,
} from "../../../lib/api/generated/model/index.valibot.ts";
import { CashCard } from "./cash-card.tsx";

const messages = defineMessages({
  untilSync: {
    id: "reports.shiftCash.untilSync",
    defaultMessage:
      "Angka sampai sinkron terakhir. Dihitung dan selisih muncul setelah shift ditutup.",
  },
  notCounted: {
    id: "reports.shiftCash.notCounted",
    defaultMessage: "Shift ditutup tanpa hitungan kas.",
  },
  short: {
    id: "reports.shiftCash.short",
    defaultMessage:
      "Kas kurang dari seharusnya. Cek catatan kas keluar di bawah, atau tanyakan ke kasir.",
  },
  over: {
    id: "reports.shiftCash.over",
    defaultMessage:
      "Kas lebih dari seharusnya. Cek catatan kas masuk di bawah, atau tanyakan ke kasir.",
  },
});

type ShiftCashCardProps = {
  /** Undefined while it loads. */
  report: ShiftReport | undefined;
};

/** The drawer of a shift, and what a difference in it means. */
export function ShiftCashCard({ report }: ShiftCashCardProps) {
  const intl = useIntl();
  const note = report && toNote(report.shift);
  return (
    <CashCard
      cash={report && { ...report.shift, breakdown: report.cashBreakdown }}
      note={note && intl.formatMessage(note)}
    />
  );
}

function toNote({ status, cashDifference }: Shift) {
  if (status === "open") return messages.untilSync;
  if (cashDifference === null) return messages.notCounted;
  if (cashDifference < 0) return messages.short;
  if (cashDifference > 0) return messages.over;
  return undefined;
}
