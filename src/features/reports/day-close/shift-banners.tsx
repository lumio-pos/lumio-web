import { defineMessages, useIntl } from "react-intl";
import { StatusBanner } from "../../../components/ui/status-banner/status-banner.tsx";
import type { Shift } from "../../../lib/api/generated/model/index.valibot.ts";

const messages = defineMessages({
  openTitle: {
    id: "reports.shiftBanners.openTitle",
    defaultMessage: "Shift masih buka",
  },
  closeOnTill: {
    id: "reports.shiftBanners.closeOnTill",
    defaultMessage: "Tutup shift di tablet kalau masih bisa.",
  },
  closeHere: {
    id: "reports.shiftBanners.closeHere",
    defaultMessage:
      "Tutup shift di tablet kalau masih bisa. Tutup dari sini hanya kalau tablet hilang atau rusak.",
  },
  oddTitle: {
    id: "reports.shiftBanners.oddTitle",
    defaultMessage: "Perlu dicek",
  },
  late: {
    id: "reports.shiftBanners.late",
    defaultMessage:
      "Ada data dari tablet yang masuk setelah shift ditutup. Angkanya sudah ikut dihitung.",
  },
  odd: {
    id: "reports.shiftBanners.odd",
    defaultMessage:
      "Ada data shift ini yang tidak wajar. Cocokkan kas dan catatannya.",
  },
});

type ShiftBannersProps = {
  shift: Shift;
  /** The role may close it from here. */
  canClose: boolean;
};

/** What to do about a shift that is open, or that the server finds odd. */
export function ShiftBanners({
  shift: { status, flags },
  canClose,
}: ShiftBannersProps) {
  const intl = useIntl();
  const findings: string[] = [];
  if (flags.includes("ops_after_close")) {
    findings.push(intl.formatMessage(messages.late));
  }
  if (flags.some((flag) => flag !== "ops_after_close")) {
    findings.push(intl.formatMessage(messages.odd));
  }
  return (
    <>
      {status === "open" && (
        <StatusBanner
          isStatic
          tone="warning"
          title={intl.formatMessage(messages.openTitle)}
        >
          {intl.formatMessage(
            canClose ? messages.closeHere : messages.closeOnTill,
          )}
        </StatusBanner>
      )}
      {findings.length > 0 && (
        <StatusBanner
          isStatic
          tone="warning"
          title={intl.formatMessage(messages.oddTitle)}
        >
          {findings.join(" ")}
        </StatusBanner>
      )}
    </>
  );
}
