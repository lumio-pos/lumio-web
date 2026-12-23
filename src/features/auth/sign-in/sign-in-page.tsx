import { revalidateLogic, useForm } from "@tanstack/react-form";
import { useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useId, useRef, useState } from "react";
import {
  defineMessage,
  defineMessages,
  FormattedMessage,
  useIntl,
} from "react-intl";
import * as v from "valibot";
import { DocumentTitle } from "../../../components/document-title.tsx";
import { FailureBanner } from "../../../components/failure-banner.tsx";
import { fieldProps } from "../../../components/form/field-props.ts";
import { focusFirstInvalidField } from "../../../components/form/focus-field.ts";
import { ButtonLink } from "../../../components/ui/button/button-link.tsx";
import { Button } from "../../../components/ui/button/button.tsx";
import { PasswordField } from "../../../components/ui/password-field/password-field.tsx";
import { StatusBanner } from "../../../components/ui/status-banner/status-banner.tsx";
import { TextField } from "../../../components/ui/text-field/text-field.tsx";
import { createSession } from "../../../lib/api/generated/endpoints.ts";
import { ApiError } from "../../../lib/api/request.ts";
import formStyles from "../components/auth-form.module.css";
import { AuthHeading } from "../components/auth-heading.tsx";
import { AuthLayout } from "../components/auth-layout.tsx";
import { startAddress } from "../return-path.ts";
import { startSession, useLeaveWhenSignedIn } from "../session.ts";
import { useSignInNotice } from "../sign-in-notice.ts";
import { emailField, passwordField } from "../validation.ts";
import styles from "./sign-in-page.module.css";

const messages = defineMessages({
  documentTitle: {
    id: "auth.signIn.documentTitle",
    defaultMessage: "Masuk · Lumio",
  },
  title: { id: "auth.signIn.title", defaultMessage: "Masuk ke Lumio" },
  intro: {
    id: "auth.signIn.intro",
    defaultMessage: "Pakai akun back office kamu.",
  },
  email: { id: "auth.signIn.email", defaultMessage: "Email" },
  emailPlaceholder: {
    id: "auth.signIn.emailPlaceholder",
    defaultMessage: "nama@usahamu.com",
  },
  password: { id: "auth.signIn.password", defaultMessage: "Kata sandi" },
  passwordPlaceholder: {
    id: "auth.signIn.passwordPlaceholder",
    defaultMessage: "Minimal 8 karakter",
  },
  passwordName: {
    id: "auth.signIn.passwordName",
    defaultMessage: "kata sandi",
  },
  submit: { id: "auth.signIn.submit", defaultMessage: "Masuk" },
  wrongCredentials: {
    id: "auth.signIn.wrongCredentials",
    defaultMessage: "Email atau kata sandi salah. Coba lagi.",
  },
});
const rateLimitMessages = defineMessages<{
  tooManyAttempts: { minutes: number };
}>({
  tooManyAttempts: {
    id: "auth.signIn.tooManyAttempts",
    defaultMessage: "Terlalu banyak percobaan. Tunggu {minutes} menit.",
  },
});
const noticeMessages = defineMessages({
  "session-ended": {
    id: "auth.signIn.notice.sessionEnded",
    defaultMessage: "Sesi berakhir. Silakan masuk lagi.",
  },
  "account-ready": {
    id: "auth.signIn.notice.accountReady",
    defaultMessage: "Akun siap. Silakan masuk.",
  },
  "password-changed": {
    id: "auth.signIn.notice.passwordChanged",
    defaultMessage: "Kata sandi baru tersimpan. Silakan masuk.",
  },
  "account-may-exist": {
    id: "auth.signIn.notice.accountMayExist",
    defaultMessage: "Akun kamu mungkin sudah jadi. Coba masuk dulu.",
  },
});
const forgotPasswordMessage = defineMessage({
  id: "auth.signIn.forgotPassword",
  defaultMessage: "Lupa kata sandi?",
});
const signUpMessages = defineMessages({
  question: {
    id: "auth.signIn.signUp.question",
    defaultMessage: "Belum punya akun?",
  },
  link: { id: "auth.signIn.signUp.link", defaultMessage: "Daftar" },
});

const noticeTones = {
  "session-ended": "warning",
  "account-ready": "success",
  "password-changed": "success",
  "account-may-exist": "warning",
} as const;

/** After these the person writes the password again. */
const passwordAgainCodes = ["E-110005", "E-100007", "E-110009"] as const;

export function SignInPage() {
  const intl = useIntl();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const notice = useSignInNotice();
  const noticeId = useId();
  const formRef = useRef<HTMLFormElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);
  const [isNoticeShown, setIsNoticeShown] = useState(notice !== undefined);
  const [failure, setFailure] = useState<Error | null>(null);
  // Not isSubmitting of the form: that is also true while the fields are only
  // checked, and would hide a shown password when the person has to correct it.
  const [isSending, setIsSending] = useState(false);
  // After a try only its answer opens the app. A session of somebody else in
  // this browser must not take the place of a refusal.
  const [hasTried, setHasTried] = useState(false);

  const schema = v.object({
    email: emailField(intl),
    password: passwordField(intl),
  });
  const form = useForm({
    defaultValues: { email: notice?.email ?? "", password: "" },
    validationLogic: revalidateLogic(),
    validators: { onDynamic: schema },
    onSubmitInvalid: ({ formApi }) =>
      focusFirstInvalidField(formRef.current, formApi),
    onSubmit: async ({ value, formApi }) => {
      setHasTried(true);
      setIsSending(true);
      try {
        const { result } = await createSession(v.parse(schema, value));
        startSession(queryClient, result);
        // Left with the Back button while the request was open.
        if (formRef.current === null) return;
        await navigate({
          href: startAddress(queryClient, result.accountId),
          replace: true,
        });
      } catch (error) {
        setFailure(error as Error);
        if (
          error instanceof ApiError &&
          passwordAgainCodes.some((code) => error.hasCode(code))
        ) {
          formApi.reset(
            { ...value, password: "" },
            { keepDefaultValues: true },
          );
          passwordRef.current?.focus();
        }
      } finally {
        setIsSending(false);
      }
    },
  });
  useLeaveWhenSignedIn({ enabled: notice === undefined && !hasTried });

  const isWrongCredentials =
    failure instanceof ApiError && failure.hasCode("E-110005");
  const isEmailKnown = notice?.email !== undefined;
  const describedByNotice = isNoticeShown ? noticeId : undefined;

  return (
    <AuthLayout panel="back-office">
      <DocumentTitle>
        {intl.formatMessage(messages.documentTitle)}
      </DocumentTitle>
      <AuthHeading
        title={intl.formatMessage(messages.title)}
        banner={
          notice && isNoticeShown ? (
            <StatusBanner id={noticeId} tone={noticeTones[notice.kind]}>
              <FormattedMessage {...noticeMessages[notice.kind]} />
            </StatusBanner>
          ) : isWrongCredentials ? (
            <StatusBanner tone="error">
              <FormattedMessage {...messages.wrongCredentials} />
            </StatusBanner>
          ) : (
            <FailureBanner
              error={failure}
              rateLimitMessage={rateLimitMessages.tooManyAttempts}
            />
          )
        }
      >
        <FormattedMessage {...messages.intro} />
      </AuthHeading>
      <form
        ref={formRef}
        className={formStyles.form}
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          if (form.state.isSubmitting) return;
          setIsNoticeShown(false);
          setFailure(null);
          void form.handleSubmit();
        }}
      >
        <div className={formStyles.fields}>
          <form.Field name="email">
            {(field) => (
              <TextField
                label={intl.formatMessage(messages.email)}
                type="email"
                autoComplete="username"
                placeholder={intl.formatMessage(messages.emailPlaceholder)}
                autoFocus={notice !== undefined && !isEmailKnown}
                aria-describedby={isEmailKnown ? undefined : describedByNotice}
                {...fieldProps(field)}
                isReadOnly={isSending}
              />
            )}
          </form.Field>
          <form.Field name="password">
            {(field) => (
              <PasswordField
                ref={passwordRef}
                label={intl.formatMessage(messages.password)}
                passwordName={intl.formatMessage(messages.passwordName)}
                autoComplete="current-password"
                placeholder={intl.formatMessage(messages.passwordPlaceholder)}
                autoFocus={isEmailKnown}
                aria-describedby={isEmailKnown ? describedByNotice : undefined}
                {...fieldProps(field)}
                isReadOnly={isSending}
              />
            )}
          </form.Field>
          <div className={styles.forgotPassword}>
            <ButtonLink
              to="/forgot-password"
              variant="ghost"
              size="small"
              isDisabled={isSending}
            >
              <FormattedMessage {...forgotPasswordMessage} />
            </ButtonLink>
          </div>
        </div>
        <Button type="submit" isFullWidth isPending={isSending}>
          <FormattedMessage {...messages.submit} />
        </Button>
      </form>
      <div className={formStyles.row}>
        <span className={`lumio-text-body-m ${formStyles.question}`}>
          <FormattedMessage {...signUpMessages.question} />
        </span>
        <ButtonLink
          to="/sign-up"
          variant="ghost"
          size="small"
          isDisabled={isSending}
        >
          <FormattedMessage {...signUpMessages.link} />
        </ButtonLink>
      </div>
    </AuthLayout>
  );
}
