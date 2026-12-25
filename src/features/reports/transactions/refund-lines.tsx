import { WarningCircleIcon } from "@phosphor-icons/react";
import { useStore } from "@tanstack/react-form";
import { useId } from "react";
import {
  defineMessages,
  FormattedMessage,
  type MessageDescriptor,
  useIntl,
} from "react-intl";
import { fieldProps } from "../../../components/form/field-props.ts";
import { Checkbox } from "../../../components/ui/checkbox/checkbox.tsx";
import { SelectField } from "../../../components/ui/select-field/select-field.tsx";
import { TextField } from "../../../components/ui/text-field/text-field.tsx";
import { formatRupiah } from "../../../lib/format.ts";
import { stockActions, stockQuestions } from "./labels.ts";
import styles from "./refund-lines.module.css";
import {
  type LinePart,
  type LineToRefund,
  refundAmount,
} from "./refund-rules.ts";
import type { RefundForm } from "./use-refund-form.ts";

const messages = defineMessages({
  title: {
    id: "reports.refund.lines.title",
    defaultMessage: "Item yang direfund",
  },
  refunded: {
    id: "reports.refund.lines.refunded",
    defaultMessage: "Sudah direfund",
  },
});
const refusalMessages: Record<
  NonNullable<LineToRefund["refusal"]>,
  MessageDescriptor
> = defineMessages({
  cashWithdrawal: {
    id: "reports.refund.lines.cashWithdrawal",
    defaultMessage:
      "Refund tarik tunai di kasir, karena uang di laci ikut berubah.",
  },
  unknownService: {
    id: "reports.refund.lines.unknownService",
    defaultMessage:
      "Jenis layanan ini tidak bisa dicek dari sini. Refund di kasir.",
  },
});
const nameMessages = defineMessages<Record<LinePart, { item: string }>>({
  goods: { id: "reports.refund.lines.goods", defaultMessage: "{item}" },
  amount: {
    id: "reports.refund.lines.amount",
    defaultMessage: "{item}, uang titipan",
  },
  fee: { id: "reports.refund.lines.fee", defaultMessage: "{item}, biaya" },
});
const quantityMessages = defineMessages<{ quantity: { left: number } }>({
  quantity: {
    id: "reports.refund.lines.quantity",
    defaultMessage: "Jumlah (dari {left, number})",
  },
});

type RefundLinesProps = {
  form: RefundForm;
  lines: LineToRefund[];
  isReadOnly: boolean;
};

/** Which items are paid back, how many of each, and where they go. */
export function RefundLines({ form, lines, isReadOnly }: RefundLinesProps) {
  const titleId = useId();
  const errorId = useId();
  const first = lines.findIndex(({ left }) => left > 0);
  return (
    <form.Field name="lines">
      {({ name, state }) => {
        const error = state.meta.errors[0]?.message;
        return (
          <div
            role="group"
            data-field={name}
            aria-labelledby={titleId}
            aria-describedby={error ? errorId : undefined}
            className={styles.group}
          >
            <div id={titleId} className="lumio-text-label">
              <FormattedMessage {...messages.title} />
            </div>
            {/* Above the lines, or a long receipt pushes it out of sight. */}
            {error && (
              <p id={errorId} className={`lumio-text-body-m ${styles.error}`}>
                <WarningCircleIcon aria-hidden className={styles.errorIcon} />
                {error}
              </p>
            )}
            {lines.map((line, index) => (
              <RefundLine
                key={line.line.id}
                form={form}
                {...line}
                index={index}
                autoFocus={index === first}
                isReadOnly={isReadOnly}
              />
            ))}
          </div>
        );
      }}
    </form.Field>
  );
}

type RefundLineProps = LineToRefund & {
  form: RefundForm;
  index: number;
  autoFocus: boolean;
  isReadOnly: boolean;
};

function RefundLine({
  form,
  line,
  part,
  left,
  refusal,
  index,
  autoFocus,
  isReadOnly,
}: RefundLineProps) {
  const intl = useIntl();
  const name = intl.formatMessage(nameMessages[part], { item: line.itemName });
  const question = stockQuestions[part];
  const isChosen = useStore(
    form.store,
    ({ values }) => values.lines[index].isChosen && left > 0,
  );
  const amount = left > 0 && formatRupiah(intl, refundAmount(line, left));
  return (
    <div className={styles.line}>
      <div className={styles.choice}>
        <form.Field name={`lines[${index}].isChosen`}>
          {(field) => (
            <Checkbox
              {...fieldProps(field)}
              label={[name, amount].filter(Boolean).join(" · ")}
              description={
                refusal
                  ? intl.formatMessage(refusalMessages[refusal])
                  : undefined
              }
              value={isChosen}
              autoFocus={autoFocus}
              isReadOnly={isReadOnly || left === 0}
            />
          )}
        </form.Field>
        {left === 0 && !refusal && (
          <span className={`lumio-text-caption ${styles.refunded}`}>
            <FormattedMessage {...messages.refunded} />
          </span>
        )}
      </div>
      {isChosen && (
        // Several items have the same two fields.
        <div role="group" aria-label={name} className={styles.fields}>
          <div className={styles.quantity}>
            <form.Field name={`lines[${index}].quantity`}>
              {(field) => (
                <TextField
                  {...fieldProps(field)}
                  label={intl.formatMessage(quantityMessages.quantity, {
                    left,
                  })}
                  size="small"
                  inputMode="numeric"
                  isReadOnly={isReadOnly}
                />
              )}
            </form.Field>
          </div>
          <div className={styles.stock}>
            <form.Field name={`lines[${index}].stockAction`}>
              {(field) => (
                <SelectField
                  {...fieldProps(field)}
                  label={intl.formatMessage(question.label)}
                  size="small"
                  placeholder={intl.formatMessage(question.placeholder)}
                  options={stockActions.map((id) => ({
                    id,
                    name: intl.formatMessage(question[id]),
                  }))}
                  isReadOnly={isReadOnly}
                />
              )}
            </form.Field>
          </div>
        </div>
      )}
    </div>
  );
}
