import { StorefrontIcon } from "@phosphor-icons/react";
import { revalidateLogic, useForm, useStore } from "@tanstack/react-form";
import { useRef, useState } from "react";
import { defineMessages, FormattedMessage, useIntl } from "react-intl";
import * as v from "valibot";
import { fieldProps } from "../../../components/form/field-props.ts";
import { focusFirstInvalidField } from "../../../components/form/focus-field.ts";
import {
  refusedTextMessage,
  showRefusal,
} from "../../../components/form/show-refusal.ts";
import { SaveFailed } from "../../../components/save-failed.tsx";
import { Button } from "../../../components/ui/button/button.tsx";
import { DateField } from "../../../components/ui/date-field/date-field.tsx";
import { CloseButton } from "../../../components/ui/dialog/close-button.tsx";
import type { LayerProps } from "../../../components/ui/dialog/layer.tsx";
import { Drawer } from "../../../components/ui/drawer/drawer.tsx";
import { MoneyField } from "../../../components/ui/money-field/money-field.tsx";
import type { SelectOption } from "../../../components/ui/select/select-menu.tsx";
import { SelectField } from "../../../components/ui/select-field/select-field.tsx";
import { TextField } from "../../../components/ui/text-field/text-field.tsx";
import { useToast } from "../../../components/ui/toast/toast.tsx";
import type {
  ErrorDetail,
  Session,
} from "../../../lib/api/generated/model/index.valibot.ts";
import { ApiError } from "../../../lib/api/request.ts";
import {
  expenseSchema,
  type ExpenseInput,
  type ExpenseValues,
  kindMessages,
  kinds,
} from "./expense-input.ts";
import { useCreateExpense } from "./expense-writes.ts";

const messages = defineMessages({
  title: { id: "reports.expenses.create.title", defaultMessage: "Catat biaya" },
  notFromDrawer: {
    id: "reports.expenses.create.notFromDrawer",
    defaultMessage:
      "Untuk biaya yang tidak dibayar dari laci, misalnya lewat transfer. Biaya dari laci sudah tercatat di kasir, jadi jangan dicatat lagi di sini.",
  },
  outlet: { id: "reports.expenses.create.outlet", defaultMessage: "Untuk" },
  chooseOutlet: {
    id: "reports.expenses.create.chooseOutlet",
    defaultMessage: "Pilih outlet",
  },
  date: { id: "reports.expenses.create.date", defaultMessage: "Tanggal" },
  dateHelper: {
    id: "reports.expenses.create.dateHelper",
    defaultMessage: "Biaya mengurangi laba di tanggal ini.",
  },
  kind: { id: "reports.expenses.create.kind", defaultMessage: "Jenis" },
  chooseKind: {
    id: "reports.expenses.create.chooseKind",
    defaultMessage: "Pilih jenis",
  },
  amount: { id: "reports.expenses.create.amount", defaultMessage: "Jumlah" },
  note: { id: "reports.expenses.create.note", defaultMessage: "Catatan" },
  optionalNote: {
    id: "reports.expenses.create.optionalNote",
    defaultMessage: "Catatan (opsional)",
  },
  cancel: { id: "reports.expenses.create.cancel", defaultMessage: "Batal" },
  save: { id: "reports.expenses.create.save", defaultMessage: "Simpan biaya" },
  done: { id: "reports.expenses.create.done", defaultMessage: "Biaya dicatat" },
  notSaved: {
    id: "reports.expenses.create.notSaved",
    defaultMessage: "Biaya belum tersimpan",
  },
  savedBefore: {
    id: "reports.expenses.create.savedBefore",
    defaultMessage:
      "Biaya ini sudah tersimpan dengan isian sebelumnya. Tutup, lalu hapus dari daftar dan catat lagi kalau salah.",
  },
});

type CreateExpenseProps = Pick<LayerProps, "onClose" | "returnFocusTo"> & {
  session: Session;
  /** What the person can enter a cost for. */
  places: SelectOption[];
  /** The place that the page is about, if it is about one. */
  defaultPlaceId: string | null;
  /** The last date that a report shows, of an outlet or of the whole business. */
  todayAt: (outletId: string | null) => string;
  onCreated: (expense: ExpenseValues) => void;
  /** The API has the cost of an earlier try, whose answer got lost. */
  onFoundStored: (expense: ExpenseValues) => void;
};

export function CreateExpense({
  session,
  places,
  defaultPlaceId,
  todayAt,
  onCreated,
  onFoundStored,
  onClose,
  returnFocusTo,
}: CreateExpenseProps) {
  const intl = useIntl();
  const showToast = useToast();
  const formRef = useRef<HTMLFormElement>(null);
  const [failure, setFailure] = useState<Error | null>(null);
  // The same for every try. The API knows a repeat by it, so an answer that got
  // lost never makes a second cost.
  const [id] = useState(() => crypto.randomUUID());
  const lastTry = useRef<ExpenseValues>(null);
  // The list can be read again, and the day can end, while the form is open.
  const [defaultValues] = useState<ExpenseInput>(() => ({
    outletId: defaultPlaceId,
    businessDate: todayAt(defaultPlaceId),
    kind: null,
    amount: null,
    note: "",
  }));
  const create = useCreateExpense();
  const schema = expenseSchema(intl, todayAt);
  const form = useForm({
    defaultValues,
    validationLogic: revalidateLogic(),
    validators: { onDynamic: schema },
    onSubmitInvalid: ({ formApi }) =>
      focusFirstInvalidField(formRef.current, formApi),
    onSubmit: async ({ value, formApi }) => {
      const values = v.parse(schema, value);
      try {
        await create.mutateAsync({ data: { id, ...values } });
      } catch (error) {
        const isStored = error instanceof ApiError && error.hasCode("E-100009");
        if (!isStored) lastTry.current = values;
        else if (lastTry.current) onFoundStored(lastTry.current);
        if (!showRefusal(formRef.current, formApi, error, toRefusedField)) {
          setFailure(error as Error);
        }
        return;
      }
      showToast(intl.formatMessage(messages.done));
      onCreated(values);
    },
  });
  const isDirty = useStore(form.store, (state) => !state.isDefaultValue);
  const isSaving = create.isPending;

  function toRefusedField({ code, field }: ErrorDetail) {
    if (code !== "E-100005" || field !== "note") return undefined;
    return { name: field, message: intl.formatMessage(refusedTextMessage) };
  }

  return (
    <Drawer
      title={intl.formatMessage(messages.title)}
      subtitle={<FormattedMessage {...messages.notFromDrawer} />}
      formRef={formRef}
      isDirty={isDirty}
      isBusy={isSaving}
      onClose={onClose}
      returnFocusTo={returnFocusTo}
      banner={
        <SaveFailed
          error={failure}
          session={session}
          title={intl.formatMessage(messages.notSaved)}
          messages={{ "E-100009": intl.formatMessage(messages.savedBefore) }}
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
          <Button type="submit" isPending={isSaving}>
            <FormattedMessage {...messages.save} />
          </Button>
        </>
      }
    >
      <form.Field name="outletId">
        {(field) => (
          <SelectField
            label={intl.formatMessage(messages.outlet)}
            icon={StorefrontIcon}
            options={places}
            placeholder={intl.formatMessage(messages.chooseOutlet)}
            {...fieldProps(field)}
            isReadOnly={isSaving}
          />
        )}
      </form.Field>
      <form.Field name="businessDate">
        {(field) => (
          <DateField
            label={intl.formatMessage(messages.date)}
            description={intl.formatMessage(messages.dateHelper)}
            {...fieldProps(field)}
            isReadOnly={isSaving}
          />
        )}
      </form.Field>
      <form.Field name="kind">
        {(field) => (
          <SelectField
            label={intl.formatMessage(messages.kind)}
            options={kinds.map((kind) => ({
              id: kind,
              name: intl.formatMessage(kindMessages[kind]),
            }))}
            placeholder={intl.formatMessage(messages.chooseKind)}
            {...fieldProps(field)}
            isReadOnly={isSaving}
          />
        )}
      </form.Field>
      <form.Field name="amount">
        {(field) => (
          <MoneyField
            label={intl.formatMessage(messages.amount)}
            {...fieldProps(field)}
            isReadOnly={isSaving}
          />
        )}
      </form.Field>
      <form.Subscribe selector={(state) => state.values.kind === "other"}>
        {(isRequired) => (
          <form.Field name="note">
            {(field) => (
              <TextField
                label={intl.formatMessage(
                  isRequired ? messages.note : messages.optionalNote,
                )}
                autoComplete="off"
                {...fieldProps(field)}
                isReadOnly={isSaving}
              />
            )}
          </form.Field>
        )}
      </form.Subscribe>
    </Drawer>
  );
}
