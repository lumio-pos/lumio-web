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
import { DecimalField } from "../../components/ui/decimal-field/decimal-field.tsx";
import { CloseButton } from "../../components/ui/dialog/close-button.tsx";
import { Dialog } from "../../components/ui/dialog/dialog.tsx";
import type { LayerProps } from "../../components/ui/dialog/layer.tsx";
import { useToast } from "../../components/ui/toast/toast.tsx";
import { useSetLowStockThreshold } from "../../lib/api/generated/endpoints.ts";
import type {
  ErrorDetail,
  Outlet,
  Session,
  StockLevel,
} from "../../lib/api/generated/model/index.valibot.ts";
import { formatDecimal } from "../../lib/decimal.ts";
import {
  formatQuantity,
  optionalQuantitySchema,
  quantityRefused,
} from "./quantity.ts";
import { readStockAgain } from "./stock-queries.ts";
import { stockFailures, stockWrite } from "./stock-write.ts";

const messages = defineMessages({
  helper: {
    id: "stock.threshold.helper",
    defaultMessage:
      "Aplikasi Owner memberi notifikasi saat stok turun ke angka ini. Kosongkan untuk mematikan.",
  },
  cancel: { id: "stock.threshold.cancel", defaultMessage: "Batal" },
  save: { id: "stock.threshold.save", defaultMessage: "Simpan" },
  notSaved: {
    id: "stock.threshold.notSaved",
    defaultMessage: "Batas menipis belum tersimpan",
  },
  done: {
    id: "stock.threshold.done",
    defaultMessage: "Batas menipis disimpan",
  },
});
const messagesWithValues = defineMessages<{
  title: { item: string };
  current: { quantity: string; outlet: string };
  label: { unit: string };
}>({
  title: {
    id: "stock.threshold.title",
    defaultMessage: "Batas menipis {item}",
  },
  current: {
    id: "stock.threshold.current",
    defaultMessage: "Stok sekarang {quantity} di {outlet}.",
  },
  label: {
    id: "stock.threshold.label",
    defaultMessage: "Ingatkan saat stok tinggal ({unit})",
  },
});

type StockThresholdProps = Pick<LayerProps, "onClose" | "returnFocusTo"> & {
  session: Session;
  level: StockLevel;
  outlet: Outlet;
};

/** From how much on the stock of an item counts as low. */
export function StockThreshold({
  session,
  level,
  outlet,
  onClose,
  returnFocusTo,
}: StockThresholdProps) {
  const intl = useIntl();
  const queryClient = useQueryClient();
  const showToast = useToast();
  const formRef = useRef<HTMLFormElement>(null);
  const [failure, setFailure] = useState<Error | null>(null);
  const save = useSetLowStockThreshold({
    mutation: stockWrite(queryClient, outlet.id),
  });
  const { itemId, itemName, unit, onHand, lowStockThreshold: saved } = level;
  const schema = v.object({ lowStockThreshold: optionalQuantitySchema(intl) });
  const form = useForm({
    defaultValues: {
      lowStockThreshold: saved === null ? "" : formatDecimal(intl, saved),
    },
    validationLogic: revalidateLogic(),
    validators: { onDynamic: schema },
    onSubmitInvalid: ({ formApi }) =>
      focusFirstInvalidField(formRef.current, formApi),
    onSubmit: async ({ value, formApi }) => {
      const data = v.parse(schema, value);
      // After a first try nobody knows what is saved.
      if (save.isIdle && data.lowStockThreshold === saved) return onClose();
      try {
        await save.mutateAsync({ outletId: outlet.id, itemId, data });
        showToast(intl.formatMessage(messages.done));
        onClose();
      } catch (error) {
        if (!showRefusal(formRef.current, formApi, error, toRefusedField)) {
          setFailure(error as Error);
        }
      }
    },
  });

  function toRefusedField({ field }: ErrorDetail) {
    if (field !== "lowStockThreshold") return undefined;
    return { name: field, message: quantityRefused(intl) };
  }

  return (
    <Dialog
      title={intl.formatMessage(messagesWithValues.title, { item: itemName })}
      subtitle={intl.formatMessage(messagesWithValues.current, {
        quantity: formatQuantity(intl, onHand, unit),
        outlet: outlet.name,
      })}
      formRef={formRef}
      isBusy={save.isPending}
      onClose={() => {
        // A write that got no answer can arrive later than this one did.
        if (save.isError) void readStockAgain(queryClient, outlet.id);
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
          <Button type="submit" isPending={save.isPending}>
            <FormattedMessage {...messages.save} />
          </Button>
        </>
      }
    >
      <form.Field name="lowStockThreshold">
        {(field) => (
          <DecimalField
            label={intl.formatMessage(messagesWithValues.label, { unit })}
            description={intl.formatMessage(messages.helper)}
            hasThousands
            autoFocus
            {...fieldProps(field)}
            isReadOnly={save.isPending}
          />
        )}
      </form.Field>
    </Dialog>
  );
}
