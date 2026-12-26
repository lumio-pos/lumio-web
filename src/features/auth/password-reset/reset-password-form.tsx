import { revalidateLogic, useForm } from "@tanstack/react-form";
import { useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useId, useRef, useState } from "react";
import { defineMessages, FormattedMessage, useIntl } from "react-intl";
import * as v from "valibot";
import { DocumentTitle } from "../../../components/document-title.tsx";
import { FailureBanner } from "../../../components/failure-banner.tsx";
import { fieldProps } from "../../../components/form/field-props.ts";
import { focusFirstInvalidField } from "../../../components/form/focus-field.ts";
import { Button } from "../../../components/ui/button/button.tsx";
import { PasswordField } from "../../../components/ui/password-field/password-field.tsx";
import { confirmPasswordReset } from "../../../lib/api/generated/endpoints.ts";
import { ApiError } from "../../../lib/api/request.ts";
import formStyles from "../components/auth-form.module.css";
import { AuthHeading } from "../components/auth-heading.tsx";
import { showRefusedField } from "../refused-field.ts";
import { ignoreSession } from "../session.ts";
import { leaveSignInNotice } from "../sign-in-notice.ts";
import { newPasswordField, repeatPassword } from "../validation.ts";

const messages = defineMessages({
  documentTitle: {
    id: "auth.resetPassword.documentTitle",
    defaultMessage: "Buat kata sandi baru · Lumio",
  },
  title: {
    id: "auth.resetPassword.title",
    defaultMessage: "Buat kata sandi baru",
  },
  intro: {
    id: "auth.resetPassword.intro",
    defaultMessage:
      "Setelah disimpan, kamu keluar dari semua perangkat dan perlu masuk lagi.",
  },
  password: {
    id: "auth.resetPassword.password",
    defaultMessage: "Kata sandi baru",
  },
  passwordName: {
    id: "auth.resetPassword.passwordName",
    defaultMessage: "kata sandi baru",
  },
  passwordPlaceholder: {
    id: "auth.resetPassword.passwordPlaceholder",
    defaultMessage: "Buat kata sandi baru",
  },
  passwordHelper: {
    id: "auth.resetPassword.passwordHelper",
    defaultMessage: "Minimal 8 karakter.",
  },
  repeat: {
    id: "auth.resetPassword.repeat",
    defaultMessage: "Ulangi kata sandi",
  },
  repeatName: {
    id: "auth.resetPassword.repeatName",
    defaultMessage: "kata sandi yang diulang",
  },
  repeatPlaceholder: {
    id: "auth.resetPassword.repeatPlaceholder",
    defaultMessage: "Tulis ulang kata sandi baru",
  },
  submit: {
    id: "auth.resetPassword.submit",
    defaultMessage: "Simpan kata sandi",
  },
});

type ResetPasswordFormProps = { token: string; onDeadLink: () => void };

export function ResetPasswordForm({
  token,
  onDeadLink,
}: ResetPasswordFormProps) {
  const intl = useIntl();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const introId = useId();
  const formRef = useRef<HTMLFormElement>(null);
  const [failure, setFailure] = useState<Error | null>(null);
  // Not isSubmitting of the form: that is also true while the fields are only
  // checked, and would hide shown passwords when the person has to compare them.
  const [isSending, setIsSending] = useState(false);

  const form = useForm({
    defaultValues: { password: "", repeat: "" },
    validationLogic: revalidateLogic(),
    validators: {
      onDynamic: v.pipe(
        v.object({ password: newPasswordField(intl), repeat: v.string() }),
        repeatPassword(intl),
      ),
    },
    onSubmitInvalid: ({ formApi }) =>
      focusFirstInvalidField(formRef.current, formApi),
    onSubmit: async ({ value: { password }, formApi }) => {
      setIsSending(true);
      try {
        await confirmPasswordReset({ token, password });
        // Left with the Back button, or opened another link, while the request
        // was open.
        if (formRef.current === null) return;
        ignoreSession(queryClient);
        leaveSignInNotice(queryClient, { kind: "password-changed" });
        await navigate({ to: "/sign-in", replace: true });
      } catch (error) {
        if (error instanceof ApiError && error.hasCode("E-110008")) {
          onDeadLink();
        } else if (error instanceof ApiError && error.hasCode("E-110002")) {
          showRefusedField(formRef.current, formApi, intl, "E-110002");
        } else {
          setFailure(error as Error);
        }
      } finally {
        setIsSending(false);
      }
    },
  });

  return (
    <>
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
        <div className={formStyles.fields}>
          <form.Field name="password">
            {(field) => (
              <PasswordField
                label={intl.formatMessage(messages.password)}
                passwordName={intl.formatMessage(messages.passwordName)}
                placeholder={intl.formatMessage(messages.passwordPlaceholder)}
                description={intl.formatMessage(messages.passwordHelper)}
                autoComplete="new-password"
                autoFocus
                {...fieldProps(field)}
                aria-describedby={introId}
                isReadOnly={isSending}
              />
            )}
          </form.Field>
          <form.Field name="repeat">
            {(field) => (
              <PasswordField
                label={intl.formatMessage(messages.repeat)}
                passwordName={intl.formatMessage(messages.repeatName)}
                placeholder={intl.formatMessage(messages.repeatPlaceholder)}
                autoComplete="new-password"
                {...fieldProps(field)}
                isReadOnly={isSending}
              />
            )}
          </form.Field>
        </div>
        <Button type="submit" isFullWidth isPending={isSending}>
          <FormattedMessage {...messages.submit} />
        </Button>
      </form>
    </>
  );
}
