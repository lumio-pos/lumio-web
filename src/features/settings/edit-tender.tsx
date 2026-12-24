import { revalidateLogic, useForm } from "@tanstack/react-form";
import { useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { defineMessages, FormattedMessage, useIntl } from "react-intl";
import * as v from "valibot";
import { fieldProps } from "../../components/form/field-props.ts";
import { focusFirstInvalidField } from "../../components/form/focus-field.ts";
import { showRefusal } from "../../components/form/show-refusal.ts";
import { SaveFailed } from "../../components/save-failed.tsx";
import { Button } from "../../components/ui/button/button.tsx";
import { CloseButton } from "../../components/ui/dialog/close-button.tsx";
import { Dialog } from "../../components/ui/dialog/dialog.tsx";
import type { LayerProps } from "../../components/ui/dialog/layer.tsx";
import { TextField } from "../../components/ui/text-field/text-field.tsx";
import { useToast } from "../../components/ui/toast/toast.tsx";
import { useUpdateTender } from "../../lib/api/generated/endpoints.ts";
import type {
  Session,
  Tender,
} from "../../lib/api/generated/model/index.valibot.ts";
import { everyOutletMessage } from "./every-outlet-message.ts";
import { tenderKinds } from "./tender-kinds.ts";
import { tenderNameSchema, toRefusedName } from "./tender-name.ts";
import { readTendersAgain } from "./tender-queries.ts";

const messages = defineMessages({
  title: {
    id: "settings.editTender.title",
    defaultMessage: "Ubah metode bayar",
  },
  description: {
    id: "settings.editTender.description",
    defaultMessage: "Nama baru muncul di tablet setelah sinkron berikutnya.",
  },
  kind: { id: "settings.editTender.kind", defaultMessage: "Jenis" },
  kindIsFixed: {
    id: "settings.editTender.kindIsFixed",
    defaultMessage: "Jenis tidak bisa diubah setelah metode dibuat.",
  },
  name: { id: "settings.editTender.name", defaultMessage: "Nama di kasir" },
  nameUse: {
    id: "settings.editTender.nameUse",
    defaultMessage:
      "Muncul di kasir dan di laporan tutup hari. Maksimal 40 karakter.",
  },
  cancel: { id: "settings.editTender.cancel", defaultMessage: "Batal" },
  save: { id: "settings.editTender.save", defaultMessage: "Simpan" },
  saved: {
    id: "settings.editTender.saved",
    defaultMessage: "Perubahan disimpan",
  },
  notSaved: {
    id: "settings.editTender.notSaved",
    defaultMessage: "Metode bayar belum tersimpan",
  },
});

type EditTenderProps = Pick<LayerProps, "onClose" | "returnFocusTo"> & {
  session: Session;
  tender: Tender;
  tenders: Tender[] | undefined;
};

/** Only the name can change. */
export function EditTender({
  session,
  tender,
  tenders,
  onClose,
  returnFocusTo,
}: EditTenderProps) {
  const intl = useIntl();
  const queryClient = useQueryClient();
  const showToast = useToast();
  const formRef = useRef<HTMLFormElement>(null);
  const [failure, setFailure] = useState<Error | null>(null);
  const update = useUpdateTender({
    mutation: { onSettled: () => void readTendersAgain(queryClient) },
  });
  const schema = v.object({ name: tenderNameSchema(intl) });
  const form = useForm({
    defaultValues: { name: tender.name },
    validationLogic: revalidateLogic(),
    validators: { onDynamic: schema },
    onSubmitInvalid: ({ formApi }) =>
      focusFirstInvalidField(formRef.current, formApi),
    onSubmit: async ({ value, formApi }) => {
      const data = v.parse(schema, value);
      try {
        // A try that failed can be stored all the same, so its name is taken back
        // with a request.
        if (data.name !== tender.name || update.isError) {
          await update.mutateAsync({ tenderId: tender.id, data });
          showToast(intl.formatMessage(messages.saved));
        }
        onClose();
      } catch (error) {
        const isOnField = showRefusal(
          formRef.current,
          formApi,
          error,
          (detail) => toRefusedName(intl, detail, { ...data, tenders }),
        );
        if (!isOnField) setFailure(error as Error);
      }
    },
  });

  return (
    <Dialog
      title={intl.formatMessage(messages.title)}
      subtitle={<FormattedMessage {...messages.description} />}
      formRef={formRef}
      isBusy={update.isPending}
      onClose={onClose}
      returnFocusTo={returnFocusTo}
      banner={
        <SaveFailed
          error={failure}
          session={session}
          title={intl.formatMessage(messages.notSaved)}
          messages={{ "E-180002": intl.formatMessage(everyOutletMessage) }}
        />
      }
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
          <Button type="submit" isPending={update.isPending}>
            <FormattedMessage {...messages.save} />
          </Button>
        </>
      }
    >
      <TextField
        label={intl.formatMessage(messages.kind)}
        description={<FormattedMessage {...messages.kindIsFixed} />}
        value={intl.formatMessage(tenderKinds[tender.kind].name)}
        onChange={() => {}}
        isReadOnly
      />
      <form.Field name="name">
        {(field) => (
          <TextField
            label={intl.formatMessage(messages.name)}
            description={<FormattedMessage {...messages.nameUse} />}
            autoComplete="off"
            autoFocus
            {...fieldProps(field)}
            isReadOnly={update.isPending}
          />
        )}
      </form.Field>
    </Dialog>
  );
}
