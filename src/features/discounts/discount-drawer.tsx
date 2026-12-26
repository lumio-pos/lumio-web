import { revalidateLogic, useForm, useStore } from "@tanstack/react-form";
import { type ReactNode, useRef, useState } from "react";
import {
  defineMessages,
  FormattedMessage,
  type MessageDescriptor,
  useIntl,
} from "react-intl";
import * as v from "valibot";
import { fieldProps } from "../../components/form/field-props.ts";
import { focusFirstInvalidField } from "../../components/form/focus-field.ts";
import {
  refusedTextMessage,
  showRefusal,
} from "../../components/form/show-refusal.ts";
import { SaveFailed } from "../../components/save-failed.tsx";
import { Button } from "../../components/ui/button/button.tsx";
import { Checkbox } from "../../components/ui/checkbox/checkbox.tsx";
import { DateField } from "../../components/ui/date-field/date-field.tsx";
import { DecimalField } from "../../components/ui/decimal-field/decimal-field.tsx";
import { CloseButton } from "../../components/ui/dialog/close-button.tsx";
import type { LayerProps } from "../../components/ui/dialog/layer.tsx";
import { Drawer } from "../../components/ui/drawer/drawer.tsx";
import { MoneyField } from "../../components/ui/money-field/money-field.tsx";
import { OptionCards } from "../../components/ui/option-cards/option-cards.tsx";
import { TextField } from "../../components/ui/text-field/text-field.tsx";
import type {
  Discount,
  ErrorDetail,
  Session,
} from "../../lib/api/generated/model/index.valibot.ts";
import type { ErrorCode } from "../../lib/api/request.ts";
import { formatRupiah } from "../../lib/format.ts";
import styles from "./discount-drawer.module.css";
import {
  discountSchema,
  type DiscountValues,
  newDiscountInput,
  reversedDaysMessage,
  toDiscountInput,
  wrongAmountMessage,
  wrongDayMessage,
  wrongPercentMessage,
} from "./discount-input.ts";
import { everyOutletMessage } from "./every-outlet-message.ts";

const messages = defineMessages({
  name: { id: "discounts.drawer.name", defaultMessage: "Nama diskon" },
  nameHelper: {
    id: "discounts.drawer.nameHelper",
    defaultMessage: "Nama ini yang dipilih kasir dan muncul di struk.",
  },
  nameTaken: {
    id: "discounts.drawer.nameTaken",
    defaultMessage: "Nama ini sudah dipakai diskon lain.",
  },
  nameTakenByInactive: {
    id: "discounts.drawer.nameTakenByInactive",
    defaultMessage:
      "Nama ini sudah dipakai diskon lain. Diskon itu sedang nonaktif.",
  },
  kind: { id: "discounts.drawer.kind", defaultMessage: "Jenis" },
  kindIsFixed: {
    id: "discounts.drawer.kindIsFixed",
    defaultMessage:
      "Jenis tidak bisa diubah. Buat diskon baru kalau perlu jenis lain.",
  },
  percent: { id: "discounts.drawer.percent", defaultMessage: "Persen" },
  percentDescription: {
    id: "discounts.drawer.percentDescription",
    defaultMessage: "Potong sekian persen",
  },
  amount: { id: "discounts.drawer.amount", defaultMessage: "Potongan harga" },
  amountDescription: {
    id: "discounts.drawer.amountDescription",
    defaultMessage: "Potong jumlah tetap",
  },
  percentValue: {
    id: "discounts.drawer.percentValue",
    defaultMessage: "Besar diskon (%)",
  },
  freeItem: {
    id: "discounts.drawer.freeItem",
    defaultMessage: "1 sampai 100. 100% membuat item gratis.",
  },
  freeOrder: {
    id: "discounts.drawer.freeOrder",
    defaultMessage: "1 sampai 100. 100% membuat seluruh pesanan gratis.",
  },
  amountValue: {
    id: "discounts.drawer.amountValue",
    defaultMessage: "Besar potongan (Rp)",
  },
  scope: { id: "discounts.drawer.scope", defaultMessage: "Berlaku untuk" },
  line: { id: "discounts.drawer.line", defaultMessage: "Per produk" },
  lineFigure: {
    id: "discounts.drawer.lineFigure",
    defaultMessage: "Satu item",
  },
  lineDescription: {
    id: "discounts.drawer.lineDescription",
    defaultMessage: "Kasir memilih item yang didiskon",
  },
  order: { id: "discounts.drawer.order", defaultMessage: "Per pesanan" },
  orderFigure: {
    id: "discounts.drawer.orderFigure",
    defaultMessage: "Seluruh pesanan",
  },
  orderDescription: {
    id: "discounts.drawer.orderDescription",
    defaultMessage: "Dipotong dari total pesanan",
  },
  requiresBeneficiary: {
    id: "discounts.drawer.requiresBeneficiary",
    defaultMessage: "Diskon karyawan",
  },
  beneficiaryHelper: {
    id: "discounts.drawer.beneficiaryHelper",
    defaultMessage: "Kasir harus memilih staf yang menerima diskon ini.",
  },
  startsOn: {
    id: "discounts.drawer.startsOn",
    defaultMessage: "Hari pertama",
  },
  startsOnHelper: {
    id: "discounts.drawer.startsOnHelper",
    defaultMessage: "Kosongkan kalau langsung berlaku.",
  },
  endsOn: { id: "discounts.drawer.endsOn", defaultMessage: "Hari terakhir" },
  endsOnHelper: {
    id: "discounts.drawer.endsOnHelper",
    defaultMessage:
      "Kosongkan kalau tanpa batas. Mengikuti hari bisnis tiap outlet.",
  },
  note: {
    id: "discounts.drawer.note",
    defaultMessage:
      "Jenis tidak bisa diubah setelah disimpan. Diskon berlaku di semua outlet setelah tablet sinkron.",
  },
  cancel: { id: "discounts.drawer.cancel", defaultMessage: "Batal" },
  notSaved: {
    id: "discounts.drawer.notSaved",
    defaultMessage: "Diskon belum tersimpan",
  },
});

const refusedFieldMessages: Partial<Record<string, MessageDescriptor>> = {
  name: refusedTextMessage,
  percent: wrongPercentMessage,
  amount: wrongAmountMessage,
  startsOn: wrongDayMessage,
  // The API refuses it for this reason also when only the first day was sent.
  endsOn: reversedDaysMessage,
};

type DiscountDrawerProps = Pick<LayerProps, "onClose" | "returnFocusTo"> & {
  session: Session;
  title: string;
  /** The discount to change. Without it the form is for a new one. */
  discount?: Discount;
  /** Those of the list. Undefined while they load. */
  discounts: Discount[] | undefined;
  submitLabel: string;
  isSaving: boolean;
  /** Rejects with the error of the API, and the form shows it. */
  onSave: (values: DiscountValues) => Promise<void>;
  failureMessages: Partial<Record<ErrorCode, string>>;
  /** What the form can do besides saving. */
  footerStart?: (isDirty: boolean) => ReactNode;
  /** A question above the drawer. */
  children?: ReactNode;
};

export function DiscountDrawer({
  session,
  title,
  discount,
  discounts,
  submitLabel,
  isSaving,
  onSave,
  failureMessages,
  footerStart,
  children,
  ...layerProps
}: DiscountDrawerProps) {
  const intl = useIntl();
  const formRef = useRef<HTMLFormElement>(null);
  const [failure, setFailure] = useState<Error | null>(null);
  const [defaultValues] = useState(() =>
    discount ? toDiscountInput(discount) : newDiscountInput,
  );
  const schema = discountSchema(intl);
  const form = useForm({
    defaultValues,
    validationLogic: revalidateLogic(),
    validators: { onDynamic: schema },
    onSubmitInvalid: ({ formApi }) =>
      focusFirstInvalidField(formRef.current, formApi),
    onSubmit: async ({ value, formApi }) => {
      try {
        await onSave(v.parse(schema, value));
      } catch (error) {
        if (!showRefusal(formRef.current, formApi, error, toRefusedField)) {
          setFailure(error as Error);
        }
      }
    },
  });
  const isDirty = useStore(form.store, (state) => !state.isDefaultValue);
  const kind = useStore(form.store, (state) => state.values.kind);
  const scope = useStore(form.store, (state) => state.values.scope);

  function toRefusedField({ code, field }: ErrorDetail) {
    if (code === "E-140007") {
      const message = isNameOfInactive(form.state.values.name)
        ? messages.nameTakenByInactive
        : messages.nameTaken;
      return { name: "name", message: intl.formatMessage(message) };
    }
    const message = refusedFieldMessages[field];
    if ((code !== "E-100005" && code !== "E-140008") || !message) {
      return undefined;
    }
    return { name: field, message: intl.formatMessage(message) };
  }

  function isNameOfInactive(name: string) {
    // As the API compares them.
    const taken = name.trim().toLowerCase();
    return discounts?.some(
      (each) => !each.isActive && each.name.toLowerCase() === taken,
    );
  }

  return (
    <Drawer
      {...layerProps}
      title={title}
      formRef={formRef}
      isDirty={isDirty}
      isBusy={isSaving}
      banner={
        <SaveFailed
          error={failure}
          session={session}
          title={intl.formatMessage(messages.notSaved)}
          messages={{
            "E-180002": intl.formatMessage(everyOutletMessage),
            ...failureMessages,
          }}
        />
      }
      onSubmit={() => {
        if (form.state.isSubmitting) return;
        setFailure(null);
        void form.handleSubmit();
      }}
      footerStart={footerStart?.(isDirty)}
      footer={
        <>
          <CloseButton>
            <FormattedMessage {...messages.cancel} />
          </CloseButton>
          <Button type="submit" isPending={isSaving}>
            {submitLabel}
          </Button>
        </>
      }
    >
      <form.Field name="name">
        {(field) => (
          <TextField
            label={intl.formatMessage(messages.name)}
            description={!discount && intl.formatMessage(messages.nameHelper)}
            autoFocus
            {...fieldProps(field)}
            isReadOnly={isSaving}
          />
        )}
      </form.Field>
      {discount ? (
        <TextField
          label={intl.formatMessage(messages.kind)}
          // The list opens this form for no other kind.
          value={intl.formatMessage(
            kind === "percent" ? messages.percent : messages.amount,
          )}
          onChange={() => {}}
          description={intl.formatMessage(messages.kindIsFixed)}
          isReadOnly
        />
      ) : (
        <form.Field name="kind">
          {(field) => (
            <OptionCards
              label={intl.formatMessage(messages.kind)}
              // The figures are examples, whatever stands in the field below.
              options={[
                {
                  id: "percent",
                  title: intl.formatMessage(messages.percent),
                  figure: "10%",
                  description: intl.formatMessage(messages.percentDescription),
                },
                {
                  id: "amount",
                  title: intl.formatMessage(messages.amount),
                  figure: formatRupiah(intl, 5000),
                  description: intl.formatMessage(messages.amountDescription),
                },
              ]}
              {...fieldProps(field)}
              isReadOnly={isSaving}
            />
          )}
        </form.Field>
      )}
      {kind === "percent" ? (
        <form.Field name="percent">
          {(field) => (
            <DecimalField
              label={intl.formatMessage(messages.percentValue)}
              description={
                !discount &&
                intl.formatMessage(
                  scope === "order" ? messages.freeOrder : messages.freeItem,
                )
              }
              {...fieldProps(field)}
              isReadOnly={isSaving}
            />
          )}
        </form.Field>
      ) : (
        <form.Field name="amount">
          {(field) => (
            <MoneyField
              label={intl.formatMessage(messages.amountValue)}
              hasCurrency={false}
              {...fieldProps(field)}
              isReadOnly={isSaving}
            />
          )}
        </form.Field>
      )}
      <form.Field name="scope">
        {(field) => (
          <OptionCards
            label={intl.formatMessage(messages.scope)}
            options={[
              {
                id: "line",
                title: intl.formatMessage(messages.line),
                figure: intl.formatMessage(messages.lineFigure),
                description: intl.formatMessage(messages.lineDescription),
              },
              {
                id: "order",
                title: intl.formatMessage(messages.order),
                figure: intl.formatMessage(messages.orderFigure),
                description: intl.formatMessage(messages.orderDescription),
              },
            ]}
            {...fieldProps(field)}
            isReadOnly={isSaving}
          />
        )}
      </form.Field>
      <form.Field name="requiresBeneficiary">
        {(field) => (
          <Checkbox
            label={intl.formatMessage(messages.requiresBeneficiary)}
            description={intl.formatMessage(messages.beneficiaryHelper)}
            {...fieldProps(field)}
            isReadOnly={isSaving}
          />
        )}
      </form.Field>
      <div className={styles.days}>
        <form.Field name="startsOn">
          {(field) => (
            <DateField
              label={intl.formatMessage(messages.startsOn)}
              description={intl.formatMessage(messages.startsOnHelper)}
              isOptional
              {...fieldProps(field)}
              isReadOnly={isSaving}
            />
          )}
        </form.Field>
        <form.Field name="endsOn">
          {(field) => (
            <DateField
              label={intl.formatMessage(messages.endsOn)}
              description={intl.formatMessage(messages.endsOnHelper)}
              isOptional
              {...fieldProps(field)}
              isReadOnly={isSaving}
            />
          )}
        </form.Field>
      </div>
      {!discount && (
        <p className={`lumio-text-caption ${styles.note}`}>
          <FormattedMessage {...messages.note} />
        </p>
      )}
      {children}
    </Drawer>
  );
}
