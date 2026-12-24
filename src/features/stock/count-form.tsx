import { useStore } from "@tanstack/react-form";
import {
  defineMessage,
  defineMessages,
  FormattedMessage,
  type MessageValue,
  useIntl,
} from "react-intl";
import { DiscardGuard } from "../../components/discard-guard.tsx";
import { fieldProps } from "../../components/form/field-props.ts";
import { ConfirmDialog } from "../../components/ui/dialog/confirm-dialog.tsx";
import { TextField } from "../../components/ui/text-field/text-field.tsx";
import { readOnlyReason } from "../../lib/access.ts";
import { formatRupiah } from "../../lib/format.ts";
import { CountLines } from "./count-lines.tsx";
import { isBlank } from "./count.ts";
import formStyles from "./goods-in.module.css";
import { OutletField } from "./outlet-field.tsx";
import { StockWriteFailed } from "./stock-write-failed.tsx";
import { keepFromSaving } from "./stock-write.ts";
import styles from "./stock.module.css";
import { type CountFormOptions, useCountForm } from "./use-count-form.ts";

const messages = defineMessages({
  name: {
    id: "stock.newCount.name",
    defaultMessage: "Nama opname (opsional)",
  },
  notSaved: {
    id: "stock.newCount.notSaved",
    defaultMessage: "Opname belum tersimpan",
  },
  tooLarge: {
    id: "stock.newCount.tooLarge",
    defaultMessage:
      "Opname ini tidak bisa diterapkan. Periksa angka yang sangat besar.",
  },
  confirm: { id: "stock.newCount.confirm", defaultMessage: "Terapkan" },
  effect: {
    id: "stock.newCount.effect",
    defaultMessage:
      "Stok tercatat diganti dengan jumlah yang kamu hitung. Selisihnya dicatat di riwayat dan tidak bisa dibatalkan.",
  },
});
const questionMessage = defineMessage<{ count: number }>({
  id: "stock.newCount.question",
  defaultMessage: "Terapkan opname ke {count, number} item?",
});
const effectWithCostMessage = defineMessage<{ cost: MessageValue }>({
  id: "stock.newCount.effectWithCost",
  defaultMessage:
    "Stok tercatat diganti dengan jumlah yang kamu hitung. Selisih {cost} dicatat di riwayat dan tidak bisa dibatalkan.",
});

type CountFormProps = CountFormOptions & {
  /** For the button that applies the count, which stands in the header. */
  id: string;
};

export function CountForm({ id, ...options }: CountFormProps) {
  const intl = useIntl();
  const { session, outlets } = options;
  const {
    form,
    formRef,
    stock,
    search,
    searchRound,
    setSearch,
    submit,
    failure,
    storedAt,
    question,
  } = useCountForm(options);
  const isDirty = useStore(form.store, ({ values }) => !isBlank(values));
  const canViewCosts = session.permissions.includes("costs.view");
  const isReadOnly = readOnlyReason(intl, session) !== undefined;
  const tooLarge = intl.formatMessage(messages.tooLarge);

  return (
    <>
      <DiscardGuard isDirty={isDirty} isBusy={question?.isPending} />
      {question && (
        <ConfirmDialog
          title={intl.formatMessage(questionMessage, {
            count: question.count,
          })}
          confirmLabel={intl.formatMessage(messages.confirm)}
          tone="primary"
          isPending={question.isPending}
          onConfirm={question.apply}
          onClose={question.close}
        >
          {canViewCosts ? (
            <FormattedMessage
              {...effectWithCostMessage}
              values={{
                cost: (
                  // A line could end between the minus and the amount.
                  <span className={styles.unbroken}>
                    {formatRupiah(intl, question.cost, { hasSign: true })}
                  </span>
                ),
              }}
            />
          ) : (
            <FormattedMessage {...messages.effect} />
          )}
        </ConfirmDialog>
      )}
      <form
        id={id}
        ref={formRef}
        noValidate
        className={formStyles.form}
        onKeyDown={keepFromSaving}
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
      >
        <StockWriteFailed
          error={failure}
          session={session}
          title={intl.formatMessage(messages.notSaved)}
          outletId={storedAt}
          messages={{ "E-220003": tooLarge, "E-220006": tooLarge }}
        />
        <div className={`${styles.box} ${formStyles.details}`}>
          <form.Field name="outletId">
            {(field) => (
              <OutletField
                outlets={outlets}
                {...fieldProps(field)}
                isReadOnly={isReadOnly}
              />
            )}
          </form.Field>
          <form.Field name="name">
            {(field) => (
              <TextField
                label={intl.formatMessage(messages.name)}
                autoComplete="off"
                {...fieldProps(field)}
                isReadOnly={isReadOnly}
              />
            )}
          </form.Field>
        </div>
        <CountLines
          form={form}
          stock={stock}
          search={search}
          searchRound={searchRound}
          onSearch={setSearch}
          canViewCosts={canViewCosts}
          isReadOnly={isReadOnly}
        />
      </form>
    </>
  );
}
