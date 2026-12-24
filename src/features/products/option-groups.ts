import { defineMessage, defineMessages, type IntlShape } from "react-intl";
import type { ModifierGroup } from "../../lib/api/generated/model/index.valibot.ts";
import { formatRupiah } from "../../lib/format.ts";

const messages = defineMessages<{
  optional: { max: number };
  exactly: { count: number };
  between: { min: number; max: number };
}>({
  optional: {
    id: "products.optionGroup.optional",
    defaultMessage: "Opsional, maks. {max, number}",
  },
  exactly: {
    id: "products.optionGroup.exactly",
    defaultMessage: "Wajib, pilih {count, number}",
  },
  between: {
    id: "products.optionGroup.between",
    defaultMessage: "Wajib, pilih {min, number} sampai {max, number}",
  },
});

export const optionGroupsFailedMessage = defineMessage({
  id: "products.optionGroups.failed",
  defaultMessage: "Daftar grup pilihan belum bisa dibuka",
});

/** How many options the cashier picks: "Wajib, pilih 1" */
export function describeRule(
  intl: IntlShape,
  { minChoices: min, maxChoices: max }: ModifierGroup,
): string {
  if (min === 0) return intl.formatMessage(messages.optional, { max });
  if (min === max) return intl.formatMessage(messages.exactly, { count: min });
  return intl.formatMessage(messages.between, { min, max });
}

/** What the cashier picks from: "Regular, Large +Rp 5.000" */
export function describeOptions(
  intl: IntlShape,
  { options }: ModifierGroup,
): string {
  return options
    .filter(({ isActive }) => isActive)
    .map(({ name, priceDelta }) =>
      priceDelta === 0
        ? name
        : `${name} ${formatRupiah(intl, priceDelta, { hasSign: true })}`,
    )
    .join(", ");
}
