import { revalidateLogic, useForm, useStore } from "@tanstack/react-form";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";
import {
  defineMessage,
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
import { Button } from "../../components/ui/button/button.tsx";
import { DecimalField } from "../../components/ui/decimal-field/decimal-field.tsx";
import { CloseButton } from "../../components/ui/dialog/close-button.tsx";
import type { LayerProps } from "../../components/ui/dialog/layer.tsx";
import { Drawer } from "../../components/ui/drawer/drawer.tsx";
import { OptionCards } from "../../components/ui/option-cards/option-cards.tsx";
import { TextField } from "../../components/ui/text-field/text-field.tsx";
import { useToast } from "../../components/ui/toast/toast.tsx";
import { useCreateWasteEntry } from "../../lib/api/generated/endpoints.ts";
import type {
  ErrorDetail,
  Outlet,
  Session,
  StockLevel,
} from "../../lib/api/generated/model/index.valibot.ts";
import { formatRupiah } from "../../lib/format.ts";
import { ItemPicker, missingItemMessage } from "./item-picker.tsx";
import {
  addQuantities,
  formatQuantity,
  quantityRefused,
  quantitySchema,
  stockValue,
} from "./quantity.ts";
import { reasonMessages } from "./reasons.ts";
import styles from "./stock.module.css";
import { levelQuery, readStockAgain, type StockItem } from "./stock-queries.ts";
import { StockWriteFailed } from "./stock-write-failed.tsx";
import { keepFromSaving, stockFailures, stockWrite } from "./stock-write.ts";
import { noteSchema } from "./texts.ts";

export const wasteMessage = defineMessage({
  id: "stock.waste.title",
  defaultMessage: "Catat terbuang",
});
const messages = defineMessages({
  item: { id: "stock.waste.item", defaultMessage: "Item" },
  anyQuantity: {
    id: "stock.waste.anyQuantity",
    defaultMessage: "Jumlah terbuang",
  },
  reason: { id: "stock.waste.reason", defaultMessage: "Alasan" },
  chooseReason: {
    id: "stock.waste.chooseReason",
    defaultMessage: "Pilih alasan.",
  },
  note: { id: "stock.waste.note", defaultMessage: "Catatan" },
  optionalNote: {
    id: "stock.waste.optionalNote",
    defaultMessage: "Catatan (opsional)",
  },
  notePlaceholder: {
    id: "stock.waste.notePlaceholder",
    defaultMessage: "Contoh: 1 karton lewat tanggal",
  },
  noteMissing: {
    id: "stock.waste.noteMissing",
    defaultMessage: "Tulis catatan untuk alasan Lainnya.",
  },
  loss: { id: "stock.waste.loss", defaultMessage: "Nilai yang hilang" },
  cancel: { id: "stock.waste.cancel", defaultMessage: "Batal" },
  notSaved: {
    id: "stock.waste.notSaved",
    defaultMessage: "Catatan terbuang belum tersimpan",
  },
  done: { id: "stock.waste.done", defaultMessage: "Terbuang tercatat" },
});
const messagesWithValues = defineMessages<{
  from: { outlet: string };
  current: { quantity: string; outlet: string };
  quantity: { unit: string };
  result: { quantity: string };
}>({
  from: {
    id: "stock.waste.from",
    defaultMessage: "Dari stok {outlet}.",
  },
  current: {
    id: "stock.waste.current",
    defaultMessage: "Stok sekarang {quantity} di {outlet}.",
  },
  quantity: {
    id: "stock.waste.quantity",
    defaultMessage: "Jumlah terbuang ({unit})",
  },
  result: {
    id: "stock.waste.result",
    defaultMessage: "Stok jadi {quantity}.",
  },
});

const reasons = [
  "expired",
  "spoiled",
  "damaged",
  "mistake",
  "staff_meal",
  "other",
] as const;

function wasteSchema(intl: IntlShape) {
  return v.pipe(
    v.object({
      item: v.custom<StockItem>(
        (item) => item !== null,
        intl.formatMessage(missingItemMessage),
      ),
      quantity: quantitySchema(intl),
      reason: v.picklist(reasons, intl.formatMessage(messages.chooseReason)),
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

type StockWasteProps = Pick<LayerProps, "onClose" | "returnFocusTo"> & {
  session: Session;
  /** Of the row that opened it. */
  level?: StockLevel;
  outlet: Outlet;
};

/** Takes from the stock of an item what nobody can sell or use any more. */
export function StockWaste({
  session,
  level,
  outlet,
  onClose,
  returnFocusTo,
}: StockWasteProps) {
  const intl = useIntl();
  const queryClient = useQueryClient();
  const showToast = useToast();
  const formRef = useRef<HTMLFormElement>(null);
  const [failure, setFailure] = useState<Error | null>(null);
  // The same for every try. The API knows a repeat by it, so an answer that got
  // lost never takes from the stock twice.
  const [id] = useState(() => crypto.randomUUID());
  const [defaultValues] = useState(() => ({
    item: level
      ? { id: level.itemId, name: level.itemName, secondary: level.unit }
      : (null as StockItem | null),
    quantity: "",
    reason: null as string | null,
    note: "",
  }));
  const create = useCreateWasteEntry({ mutation: stockWrite(queryClient) });
  const schema = wasteSchema(intl);
  const form = useForm({
    defaultValues,
    validationLogic: revalidateLogic(),
    validators: { onDynamic: schema },
    onSubmitInvalid: ({ formApi }) =>
      focusFirstInvalidField(formRef.current, formApi),
    onSubmit: async ({ value, formApi }) => {
      const { item, ...waste } = v.parse(schema, value);
      try {
        await create.mutateAsync({
          outletId: outlet.id,
          data: { id, itemId: item.id, ...waste },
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
  const { item, quantity, reason } = useStore(
    form.store,
    ({ values }) => values,
  );
  const isSaving = create.isPending;

  const stock = useQuery({
    ...levelQuery(outlet.id, item?.id ?? ""),
    enabled: item !== null,
    placeholderData: item?.id === level?.itemId ? level : undefined,
  });
  // An item that never came in has no level yet.
  const onHand =
    stock.data === undefined ? undefined : (stock.data?.onHand ?? "0");
  const averageCost = stock.data?.averageCostAmount ?? "0";
  const typed = v.safeParse(quantitySchema(intl), quantity);
  const lost = typed.success ? typed.output : undefined;

  function toRefusedField({ code, field }: ErrorDetail) {
    if (field === "itemId") {
      const message = stockFailures(intl)[code];
      return message === undefined ? undefined : { name: "item", message };
    }
    if (field === "quantity") {
      return { name: field, message: quantityRefused(intl) };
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

  /** Always with the outlet, because the drawer covers the one of the page. */
  function describeStock() {
    return item && onHand !== undefined
      ? intl.formatMessage(messagesWithValues.current, {
          quantity: formatQuantity(intl, onHand, item.secondary),
          outlet: outlet.name,
        })
      : intl.formatMessage(messagesWithValues.from, { outlet: outlet.name });
  }

  /** Only when more went than there was, which the API takes all the same. */
  function describeShortage() {
    if (!item || onHand === undefined || lost === undefined) return undefined;
    // The stock of now can be the one after a try that got no answer.
    if (create.isError) return undefined;
    const left = addQuantities(onHand, `-${lost}`);
    if (!left.startsWith("-")) return undefined;
    return intl.formatMessage(messagesWithValues.result, {
      quantity: formatQuantity(intl, left, item.secondary),
    });
  }

  return (
    <Drawer
      title={intl.formatMessage(wasteMessage)}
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
        <StockWriteFailed
          error={failure}
          session={session}
          title={intl.formatMessage(messages.notSaved)}
          outletId={outlet.id}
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
            <FormattedMessage {...wasteMessage} />
          </Button>
        </>
      }
    >
      <div className={styles.fields} onKeyDown={keepFromSaving}>
        <form.Field name="item">
          {(field) => (
            <ItemPicker
              label={intl.formatMessage(messages.item)}
              description={describeStock()}
              session={session}
              outletId={outlet.id}
              autoFocus={level === undefined}
              {...fieldProps(field)}
              isReadOnly={isSaving}
            />
          )}
        </form.Field>
        <form.Field name="quantity">
          {(field) => (
            <DecimalField
              label={
                item
                  ? intl.formatMessage(messagesWithValues.quantity, {
                      unit: item.secondary,
                    })
                  : intl.formatMessage(messages.anyQuantity)
              }
              description={describeShortage()}
              hasThousands
              autoFocus={level !== undefined}
              {...fieldProps(field)}
              isReadOnly={isSaving}
            />
          )}
        </form.Field>
        <form.Field name="reason">
          {(field) => (
            <OptionCards
              label={intl.formatMessage(messages.reason)}
              options={reasons.map((each) => ({
                id: each,
                title: intl.formatMessage(reasonMessages[each]),
              }))}
              {...fieldProps(field)}
              isReadOnly={isSaving}
            />
          )}
        </form.Field>
        <form.Field name="note">
          {(field) => (
            <TextField
              label={intl.formatMessage(
                reason === "other" ? messages.note : messages.optionalNote,
              )}
              placeholder={intl.formatMessage(messages.notePlaceholder)}
              {...fieldProps(field)}
              isReadOnly={isSaving}
            />
          )}
        </form.Field>
      </div>
      {/* 0 means that nothing was bought yet, and a role without the right to
          costs gets none. */}
      {lost !== undefined && Number(averageCost) > 0 && (
        <p className={styles.loss}>
          <span className={`lumio-text-body-m ${styles.itemDetail}`}>
            <FormattedMessage {...messages.loss} />
          </span>
          <span className="lumio-text-title-m">
            {formatRupiah(
              intl,
              stockValue([{ onHand: lost, averageCostAmount: averageCost }]),
            )}
          </span>
        </p>
      )}
    </Drawer>
  );
}
