import { revalidateLogic, useForm } from "@tanstack/react-form";
import { useRef, useState } from "react";
import { defineMessages, type IntlShape, useIntl } from "react-intl";
import * as v from "valibot";
import { focusFirstInvalidField } from "../../components/form/focus-field.ts";
import {
  refusedTextMessage,
  showRefusal,
} from "../../components/form/show-refusal.ts";
import type {
  ErrorDetail,
  Outlet,
  StockReceiptCreate,
} from "../../lib/api/generated/model/index.valibot.ts";
import { ApiError } from "../../lib/api/request.ts";
import { useDraft, useKeepDraft } from "../../lib/drafts.ts";
import { type DeliveryValues, deliverySchema, newLine } from "./delivery.ts";
import { takenItemMessage } from "./item-picker.tsx";
import { quantityRefused } from "./quantity.ts";
import { stockFailures } from "./stock-write.ts";

const messages = defineMessages({
  refusedTotal: {
    id: "stock.goodsIn.refusedTotal",
    defaultMessage: "Harga ini tidak bisa dicatat. Periksa lagi.",
  },
});

type GoodsInFormOptions = {
  accountId: string;
  /** That of the address. The draft belongs to it. */
  addressOutletId: string | undefined;
  /** Those that the person can choose. */
  outlets: Outlet[];
  /** The one that the form starts with. */
  outlet: Outlet;
  save: (write: {
    outletId: string;
    data: StockReceiptCreate;
  }) => Promise<unknown>;
  onSaved: (outletId: string) => void;
};

type Draft = {
  id: string;
  values: DeliveryValues;
  /** The outlet of a try that got no answer, which can be stored there. */
  storedAt?: string;
};

/** The values, checks and answers of the form for goods that came in. */
export function useGoodsInForm({
  accountId,
  addressOutletId,
  outlets,
  outlet,
  save,
  onSaved,
}: GoodsInFormOptions) {
  const intl = useIntl();
  const formRef = useRef<HTMLFormElement>(null);
  const [failure, setFailure] = useState<Error | null>(null);
  const draftName = `goods-in/${addressOutletId ?? ""}`;
  const draft = useDraft<Draft>(accountId, draftName);
  const [start] = useState<Draft>(() =>
    // The account can have lost the outlet of its draft in the meantime.
    draft && outlets.some((each) => each.id === draft.values.outletId)
      ? draft
      : {
          // The same for every try. The API knows a repeat by it, so an answer
          // that got lost never enters the goods twice.
          id: crypto.randomUUID(),
          values: {
            outletId: outlet.id,
            reference: "",
            note: "",
            lines: [newLine()],
          },
        },
  );
  const { id } = start;
  const [storedAt, setStoredAt] = useState(start.storedAt);
  const schema = deliverySchema(intl);
  const form = useForm({
    defaultValues: start.values,
    validationLogic: revalidateLogic(),
    validators: { onDynamic: schema },
    onSubmitInvalid: ({ formApi }) =>
      focusFirstInvalidField(formRef.current, formApi),
    onSubmit: async ({ value, formApi }) => {
      const { outletId, lines, ...texts } = v.parse(schema, value);
      const filled = lines.flatMap((line, index) =>
        line ? [{ line, index }] : [],
      );
      try {
        await save({
          outletId,
          data: { id, ...texts, lines: filled.map(({ line }) => line) },
        });
        // Gone when the session has ended in the meantime.
        if (formRef.current) onSaved(outletId);
      } catch (error) {
        if (error instanceof ApiError && error.isWithoutClearAnswer) {
          setStoredAt((first) => first ?? outletId);
        }
        const isOnField = showRefusal(
          formRef.current,
          formApi,
          error,
          (detail) =>
            toRefusedField(
              intl,
              detail,
              filled.map(({ index }) => index),
            ),
        );
        if (!isOnField) setFailure(error as Error);
      }
    },
  });
  useKeepDraft(accountId, draftName, (): Draft => ({
    id,
    values: form.state.values,
    storedAt,
  }));

  function submit() {
    if (form.state.isSubmitting) return;
    setFailure(null);
    void form.handleSubmit();
  }

  return { form, formRef, failure, storedAt, submit };
}

export type GoodsInFormApi = ReturnType<typeof useGoodsInForm>["form"];

/**
 * The API counts the lines that it got, without the empty ones. `places` are
 * those of its lines in the form.
 */
function toRefusedField(
  intl: IntlShape,
  { code, field }: ErrorDetail,
  places: number[],
) {
  if (field === "reference" || field === "note") {
    return { name: field, message: intl.formatMessage(refusedTextMessage) };
  }
  const [, index, part] = /^lines\.(\d+)\.(\w+)$/.exec(field) ?? [];
  const line = `lines[${places[Number(index)]}]`;
  if (part === "quantity") {
    return { name: `${line}.quantity`, message: quantityRefused(intl) };
  }
  if (part === "unitCostAmount") {
    return {
      name: `${line}.total`,
      message: intl.formatMessage(messages.refusedTotal),
    };
  }
  const message =
    code === "E-220006"
      ? intl.formatMessage(takenItemMessage)
      : stockFailures(intl)[code];
  if (part !== "itemId" || message === undefined) return undefined;
  return { name: `${line}.item`, message };
}
