import { XIcon } from "@phosphor-icons/react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { defineMessage, defineMessages, useIntl } from "react-intl";
import type { FieldProps } from "../../components/form/field-props.ts";
import { LoadFailed } from "../../components/layout/load-failed.tsx";
import { speak } from "../../components/speak.ts";
import { Badge } from "../../components/ui/badge/badge.tsx";
import { Button } from "../../components/ui/button/button.tsx";
import { ComboBox } from "../../components/ui/combo-box/combo-box.tsx";
import { SkeletonBar } from "../../components/ui/skeleton-bar/skeleton-bar.tsx";
import { hasFailed } from "../../lib/query-state.ts";
import styles from "./offer-items-field.module.css";
import { type OfferItem, offerItemSearchQuery } from "./offer-items-queries.ts";
import type { OfferItems } from "./use-offer-items.ts";

const messages = defineMessages({
  label: { id: "discounts.items.label", defaultMessage: "Produk" },
  placeholder: {
    id: "discounts.items.placeholder",
    defaultMessage: "Cari nama produk",
  },
  helper: {
    id: "discounts.items.helper",
    defaultMessage: "Pilih produk yang ikut diskon ini, paling banyak 200.",
  },
  full: {
    id: "discounts.items.full",
    defaultMessage: "Sudah 200 produk. Hapus satu untuk memilih yang lain.",
  },
  notFound: {
    id: "discounts.items.notFound",
    defaultMessage: "Produk tidak ditemukan.",
  },
  taken: {
    id: "discounts.items.taken",
    defaultMessage: "Produk ini sudah dipilih.",
  },
  tooMany: {
    id: "discounts.items.tooMany",
    defaultMessage: "Ketik nama yang lebih lengkap.",
  },
  searchFailed: {
    id: "discounts.items.searchFailed",
    defaultMessage: "Produk belum bisa dimuat. Ketik lagi untuk mencoba.",
  },
  namesFailed: {
    id: "discounts.items.namesFailed",
    defaultMessage: "Nama produk belum bisa dimuat",
  },
  chosen: {
    id: "discounts.items.chosen",
    defaultMessage: "Produk yang dipilih",
  },
  archived: { id: "discounts.items.archived", defaultMessage: "Diarsipkan" },
});
const nameMessages = defineMessages<{
  remove: { name: string };
  added: { name: string };
}>({
  remove: { id: "discounts.items.remove", defaultMessage: "Hapus {name}" },
  added: { id: "discounts.items.added", defaultMessage: "{name} dipilih" },
});
const countMessage = defineMessage<{ count: number }>({
  id: "discounts.items.count",
  defaultMessage: "{count, number} produk dipilih",
});

/** As many as the API takes. */
const maxItems = 200;

type OfferItemsFieldProps = Omit<
  FieldProps<string[]>,
  "label" | "description" | "autoFocus"
> & {
  /** What is typed and not chosen. */
  text: string;
  onTextChange: (text: string) => void;
  known: OfferItems;
};

/** Finds the products of an offer and lists those that are chosen. */
export function OfferItemsField({
  name,
  value: ids,
  onChange,
  error,
  isReadOnly = false,
  text,
  onTextChange,
  known,
}: OfferItemsFieldProps) {
  const intl = useIntl();
  const fieldRef = useRef<HTMLDivElement>(null);
  const removeButtons = useRef(new Map<string, HTMLButtonElement>());
  const [search, setSearch] = useState("");
  const found = useQuery({
    ...offerItemSearchQuery(search),
    placeholderData: keepPreviousData,
  });
  const { items = [], count = 0, isCut = false } = found.data ?? {};
  const free = items.filter(({ id }) => !ids.includes(id));
  const isFull = ids.length >= maxItems;
  const chosen = ids
    .map(
      (id): OfferItem =>
        known.items.get(id) ?? {
          id,
          name: intl.formatMessage(messages.notFound),
          isActive: true,
        },
    )
    .sort((a, b) => a.name.localeCompare(b.name, intl.locale));

  return (
    <div ref={fieldRef} className={styles.field}>
      <ComboBox
        name={name}
        label={intl.formatMessage(messages.label)}
        description={intl.formatMessage(
          isFull ? messages.full : messages.helper,
        )}
        error={error}
        isReadOnly={isReadOnly || isFull}
        // What is chosen stands in the list below.
        value={null}
        onChange={(option) => {
          const item = free.find(({ id }) => id === option?.id);
          if (item) add(item);
        }}
        options={free}
        text={text}
        onTextChange={onTextChange}
        onSearch={setSearch}
        hasHiddenMatch={count > free.length}
        isLoading={found.isPending || found.isPlaceholderData}
        emptyText={intl.formatMessage(explainNone())}
        failure={
          hasFailed(found)
            ? intl.formatMessage(messages.searchFailed)
            : undefined
        }
        placeholder={intl.formatMessage(messages.placeholder)}
      />
      {ids.length > 0 && (
        <>
          <p className={`lumio-text-caption ${styles.count}`}>
            {intl.formatMessage(countMessage, { count: ids.length })}
          </p>
          {renderChosen()}
        </>
      )}
    </div>
  );

  function explainNone() {
    if (isCut) return messages.tooMany;
    return items.length > 0 ? messages.taken : messages.notFound;
  }

  function add(item: OfferItem) {
    known.remember(item);
    onChange([...ids, item.id]);
    speak(intl.formatMessage(nameMessages.added, item));
  }

  function renderChosen() {
    if (known.hasFailed) {
      return (
        <LoadFailed
          title={intl.formatMessage(messages.namesFailed)}
          isRetrying={known.isRetrying}
          onRetry={() => void retryNames()}
        />
      );
    }
    if (known.isLoading) {
      return (
        <div aria-busy className={styles.loading}>
          <SkeletonBar width={200} />
        </div>
      );
    }
    return (
      <ul
        aria-label={intl.formatMessage(messages.chosen)}
        className={styles.items}
      >
        {chosen.map(({ id, name: itemName, isActive }, index) => (
          <li key={id} className={styles.item}>
            <span className={`lumio-text-body-m ${styles.name}`}>
              {itemName}
            </span>
            {!isActive && (
              <Badge tone="neutral">
                {intl.formatMessage(messages.archived)}
              </Badge>
            )}
            <Button
              ref={(button) => {
                if (button) removeButtons.current.set(id, button);
                return () => {
                  removeButtons.current.delete(id);
                };
              }}
              variant="ghost"
              size="small"
              icon={<XIcon />}
              isIconOnly
              isDisabled={isReadOnly}
              onPress={() => remove(id, index)}
            >
              {intl.formatMessage(nameMessages.remove, { name: itemName })}
            </Button>
          </li>
        ))}
      </ul>
    );
  }

  async function retryNames() {
    const button = document.activeElement;
    const { isSuccess } = await known.retry();
    // The pressed button goes away. Not when the person has moved on.
    const { activeElement } = document;
    const isStillThere =
      activeElement === button || activeElement === document.body;
    if (isSuccess && isStillThere) focusSearch();
  }

  function focusSearch() {
    fieldRef.current?.querySelector("input")?.focus();
  }

  function remove(id: string, index: number) {
    // The pressed button goes away with its line.
    const next = chosen[index + 1] ?? chosen[index - 1];
    if (next) removeButtons.current.get(next.id)?.focus();
    else focusSearch();
    onChange(ids.filter((each) => each !== id));
  }
}
