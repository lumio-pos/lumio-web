import { defineMessages } from "react-intl";
import type { StockMovement } from "../../lib/api/generated/model/index.valibot.ts";

/** Why stock moved, in the order of the filter. */
export const movementTypes = [
  "sale",
  "refund_return",
  "goods_in",
  "adjustment",
  "waste",
  "count",
] as const satisfies StockMovement["type"][];

export const movementMessages = defineMessages({
  sale: { id: "stock.movement.sale", defaultMessage: "Terjual" },
  refund_return: {
    id: "stock.movement.refundReturn",
    defaultMessage: "Refund",
  },
  goods_in: { id: "stock.movement.goodsIn", defaultMessage: "Barang masuk" },
  adjustment: { id: "stock.movement.adjustment", defaultMessage: "Koreksi" },
  waste: { id: "stock.movement.waste", defaultMessage: "Terbuang" },
  count: { id: "stock.movement.count", defaultMessage: "Opname" },
});
