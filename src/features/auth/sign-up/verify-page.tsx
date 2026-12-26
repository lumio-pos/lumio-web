import { ArrowLeftIcon } from "@phosphor-icons/react";
import { useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useEffect, useId, useRef, useState } from "react";
import { defineMessages, FormattedMessage, useIntl } from "react-intl";
import { DocumentTitle } from "../../../components/document-title.tsx";
import { ButtonLink } from "../../../components/ui/button/button-link.tsx";
import { Button } from "../../../components/ui/button/button.tsx";
import { CodeField } from "../../../components/ui/code-field/code-field.tsx";
import { StatusBanner } from "../../../components/ui/status-banner/status-banner.tsx";
import {
  confirmRegistration,
  createSession,
} from "../../../lib/api/generated/endpoints.ts";
import { ApiError } from "../../../lib/api/request.ts";
import { formatCountdown, useCountdown } from "../../../lib/use-countdown.ts";
import formStyles from "../components/auth-form.module.css";
import { AuthHeading } from "../components/auth-heading.tsx";
import { AuthLayout } from "../components/auth-layout.tsx";
import { startSession } from "../session.ts";
import { leaveSignInNotice } from "../sign-in-notice.ts";
import { SignUpFailure } from "./sign-up-failure.tsx";
import {
  codeRequests,
  type SignUpDetails,
  useSignUpFlow,
} from "./sign-up-flow.tsx";
import styles from "./sign-up.module.css";
import { createChallenge } from "./turnstile.ts";

const messages = defineMessages({
  documentTitle: {
    id: "auth.verify.documentTitle",
    defaultMessage: "Masukkan kode · Lumio",
  },
  title: { id: "auth.verify.title", defaultMessage: "Cek email kamu" },
  code: { id: "auth.verify.code", defaultMessage: "Kode 6 angka" },
  refused: {
    id: "auth.verify.refused",
    defaultMessage: "Kode salah atau sudah tidak berlaku.",
  },
  resent: {
    id: "auth.verify.resent",
    defaultMessage: "Cek email kamu. Pakai kode dari email terbaru.",
  },
  submit: { id: "auth.verify.submit", defaultMessage: "Buat akun" },
  noCode: { id: "auth.verify.noCode", defaultMessage: "Tidak dapat kode?" },
  resend: { id: "auth.verify.resend", defaultMessage: "Kirim ulang" },
  newCode: { id: "auth.verify.newCode", defaultMessage: "Kirim kode baru" },
  limit: {
    id: "auth.verify.limit",
    defaultMessage: "Kode bisa diminta paling banyak 3 kali dalam 1 jam.",
  },
  changeEmail: {
    id: "auth.verify.changeEmail",
    defaultMessage: "Ganti email",
  },
});
const messagesWithValues = defineMessages<{
  intro: { email: string };
  resendWait: { time: string };
  newCodeWait: { time: string };
}>({
  intro: {
    id: "auth.verify.intro",
    defaultMessage:
      "Kami kirim kode 6 angka ke {email}. Belum masuk? Cek folder spam, dan pakai kode dari email terbaru.",
  },
  resendWait: {
    id: "auth.verify.resendWait",
    defaultMessage: "Kirim ulang ({time})",
  },
  newCodeWait: {
    id: "auth.verify.newCodeWait",
    defaultMessage: "Kirim kode baru ({time})",
  },
});

const detailRefusals = ["E-110001", "E-110002", "E-110003"] as const;

export function VerifyPage() {
  const navigate = useNavigate();
  const [{ details }, setFlow] = useSignUpFlow();

  useEffect(() => {
    if (details) return;
    setFlow({ isRestarted: true });
    void navigate({ to: "/sign-up", replace: true });
  }, [details, navigate, setFlow]);

  return details && <VerifyForm details={details} />;
}

function VerifyForm({ details }: { details: SignUpDetails }) {
  const { email, password } = details;
  const intl = useIntl();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [, setFlow, spentCodesRef] = useSignUpFlow();
  const formRef = useRef<HTMLFormElement>(null);
  const codeRef = useRef<HTMLInputElement>(null);
  const introId = useId();
  const refusalId = useId();
  const [code, setCode] = useState("");
  // Stays when the digits change, until a new code is on its way.
  const [refusedCode, setRefusedCode] = useState<string | null>(null);
  const [sending, setSending] = useState<"confirm" | "resend" | null>(null);
  // The state is new only after the next render, and a second submit can come
  // before it.
  const isSubmittingRef = useRef(false);
  const [outcome, setOutcome] = useState<"refused" | "resent" | Error | null>(
    null,
  );
  const [refusalCount, setRefusalCount] = useState(0);
  const secondsLeft = useCountdown(codeRequests.opensAt(email));
  const [challenge] = useState(() => createChallenge("interaction-only"));
  const isRefused = outcome === "refused";

  // Left with the Back button while a request was open. A late answer must not
  // move the person.
  const hasLeft = () => formRef.current === null;

  async function signIn() {
    const { result } = await createSession({ email, password });
    startSession(queryClient, result);
    if (!hasLeft()) await navigate({ to: "/", replace: true });
  }

  async function createAccount() {
    // An earlier try with this code may have made the account, also one that is
    // still open.
    const isRepeat = spentCodesRef.current.has(code);
    spentCodesRef.current.add(code);
    try {
      await confirmRegistration({ ...details, code });
    } catch (error) {
      await handleConfirmFailure(error as Error, isRepeat);
      return;
    }
    if (hasLeft()) return;
    try {
      await signIn();
    } catch {
      if (hasLeft()) return;
      leaveSignInNotice(queryClient, { kind: "account-ready", email });
      await navigate({ to: "/sign-in", replace: true });
    }
  }

  async function handleConfirmFailure(error: Error, isRepeat: boolean) {
    const hasCode = (value: Parameters<ApiError["hasCode"]>[0]) =>
      error instanceof ApiError && error.hasCode(value);

    if (hasCode("E-110004")) {
      spentCodesRef.current.delete(code);
      if (isRepeat) {
        try {
          await signIn();
          return;
        } catch {
          // No account then, so the code was refused after all.
        }
      }
      showRefusal();
      return;
    }
    const isClear = !(error instanceof ApiError && error.isWithoutClearAnswer);
    if (!isRepeat && isClear) {
      spentCodesRef.current.delete(code);
    }
    if (hasLeft()) return;
    const refusal = detailRefusals.find(hasCode);
    if (refusal) {
      setFlow((flow) => ({ ...flow, refusal }));
      await navigate({ to: "/sign-up" });
    } else {
      setOutcome(error);
    }
  }

  function showRefusal() {
    setRefusedCode(code);
    setOutcome("refused");
    setRefusalCount((count) => count + 1);
    // Before the focus leaves the button, which would then announce that it is
    // still loading.
    setSending(null);
    codeRef.current?.focus();
  }

  async function handleSubmit() {
    if (sending || isSubmittingRef.current) return;
    if (code === refusedCode) {
      showRefusal();
      return;
    }
    isSubmittingRef.current = true;
    setOutcome(null);
    setSending("confirm");
    try {
      await createAccount();
    } finally {
      isSubmittingRef.current = false;
      setSending(null);
    }
  }

  async function handleResend() {
    setOutcome(null);
    setSending("resend");
    try {
      await codeRequests.ask(email, challenge);
      setCode("");
      setRefusedCode(null);
      setOutcome("resent");
      codeRef.current?.focus();
    } catch (error) {
      setOutcome(error as Error);
    } finally {
      setSending(null);
    }
  }

  return (
    <AuthLayout panel="sign-up">
      <DocumentTitle>
        {intl.formatMessage(messages.documentTitle)}
      </DocumentTitle>
      <AuthHeading
        title={intl.formatMessage(messages.title)}
        introId={introId}
        banner={
          isRefused ? (
            // A new alert each time, so that a repeated refusal is read again.
            <StatusBanner key={refusalCount} tone="error" id={refusalId}>
              <FormattedMessage {...messages.refused} />
            </StatusBanner>
          ) : outcome === "resent" ? (
            <StatusBanner tone="success">
              <FormattedMessage {...messages.resent} />
            </StatusBanner>
          ) : (
            <SignUpFailure error={outcome} />
          )
        }
      >
        <FormattedMessage {...messagesWithValues.intro} values={{ email }} />
      </AuthHeading>
      <form
        ref={formRef}
        className={formStyles.form}
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          void handleSubmit();
        }}
      >
        <CodeField
          ref={codeRef}
          label={intl.formatMessage(messages.code)}
          aria-describedby={isRefused ? refusalId : introId}
          autoFocus
          value={code}
          onChange={(value) => {
            setCode(value);
            if (isRefused) setOutcome(null);
          }}
          isInvalid={isRefused}
          isReadOnly={sending !== null}
        />
        <Button
          type="submit"
          isFullWidth
          isPending={sending === "confirm"}
          isDisabled={code.length < 6 || sending === "resend"}
        >
          <FormattedMessage {...messages.submit} />
        </Button>
      </form>
      <div>
        <div ref={challenge.show} />
        <div className={formStyles.row}>
          <span className={`lumio-text-body-m ${formStyles.question}`}>
            <FormattedMessage {...messages.noCode} />
          </span>
          <Button
            variant="ghost"
            size="small"
            isPending={sending === "resend"}
            isDisabled={secondsLeft > 0 || sending === "confirm"}
            onPress={() => void handleResend()}
          >
            {secondsLeft > 0 ? (
              <FormattedMessage
                {...(refusedCode === null
                  ? messagesWithValues.resendWait
                  : messagesWithValues.newCodeWait)}
                values={{ time: formatCountdown(secondsLeft) }}
              />
            ) : (
              <FormattedMessage
                {...(refusedCode === null ? messages.resend : messages.newCode)}
              />
            )}
          </Button>
        </div>
      </div>
      <p className={`lumio-text-caption ${styles.caption}`}>
        <FormattedMessage {...messages.limit} />
      </p>
      <div className={formStyles.row}>
        <ButtonLink
          to="/sign-up"
          variant="ghost"
          size="small"
          icon={<ArrowLeftIcon />}
          isDisabled={sending !== null}
        >
          <FormattedMessage {...messages.changeEmail} />
        </ButtonLink>
      </div>
    </AuthLayout>
  );
}
