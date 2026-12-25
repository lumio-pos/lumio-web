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
  all: { id: "stock.picker.all", defaultMessage: "Semua item" },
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
    /** What is typed and not chosen, for a form that has to know it. */
    text?: string;
    onTextChange?: (text: string) => void;
    /** The ids of what the other lines are about. */
    taken?: string[];
    /**
     * Finds what the outlet has a stock of, also what is archived by now. An
     * empty field means all of them.
     */
    isFilter?: boolean;
  };

/** Finds one of the items whose stock is tracked. */
export function ItemPicker({
  session,
  outletId,
  taken = [],
  isFilter = false,
  onChange,
  ...fieldProps
}: ItemPickerProps) {
  const intl = useIntl();
  const [search, setSearch] = useState("");
  const canViewCatalogue = session.permissions.includes("catalogue.view");
  const source = isFilter || !canViewCatalogue ? "outlet" : "catalogue";
  const found = useQuery({
    ...itemSearchQuery(source, outletId, search),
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
      onSearch={setSearch}
      isLoading={found.isPending || found.isPlaceholderData}
      emptyText={intl.formatMessage(explainNone())}
      failure={
        hasFailed(found) ? intl.formatMessage(messages.failed) : undefined
      }
      placeholder={intl.formatMessage(messages.placeholder)}
      allLabel={isFilter ? intl.formatMessage(messages.all) : undefined}
    />
  );
}
