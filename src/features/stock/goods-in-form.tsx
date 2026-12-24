import { useStore } from "@tanstack/react-form";
import { defineMessages, useIntl } from "react-intl";
import { useDiscardQuestion } from "../../components/discard-guard.tsx";
import { fieldProps } from "../../components/form/field-props.ts";
import { SaveFailed } from "../../components/save-failed.tsx";
import { TextField } from "../../components/ui/text-field/text-field.tsx";
import { readOnlyReason } from "../../lib/access.ts";
import type {
  Outlet,
  Session,
  StockReceiptCreate,
} from "../../lib/api/generated/model/index.valibot.ts";
import { isBlank } from "./delivery.ts";
import { GoodsInLines } from "./goods-in-lines.tsx";
import styles from "./goods-in.module.css";
import { OutletField } from "./outlet-field.tsx";
import { keepFromSaving, stockFailures } from "./stock-write.ts";
import stockStyles from "./stock.module.css";
import { useGoodsInForm } from "./use-goods-in-form.ts";

const messages = defineMessages({
  reference: {
    id: "stock.goodsIn.reference",
    defaultMessage: "No. faktur atau nota (opsional)",
  },
  note: { id: "stock.goodsIn.note", defaultMessage: "Catatan (opsional)" },
  notePlaceholder: {
    id: "stock.goodsIn.notePlaceholder",
    defaultMessage: "Contoh: dari Toko Sinar Baru",
  },
  notSaved: {
    id: "stock.goodsIn.notSaved",
    defaultMessage: "Barang masuk belum tersimpan",
  },
});

type GoodsInFormProps = {
  /** For the save button, which stands in the header of the page. */
  id: string;
  session: Session;
  /** That of the address. */
  addressOutletId: string | undefined;
  /** Those that the person can choose. */
  outlets: Outlet[];
  /** The one that the form starts with. */
  outlet: Outlet;
  isSaving: boolean;
  onSave: (write: {
    outletId: string;
    data: StockReceiptCreate;
  }) => Promise<unknown>;
  /** Only while the person is still on the page. */
  onSaved: (outletId: string) => void;
};

export function GoodsInForm({
  id,
  session,
  addressOutletId,
  outlets,
  outlet,
  isSaving,
  onSave,
  onSaved,
}: GoodsInFormProps) {
  const intl = useIntl();
  const { form, formRef, failure, submit } = useGoodsInForm({
    accountId: session.accountId,
    addressOutletId,
    outlets,
    outlet,
    save: onSave,
    onSaved,
  });
  const isDirty = useStore(form.store, ({ values }) => !isBlank(values));
  const { question } = useDiscardQuestion({ isDirty, isBusy: isSaving });
  const locked = readOnlyReason(intl, session);
  const isReadOnly = locked !== undefined || isSaving;

  return (
    <>
      {question}
      <form
        id={id}
        ref={formRef}
        noValidate
        className={styles.form}
        onKeyDown={keepFromSaving}
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
      >
        <SaveFailed
          error={failure}
          session={session}
          title={intl.formatMessage(messages.notSaved)}
          messages={stockFailures(intl)}
        />
        <div className={`${stockStyles.box} ${styles.details}`}>
          <form.Field name="outletId">
            {(field) => (
              <OutletField
                outlets={outlets}
                {...fieldProps(field)}
                isReadOnly={isReadOnly}
              />
            )}
          </form.Field>
          <form.Field name="reference">
            {(field) => (
              <TextField
                label={intl.formatMessage(messages.reference)}
                autoComplete="off"
                {...fieldProps(field)}
                isReadOnly={isReadOnly}
              />
            )}
          </form.Field>
          <form.Field name="note">
            {(field) => (
              <TextField
                label={intl.formatMessage(messages.note)}
                placeholder={intl.formatMessage(messages.notePlaceholder)}
                autoComplete="off"
                {...fieldProps(field)}
                isReadOnly={isReadOnly}
              />
            )}
          </form.Field>
        </div>
        <GoodsInLines
          form={form}
          session={session}
          locked={locked}
          isSaving={isSaving}
        />
      </form>
    </>
  );
}
