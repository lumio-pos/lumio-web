import { revalidateLogic, useForm } from "@tanstack/react-form";
import { useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { defineMessages, FormattedMessage, useIntl } from "react-intl";
import * as v from "valibot";
import { DocumentTitle } from "../../../components/document-title.tsx";
import { ButtonLink } from "../../../components/ui/button/button-link.tsx";
import { Button } from "../../../components/ui/button/button.tsx";
import { PasswordField } from "../../../components/ui/password-field/password-field.tsx";
import { StatusBanner } from "../../../components/ui/status-banner/status-banner.tsx";
import { TextField } from "../../../components/ui/text-field/text-field.tsx";
import { ApiError } from "../../../lib/api/request.ts";
import { AuthHeading } from "../components/auth-heading.tsx";
import { AuthLayout } from "../components/auth-layout.tsx";
import { FailureBanner } from "../components/failure-banner.tsx";
import { focusFirstInvalidField } from "../focus-field.ts";
import { useLeaveWhenSignedIn } from "../session.ts";
import {
  businessNameField,
  emailField,
  newPasswordField,
  refusedFieldMessages,
} from "../validation.ts";
import { askForCode, useSignUpFlow } from "./sign-up-flow.tsx";
import styles from "./sign-up.module.css";

const messages = defineMessages({
  documentTitle: {
    id: "auth.signUp.documentTitle",
    defaultMessage: "Daftar · Lumio",
  },
  title: { id: "auth.signUp.title", defaultMessage: "Daftarkan usahamu" },
  intro: {
    id: "auth.signUp.intro",
    defaultMessage:
      "Coba gratis 30 hari. Isi data usahamu, lalu kami kirim kode ke email kamu.",
  },
  restarted: {
    id: "auth.signUp.restarted",
    defaultMessage: "Halaman dimuat ulang. Isi lagi datamu untuk lanjut.",
  },
  businessName: {
    id: "auth.signUp.businessName",
    defaultMessage: "Nama usaha",
  },
  businessNamePlaceholder: {
    id: "auth.signUp.businessNamePlaceholder",
    defaultMessage: "Contoh: Kopi Senja",
  },
  email: { id: "auth.signUp.email", defaultMessage: "Email" },
  emailPlaceholder: {
    id: "auth.signUp.emailPlaceholder",
    defaultMessage: "nama@usahamu.com",
  },
  password: { id: "auth.signUp.password", defaultMessage: "Kata sandi" },
  passwordName: {
    id: "auth.signUp.passwordName",
    defaultMessage: "kata sandi",
  },
  passwordPlaceholder: {
    id: "auth.signUp.passwordPlaceholder",
    defaultMessage: "Buat kata sandi",
  },
  passwordHelper: {
    id: "auth.signUp.passwordHelper",
    defaultMessage: "Minimal 8 karakter.",
  },
  submit: { id: "auth.signUp.submit", defaultMessage: "Kirim kode" },
  hasAccount: {
    id: "auth.signUp.hasAccount",
    defaultMessage: "Sudah punya akun?",
  },
  signIn: { id: "auth.signUp.signIn", defaultMessage: "Masuk" },
});

const refusedFields = {
  "E-110001": "email",
  "E-110002": "password",
  "E-110003": "businessName",
} as const;

export function SignUpPage() {
  const intl = useIntl();
  const navigate = useNavigate();
  const [flow, setFlow] = useSignUpFlow();
  const { refusal } = flow;
  const formRef = useRef<HTMLFormElement>(null);
  const [failure, setFailure] = useState<Error | null>(null);
  // Not isSubmitting of the form: that is also true while the fields are only
  // checked, and would hide a shown password when the person has to correct it.
  const [isSending, setIsSending] = useState(false);

  const schema = v.object({
    businessName: businessNameField(intl),
    email: emailField(intl),
    password: newPasswordField(intl),
  });
  const form = useForm({
    defaultValues: flow.details ?? {
      businessName: "",
      email: "",
      password: "",
    },
    // As after a submit, so that a change checks again and drops the refusal.
    defaultState: { submissionAttempts: refusal ? 1 : 0 },
    validationLogic: revalidateLogic(),
    validators: { onDynamic: schema },
    onSubmitInvalid: ({ formApi }) =>
      focusFirstInvalidField(formRef.current, formApi),
    onSubmit: async ({ value, formApi }) => {
      setIsSending(true);
      try {
        const details = v.parse(schema, value);
        await askForCode(details.email);
        // Left with the Back button while the request was open.
        if (formRef.current === null) return;
        setFlow({ details });
        await navigate({ to: "/sign-up/verify" });
      } catch (error) {
        if (error instanceof ApiError && error.hasCode("E-110001")) {
          const message = intl.formatMessage(refusedFieldMessages["E-110001"]);
          formApi.setErrorMap({
            onDynamic: { fields: { email: [{ message }] } },
          });
          focusFirstInvalidField(formRef.current, formApi);
        } else {
          setFailure(error as Error);
        }
      } finally {
        setIsSending(false);
      }
    },
  });

  useLeaveWhenSignedIn({ enabled: !isSending });

  useEffect(() => {
    if (!refusal) return;
    const message = intl.formatMessage(refusedFieldMessages[refusal]);
    form.setErrorMap({
      onDynamic: { fields: { [refusedFields[refusal]]: [{ message }] } },
    });
    focusFirstInvalidField(formRef.current, form);
  }, [form, intl, refusal]);

  return (
    <AuthLayout panel="sign-up">
      <DocumentTitle>
        {intl.formatMessage(messages.documentTitle)}
      </DocumentTitle>
      <AuthHeading
        title={intl.formatMessage(messages.title)}
        banner={
          flow.isRestarted ? (
            <StatusBanner tone="warning">
              <FormattedMessage {...messages.restarted} />
            </StatusBanner>
          ) : (
            <FailureBanner error={failure} />
          )
        }
      >
        <FormattedMessage {...messages.intro} />
      </AuthHeading>
      <form
        ref={formRef}
        className={styles.form}
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          if (form.state.isSubmitting) return;
          setFailure(null);
          setFlow((current) => ({ ...current, isRestarted: false }));
          void form.handleSubmit();
        }}
      >
        <div className={styles.fields}>
          <form.Field name="businessName">
            {(field) => (
              <TextField
                label={intl.formatMessage(messages.businessName)}
                placeholder={intl.formatMessage(
                  messages.businessNamePlaceholder,
                )}
                autoComplete="organization"
                name={field.name}
                value={field.state.value}
                onChange={field.handleChange}
                error={field.state.meta.errors[0]?.message}
                isReadOnly={isSending}
              />
            )}
          </form.Field>
          <form.Field name="email">
            {(field) => (
              <TextField
                label={intl.formatMessage(messages.email)}
                type="email"
                placeholder={intl.formatMessage(messages.emailPlaceholder)}
                autoComplete="username"
                name={field.name}
                value={field.state.value}
                onChange={field.handleChange}
                error={field.state.meta.errors[0]?.message}
                isReadOnly={isSending}
              />
            )}
          </form.Field>
          <form.Field name="password">
            {(field) => (
              <PasswordField
                label={intl.formatMessage(messages.password)}
                passwordName={intl.formatMessage(messages.passwordName)}
                placeholder={intl.formatMessage(messages.passwordPlaceholder)}
                description={intl.formatMessage(messages.passwordHelper)}
                autoComplete="new-password"
                name={field.name}
                value={field.state.value}
                onChange={field.handleChange}
                error={field.state.meta.errors[0]?.message}
                isReadOnly={isSending}
              />
            )}
          </form.Field>
        </div>
        <Button type="submit" isFullWidth isPending={isSending}>
          <FormattedMessage {...messages.submit} />
        </Button>
      </form>
      <div className={styles.row}>
        <span className={`lumio-text-body-m ${styles.question}`}>
          <FormattedMessage {...messages.hasAccount} />
        </span>
        <ButtonLink
          to="/sign-in"
          variant="ghost"
          size="small"
          isDisabled={isSending}
        >
          <FormattedMessage {...messages.signIn} />
        </ButtonLink>
      </div>
    </AuthLayout>
  );
}
