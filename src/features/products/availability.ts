import { defineMessage, defineMessages, type IntlShape } from "react-intl";
import type {
  Item,
  Outlet,
} from "../../lib/api/generated/model/index.valibot.ts";

const messages = defineMessages({
  everywhere: {
    id: "products.availability.everywhere",
    defaultMessage: "Semua outlet",
  },
  nowhere: {
    id: "products.availability.nowhere",
    defaultMessage: "Tidak dijual",
  },
});
const oneMessage = defineMessage<{ outlet: string }>({
  id: "products.availability.one",
  defaultMessage: "{outlet} saja",
});
const someMessage = defineMessage<{ count: number; total: number }>({
  id: "products.availability.some",
  defaultMessage: "{count, number} dari {total, number} outlet",
});

/**
 * Where a product is sold, out of the active outlets of the person. The product
 * also names outlets that are archived or that the person does not work in.
 */
export function describeAvailability(
  intl: IntlShape,
  { unavailableOutletIds }: Pick<Item, "unavailableOutletIds">,
  outlets: Pick<Outlet, "id" | "name">[],
): string {
  const sellers = outlets.filter(
    ({ id }) => !unavailableOutletIds.includes(id),
  );
  if (sellers.length === outlets.length) {
    return intl.formatMessage(messages.everywhere);
  }
  if (sellers.length === 0) return intl.formatMessage(messages.nowhere);
  if (sellers.length === 1) {
    return intl.formatMessage(oneMessage, { outlet: sellers[0].name });
  }
  return intl.formatMessage(someMessage, {
    count: sellers.length,
    total: outlets.length,
  });
}
