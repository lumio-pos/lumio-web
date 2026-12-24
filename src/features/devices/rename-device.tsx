import { revalidateLogic, useForm } from "@tanstack/react-form";
import { useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { defineMessages, FormattedMessage, useIntl } from "react-intl";
import * as v from "valibot";
import { fieldProps } from "../../components/form/field-props.ts";
import { focusFirstInvalidField } from "../../components/form/focus-field.ts";
import {
  refusedTextMessage,
  showRefusal,
} from "../../components/form/show-refusal.ts";
import { SaveFailed } from "../../components/save-failed.tsx";
import { Button } from "../../components/ui/button/button.tsx";
import { CloseButton } from "../../components/ui/dialog/close-button.tsx";
import { Dialog } from "../../components/ui/dialog/dialog.tsx";
import type { LayerProps } from "../../components/ui/dialog/layer.tsx";
import { TextField } from "../../components/ui/text-field/text-field.tsx";
import { useToast } from "../../components/ui/toast/toast.tsx";
import {
  getGetDeviceQueryKey,
  useUpdateDevice,
} from "../../lib/api/generated/endpoints.ts";
import type {
  Device,
  Session,
} from "../../lib/api/generated/model/index.valibot.ts";
import { invalidateReads } from "../../lib/api/invalidate.ts";

const messages = defineMessages({
  title: { id: "devices.rename.title", defaultMessage: "Ubah nama perangkat" },
  subtitle: {
    id: "devices.rename.subtitle",
    defaultMessage: "Beri nama yang gampang dikenali staf dan pemilik.",
  },
  name: { id: "devices.rename.name", defaultMessage: "Nama perangkat" },
  nameHelper: {
    id: "devices.rename.nameHelper",
    defaultMessage:
      "Contoh: Kasir depan, Kasir bar. Muncul di back office dan laporan.",
  },
  nameEmpty: {
    id: "devices.rename.nameEmpty",
    defaultMessage: "Tulis nama perangkat.",
  },
  nameTooLong: {
    id: "devices.rename.nameTooLong",
    defaultMessage:
      "Nama perangkat terlalu panjang. Pakai maksimal 100 karakter.",
  },
  cancel: { id: "devices.rename.cancel", defaultMessage: "Batal" },
  submit: { id: "devices.rename.submit", defaultMessage: "Simpan nama" },
  failed: {
    id: "devices.rename.failed",
    defaultMessage: "Nama belum tersimpan",
  },
  saved: {
    id: "devices.rename.saved",
    defaultMessage: "Nama perangkat disimpan",
  },
});

type RenameDeviceProps = Pick<LayerProps, "onClose" | "returnFocusTo"> & {
  device: Device;
  session: Session;
};

export function RenameDevice({
  device,
  session,
  ...layerProps
}: RenameDeviceProps) {
  const intl = useIntl();
  const showToast = useToast();
  const queryClient = useQueryClient();
  const formRef = useRef<HTMLFormElement>(null);
  const [failure, setFailure] = useState<Error | null>(null);
  const save = useUpdateDevice({
    mutation: {
      onSuccess: (answer) =>
        queryClient.setQueryData(getGetDeviceQueryKey(device.id), answer),
      onSettled: () => void invalidateReads(queryClient, "/api/devices"),
    },
  });
  const schema = v.object({
    name: v.pipe(
      v.string(),
      v.trim(),
      v.nonEmpty(intl.formatMessage(messages.nameEmpty)),
      v.maxCodePoints(100, intl.formatMessage(messages.nameTooLong)),
    ),
  });
  const form = useForm({
    defaultValues: { name: device.name },
    validationLogic: revalidateLogic(),
    validators: { onDynamic: schema },
    onSubmitInvalid: ({ formApi }) =>
      focusFirstInvalidField(formRef.current, formApi),
    onSubmit: async ({ value, formApi }) => {
      const data = v.parse(schema, value);
      try {
        // A try without an answer can have stored another name.
        if (data.name !== device.name || save.isError) {
          await save.mutateAsync({ deviceId: device.id, data });
          showToast(intl.formatMessage(messages.saved));
        }
        layerProps.onClose();
      } catch (error) {
        if (
          !showRefusal(formRef.current, formApi, error, ({ field }) =>
            field === "name"
              ? { name: field, message: intl.formatMessage(refusedTextMessage) }
              : undefined,
          )
        ) {
          setFailure(error as Error);
        }
      }
    },
  });

  return (
    <Dialog
      {...layerProps}
      title={intl.formatMessage(messages.title)}
      subtitle={<FormattedMessage {...messages.subtitle} />}
      banner={
        <SaveFailed
          error={failure}
          session={session}
          title={intl.formatMessage(messages.failed)}
        />
      }
      formRef={formRef}
      isBusy={save.isPending}
      onSubmit={() => {
        if (form.state.isSubmitting) return;
        setFailure(null);
        void form.handleSubmit();
      }}
      footer={
        <>
          <CloseButton>
            <FormattedMessage {...messages.cancel} />
          </CloseButton>
          <Button type="submit" isPending={save.isPending}>
            <FormattedMessage {...messages.submit} />
          </Button>
        </>
      }
    >
      <form.Field name="name">
        {(field) => (
          <TextField
            label={intl.formatMessage(messages.name)}
            description={intl.formatMessage(messages.nameHelper)}
            // Not the name of the person at the keyboard.
            autoComplete="off"
            autoFocus
            {...fieldProps(field)}
            isReadOnly={save.isPending}
          />
        )}
      </form.Field>
    </Dialog>
  );
}
