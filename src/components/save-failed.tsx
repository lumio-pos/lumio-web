import {
  defineMessages,
  type IntlShape,
  type MessageDescriptor,
  useIntl,
} from "react-intl";
import { readOnlyReason } from "../lib/access.ts";
import type { Session } from "../lib/api/generated/model/index.valibot.ts";
import { ApiError, type ErrorCode } from "../lib/api/request.ts";
import { FailureBanner, type RateLimitMessage } from "./failure-banner.tsx";
import { StatusBanner } from "./ui/status-banner/status-banner.tsx";

const texts = defineMessages({
  missingRight: {
    id: "app.saveFailed.missingRight",
    defaultMessage:
      "Peranmu tidak lagi bisa melakukan ini. Minta pemilik usaha mengubah peranmu, lalu coba lagi.",
  },
  missingOutlets: {
    id: "app.saveFailed.missingOutlets",
    defaultMessage:
      "Akses outletmu tidak cukup untuk ini. Minta pemilik usaha mengubahnya, lalu coba lagi.",
  },
  onceMore: {
    id: "app.saveFailed.onceMore",
    defaultMessage: "Coba sekali lagi.",
  },
  savedBefore: {
    id: "app.saveFailed.savedBefore",
    defaultMessage:
      "Data ini sudah tersimpan dengan isian sebelumnya. Tutup, lalu ubah dari daftar.",
  },
  notFound: {
    id: "app.saveFailed.notFound",
    defaultMessage: "Data ini tidak ditemukan lagi.",
  },
});

const textOfCode: Partial<Record<ErrorCode, MessageDescriptor>> = {
  "E-100009": texts.savedBefore,
  // The session is read again after it, and with it the token that was wrong.
  "E-110007": texts.onceMore,
  "E-110011": texts.missingRight,
  "E-180002": texts.missingOutlets,
  "E-110015": texts.notFound,
  "E-130003": texts.notFound,
  "E-140003": texts.notFound,
  "E-140009": texts.notFound,
  "E-140011": texts.notFound,
  "E-150001": texts.notFound,
  "E-160001": texts.notFound,
  "E-170001": texts.notFound,
  "E-180001": texts.notFound,
  "E-180005": texts.notFound,
  "E-210004": texts.notFound,
  "E-210009": texts.notFound,
  "E-210015": texts.notFound,
  "E-220001": texts.notFound,
  "E-400001": texts.notFound,
};

type SaveFailedProps = {
  error: Error | null;
  session: Session;
  /** What did not happen, such as "Outlet belum tersimpan". */
  title: string;
  /** What only this form knows about a code. */
  messages?: Partial<Record<ErrorCode, string>>;
  rateLimitMessage?: RateLimitMessage;
};

/** Why a write failed. First in its form or question. */
export function SaveFailed({
  error,
  session,
  title,
  messages = {},
  rateLimitMessage,
}: SaveFailedProps) {
  const intl = useIntl();
  const codes =
    error instanceof ApiError ? error.errors.map(({ code }) => code) : [];
  const text = codes
    .map((code) => messages[code] ?? sharedText(intl, session, code))
    .find((found) => found !== undefined);

  if (text === undefined) {
    return <FailureBanner error={error} rateLimitMessage={rateLimitMessage} />;
  }
  return (
    <StatusBanner
      tone="error"
      // Here something is saved after all: what was typed before.
      title={codes.includes("E-100009") ? undefined : title}
    >
      {text}
    </StatusBanner>
  );
}

function sharedText(
  intl: IntlShape,
  session: Session,
  code: ErrorCode,
): string | undefined {
  if (code === "E-100010") {
    // The session can be the one from before the subscription ended.
    const subscriptionStatus = {
      ...session.subscriptionStatus,
      sellingAllowed: false,
    };
    return readOnlyReason(intl, { ...session, subscriptionStatus });
  }
  const message = textOfCode[code];
  return message && intl.formatMessage(message);
}
