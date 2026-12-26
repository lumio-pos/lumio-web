import { useMutation, useQueryClient } from "@tanstack/react-query";
import { defineMessage, defineMessages, type IntlShape } from "react-intl";
import {
  createItem,
  getItem,
  listItems,
  updateItem,
} from "../../lib/api/generated/endpoints.ts";
import type {
  ItemCreate,
  ItemInput,
} from "../../lib/api/generated/model/index.valibot.ts";
import { invalidateReads } from "../../lib/api/invalidate.ts";
import { ApiError, type ErrorCode } from "../../lib/api/request.ts";
import { itemInput } from "./inputs.ts";
import { isService } from "./product-fields.ts";
import { itemQuery } from "./queries.ts";

const messages = defineMessages({
  categoryArchived: {
    id: "products.refused.categoryArchived",
    defaultMessage: "Kategori ini diarsipkan. Pilih kategori lain.",
  },
  barcodeTaken: {
    id: "products.refused.barcodeTaken",
    defaultMessage:
      "Barcode ini sudah dipakai produk lain. Pakai barcode lain.",
  },
});
const barcodeTakenByMessage = defineMessage<{ name: string }>({
  id: "products.refused.barcodeTakenBy",
  defaultMessage: "Sudah dipakai {name}. Pakai barcode lain.",
});

/** The API says that another product has the barcode, and not which one. */
class BarcodeTakenError extends ApiError {
  readonly takenBy: string | undefined;

  constructor({ status, errors }: ApiError, takenBy: string | undefined) {
    super(status, errors);
    this.takenBy = takenBy;
  }
}

/** Looks up who has a barcode when the write is refused for it. */
async function namingWhoHas<Answer>(
  barcode: string | null | undefined,
  write: Promise<Answer>,
): Promise<Answer> {
  try {
    return await write;
  } catch (error) {
    const isTaken = error instanceof ApiError && error.hasCode("E-210006");
    if (!isTaken || !barcode) throw error;
    // Only an active product keeps a barcode from the others.
    const filter = { barcode, isActive: true, pageSize: 1 };
    // Without a name the text says "another product".
    const found = await listItems(filter).catch(() => undefined);
    throw new BarcodeTakenError(error, found?.result[0]?.name);
  }
}

/** What the API can refuse about a product, for its field or for a banner. */
export function describeRefusals(
  intl: IntlShape,
  error: unknown,
): Partial<Record<ErrorCode, string>> {
  const takenBy =
    error instanceof BarcodeTakenError ? error.takenBy : undefined;
  return {
    "E-210005": intl.formatMessage(messages.categoryArchived),
    "E-210006":
      takenBy === undefined
        ? intl.formatMessage(messages.barcodeTaken)
        : intl.formatMessage(barcodeTakenByMessage, { name: takenBy }),
  };
}

export function useCreateProduct() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (product: ItemCreate) =>
      namingWhoHas(product.barcode, createItem(product)),
    // After a failure too: the product can exist although its answer got lost.
    onSettled: () => void invalidateReads(queryClient, "/api/items"),
  });
}

type ProductChange = {
  id: string;
  changes: Partial<ItemInput>;
  /** As the form shows them, for a change of the kind. */
  taxAndStock?: Pick<ItemInput, "isTaxed" | "isStocked">;
  /**
   * For a change of the option groups: every list of them that the form has
   * read or sent. The API holds one of these, unless somebody else has changed
   * it.
   */
  knownGroupIds?: string[][];
};

/** The groups go out as one list, and it would undo what the form missed. */
export class GroupsChangedError extends Error {}

/**
 * Changes a product as it is stored by now. The API replaces all of it, and
 * with an older one the write would undo what somebody else has saved since.
 * Without a change it only reads what that is.
 */
export function useChangeProduct() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({
      id,
      changes,
      taxAndStock,
      knownGroupIds = [],
    }: ProductChange) => {
      const stored = await getItem(id);
      if (Object.keys(changes).length === 0) return stored;
      const groupIds = stored.result.modifierGroupIds.join();
      const isKnown = knownGroupIds.some((known) => known.join() === groupIds);
      if (changes.modifierGroupIds && !isKnown) throw new GroupsChangedError();
      // Only here is it known that a service becomes goods or the other way
      // round. Its tax and its stock then no longer fit as they are stored.
      const crossesOver =
        changes.saleKind !== undefined &&
        isService(changes.saleKind) !== isService(stored.result.saleKind);
      const input = itemInput(stored.result, {
        ...changes,
        ...(crossesOver && taxAndStock),
      });
      return namingWhoHas(input.barcode, updateItem(id, input));
    },
    // One after the other, or two of them read the same product, and the second
    // one undoes the first.
    scope: { id: "products" },
    onSuccess: ({ result }, { id }) =>
      queryClient.setQueryData(itemQuery(id).queryKey, result),
    onSettled: () => void invalidateReads(queryClient, "/api/items"),
  });
}
