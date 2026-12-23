import { revalidateLogic, useForm } from "@tanstack/react-form";
import { useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";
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
import { SelectField } from "../../components/ui/select-field/select-field.tsx";
import { TextField } from "../../components/ui/text-field/text-field.tsx";
import { useToast } from "../../components/ui/toast/toast.tsx";
import { useCreateTender } from "../../lib/api/generated/endpoints.ts";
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
    id: "settings.addTender.title",
    defaultMessage: "Tambah metode bayar",
  },
  description: {
    id: "settings.addTender.description",
    defaultMessage: "Setelah ditambah, centang di outlet yang menerimanya.",
  },
  kind: { id: "settings.addTender.kind", defaultMessage: "Jenis" },
  chooseKind: {
    id: "settings.addTender.chooseKind",
    defaultMessage: "Pilih jenis",
  },
  kindMissing: {
    id: "settings.addTender.kindMissing",
    defaultMessage: "Pilih jenis metode bayar.",
  },
  name: { id: "settings.addTender.name", defaultMessage: "Nama di kasir" },
  nameExamples: {
    id: "settings.addTender.nameExamples",
    defaultMessage: "Contoh: BCA EDC, QRIS Mandiri.",
  },
  cancel: { id: "settings.addTender.cancel", defaultMessage: "Batal" },
  submit: { id: "settings.addTender.submit", defaultMessage: "Tambah" },
  notSaved: {
    id: "settings.addTender.notSaved",
    defaultMessage: "Metode bayar belum tersimpan",
  },
});
const doneMessage = defineMessage<{ name: string }>({
  id: "settings.addTender.done",
  defaultMessage: "{name} ditambahkan",
});

/** What the cashier does with each. Every business has its cash already. */
const newKinds = defineMessages({
  edc_card: {
    id: "settings.addTender.edcCard",
    defaultMessage:
      "Kartu dibayar di mesin EDC. Kasir menekan Sudah dibayar setelah mesin menyetujui.",
  },
  edc_qris: {
    id: "settings.addTender.edcQris",
    defaultMessage:
      "Kode QRIS muncul di mesin EDC. Kasir menekan Sudah dibayar setelah mesin menyetujui.",
  },
  static_qris: {
    id: "settings.addTender.staticQris",
    defaultMessage:
      "Kode QRIS cetak milik tokomu. Kasir memeriksa pembayaran lalu menekan Sudah dibayar.",
  },
  bank_transfer: {
    id: "settings.addTender.bankTransfer",
    defaultMessage:
      "Pelanggan transfer ke rekening usahamu. Kasir memeriksa pembayaran lalu menekan Sudah dibayar.",
  },
});
type NewKind = keyof typeof newKinds;
const newKindIds = Object.keys(newKinds) as NewKind[];

// No kind at first: a wrong one can be neither changed nor deleted later.
const emptyInput: { kind: NewKind | null; name: string } = {
  kind: null,
  name: "",
};

type AddTenderProps = Pick<LayerProps, "onClose" | "returnFocusTo"> & {
  session: Session;
  tenders: Tender[] | undefined;
};

export function AddTender({
  session,
  tenders,
  onClose,
  returnFocusTo,
}: AddTenderProps) {
  const intl = useIntl();
  const queryClient = useQueryClient();
  const showToast = useToast();
  const formRef = useRef<HTMLFormElement>(null);
  const [failure, setFailure] = useState<Error | null>(null);
  // The same for every try. The API knows a repeat by it, so an answer that got
  // lost never makes a second method.
  const [id] = useState(() => crypto.randomUUID());
  const create = useCreateTender({
    mutation: {
      // After a failure too: the method can exist although no answer came.
      onSettled: () => void readTendersAgain(queryClient),
    },
  });
  const schema = v.object({
    kind: v.pipe(
      v.nullable(v.picklist(newKindIds)),
      v.picklist(newKindIds, intl.formatMessage(messages.kindMissing)),
    ),
    name: tenderNameSchema(intl),
  });
  const form = useForm({
    defaultValues: emptyInput,
    validationLogic: revalidateLogic(),
    validators: { onDynamic: schema },
    onSubmitInvalid: ({ formApi }) =>
      focusFirstInvalidField(formRef.current, formApi),
    onSubmit: async ({ value, formApi }) => {
      const { kind, name } = v.parse(schema, value);
      try {
        await create.mutateAsync({ data: { id, kind, name } });
        showToast(intl.formatMessage(doneMessage, { name }));
        onClose();
      } catch (error) {
        const isOnField = showRefusal(
          formRef.current,
          formApi,
          error,
          (detail) => toRefusedName(intl, detail, { name, tenders }),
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
      isBusy={create.isPending}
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
          <Button type="submit" isPending={create.isPending}>
            <FormattedMessage {...messages.submit} />
          </Button>
        </>
      }
    >
      <form.Field name="kind">
        {(field) => {
          const { value, onChange, ...props } = fieldProps(field);
          return (
            <SelectField
              label={intl.formatMessage(messages.kind)}
              placeholder={intl.formatMessage(messages.chooseKind)}
              description={value && <FormattedMessage {...newKinds[value]} />}
              autoFocus
              value={value}
              onChange={(chosen) =>
                onChange(newKindIds.find((kind) => kind === chosen) ?? null)
              }
              options={newKindIds.map((kind) => ({
                id: kind,
                name: intl.formatMessage(tenderKinds[kind].name),
              }))}
              {...props}
              isReadOnly={create.isPending}
            />
          );
        }}
      </form.Field>
      <form.Field name="name">
        {(field) => (
          <TextField
            label={intl.formatMessage(messages.name)}
            description={<FormattedMessage {...messages.nameExamples} />}
            autoComplete="off"
            {...fieldProps(field)}
            isReadOnly={create.isPending}
          />
        )}
      </form.Field>
    </Dialog>
  );
}
