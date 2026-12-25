import { EnvelopeSimpleIcon } from "@phosphor-icons/react";
import { revalidateLogic, useForm } from "@tanstack/react-form";
import { useQueryClient } from "@tanstack/react-query";
import { useId, useRef, useState } from "react";
import {
  defineMessage,
  defineMessages,
  FormattedMessage,
  useIntl,
} from "react-intl";
import * as v from "valibot";
import { DiscardGuard } from "../../components/discard-guard.tsx";
import { fieldProps } from "../../components/form/field-props.ts";
import { focusFirstInvalidField } from "../../components/form/focus-field.ts";
import { showRefusal } from "../../components/form/show-refusal.ts";
import { Button } from "../../components/ui/button/button.tsx";
import { CloseButton } from "../../components/ui/dialog/close-button.tsx";
import { Dialog } from "../../components/ui/dialog/dialog.tsx";
import type { LayerProps } from "../../components/ui/dialog/layer.tsx";
import { TextField } from "../../components/ui/text-field/text-field.tsx";
import type {
  ErrorDetail,
  Session,
  Staff,
} from "../../lib/api/generated/model/index.valibot.ts";
import { emailAddress } from "../../lib/email.ts";
import styles from "./invite-dialog.module.css";
import { useShortName } from "./staff-names.ts";
import { readStaffAgain } from "./staff-queries.ts";
import { StaffSaveFailed } from "./staff-save-failed.tsx";
import type { FailedInvitation } from "./use-invitation-actions.ts";
import { useSendInvitation } from "./use-send-invitation.ts";

const messages = defineMessages({
  email: { id: "staff.invite.email", defaultMessage: "Email" },
  malformed: {
    id: "staff.invite.malformed",
    defaultMessage: "Tulis email lengkap, misalnya nama@gmail.com.",
  },
  cancel: { id: "staff.invite.cancel", defaultMessage: "Batal" },
  send: { id: "staff.invite.send", defaultMessage: "Kirim undangan" },
  notSent: {
    id: "staff.invite.notSent",
    defaultMessage: "Undangan belum terkirim",
  },
  sentBefore: {
    id: "staff.invite.sentBefore",
    defaultMessage:
      "Undangan sudah dikirim ke email sebelumnya. Tutup, lalu batalkan undangan itu kalau emailnya salah.",
  },
});
const messagesWithName = defineMessages<
  Record<
    "title" | "intro" | "notReplaced" | "empty" | "notPossible",
    { name: string }
  >
>({
  title: {
    id: "staff.invite.title",
    defaultMessage: "Undang {name} ke back office",
  },
  intro: {
    id: "staff.invite.intro",
    defaultMessage:
      "{name} akan menerima link untuk membuat kata sandi. Link berlaku 7 hari.",
  },
  notReplaced: {
    id: "staff.invite.notReplaced",
    defaultMessage:
      "Undangan lama sudah dibatalkan. Kirim undangan baru supaya {name} bisa membuat kata sandi.",
  },
  empty: { id: "staff.invite.empty", defaultMessage: "Tulis email {name}." },
  notPossible: {
    id: "staff.invite.notPossible",
    defaultMessage: "{name} sudah diundang, sudah punya akses, atau nonaktif.",
  },
});
const roleMessage = defineMessage<{ name: string; role: string }>({
  id: "staff.invite.role",
  defaultMessage:
    "{name} masuk dengan peran {role}. Ubah perannya dulu kalau perlu akses lain.",
});

type InviteDialogProps = Pick<LayerProps, "onClose" | "returnFocusTo"> & {
  profile: Staff;
  /** Undefined for a role that the person cannot look up. */
  role: string | undefined;
  /** The one that should have replaced another. */
  failed?: FailedInvitation;
  session: Session;
};

/** Gives a person the way to an account of their own. */
export function InviteDialog({
  profile,
  role,
  failed,
  session,
  onClose,
  returnFocusTo,
}: InviteDialogProps) {
  const intl = useIntl();
  const queryClient = useQueryClient();
  const name = useShortName()(profile.name);
  const roleId = useId();
  const formRef = useRef<HTMLFormElement>(null);
  // One for the dialog. After a lost answer nobody gets a second email.
  const [id] = useState(() => failed?.id ?? crypto.randomUUID());
  const [failure, setFailure] = useState(failed?.error ?? null);
  const { send, isSending } = useSendInvitation(session);

  const malformed = intl.formatMessage(messages.malformed);
  const schema = v.object({
    email: emailAddress({
      empty: intl.formatMessage(messagesWithName.empty, { name }),
      malformed,
    }),
  });
  const form = useForm({
    defaultValues: { email: failed?.email ?? "" },
    validationLogic: revalidateLogic(),
    validators: { onDynamic: schema },
    onSubmitInvalid: ({ formApi }) =>
      focusFirstInvalidField(formRef.current, formApi),
    onSubmit: async ({ value, formApi }) => {
      try {
        await send(profile, { id, ...v.parse(schema, value) });
        onClose();
      } catch (error) {
        void readStaffAgain(queryClient, error as Error);
        if (!showRefusal(formRef.current, formApi, error, toRefusedField)) {
          setFailure(error as Error);
        }
      }
    },
  });

  function toRefusedField({ code, field }: ErrorDetail) {
    const isRefused =
      code === "E-110001" || (code === "E-100005" && field === "email");
    return isRefused ? { name: "email", message: malformed } : undefined;
  }

  return (
    <Dialog
      title={intl.formatMessage(messagesWithName.title, { name })}
      subtitle={intl.formatMessage(
        failed ? messagesWithName.notReplaced : messagesWithName.intro,
        { name },
      )}
      banner={
        <StaffSaveFailed
          error={failure}
          session={session}
          title={intl.formatMessage(messages.notSent)}
          messages={{
            "E-100009": intl.formatMessage(messages.sentBefore),
            "E-110016": intl.formatMessage(messagesWithName.notPossible, {
              name,
            }),
          }}
        />
      }
      footer={
        <>
          <CloseButton>
            <FormattedMessage {...messages.cancel} />
          </CloseButton>
          <Button
            type="submit"
            icon={<EnvelopeSimpleIcon />}
            isPending={isSending}
          >
            <FormattedMessage {...messages.send} />
          </Button>
        </>
      }
      formRef={formRef}
      onSubmit={() => {
        if (form.state.isSubmitting) return;
        setFailure(null);
        void form.handleSubmit();
      }}
      isBusy={isSending}
      onClose={onClose}
      returnFocusTo={returnFocusTo}
    >
      {/* Back would hide a refusal, and the email with it. */}
      <DiscardGuard isDirty={isSending} isBusy={isSending} />
      <form.Field name="email">
        {(field) => (
          <TextField
            {...fieldProps(field)}
            label={intl.formatMessage(messages.email)}
            type="email"
            // The browser would offer the email of the person who invites.
            autoComplete="off"
            autoFocus
            aria-describedby={role && roleId}
            isReadOnly={isSending}
          />
        )}
      </form.Field>
      {role && (
        <p id={roleId} className={`lumio-text-caption ${styles.note}`}>
          <FormattedMessage {...roleMessage} values={{ name, role }} />
        </p>
      )}
    </Dialog>
  );
}
