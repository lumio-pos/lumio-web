import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { defineMessage, defineMessages, useIntl } from "react-intl";
import type {
  CompactProps,
  FieldProps,
} from "../../components/form/field-props.ts";
import { ComboBox } from "../../components/ui/combo-box/combo-box.tsx";
import type { Session } from "../../lib/api/generated/model/index.valibot.ts";
import { hasFailed } from "../../lib/query-state.ts";
import { itemSearchQuery, type StockItem } from "./stock-queries.ts";

const messages = defineMessages({
  placeholder: { id: "stock.picker.placeholder", defaultMessage: "Cari item" },
  notFound: {
    id: "stock.picker.notFound",
    defaultMessage: "Item tidak ditemukan.",
  },
  tooMany: {
    id: "stock.picker.tooMany",
    defaultMessage: "Ketik nama yang lebih lengkap.",
  },
  failed: {
    id: "stock.picker.failed",
    defaultMessage: "Item belum bisa dimuat. Ketik lagi untuk mencoba.",
  },
});

export const missingItemMessage = defineMessage({
  id: "stock.picker.missing",
  defaultMessage: "Pilih item.",
});
export const takenItemMessage = defineMessage({
  id: "stock.picker.taken",
  defaultMessage: "Item ini sudah ada di baris lain.",
});

type ItemPickerProps = FieldProps<StockItem | null> &
  CompactProps & {
    session: Session;
    outletId: string;
    /** The ids of what the other lines are about. */
    taken?: string[];
  };

/** Finds one of the items whose stock is tracked. */
export function ItemPicker({
  session,
  outletId,
  taken = [],
  onChange,
  ...fieldProps
}: ItemPickerProps) {
  const intl = useIntl();
  const [text, setText] = useState("");
  const found = useQuery({
    ...itemSearchQuery(session, outletId, text),
    placeholderData: keepPreviousData,
  });
  const { items = [], isCut = false } = found.data ?? {};
  const free = items.filter(({ id }) => !taken.includes(id));

  function explainNone() {
    if (items.length > 0) return takenItemMessage;
    return isCut ? messages.tooMany : messages.notFound;
  }

  return (
    <ComboBox
      {...fieldProps}
      onChange={(option) =>
        onChange(free.find(({ id }) => id === option?.id) ?? null)
      }
      options={free}
      onSearch={setText}
      isLoading={found.isPending || found.isPlaceholderData}
      emptyText={intl.formatMessage(explainNone())}
      failure={
        hasFailed(found) ? intl.formatMessage(messages.failed) : undefined
      }
      placeholder={intl.formatMessage(messages.placeholder)}
    />
  );
}
