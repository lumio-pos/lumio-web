import { revalidateLogic, useForm } from "@tanstack/react-form";
import { useQuery } from "@tanstack/react-query";
import type { RefObject } from "react";
import { useIntl } from "react-intl";
import * as v from "valibot";
import { focusFirstInvalidField } from "../../../components/form/focus-field.ts";
import {
  getItem,
  getSale,
  useListOutletTenders,
  useListShifts,
} from "../../../lib/api/generated/endpoints.ts";
import type {
  RefundCreate,
  Sale,
  Session,
} from "../../../lib/api/generated/model/index.valibot.ts";
import { nullOn } from "../../../lib/api/null-on.ts";
import { hasFailed, isLoading, useRetry } from "../../../lib/query-state.ts";
import {
  newRefundInput,
  type RefundChoices,
  refundSchema,
} from "./refund-input.ts";
import { refundLines, type SaleKinds } from "./refund-rules.ts";

/** The receipt of the page and what a refund of it can choose from. */
export function useRefundChoices(session: Session, shown: Sale) {
  const { id, outletId, soldAt } = shown;
  const serviceIds = [
    ...new Set(
      shown.lines
        .filter(({ isPassThrough }) => isPassThrough)
        .map(({ itemId }) => itemId),
    ),
  ];
  const needsSaleKinds =
    serviceIds.length > 0 && session.permissions.includes("catalogue.view");
  const canSeeTenders = session.permissions.includes("selling-settings.view");
  const canSeeShifts = session.permissions.includes("shifts.view");

  // Read once for each time the form opens, and out of reach of what is read
  // again after a write or when the person comes back. The amounts and the id of
  // the refund follow from it, so a refund that somebody else stored since then
  // is refused and not paid on top.
  const sale = useQuery({
    queryKey: ["refund form", id],
    queryFn: async ({ signal }) => (await getSale(id, { signal })).result,
    staleTime: Infinity,
    gcTime: 0,
  });
  // Not from the answers of the product pages, which can be old ones.
  const saleKinds = useQuery({
    queryKey: ["refund form", id, "sale kinds"],
    queryFn: ({ signal }) => readSaleKinds(serviceIds, soldAt, signal),
    enabled: needsSaleKinds,
    staleTime: Infinity,
    gcTime: 0,
  });
  const tenders = useListOutletTenders(
    outletId,
    { pageSize: 200 },
    {
      query: {
        enabled: canSeeTenders,
        staleTime: 0,
        select: ({ result }) => result,
      },
    },
  );
  const shifts = useListShifts(
    { outletId, status: "open", limit: 200 },
    {
      query: {
        enabled: canSeeShifts,
        staleTime: 0,
        select: ({ result }) => result,
      },
    },
  );

  const queries = [
    sale,
    ...(needsSaleKinds ? [saleKinds] : []),
    ...(canSeeTenders ? [tenders] : []),
    ...(canSeeShifts ? [shifts] : []),
  ];
  const { retry } = useRetry(queries);
  const latest = sale.data ?? shown;
  const choices: RefundChoices = {
    sale: latest,
    lines: refundLines(latest, saleKinds.data ?? {}),
    tenders: tenders.data ?? tendersOf(shown),
    shifts: shifts.data ?? [],
  };
  return {
    choices,
    canSeeShifts,
    isPending: queries.some(isLoading),
    hasFailed: queries.some(hasFailed),
    error: queries.find(({ error }) => error)?.error ?? null,
    isRetrying: queries.some(({ isFetching }) => isFetching),
    retry,
    readSaleAgain: sale.refetch,
  };
}

/**
 * Leaves out an item that is gone or that the person may no longer see. One that
 * changed after the sale too: it can have been a cash withdrawal at that time,
 * and the item does not say what changed.
 */
async function readSaleKinds(
  itemIds: string[],
  soldAt: string,
  signal: AbortSignal,
): Promise<SaleKinds> {
  const items = await Promise.all(
    itemIds.map((itemId) =>
      nullOn("E-210009", nullOn("E-110011", getItem(itemId, { signal }))),
    ),
  );
  return Object.fromEntries(
    items
      .flatMap((item) => (item ? [item.result] : []))
      .filter(({ updatedAt }) => Date.parse(updatedAt) <= Date.parse(soldAt))
      .map(({ id, saleKind }) => [id, saleKind]),
  );
}

/** For a person who may not see those of the outlet. */
function tendersOf({ tenders }: Sale): RefundChoices["tenders"] {
  // One payment can be split over two cards of the same tender.
  const byId = new Map(
    tenders.map(({ tenderId: id, kind, name }) => [id, { id, kind, name }]),
  );
  return [...byId.values()];
}

type RefundFormOptions = {
  choices: RefundChoices;
  formRef: RefObject<HTMLFormElement | null>;
  onSubmit: (refund: Omit<RefundCreate, "id">) => Promise<void>;
};

export function useRefundForm({
  choices,
  formRef,
  onSubmit,
}: RefundFormOptions) {
  const intl = useIntl();
  const schema = refundSchema(intl, choices);
  return useForm({
    // They follow the lists until the person changes something.
    defaultValues: newRefundInput(choices),
    validationLogic: revalidateLogic(),
    validators: { onDynamic: schema },
    onSubmitInvalid: ({ formApi }) =>
      focusFirstInvalidField(formRef.current, formApi),
    onSubmit: ({ value }) => onSubmit(v.parse(schema, value)),
  });
}

export type RefundForm = ReturnType<typeof useRefundForm>;
