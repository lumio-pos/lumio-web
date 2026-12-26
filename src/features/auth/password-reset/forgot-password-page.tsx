import { ArrowLeftIcon } from "@phosphor-icons/react";
import { revalidateLogic, useForm } from "@tanstack/react-form";
import { useNavigate } from "@tanstack/react-router";
import { useId, useRef, useState } from "react";
import { defineMessages, FormattedMessage, useIntl } from "react-intl";
import * as v from "valibot";
import { DocumentTitle } from "../../../components/document-title.tsx";
import { FailureBanner } from "../../../components/failure-banner.tsx";
import { fieldProps } from "../../../components/form/field-props.ts";
import { focusFirstInvalidField } from "../../../components/form/focus-field.ts";
import { ButtonLink } from "../../../components/ui/button/button-link.tsx";
import { Button } from "../../../components/ui/button/button.tsx";
import { TextField } from "../../../components/ui/text-field/text-field.tsx";
import { ApiError } from "../../../lib/api/request.ts";
import formStyles from "../components/auth-form.module.css";
import { AuthHeading } from "../components/auth-heading.tsx";
import { AuthLayout } from "../components/auth-layout.tsx";
import { showRefusedField } from "../refused-field.ts";
import { useLeaveWhenSignedIn } from "../session.ts";
import { emailField } from "../validation.ts";
import { useRequestedEmail } from "./forgot-password-flow.tsx";
import { linkRequests } from "./reset-link.ts";

const messages = defineMessages({
  documentTitle: {
    id: "auth.forgotPassword.documentTitle",
    defaultMessage: "Lupa kata sandi · Lumio",
  },
  title: {
    id: "auth.forgotPassword.title",
    defaultMessage: "Lupa kata sandi?",
  },
  intro: {
    id: "auth.forgotPassword.intro",
    defaultMessage:
      "Masukkan email akunmu. Kami kirim link untuk membuat kata sandi baru.",
  },
  email: { id: "auth.forgotPassword.email", defaultMessage: "Email" },
  emailPlaceholder: {
    id: "auth.forgotPassword.emailPlaceholder",
    defaultMessage: "nama@usahamu.com",
  },
  submit: { id: "auth.forgotPassword.submit", defaultMessage: "Kirim link" },
  back: {
    id: "auth.forgotPassword.back",
    defaultMessage: "Kembali ke halaman masuk",
  },
});

export function ForgotPasswordPage() {
  const intl = useIntl();
  const navigate = useNavigate();
  const introId = useId();
  const formRef = useRef<HTMLFormElement>(null);
  const [requestedEmail, setRequestedEmail] = useRequestedEmail();
  const [failure, setFailure] = useState<Error | null>(null);
  // Not isSubmitting of the form: that is also true while the email is only
  // checked, and would say "Memuat" although nothing is sent.
  const [isSending, setIsSending] = useState(false);

  const schema = v.object({ email: emailField(intl) });
  const form = useForm({
    defaultValues: { email: requestedEmail },
    validationLogic: revalidateLogic(),
    validators: { onDynamic: schema },
    onSubmitInvalid: ({ formApi }) =>
      focusFirstInvalidField(formRef.current, formApi),
    onSubmit: async ({ value, formApi }) => {
      setIsSending(true);
      try {
        const { email } = v.parse(schema, value);
        await linkRequests.ask(email);
        // Left with the Back button while the request was open.
        if (formRef.current === null) return;
        setRequestedEmail(email);
        await navigate({ to: "/forgot-password/sent" });
      } catch (error) {
        if (error instanceof ApiError && error.hasCode("E-110001")) {
          showRefusedField(formRef.current, formApi, intl, "E-110001");
        } else {
          setFailure(error as Error);
        }
      } finally {
        setIsSending(false);
      }
    },
  });
  useLeaveWhenSignedIn({ enabled: !isSending });

  return (
    <AuthLayout panel="back-office">
      <DocumentTitle>
        {intl.formatMessage(messages.documentTitle)}
      </DocumentTitle>
      <AuthHeading
        title={intl.formatMessage(messages.title)}
        introId={introId}
        banner={<FailureBanner error={failure} />}
      >
        <FormattedMessage {...messages.intro} />
      </AuthHeading>
      <form
        ref={formRef}
        noValidate
        className={formStyles.form}
        onSubmit={(event) => {
          event.preventDefault();
          if (form.state.isSubmitting) return;
          setFailure(null);
          void form.handleSubmit();
        }}
      >
        <form.Field name="email">
          {(field) => (
            <TextField
              label={intl.formatMessage(messages.email)}
              type="email"
              autoComplete="username"
              autoFocus
              placeholder={intl.formatMessage(messages.emailPlaceholder)}
              {...fieldProps(field)}
              aria-describedby={introId}
              isReadOnly={isSending}
            />
          )}
        </form.Field>
        <Button type="submit" isFullWidth isPending={isSending}>
          <FormattedMessage {...messages.submit} />
        </Button>
      </form>
      <div className={formStyles.row}>
        <ButtonLink
          to="/sign-in"
          variant="ghost"
          size="small"
          icon={<ArrowLeftIcon />}
          isDisabled={isSending}
        >
          <FormattedMessage {...messages.back} />
        </ButtonLink>
      </div>
    </AuthLayout>
  );
}
