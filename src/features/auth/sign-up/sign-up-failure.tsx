import { defineMessages, FormattedMessage } from "react-intl";
import { FailureBanner } from "../../../components/failure-banner.tsx";
import { Button } from "../../../components/ui/button/button.tsx";
import { StatusBanner } from "../../../components/ui/status-banner/status-banner.tsx";
import { ApiError } from "../../../lib/api/request.ts";
import { ChallengeError } from "./turnstile.ts";

const messages = defineMessages({
  unavailable: {
    id: "auth.challenge.unavailable",
    defaultMessage:
      "Verifikasi keamanan tidak bisa dimuat. Cek internetmu atau matikan pemblokir iklan, lalu coba lagi.",
  },
  unsolved: {
    id: "auth.challenge.unsolved",
    defaultMessage:
      "Centang dulu kotak verifikasi di atas tombol, lalu kirim lagi.",
  },
  failed: {
    id: "auth.challenge.failed",
    defaultMessage: "Verifikasi keamanan gagal. Coba kirim lagi.",
  },
  retry: { id: "auth.challenge.retry", defaultMessage: "Coba lagi" },
});

type SignUpFailureProps = {
  error: Error | null;
  /** For a challenge that did not load before the person has sent anything. */
  onReload?: () => void;
};

/** The FailureBanner, with what can go wrong with the challenge of Turnstile. */
export function SignUpFailure({ error, onReload }: SignUpFailureProps) {
  const reason = challengeFailureOf(error);
  if (reason === null) return <FailureBanner error={error} />;
  return (
    <StatusBanner
      tone="warning"
      action={
        onReload &&
        reason === "unavailable" && (
          <Button variant="secondary" size="small" onPress={onReload}>
            <FormattedMessage {...messages.retry} />
          </Button>
        )
      }
    >
      <FormattedMessage {...messages[reason]} />
    </StatusBanner>
  );
}

function challengeFailureOf(error: Error | null) {
  if (error instanceof ChallengeError) return error.reason;
  // @ts-expect-error The types get this code with the next API release.
  const isRefused = error instanceof ApiError && error.hasCode("E-110017");
  return isRefused ? "failed" : null;
}
