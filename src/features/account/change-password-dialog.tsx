import { revalidateLogic, useForm } from "@tanstack/react-form";
import { useMutation } from "@tanstack/react-query";
import { useBlocker } from "@tanstack/react-router";
import { type RefObject, useRef, useState } from "react";
import {
  defineMessage,
  defineMessages,
  FormattedMessage,
  useIntl,
} from "react-intl";
import * as v from "valibot";
import { fieldProps } from "../../components/form/field-props.ts";
import { focusFirstInvalidField } from "../../components/form/focus-field.ts";
import { showRefusal } from "../../components/form/show-refusal.ts";
import { SaveFailed } from "../../components/save-failed.tsx";
import { Button } from "../../components/ui/button/button.tsx";
import { CloseButton } from "../../components/ui/dialog/close-button.tsx";
import { Dialog } from "../../components/ui/dialog/dialog.tsx";
import type { LayerProps } from "../../components/ui/dialog/layer.tsx";
import { PasswordField } from "../../components/ui/password-field/password-field.tsx";
import { changePassword } from "../../lib/api/generated/endpoints.ts";
import type {
  ErrorDetail,
  Session,
} from "../../lib/api/generated/model/index.valibot.ts";
import { ApiError } from "../../lib/api/request.ts";
import { newPassword, samePassword } from "../../lib/new-password.ts";

const messages = defineMessages({
  title: { id: "account.password.title", defaultMessage: "Ganti kata sandi" },
  intro: {
    id: "account.password.intro",
    defaultMessage:
      "Setelah disimpan, kamu tetap masuk di sini. Perangkat lain dan aplikasi pemilik keluar dan perlu masuk lagi.",
  },
  current: {
    id: "account.password.current",
    defaultMessage: "Kata sandi saat ini",
  },
  currentName: {
    id: "account.password.currentName",
    defaultMessage: "kata sandi saat ini",
  },
  currentPlaceholder: {
    id: "account.password.currentPlaceholder",
    defaultMessage: "Tulis kata sandi yang sekarang",
  },
  currentEmpty: {
    id: "account.password.currentEmpty",
    defaultMessage: "Tulis kata sandi yang sekarang.",
  },
  currentRefused: {
    id: "account.password.currentRefused",
    defaultMessage:
      "Kata sandi ini belum diterima. Cek ketikanmu. Kalau tetap gagal, tunggu 15 menit lalu coba lagi.",
  },
  currentMaybeOld: {
    id: "account.password.currentMaybeOld",
    defaultMessage:
      "Kata sandi ini belum diterima. Mungkin kata sandi baru sudah tersimpan tadi. Untuk memastikan, keluar lalu masuk dengan kata sandi baru.",
  },
  new: { id: "account.password.new", defaultMessage: "Kata sandi baru" },
  newName: {
    id: "account.password.newName",
    defaultMessage: "kata sandi baru",
  },
  newPlaceholder: {
    id: "account.password.newPlaceholder",
    defaultMessage: "Tulis kata sandi baru",
  },
  newHelper: {
    id: "account.password.newHelper",
    defaultMessage: "Minimal 8 karakter.",
  },
  newTooShort: {
    id: "account.password.newTooShort",
    defaultMessage: "Terlalu pendek. Pakai 8 sampai 128 karakter.",
  },
  newTooLong: {
    id: "account.password.newTooLong",
    defaultMessage: "Terlalu panjang. Pakai 8 sampai 128 karakter.",
  },
  newRefused: {
    id: "account.password.newRefused",
    defaultMessage: "Pakai 8 sampai 128 karakter.",
  },
  repeat: {
    id: "account.password.repeat",
    defaultMessage: "Ulangi kata sandi",
  },
  repeatName: {
    id: "account.password.repeatName",
    defaultMessage: "kata sandi yang diulang",
  },
  repeatPlaceholder: {
    id: "account.password.repeatPlaceholder",
    defaultMessage: "Tulis ulang kata sandi baru",
  },
  repeatDifferent: {
    id: "account.password.repeatDifferent",
    defaultMessage: "Belum sama dengan kata sandi baru.",
  },
  failed: {
    id: "account.password.failed",
    defaultMessage: "Kata sandi belum tersimpan",
  },
  cancel: { id: "account.password.cancel", defaultMessage: "Batal" },
  save: { id: "account.password.save", defaultMessage: "Simpan kata sandi" },
});
const tooManyMessage = defineMessage<{ minutes: number }>({
  id: "account.password.tooMany",
  defaultMessage: "Terlalu banyak percobaan. Tunggu {minutes} menit.",
});

type ChangePasswordDialogProps = Pick<
  LayerProps,
  "onClose" | "returnFocusTo"
> & {
  session: Session;
  isCurrentUnsure: RefObject<boolean>;
  onSaved: () => void;
};

/** The passwords stand in its fields only, and go with it. */
export function ChangePasswordDialog({
  session,
  isCurrentUnsure,
  onSaved,
  onClose,
  returnFocusTo,
}: ChangePasswordDialogProps) {
  const intl = useIntl();
  const formRef = useRef<HTMLFormElement>(null);
  const [failure, setFailure] = useState<Error | null>(null);

  const form = useForm({
    defaultValues: { currentPassword: "", password: "", repeat: "" },
    validationLogic: revalidateLogic(),
    validators: {
      onDynamic: v.intersect([
        v.object({
          currentPassword: v.pipe(
            v.string(),
            v.nonEmpty(intl.formatMessage(messages.currentEmpty)),
          ),
        }),
        v.pipe(
          v.object({
            password: newPassword({
              tooShort: intl.formatMessage(messages.newTooShort),
              tooLong: intl.formatMessage(messages.newTooLong),
            }),
            repeat: v.string(),
          }),
          samePassword(intl.formatMessage(messages.repeatDifferent)),
        ),
      ]),
    },
    onSubmitInvalid: ({ formApi }) =>
      focusFirstInvalidField(formRef.current, formApi),
    onSubmit: async ({ formApi }) => {
      try {
        await save.mutateAsync();
        // The session has ended meanwhile, and the sign-in page is open.
        if (!formRef.current) return;
        onSaved();
        onClose();
      } catch (error) {
        if (error instanceof ApiError && error.isWithoutClearAnswer) {
          isCurrentUnsure.current = true;
        }
        if (!showRefusal(formRef.current, formApi, error, toField)) {
          setFailure(error as Error);
        }
      }
    },
  });
  // Without variables and gone after the answer, because the cache of the
  // mutations would keep the passwords otherwise.
  const save = useMutation({
    mutationFn: () => {
      const { currentPassword, password } = form.state.values;
      return changePassword({ currentPassword, newPassword: password });
    },
    gcTime: 0,
  });
  // The dialog stays for a moment after the answer.
  const isBusy = save.isPending || save.isSuccess;
  // Back would hide what came of it.
  useBlocker({ shouldBlockFn: () => true, disabled: !isBusy });

  function toField({ code }: ErrorDetail) {
    if (code === "E-110010") {
      const message = isCurrentUnsure.current
        ? messages.currentMaybeOld
        : messages.currentRefused;
      return { name: "currentPassword", message: intl.formatMessage(message) };
    }
    if (code === "E-110002") {
      return {
        name: "password",
        message: intl.formatMessage(messages.newRefused),
      };
    }
    return undefined;
  }

  return (
    <Dialog
      title={intl.formatMessage(messages.title)}
      subtitle={<FormattedMessage {...messages.intro} />}
      banner={
        <SaveFailed
          error={failure}
          session={session}
          title={intl.formatMessage(messages.failed)}
          rateLimitMessage={tooManyMessage}
        />
      }
      footer={
        <>
          <CloseButton>
            <FormattedMessage {...messages.cancel} />
          </CloseButton>
          <Button type="submit" isPending={isBusy}>
            <FormattedMessage {...messages.save} />
          </Button>
        </>
      }
      formRef={formRef}
      onSubmit={() => {
        if (form.state.isSubmitting) return;
        setFailure(null);
        void form.handleSubmit();
      }}
      isBusy={isBusy}
      onClose={onClose}
      returnFocusTo={returnFocusTo}
    >
      <form.Field name="currentPassword">
        {(field) => (
          <PasswordField
            label={intl.formatMessage(messages.current)}
            passwordName={intl.formatMessage(messages.currentName)}
            placeholder={intl.formatMessage(messages.currentPlaceholder)}
            autoComplete="current-password"
            autoFocus
            {...fieldProps(field)}
            isReadOnly={isBusy}
          />
        )}
      </form.Field>
      <form.Field name="password">
        {(field) => (
          <PasswordField
            label={intl.formatMessage(messages.new)}
            passwordName={intl.formatMessage(messages.newName)}
            placeholder={intl.formatMessage(messages.newPlaceholder)}
            description={intl.formatMessage(messages.newHelper)}
            autoComplete="new-password"
            {...fieldProps(field)}
            isReadOnly={isBusy}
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
            isReadOnly={isBusy}
          />
        )}
      </form.Field>
    </Dialog>
  );
}
