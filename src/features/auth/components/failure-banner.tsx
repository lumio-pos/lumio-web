import { useEffect, useState } from "react";
import {
  defineMessages,
  FormattedMessage,
  type TypedMessageDescriptor,
} from "react-intl";
import { StatusBanner } from "../../../components/ui/status-banner/status-banner.tsx";
import { ApiError } from "../../../lib/api/request.ts";

type RateLimitMessage = TypedMessageDescriptor<{ minutes: number }>;

const messages = defineMessages({
  noAnswer: {
    id: "auth.failure.noAnswer",
    defaultMessage:
      "Tidak bisa terhubung ke Lumio. Cek internetmu, lalu coba lagi.",
  },
  busy: {
    id: "auth.failure.busy",
    defaultMessage: "Server sedang sibuk. Coba lagi sebentar.",
  },
  outage: {
    id: "auth.failure.outage",
    defaultMessage: "Lumio sedang ada gangguan. Coba lagi beberapa menit lagi.",
  },
  brokenPage: {
    id: "auth.failure.brokenPage",
    defaultMessage: "Halaman ini bermasalah. Muat ulang, lalu coba lagi.",
  },
});
const rateLimitMessages = defineMessages<{ tooOften: { minutes: number } }>({
  tooOften: {
    id: "auth.failure.tooOften",
    defaultMessage: "Terlalu sering. Coba lagi dalam {minutes} menit.",
  },
});

type FailureBannerProps = {
  error: Error | null;
  rateLimitMessage?: RateLimitMessage;
};

export function FailureBanner({
  error,
  rateLimitMessage = rateLimitMessages.tooOften,
}: FailureBannerProps) {
  const [expiredError, setExpiredError] = useState<Error | null>(null);
  const waitSeconds =
    error instanceof ApiError && error.hasCode("E-100007")
      ? (error.retryAfterSeconds ?? 60)
      : null;

  useEffect(() => {
    if (waitSeconds === null) return;
    const endsAt = Date.now() + waitSeconds * 1000;
    // Asks the clock at every tick, because timers stop while a computer
    // sleeps.
    const timer = setInterval(() => {
      if (Date.now() >= endsAt) setExpiredError(error);
    }, 1000);
    return () => clearInterval(timer);
  }, [error, waitSeconds]);

  if (error === null || error === expiredError) return null;
  if (waitSeconds !== null) {
    return (
      <StatusBanner tone="warning">
        <FormattedMessage
          {...rateLimitMessage}
          values={{ minutes: Math.max(1, Math.ceil(waitSeconds / 60)) }}
        />
      </StatusBanner>
    );
  }
  const { tone, message } = describeFailure(error);
  return (
    <StatusBanner tone={tone}>
      <FormattedMessage {...message} />
    </StatusBanner>
  );
}

function describeFailure(error: Error) {
  // Anything else is a bug of the app, and the person must not sit before a
  // silent page.
  if (!(error instanceof ApiError)) {
    return { tone: "warning", message: messages.outage } as const;
  }
  if (error.status === null) {
    return { tone: "warning", message: messages.noAnswer } as const;
  }
  if (error.hasCode("E-110009")) {
    return { tone: "warning", message: messages.busy } as const;
  }
  if (error.status >= 500 || error.errors.length === 0) {
    return { tone: "warning", message: messages.outage } as const;
  }
  return { tone: "error", message: messages.brokenPage } as const;
}
