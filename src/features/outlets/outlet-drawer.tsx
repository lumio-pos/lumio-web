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
import { CloseButton } from "../../components/ui/dialog/close-button.tsx";
import type { LayerProps } from "../../components/ui/dialog/layer.tsx";
import { Drawer } from "../../components/ui/drawer/drawer.tsx";
import { TextField } from "../../components/ui/text-field/text-field.tsx";
import type {
  ErrorDetail,
  Session,
} from "../../lib/api/generated/model/index.valibot.ts";
import type { ErrorCode } from "../../lib/api/request.ts";
import type { OutletWithPrefix } from "../../lib/receipt-prefix.ts";
import { DayChange } from "./day-change.tsx";
import styles from "./outlet-drawer.module.css";
import {
  CutoffField,
  LegalEntityField,
  ReceiptPrefixField,
  ZoneField,
} from "./outlet-fields.tsx";
import {
  newOutletInput,
  outletSchema,
  type OutletValues,
  toOutletInput,
} from "./outlet-input.ts";

const messages = defineMessages({
  name: { id: "outlets.drawer.name", defaultMessage: "Nama outlet" },
  address: { id: "outlets.drawer.address", defaultMessage: "Alamat" },
  phone: { id: "outlets.drawer.phone", defaultMessage: "Nomor telepon" },
  forReceipt: {
    id: "outlets.drawer.forReceipt",
    defaultMessage: "Untuk struk. Boleh dikosongkan.",
  },
  cutoffHelper: {
    id: "outlets.drawer.cutoffHelper",
    defaultMessage: "Penjualan sebelum jam ini masuk ke hari sebelumnya.",
  },
  cancel: { id: "outlets.drawer.cancel", defaultMessage: "Batal" },
  notSaved: {
    id: "outlets.drawer.notSaved",
    defaultMessage: "Outlet belum tersimpan",
  },
  cutoffRefused: {
    id: "outlets.drawer.cutoffRefused",
    defaultMessage:
      "Zona waktu dan jam ini tidak bisa diubah bersamaan. Simpan zona waktunya dulu, lalu ubah jamnya setelah berlaku.",
  },
  legalEntityRefused: {
    id: "outlets.drawer.legalEntityRefused",
    defaultMessage: "Badan usaha ini tidak ada lagi. Pilih yang lain.",
  },
});

const refusedFieldMessages: Partial<Record<string, MessageDescriptor>> = {
  name: refusedTextMessage,
  address: refusedTextMessage,
  phone: refusedTextMessage,
  receiptPrefix: refusedTextMessage,
  businessDayCutoff: messages.cutoffRefused,
  legalEntityId: messages.legalEntityRefused,
};

type OutletDrawerProps = Pick<LayerProps, "onClose" | "returnFocusTo"> & {
  session: Session;
  title: string;
  /** The outlet to change. Without it the form is for a new one. */
  outlet?: OutletWithPrefix;
  submitLabel: string;
  isSaving: boolean;
  /** Rejects with the error of the API, and the form shows it. */
  onSave: (values: OutletValues) => Promise<void>;
  failureMessages: Partial<Record<ErrorCode, string>>;
  footerStart?: ReactNode;
  /** Last in the form. */
  children?: ReactNode;
};

export function OutletDrawer({
  session,
  title,
  outlet,
  submitLabel,
  isSaving,
  onSave,
  failureMessages,
  footerStart,
  children,
  ...layerProps
}: OutletDrawerProps) {
  const intl = useIntl();
  const formRef = useRef<HTMLFormElement>(null);
  const [failure, setFailure] = useState<Error | null>(null);
  const [defaultValues] = useState(() =>
    outlet ? toOutletInput(outlet) : newOutletInput(),
  );
  const schema = outletSchema(intl);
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

  function toRefusedField({ code, field }: ErrorDetail) {
    const message = refusedFieldMessages[field];
    if (code !== "E-100005" || !message) return undefined;
    return { name: field, message: intl.formatMessage(message) };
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
          messages={failureMessages}
        />
      }
      onSubmit={() => {
        if (form.state.isSubmitting) return;
        setFailure(null);
        void form.handleSubmit();
      }}
      footerStart={footerStart}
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
            autoFocus
            {...fieldProps(field)}
            isReadOnly={isSaving}
          />
        )}
      </form.Field>
      <form.Field name="address">
        {(field) => (
          <TextField
            label={intl.formatMessage(messages.address)}
            placeholder={intl.formatMessage(messages.forReceipt)}
            {...fieldProps(field)}
            isReadOnly={isSaving}
          />
        )}
      </form.Field>
      <form.Field name="phone">
        {(field) => (
          <TextField
            label={intl.formatMessage(messages.phone)}
            type="tel"
            placeholder={intl.formatMessage(messages.forReceipt)}
            {...fieldProps(field)}
            isReadOnly={isSaving}
          />
        )}
      </form.Field>
      {outlet?.receiptPrefix !== undefined && (
        <form.Field name="receiptPrefix">
          {(field) => (
            <ReceiptPrefixField
              session={session}
              outletId={outlet.id}
              {...fieldProps(field)}
              value={field.state.value ?? ""}
              isReadOnly={isSaving}
            />
          )}
        </form.Field>
      )}
      <form.Field name="timeZone">
        {(field) => <ZoneField {...fieldProps(field)} isReadOnly={isSaving} />}
      </form.Field>
      <div>
        <form.Field name="businessDayCutoff">
          {(field) => (
            <CutoffField
              saved={outlet?.businessDayCutoff}
              description={intl.formatMessage(messages.cutoffHelper)}
              {...fieldProps(field)}
              isReadOnly={isSaving}
            />
          )}
        </form.Field>
        {/* There from the start, because a screen reader stays silent about a
            live region that arrives together with its message. */}
        <div role="status" className={styles.dayChange}>
          {outlet && (
            <form.Subscribe selector={(state) => state.values}>
              {(chosen) => <DayChange outlet={outlet} chosen={chosen} />}
            </form.Subscribe>
          )}
        </div>
      </div>
      <form.Field name="legalEntityId">
        {(field) => (
          <LegalEntityField {...fieldProps(field)} isReadOnly={isSaving} />
        )}
      </form.Field>
      {children}
    </Drawer>
  );
}
