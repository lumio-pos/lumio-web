import { PlusIcon, XIcon } from "@phosphor-icons/react";
import { useStore } from "@tanstack/react-form";
import { useRef, useState } from "react";
import {
  defineMessage,
  defineMessages,
  FormattedMessage,
  useIntl,
} from "react-intl";
import { fieldProps } from "../../components/form/field-props.ts";
import { Button } from "../../components/ui/button/button.tsx";
import { Card } from "../../components/ui/card/card.tsx";
import { DecimalField } from "../../components/ui/decimal-field/decimal-field.tsx";
import { MoneyField } from "../../components/ui/money-field/money-field.tsx";
import type { Session } from "../../lib/api/generated/model/index.valibot.ts";
import { formatRupiah } from "../../lib/format.ts";
import {
  countUnfinished,
  describeUnitCost,
  maxLines,
  newLine,
} from "./delivery.ts";
import styles from "./goods-in.module.css";
import { ItemPicker } from "./item-picker.tsx";
import type { GoodsInFormApi } from "./use-goods-in-form.ts";

const messages = defineMessages({
  title: { id: "stock.goods.title", defaultMessage: "Barang" },
  description: {
    id: "stock.goods.description",
    defaultMessage:
      "Isi jumlah dan total harga sesuai nota. Harga per satuan dihitung otomatis.",
  },
  item: { id: "stock.goods.item", defaultMessage: "Item" },
  quantity: { id: "stock.goods.quantity", defaultMessage: "Jumlah" },
  total: { id: "stock.goods.total", defaultMessage: "Total harga" },
  unitCost: { id: "stock.goods.unitCost", defaultMessage: "Harga per satuan" },
  noAmount: { id: "stock.goods.noAmount", defaultMessage: "Rp 0" },
  add: { id: "stock.goods.add", defaultMessage: "Tambah baris" },
  sum: { id: "stock.goods.sum", defaultMessage: "Total" },
});
const lineMessages = defineMessages<{
  item: { line: number };
  quantity: { line: number };
  total: { line: number };
  removeLine: { line: number };
}>({
  item: {
    id: "stock.goods.line.item",
    defaultMessage: "Item, baris {line, number}",
  },
  quantity: {
    id: "stock.goods.line.quantity",
    defaultMessage: "Jumlah, baris {line, number}",
  },
  total: {
    id: "stock.goods.line.total",
    defaultMessage: "Total harga, baris {line, number}",
  },
  removeLine: {
    id: "stock.goods.line.removeLine",
    defaultMessage: "Hapus baris {line, number}",
  },
});
const removeMessage = defineMessage<{ item: string }>({
  id: "stock.goods.line.remove",
  defaultMessage: "Hapus {item}",
});
const countMessage = defineMessage<{ count: number }>({
  id: "stock.goods.count",
  defaultMessage: "{count, number} item",
});
const unfinishedMessage = defineMessage<{ count: number }>({
  id: "stock.goods.unfinished",
  defaultMessage: "{count, number} baris belum lengkap",
});

type GoodsInLinesProps = {
  form: GoodsInFormApi;
  session: Session;
  /** Why nothing can be saved. */
  locked: string | undefined;
  isSaving: boolean;
};

/** What came in, one item to a line. */
export function GoodsInLines({
  form,
  session,
  locked,
  isSaving,
}: GoodsInLinesProps) {
  const intl = useIntl();
  const listRef = useRef<HTMLOListElement>(null);
  const [addedKey, setAddedKey] = useState<string>();
  const count = useStore(
    form.store,
    ({ values }) => values.lines.filter(({ item }) => item).length,
  );
  const unfinished = useStore(form.store, ({ values }) =>
    countUnfinished(intl, values.lines),
  );
  const sum = useStore(form.store, ({ values }) =>
    values.lines.reduce((all, { total }) => all + (total ?? 0), 0),
  );
  const isReadOnly = locked !== undefined || isSaving;

  function add() {
    if (isSaving) return;
    const line = newLine();
    setAddedKey(line.key);
    form.pushFieldValue("lines", line);
  }

  function remove(index: number) {
    if (isSaving) return;
    const { lines } = form.state.values;
    if (lines.length === 1) {
      form.setFieldValue("lines[0]", { ...newLine(), key: lines[0].key });
      return;
    }
    // The button goes with its line, so the focus moves to the next one first.
    const rows = listRef.current?.children;
    const buttons = (rows?.[index + 1] ?? rows?.[index - 1])?.querySelectorAll(
      "button",
    );
    buttons?.[buttons.length - 1].focus();
    void form.removeFieldValue("lines", index);
  }

  return (
    <Card
      title={intl.formatMessage(messages.title)}
      description={intl.formatMessage(messages.description)}
    >
      <div className={styles.goods}>
        {/* Every field has its name of its own. */}
        <div
          aria-hidden
          className={`lumio-text-body-m ${styles.columns} ${styles.head}`}
        >
          <FormattedMessage {...messages.item} tagName="span" />
          <FormattedMessage {...messages.quantity} tagName="span" />
          <FormattedMessage {...messages.total} tagName="span" />
          <FormattedMessage {...messages.unitCost} tagName="span" />
        </div>
        <form.Field name="lines" mode="array">
          {(field) => (
            <ol ref={listRef} className={styles.lines}>
              {field.state.value.map(({ key }, index) => (
                <Line
                  key={key}
                  form={form}
                  index={index}
                  session={session}
                  isReadOnly={isReadOnly}
                  autoFocus={key === addedKey}
                  locked={locked}
                  onRemove={() => remove(index)}
                />
              ))}
            </ol>
          )}
        </form.Field>
      </div>
      <form.Subscribe selector={({ values }) => values.lines.length < maxLines}>
        {(hasRoom) =>
          hasRoom && (
            <Button
              variant="ghost"
              size="small"
              icon={<PlusIcon />}
              unavailableReason={locked}
              onPress={add}
            >
              <FormattedMessage {...messages.add} />
            </Button>
          )
        }
      </form.Subscribe>
      <div className={styles.foot}>
        <span className="lumio-text-body-m">
          {[
            intl.formatMessage(countMessage, { count }),
            unfinished > 0 &&
              intl.formatMessage(unfinishedMessage, { count: unfinished }),
          ]
            .filter(Boolean)
            .join(" · ")}
        </span>
        <span className={styles.sum}>
          <span className="lumio-text-label">
            <FormattedMessage {...messages.sum} />
          </span>
          <span className={`lumio-text-title-l ${styles.amount}`}>
            {formatRupiah(intl, sum)}
          </span>
        </span>
      </div>
    </Card>
  );
}

type LineProps = {
  form: GoodsInFormApi;
  index: number;
  session: Session;
  isReadOnly: boolean;
  autoFocus: boolean;
  locked: string | undefined;
  onRemove: () => void;
};

function Line({
  form,
  index,
  session,
  isReadOnly,
  autoFocus,
  locked,
  onRemove,
}: LineProps) {
  const intl = useIntl();
  const outletId = useStore(form.store, ({ values }) => values.outletId);
  const line = useStore(form.store, ({ values }) => values.lines[index]);
  // One text, which stays the same while the other lines change their numbers.
  const itemIds = useStore(form.store, ({ values }) =>
    values.lines.map(({ item }) => item?.id).join(),
  );
  const place = { line: index + 1 };

  return (
    <li className={`${styles.columns} ${styles.line}`}>
      <div className={styles.item}>
        <form.Field name={`lines[${index}].item`}>
          {(field) => (
            <ItemPicker
              label={intl.formatMessage(lineMessages.item, place)}
              isLabelHidden
              size="small"
              session={session}
              outletId={outletId}
              taken={itemIds.split(",").filter((_id, other) => other !== index)}
              autoFocus={autoFocus}
              text={line.itemText}
              onTextChange={(text) =>
                form.setFieldValue(`lines[${index}].itemText`, text)
              }
              {...fieldProps(field)}
              isReadOnly={isReadOnly}
            />
          )}
        </form.Field>
      </div>
      <div className={styles.number}>
        <Caption>{intl.formatMessage(messages.quantity)}</Caption>
        <form.Field name={`lines[${index}].quantity`}>
          {(field) => (
            <DecimalField
              label={intl.formatMessage(lineMessages.quantity, place)}
              isLabelHidden
              size="small"
              hasThousands
              placeholder={intl.formatMessage(messages.quantity)}
              suffix={line.item?.secondary}
              {...fieldProps(field)}
              isReadOnly={isReadOnly}
            />
          )}
        </form.Field>
      </div>
      <div className={styles.number}>
        <Caption>{intl.formatMessage(messages.total)}</Caption>
        <form.Field name={`lines[${index}].total`}>
          {(field) => (
            <MoneyField
              label={intl.formatMessage(lineMessages.total, place)}
              isLabelHidden
              size="small"
              placeholder={intl.formatMessage(messages.noAmount)}
              {...fieldProps(field)}
              isReadOnly={isReadOnly}
            />
          )}
        </form.Field>
      </div>
      <div className={styles.number}>
        <Caption>{intl.formatMessage(messages.unitCost)}</Caption>
        <p className={`lumio-text-body-m ${styles.unitCost}`}>
          {describeUnitCost(intl, line) ?? "—"}
        </p>
      </div>
      <div className={`lumio-text-body-m ${styles.remove}`}>
        <Button
          variant="ghost"
          size="small"
          icon={<XIcon />}
          isIconOnly
          unavailableReason={locked}
          onPress={onRemove}
        >
          {line.item
            ? intl.formatMessage(removeMessage, { item: line.item.name })
            : intl.formatMessage(lineMessages.removeLine, place)}
        </Button>
      </div>
    </li>
  );
}

/** Stands in for the heads of the columns where a line is too narrow for them. */
function Caption({ children }: { children: string }) {
  return (
    <span aria-hidden className={`lumio-text-body-m ${styles.caption}`}>
      {children}
    </span>
  );
}
