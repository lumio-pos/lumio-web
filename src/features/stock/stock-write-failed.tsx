import { useLocation, useNavigate } from "@tanstack/react-router";
import { defineMessages, FormattedMessage, useIntl } from "react-intl";
import { SaveFailed } from "../../components/save-failed.tsx";
import { ButtonLink } from "../../components/ui/button/button-link.tsx";
import { Button } from "../../components/ui/button/button.tsx";
import { useLayer } from "../../components/ui/dialog/layer.tsx";
import { StatusBanner } from "../../components/ui/status-banner/status-banner.tsx";
import type { Session } from "../../lib/api/generated/model/index.valibot.ts";
import { ApiError, type ErrorCode } from "../../lib/api/request.ts";
import { stockFailures } from "./stock-write.ts";

const messages = defineMessages({
  savedBefore: {
    id: "stock.write.savedBefore",
    defaultMessage:
      "Catatan ini sudah tersimpan dengan isian sebelumnya. Periksa di Riwayat sebelum mencatat lagi.",
  },
  toHistory: {
    id: "stock.write.toHistory",
    defaultMessage: "Lihat riwayat",
  },
});

type StockWriteFailedProps = {
  error: Error | null;
  session: Session;
  /** What did not happen, such as "Koreksi belum tersimpan". */
  title: string;
  /** Where an earlier try can be stored. */
  outletId: string | undefined;
  /** What only this form knows about a code. */
  messages?: Partial<Record<ErrorCode, string>>;
};

/** Why an entry for the stock was refused. First in its form. */
export function StockWriteFailed({
  error,
  session,
  title,
  outletId,
  messages: ownMessages,
}: StockWriteFailedProps) {
  const intl = useIntl();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const { close } = useLayer();
  // An earlier try is stored, and what was typed since then is not.
  if (error instanceof ApiError && error.hasCode("E-100009")) {
    return (
      <StatusBanner
        tone="error"
        action={
          pathname === "/stock/history" ? (
            <Button variant="secondary" onPress={showBehind}>
              <FormattedMessage {...messages.toHistory} />
            </Button>
          ) : (
            <ButtonLink
              to="/stock/history"
              search={{ outletId }}
              variant="secondary"
            >
              <FormattedMessage {...messages.toHistory} />
            </ButtonLink>
          )
        }
      >
        <FormattedMessage {...messages.savedBefore} />
      </StatusBanner>
    );
  }
  return (
    <SaveFailed
      error={error}
      session={session}
      title={title}
      messages={{ ...stockFailures(intl), ...ownMessages }}
    />
  );

  /** The history is behind the drawer, and a filter can hide the entry there. */
  function showBehind() {
    void navigate({
      to: "/stock/history",
      search: { outletId },
      replace: true,
      ignoreBlocker: true,
    });
    close();
  }
}
