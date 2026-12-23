import { revalidateLogic, useForm } from "@tanstack/react-form";
import { type QueryClient, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useRef, useState } from "react";
import { defineMessages, FormattedMessage, useIntl } from "react-intl";
import * as v from "valibot";
import { DocumentTitle } from "../../../components/document-title.tsx";
import { FailureBanner } from "../../../components/failure-banner.tsx";
import { fieldProps } from "../../../components/form/field-props.ts";
import { focusFirstInvalidField } from "../../../components/form/focus-field.ts";
import { Button } from "../../../components/ui/button/button.tsx";
import { PasswordField } from "../../../components/ui/password-field/password-field.tsx";
import { acceptInvitation } from "../../../lib/api/generated/endpoints.ts";
import { ApiError, type ErrorCode } from "../../../lib/api/request.ts";
import formStyles from "../components/auth-form.module.css";
import { AuthHeading } from "../components/auth-heading.tsx";
import { showRefusedField } from "../refused-field.ts";
import { ignoreSession } from "../session.ts";
import { leaveSignInNotice, type SignInNotice } from "../sign-in-notice.ts";
import { newPasswordField, repeatPassword } from "../validation.ts";
import type { RefusalReason } from "./refused-invitation.tsx";

const messages = defineMessages({
  documentTitle: {
    id: "auth.invitation.documentTitle",
    defaultMessage: "Terima undangan · Lumio",
  },
  title: { id: "auth.invitation.title", defaultMessage: "Terima undangan" },
  intro: {
    id: "auth.invitation.intro",
    defaultMessage:
      "Buat kata sandi untuk akun back office kamu. Setelah itu, masuk dengan email yang menerima undangan ini.",
  },
  password: {
    id: "auth.invitation.password",
    defaultMessage: "Kata sandi",
  },
  passwordName: {
    id: "auth.invitation.passwordName",
    defaultMessage: "kata sandi",
  },
  passwordPlaceholder: {
    id: "auth.invitation.passwordPlaceholder",
    defaultMessage: "Buat kata sandi",
  },
  passwordHelper: {
    id: "auth.invitation.passwordHelper",
    defaultMessage: "Minimal 8 karakter.",
  },
  repeat: {
    id: "auth.invitation.repeat",
    defaultMessage: "Ulangi kata sandi",
  },
  repeatName: {
    id: "auth.invitation.repeatName",
    defaultMessage: "kata sandi yang diulang",
  },
  repeatPlaceholder: {
    id: "auth.invitation.repeatPlaceholder",
    defaultMessage: "Tulis ulang kata sandi",
  },
  submit: { id: "auth.invitation.submit", defaultMessage: "Terima undangan" },
});

// The token of the last invitation that may already be accepted. Outlives the
// form, because a person can leave while it is sent and come back. In memory
// only: the token must not reach web storage.
const maybeAccepted = new WeakMap<QueryClient, string>();

type AcceptInvitationFormProps = {
  token: string;
  onRefused: (reason: RefusalReason) => void;
};

export function AcceptInvitationForm({
  token,
  onRefused,
}: AcceptInvitationFormProps) {
  const intl = useIntl();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const formRef = useRef<HTMLFormElement>(null);
  const [failure, setFailure] = useState<Error | null>(null);
  // Not isSubmitting of the form: that is also true while the fields are only
  // checked, and would hide shown passwords when the person has to compare them.
  const [isSending, setIsSending] = useState(false);

  const schema = v.pipe(
    v.object({ password: newPasswordField(intl), repeat: v.string() }),
    repeatPassword(intl),
  );
  const form = useForm({
    defaultValues: { password: "", repeat: "" },
    validationLogic: revalidateLogic(),
    validators: { onDynamic: schema },
    onSubmitInvalid: ({ formApi }) =>
      focusFirstInvalidField(formRef.current, formApi),
    onSubmit: async ({ value, formApi }) => {
      setIsSending(true);
      // An earlier try may have been accepted, also one that is still open.
      const isRepeat = maybeAccepted.get(queryClient) === token;
      maybeAccepted.set(queryClient, token);
      try {
        await acceptInvitation({ token, password: value.password });
        // Left with the Back button, or for a second link, while the request
        // was open.
        if (formRef.current === null) return;
        await openSignIn("account-ready");
      } catch (error) {
        const isClear = !(
          error instanceof ApiError && error.isWithoutClearAnswer
        );
        if (!isRepeat && isClear && maybeAccepted.get(queryClient) === token) {
          maybeAccepted.delete(queryClient);
        }
        if (formRef.current === null) return;
        const hasCode = (code: ErrorCode) =>
          error instanceof ApiError && error.hasCode(code);
        if (hasCode("E-110002")) {
          showRefusedField(formRef.current, formApi, intl, "E-110002");
        } else if (hasCode("E-110013") && isRepeat) {
          await openSignIn("account-may-exist");
        } else if (hasCode("E-110013")) {
          onRefused("link-not-valid");
        } else if (hasCode("E-110014")) {
          onRefused("email-taken");
        } else {
          setFailure(error as Error);
        }
      } finally {
        setIsSending(false);
      }
    },
  });

  function openSignIn(kind: SignInNotice["kind"]) {
    ignoreSession(queryClient);
    leaveSignInNotice(queryClient, { kind });
    return navigate({ to: "/sign-in", replace: true });
  }

  return (
    <>
      <DocumentTitle>
        {intl.formatMessage(messages.documentTitle)}
      </DocumentTitle>
      <AuthHeading
        title={intl.formatMessage(messages.title)}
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
                {...fieldProps(field)}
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
          {intl.formatMessage(messages.submit)}
        </Button>
      </form>
    </>
  );
}
