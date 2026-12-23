import { useMutation } from "@tanstack/react-query";
import { Navigate } from "@tanstack/react-router";
import { useRef } from "react";
import { defineMessages, FormattedMessage, useIntl } from "react-intl";
import { DocumentTitle } from "../../../components/document-title.tsx";
import { FailureBanner } from "../../../components/failure-banner.tsx";
import { ButtonLink } from "../../../components/ui/button/button-link.tsx";
import { Button } from "../../../components/ui/button/button.tsx";
import { StatusBanner } from "../../../components/ui/status-banner/status-banner.tsx";
import { formatCountdown, useCountdown } from "../../../lib/use-countdown.ts";
import formStyles from "../components/auth-form.module.css";
import { AuthHeading } from "../components/auth-heading.tsx";
import { AuthLayout } from "../components/auth-layout.tsx";
import { useLeaveWhenSignedIn } from "../session.ts";
import { useRequestedEmail } from "./forgot-password-flow.tsx";
import styles from "./password-reset.module.css";
import { linkRequests } from "./reset-link.ts";

const messages = defineMessages({
  documentTitle: {
    id: "auth.forgotPasswordSent.documentTitle",
    defaultMessage: "Cek email kamu · Lumio",
  },
  title: {
    id: "auth.forgotPasswordSent.title",
    defaultMessage: "Cek email kamu",
  },
  sentAgain: {
    id: "auth.forgotPasswordSent.sentAgain",
    defaultMessage: "Cek email kamu. Pakai link dari email terbaru.",
  },
  back: {
    id: "auth.forgotPasswordSent.back",
    defaultMessage: "Kembali ke halaman masuk",
  },
  noEmail: {
    id: "auth.forgotPasswordSent.noEmail",
    defaultMessage: "Tidak dapat email?",
  },
  resend: {
    id: "auth.forgotPasswordSent.resend",
    defaultMessage: "Kirim lagi",
  },
  limit: {
    id: "auth.forgotPasswordSent.limit",
    defaultMessage: "Link bisa diminta paling banyak 3 kali dalam 15 menit.",
  },
});
const messagesWithValues = defineMessages<{
  intro: { email: string };
  resendWait: { countdown: string };
}>({
  intro: {
    id: "auth.forgotPasswordSent.intro",
    defaultMessage:
      "Kalau {email} terdaftar, kami sudah mengirim link untuk membuat kata sandi baru. Link berlaku 30 menit. Belum masuk? Cek folder spam, dan pakai link dari email terbaru.",
  },
  resendWait: {
    id: "auth.forgotPasswordSent.resendWait",
    defaultMessage: "Kirim lagi ({countdown})",
  },
});

export function LinkSentPage() {
  const [email] = useRequestedEmail();
  if (email === "") return <Navigate to="/forgot-password" replace />;
  return <LinkSent email={email} />;
}

function LinkSent({ email }: { email: string }) {
  const intl = useIntl();
  const headingRef = useRef<HTMLHeadingElement>(null);
  const resend = useMutation({ mutationFn: () => linkRequests.ask(email) });
  const secondsLeft = useCountdown(linkRequests.opensAt(email));
  useLeaveWhenSignedIn();

  return (
    <AuthLayout panel="back-office">
      <DocumentTitle>
        {intl.formatMessage(messages.documentTitle)}
      </DocumentTitle>
      <AuthHeading
        ref={headingRef}
        title={intl.formatMessage(messages.title)}
        banner={
          resend.isSuccess ? (
            <StatusBanner tone="success">
              <FormattedMessage {...messages.sentAgain} />
            </StatusBanner>
          ) : (
            <FailureBanner error={resend.error} />
          )
        }
      >
        <FormattedMessage {...messagesWithValues.intro} values={{ email }} />
      </AuthHeading>
      <ButtonLink
        to="/sign-in"
        variant="secondary"
        isFullWidth
        isDisabled={resend.isPending}
      >
        <FormattedMessage {...messages.back} />
      </ButtonLink>
      <div className={formStyles.row}>
        <span className={`lumio-text-body-m ${styles.note}`}>
          <FormattedMessage {...messages.noEmail} />
        </span>
        <Button
          variant="ghost"
          size="small"
          isDisabled={secondsLeft > 0}
          isPending={resend.isPending}
          onPress={() =>
            resend.mutate(undefined, {
              // The button is disabled again and would drop the focus.
              onSuccess: () => headingRef.current?.focus(),
            })
          }
        >
          {secondsLeft > 0 ? (
            <FormattedMessage
              {...messagesWithValues.resendWait}
              values={{ countdown: formatCountdown(secondsLeft) }}
            />
          ) : (
            <FormattedMessage {...messages.resend} />
          )}
        </Button>
      </div>
      <p className={`lumio-text-body-m ${styles.note}`}>
        <FormattedMessage {...messages.limit} />
      </p>
    </AuthLayout>
  );
}
