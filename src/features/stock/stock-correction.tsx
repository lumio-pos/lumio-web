import { revalidateLogic, useForm, useStore } from "@tanstack/react-form";
import { useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";
import {
  defineMessages,
  FormattedMessage,
  type IntlShape,
  useIntl,
} from "react-intl";
import * as v from "valibot";
import { fieldProps } from "../../components/form/field-props.ts";
import { focusFirstInvalidField } from "../../components/form/focus-field.ts";
import {
  refusedTextMessage,
  showRefusal,
} from "../../components/form/show-refusal.ts";
import { SaveFailed } from "../../components/save-failed.tsx";
import { Button } from "../../components/ui/button/button.tsx";
import { DecimalField } from "../../components/ui/decimal-field/decimal-field.tsx";
import { CloseButton } from "../../components/ui/dialog/close-button.tsx";
import type { LayerProps } from "../../components/ui/dialog/layer.tsx";
import { Drawer } from "../../components/ui/drawer/drawer.tsx";
import { OptionCards } from "../../components/ui/option-cards/option-cards.tsx";
import { SelectField } from "../../components/ui/select-field/select-field.tsx";
import { TextField } from "../../components/ui/text-field/text-field.tsx";
import { useToast } from "../../components/ui/toast/toast.tsx";
import { useCreateStockAdjustment } from "../../lib/api/generated/endpoints.ts";
import type {
  ErrorDetail,
  Outlet,
  Session,
  StockLevel,
} from "../../lib/api/generated/model/index.valibot.ts";
import {
  addQuantities,
  formatQuantity,
  quantityRefused,
  quantitySchema,
} from "./quantity.ts";
import styles from "./stock.module.css";
import { readStockAgain } from "./stock-queries.ts";
import { stockFailures, stockWrite } from "./stock-write.ts";
import { noteSchema } from "./texts.ts";

const messages = defineMessages({
  title: { id: "stock.correction.title", defaultMessage: "Koreksi stok" },
  change: { id: "stock.correction.change", defaultMessage: "Ubah stok" },
  add: { id: "stock.correction.add", defaultMessage: "Tambah" },
  remove: { id: "stock.correction.remove", defaultMessage: "Kurangi" },
  chooseChange: {
    id: "stock.correction.chooseChange",
    defaultMessage: "Pilih tambah atau kurangi.",
  },
  reason: { id: "stock.correction.reason", defaultMessage: "Alasan" },
  chooseReason: {
    id: "stock.correction.chooseReason",
    defaultMessage: "Pilih alasan.",
  },
  reasonHelper: {
    id: "stock.correction.reasonHelper",
    defaultMessage:
      "Stok awal, Salah hitung, atau Lainnya (wajib isi catatan).",
  },
  openingBalance: {
    id: "stock.correction.openingBalance",
    defaultMessage: "Stok awal",
  },
  miscount: {
    id: "stock.correction.miscount",
    defaultMessage: "Salah hitung",
  },
  other: { id: "stock.correction.other", defaultMessage: "Lainnya" },
  note: { id: "stock.correction.note", defaultMessage: "Catatan" },
  optionalNote: {
    id: "stock.correction.optionalNote",
    defaultMessage: "Catatan (opsional)",
  },
  notePlaceholder: {
    id: "stock.correction.notePlaceholder",
    defaultMessage: "Contoh: timbangan kemarin salah",
  },
  noteMissing: {
    id: "stock.correction.noteMissing",
    defaultMessage: "Tulis catatan untuk alasan Lainnya.",
  },
  costStays: {
    id: "stock.correction.costStays",
    defaultMessage:
      "Koreksi tidak mengubah biaya rata-rata. Untuk barang yang baru dibeli, pakai Barang masuk.",
  },
  cancel: { id: "stock.correction.cancel", defaultMessage: "Batal" },
  save: { id: "stock.correction.save", defaultMessage: "Simpan koreksi" },
  notSaved: {
    id: "stock.correction.notSaved",
    defaultMessage: "Koreksi belum tersimpan",
  },
  done: { id: "stock.correction.done", defaultMessage: "Stok dikoreksi" },
});
const messagesWithValues = defineMessages<{
  recorded: { quantity: string; outlet: string };
  quantity: { unit: string };
  result: { quantity: string };
}>({
  recorded: {
    id: "stock.correction.recorded",
    defaultMessage: "Stok tercatat {quantity} di {outlet}",
  },
  quantity: {
    id: "stock.correction.quantity",
    defaultMessage: "Jumlah ({unit})",
  },
  result: {
    id: "stock.correction.result",
    defaultMessage: "Stok jadi {quantity}.",
  },
});

const newCorrection = {
  change: null as string | null,
  quantity: "",
  reason: null as string | null,
  note: "",
};

function correctionSchema(intl: IntlShape) {
  return v.pipe(
    v.object({
      change: v.picklist(
        ["add", "remove"],
        intl.formatMessage(messages.chooseChange),
      ),
      quantity: quantitySchema(intl),
      reason: v.picklist(
        ["opening_balance", "correction", "other"],
        intl.formatMessage(messages.chooseReason),
      ),
      note: noteSchema(intl),
    }),
    v.forward(
      v.partialCheck(
        [["reason"], ["note"]],
        ({ reason, note }) => reason !== "other" || note !== null,
        intl.formatMessage(messages.noteMissing),
      ),
      ["note"],
    ),
  );
}

type StockCorrectionProps = Pick<LayerProps, "onClose" | "returnFocusTo"> & {
  session: Session;
  level: StockLevel;
  outlet: Outlet;
};

/** Adds to the stock of an item or takes from it, without a new cost. */
export function StockCorrection({
  session,
  level,
  outlet,
  onClose,
  returnFocusTo,
}: StockCorrectionProps) {
  const intl = useIntl();
  const queryClient = useQueryClient();
  const showToast = useToast();
  const formRef = useRef<HTMLFormElement>(null);
  const [failure, setFailure] = useState<Error | null>(null);
  // The same for every try. The API knows a repeat by it, so an answer that got
  // lost never changes the stock twice.
  const [id] = useState(() => crypto.randomUUID());
  const create = useCreateStockAdjustment({
    mutation: stockWrite(queryClient, outlet.id),
  });
  const { itemId, itemName, unit, onHand } = level;
  const schema = correctionSchema(intl);
  const form = useForm({
    defaultValues: newCorrection,
    validationLogic: revalidateLogic(),
    validators: { onDynamic: schema },
    onSubmitInvalid: ({ formApi }) =>
      focusFirstInvalidField(formRef.current, formApi),
    onSubmit: async ({ value, formApi }) => {
      const { change, quantity, reason, note } = v.parse(schema, value);
      const quantityDelta = change === "add" ? quantity : `-${quantity}`;
      try {
        await create.mutateAsync({
          outletId: outlet.id,
          data: { id, itemId, quantityDelta, reason, note },
        });
        showToast(intl.formatMessage(messages.done));
        onClose();
      } catch (error) {
        if (!showRefusal(formRef.current, formApi, error, toRefusedField)) {
          setFailure(error as Error);
        }
      }
    },
  });
  const isDirty = useStore(form.store, (state) => !state.isDefaultValue);
  const isSaving = create.isPending;

  function toRefusedField({ code, field }: ErrorDetail) {
    if (field === "quantityDelta") {
      return { name: "quantity", message: quantityRefused(intl) };
    }
    if (field === "reason") {
      return {
        name: field,
        message: intl.formatMessage(messages.chooseReason),
      };
    }
    if (field !== "note") return undefined;
    return {
      name: field,
      message: intl.formatMessage(
        code === "E-220005" ? messages.noteMissing : refusedTextMessage,
      ),
    };
  }

  function describeResult(change: string | null, typed: string) {
    const read = v.safeParse(quantitySchema(intl), typed);
    if (!read.success || change === null) return undefined;
    const delta = change === "add" ? read.output : `-${read.output}`;
    return intl.formatMessage(messagesWithValues.result, {
      quantity: formatQuantity(intl, addQuantities(onHand, delta), unit),
    });
  }

  return (
    <Drawer
      title={intl.formatMessage(messages.title)}
      formRef={formRef}
      isDirty={isDirty}
      isBusy={isSaving}
      onClose={() => {
        // A write that got no answer can arrive later than this one did.
        if (create.isError) void readStockAgain(queryClient, outlet.id);
        onClose();
      }}
      returnFocusTo={returnFocusTo}
      banner={
        <SaveFailed
          error={failure}
          session={session}
          title={intl.formatMessage(messages.notSaved)}
          messages={stockFailures(intl)}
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
      <div className={styles.itemBox}>
        <p className={`lumio-text-label ${styles.itemName}`}>{itemName}</p>
        <p className={`lumio-text-body-m ${styles.itemDetail}`}>
          <FormattedMessage
            {...messagesWithValues.recorded}
            values={{
              quantity: formatQuantity(intl, onHand, unit),
              outlet: outlet.name,
            }}
          />
        </p>
      </div>
      <form.Field name="change">
        {(field) => (
          <OptionCards
            label={intl.formatMessage(messages.change)}
            options={[
              { id: "add", title: intl.formatMessage(messages.add) },
              { id: "remove", title: intl.formatMessage(messages.remove) },
            ]}
            {...fieldProps(field)}
            isReadOnly={isSaving}
          />
        )}
      </form.Field>
      <form.Field name="quantity">
        {(field) => (
          <form.Subscribe selector={(state) => state.values.change}>
            {(change) => (
              <DecimalField
                label={intl.formatMessage(messagesWithValues.quantity, {
                  unit,
                })}
                description={describeResult(change, field.state.value)}
                hasThousands
                {...fieldProps(field)}
                isReadOnly={isSaving}
              />
            )}
          </form.Subscribe>
        )}
      </form.Field>
      <form.Field name="reason">
        {(field) => (
          <SelectField
            label={intl.formatMessage(messages.reason)}
            description={intl.formatMessage(messages.reasonHelper)}
            options={[
              {
                id: "opening_balance",
                name: intl.formatMessage(messages.openingBalance),
              },
              {
                id: "correction",
                name: intl.formatMessage(messages.miscount),
              },
              { id: "other", name: intl.formatMessage(messages.other) },
            ]}
            {...fieldProps(field)}
            isReadOnly={isSaving}
          />
        )}
      </form.Field>
      <form.Subscribe selector={(state) => state.values.reason === "other"}>
        {(isRequired) => (
          <form.Field name="note">
            {(field) => (
              <TextField
                label={intl.formatMessage(
                  isRequired ? messages.note : messages.optionalNote,
                )}
                placeholder={intl.formatMessage(messages.notePlaceholder)}
                {...fieldProps(field)}
                isReadOnly={isSaving}
              />
            )}
          </form.Field>
        )}
      </form.Subscribe>
      <p className={`lumio-text-caption ${styles.caption}`}>
        <FormattedMessage {...messages.costStays} />
      </p>
    </Drawer>
  );
}
