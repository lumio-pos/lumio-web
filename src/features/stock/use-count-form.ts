import { revalidateLogic, useForm, useStore } from "@tanstack/react-form";
import { useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { flushSync } from "react-dom";
import { defineMessage, type IntlShape, useIntl } from "react-intl";
import * as v from "valibot";
import { focusFirstInvalidField } from "../../components/form/focus-field.ts";
import {
  refusedTextMessage,
  showRefusal,
} from "../../components/form/show-refusal.ts";
import { useCreateStockCount } from "../../lib/api/generated/endpoints.ts";
import type {
  ErrorDetail,
  Outlet,
  Session,
  StockCount,
  StockCountCreate,
} from "../../lib/api/generated/model/index.valibot.ts";
import { ApiError } from "../../lib/api/request.ts";
import { useDraft, useKeepDraft } from "../../lib/drafts.ts";
import {
  type CountLine,
  countSchema,
  type CountValues,
  sumUp,
} from "./count.ts";
import { quantityRefused } from "./quantity.ts";
import { stockFailures, stockWrite } from "./stock-write.ts";
import { useCountLines } from "./use-count-lines.ts";

const refusedItemMessage = defineMessage<{ reason: string }>({
  id: "stock.count.refusedItem",
  defaultMessage: "{reason} Kosongkan jumlahnya untuk melanjutkan.",
});

export type CountFormOptions = {
  session: Session;
  /** That of the address. The draft belongs to it. */
  addressOutletId: string | undefined;
  /** Those that the person can choose. */
  outlets: Outlet[];
  /** The one that the form starts with. */
  outlet: Outlet;
  /** Only while the person is still on the page. */
  onSaved: (count: StockCount) => void;
};

type Draft = {
  id: string;
  values: CountValues;
  /** The outlet of a try that got no answer, which can be stored there. */
  storedAt?: string;
};

/** The values, checks and answers of a stock count. */
export function useCountForm({
  session,
  addressOutletId,
  outlets,
  outlet,
  onSaved,
}: CountFormOptions) {
  const intl = useIntl();
  const queryClient = useQueryClient();
  const formRef = useRef<HTMLFormElement>(null);
  const [search, setSearch] = useState("");
  const [searchRound, setSearchRound] = useState(0);
  const [failure, setFailure] = useState<Error | null>(null);
  /** What is sent when the person says yes to the question. */
  const [question, setQuestion] = useState<{
    outletId: string;
    data: StockCountCreate;
  }>();
  const create = useCreateStockCount({ mutation: stockWrite(queryClient) });

  const { accountId } = session;
  const draftName = `count/${addressOutletId ?? ""}`;
  const draft = useDraft<Draft>(accountId, draftName);
  const [start] = useState<Draft>(() =>
    // The account can have lost the outlet of its draft in the meantime.
    draft && outlets.some((each) => each.id === draft.values.outletId)
      ? draft
      : {
          // The same for every try. The API knows a repeat by it, so an answer
          // that got lost never applies the count twice.
          id: crypto.randomUUID(),
          values: { outletId: outlet.id, name: "", counted: {} },
        },
  );
  const { id } = start;
  const [storedAt, setStoredAt] = useState(start.storedAt);

  // Asked at every check, because the lines follow the outlet of the form.
  const schema = v.lazy(() => countSchema(intl, lines ?? []));
  const form = useForm({
    defaultValues: start.values,
    validationLogic: revalidateLogic(),
    validators: { onDynamic: schema },
    onSubmitInvalid: ({ formApi }) => {
      showAllLines();
      focusFirstInvalidField(formRef.current, formApi);
    },
    onSubmit: ({ value }) => {
      const { outletId, name, counted } = v.parse(schema, value);
      setQuestion({ outletId, data: { id, name, lines: counted } });
      // To count takes a while, and the outlet can have sold in the meantime.
      void stock.readLevelsAgain();
    },
  });
  const outletId = useStore(form.store, ({ values }) => values.outletId);
  const typedIds = useStore(form.store, ({ values }) =>
    Object.keys(values.counted).join(),
  );
  const stock = useCountLines(session, outletId, typedIds);
  const lines: CountLine[] | undefined = stock.lines;
  useKeepDraft(accountId, draftName, (): Draft => ({
    id,
    values: form.state.values,
    storedAt,
  }));

  /** At once, because a line that the search leaves out takes no focus. */
  function showAllLines() {
    flushSync(() => {
      setSearch("");
      // A new field, because the old one still sends what was just typed.
      setSearchRound((round) => round + 1);
    });
  }

  function submit() {
    // The page says why there is nothing to count.
    if (form.state.isSubmitting || !lines?.length) return;
    setFailure(null);
    // The other outlet may not have the line that lacked something, and TanStack
    // Form sends nothing while one has an error.
    form.setErrorMap({ onDynamic: { fields: {} } });
    void form.handleSubmit();
  }

  async function apply() {
    if (!question) return;
    try {
      const { result } = await create.mutateAsync(question);
      // Gone when the session has ended in the meantime.
      if (formRef.current) onSaved(result);
    } catch (error) {
      if (error instanceof ApiError && error.isWithoutClearAnswer) {
        setStoredAt((first) => first ?? question.outletId);
      }
      // Nothing behind the question takes the focus.
      flushSync(() => setQuestion(undefined));
      showAllLines();
      const isOnField = showRefusal(formRef.current, form, error, (detail) =>
        toRefusedField(intl, detail, question.data.lines),
      );
      if (!isOnField) setFailure(error as Error);
    }
  }

  return {
    form,
    formRef,
    stock,
    search,
    searchRound,
    setSearch,
    submit,
    failure,
    storedAt,
    question: question && {
      count: question.data.lines.length,
      // Not what it was before the question, because the stock is read again.
      cost: sumUp(lines ?? [], form.state.values.counted).cost,
      isPending: create.isPending,
      apply: () => void apply(),
      close: () => setQuestion(undefined),
    },
  };
}

export type CountFormApi = ReturnType<typeof useCountForm>["form"];

/** The API counts the lines that it got. */
function toRefusedField(
  intl: IntlShape,
  { code, field }: ErrorDetail,
  sent: StockCountCreate["lines"],
) {
  if (field === "name") {
    return { name: field, message: intl.formatMessage(refusedTextMessage) };
  }
  const [, index, part] = /^lines\.(\d+)\.(\w+)$/.exec(field) ?? [];
  const name = `counted.${sent[Number(index)]?.itemId}`;
  if (part === "countedQuantity") {
    return { name, message: quantityRefused(intl) };
  }
  const reason = stockFailures(intl)[code];
  if (part !== "itemId" || reason === undefined) return undefined;
  return { name, message: intl.formatMessage(refusedItemMessage, { reason }) };
}
