import { revalidateLogic, useForm, useStore } from "@tanstack/react-form";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";
import {
  defineMessage,
  defineMessages,
  FormattedMessage,
  useIntl,
} from "react-intl";
import * as v from "valibot";
import { DiscardGuard } from "../../components/discard-guard.tsx";
import { fieldProps } from "../../components/form/field-props.ts";
import { focusFirstInvalidField } from "../../components/form/focus-field.ts";
import {
  refusedTextMessage,
  showRefusal,
} from "../../components/form/show-refusal.ts";
import { Button } from "../../components/ui/button/button.tsx";
import { Checkbox } from "../../components/ui/checkbox/checkbox.tsx";
import { OptionCards } from "../../components/ui/option-cards/option-cards.tsx";
import { TextArea } from "../../components/ui/text-area/text-area.tsx";
import { useToast } from "../../components/ui/toast/toast.tsx";
import { readOnlyReason } from "../../lib/access.ts";
import {
  getGetOutletReceiptSettingsQueryOptions,
  updateOutletReceiptSettings,
} from "../../lib/api/generated/endpoints.ts";
import type {
  Outlet,
  ReceiptSettings,
  ReceiptSettingsUpdate,
  Session,
} from "../../lib/api/generated/model/index.valibot.ts";
import formStyles from "./form.module.css";
import { keepSaved } from "./keep-saved.ts";
import type { ReceiptTexts } from "./receipt-sample.tsx";

const messages = defineMessages({
  headerText: {
    id: "settings.receipt.headerText",
    defaultMessage: "Teks atas struk",
  },
  lines: {
    id: "settings.receipt.lines",
    defaultMessage: "Boleh beberapa baris, paling banyak 300 karakter.",
  },
  footerText: {
    id: "settings.receipt.footerText",
    defaultMessage: "Teks bawah struk",
  },
  tooLong: {
    id: "settings.receipt.tooLong",
    defaultMessage: "Teks terlalu panjang. Pakai maksimal 300 karakter.",
  },
  paperWidth: {
    id: "settings.receipt.paperWidth",
    defaultMessage: "Lebar kertas",
  },
  narrow: { id: "settings.receipt.narrow", defaultMessage: "Kertas kecil" },
  narrowFigure: {
    id: "settings.receipt.narrowFigure",
    defaultMessage: "58 mm",
  },
  narrowDescription: {
    id: "settings.receipt.narrowDescription",
    defaultMessage: "Printer Bluetooth genggam",
  },
  wide: { id: "settings.receipt.wide", defaultMessage: "Kertas lebar" },
  wideFigure: { id: "settings.receipt.wideFigure", defaultMessage: "80 mm" },
  wideDescription: {
    id: "settings.receipt.wideDescription",
    defaultMessage: "Printer kasir meja",
  },
  orderTicket: {
    id: "settings.receipt.orderTicket",
    defaultMessage: "Cetak tiket pesanan setelah struk",
  },
  orderTicketDescription: {
    id: "settings.receipt.orderTicketDescription",
    defaultMessage:
      "Slip kedua untuk dapur atau barista. Nomor pesanan tetap ada walau tiket dimatikan.",
  },
  save: { id: "settings.receipt.save", defaultMessage: "Simpan" },
});
const savedMessage = defineMessage<{ outlet: string }>({
  id: "settings.receipt.saved",
  defaultMessage: "Pengaturan struk {outlet} tersimpan",
});

type ReceiptFormProps = {
  session: Session;
  outlet: Outlet;
  saved: ReceiptSettings;
  /** Undefined once nothing is left that is not saved. */
  onTyped: (texts: ReceiptTexts | undefined) => void;
  /** Undefined when the person tries again. */
  onFailure: (error: Error | undefined) => void;
};

/** What one outlet prints. Another outlet has a form of its own. */
export function ReceiptForm({
  session,
  outlet,
  saved,
  onTyped,
  onFailure,
}: ReceiptFormProps) {
  const intl = useIntl();
  const queryClient = useQueryClient();
  const showToast = useToast();
  const formRef = useRef<HTMLFormElement>(null);
  // A refused save reads the session again. Asked at every render, this would
  // take the button away while the text says to press it once more.
  const [mayWrite] = useState(() =>
    session.permissions.includes("receipt-settings.manage"),
  );
  const locked = readOnlyReason(intl, session);
  const settingsQuery = getGetOutletReceiptSettingsQueryOptions(outlet.id);
  const save = useMutation({
    // The API replaces all four at once, and somebody else can have changed one
    // that nobody has touched here. Read inside the mutation, because the read
    // is refused first when the person has lost the outlet.
    mutationFn: async (
      toBody: (newest: ReceiptSettings) => ReceiptSettingsUpdate,
    ) => {
      const { result } = await queryClient.fetchQuery(settingsQuery);
      return updateOutletReceiptSettings(outlet.id, toBody(result));
    },
    ...keepSaved(queryClient, settingsQuery.queryKey),
  });
  const text = v.pipe(
    v.string(),
    // The API takes a line break and no other control character.
    v.transform((typed) => typed.replaceAll("\t", " ")),
    v.maxCodePoints(300, intl.formatMessage(messages.tooLong)),
    v.transform((typed) => (typed.trim() ? typed : null)),
  );
  const schema = v.object({
    headerText: text,
    footerText: text,
    paperWidth: v.pipe(v.nullable(v.string()), v.picklist(["mm58", "mm80"])),
    orderTicketEnabled: v.boolean(),
  });
  const form = useForm({
    defaultValues: toInput(saved),
    validationLogic: revalidateLogic(),
    validators: { onDynamic: schema },
    listeners: {
      onChange: ({ formApi: { state } }) =>
        onTyped(state.isDefaultValue ? undefined : state.values),
    },
    onSubmitInvalid: ({ formApi }) =>
      focusFirstInvalidField(formRef.current, formApi),
    onSubmit: async ({ value, formApi }) => {
      const typed = v.parse(schema, value);
      const { fieldMeta } = formApi.state;
      onTyped(value);
      try {
        const { result } = await save.mutateAsync((newest) => {
          const pick = <Name extends keyof typeof typed>(name: Name) =>
            fieldMeta[name]?.isDirty ? typed[name] : newest[name];
          return {
            headerText: pick("headerText"),
            footerText: pick("footerText"),
            paperWidth: pick("paperWidth"),
            orderTicketEnabled: pick("orderTicketEnabled"),
          };
        });
        formApi.reset(toInput(result));
        onTyped(undefined);
        showToast(intl.formatMessage(savedMessage, { outlet: outlet.name }));
      } catch (error) {
        const isOnField = showRefusal(
          formRef.current,
          formApi,
          error,
          ({ field }) => ({
            name: field,
            message: intl.formatMessage(refusedTextMessage),
          }),
        );
        if (!isOnField) onFailure(error as Error);
      }
    },
  });
  const isDirty = useStore(form.store, (state) => !state.isDefaultValue);
  const isSaving = useStore(form.store, (state) => state.isSubmitting);
  const isReadOnly = !mayWrite || locked !== undefined || isSaving;

  return (
    <form
      ref={formRef}
      className={formStyles.form}
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        if (form.state.isSubmitting) return;
        onFailure(undefined);
        void form.handleSubmit();
      }}
    >
      <DiscardGuard
        isDirty={isDirty}
        isBusy={isSaving}
        onDiscard={() => {
          form.reset();
          onTyped(undefined);
          onFailure(undefined);
        }}
      />
      <form.Field name="headerText">
        {(field) => (
          <TextArea
            label={intl.formatMessage(messages.headerText)}
            description={<FormattedMessage {...messages.lines} />}
            {...fieldProps(field)}
            isReadOnly={isReadOnly}
          />
        )}
      </form.Field>
      <form.Field name="footerText">
        {(field) => (
          <TextArea
            label={intl.formatMessage(messages.footerText)}
            {...fieldProps(field)}
            isReadOnly={isReadOnly}
          />
        )}
      </form.Field>
      <form.Field name="paperWidth">
        {(field) => (
          <OptionCards
            label={intl.formatMessage(messages.paperWidth)}
            options={[
              {
                id: "mm58",
                title: intl.formatMessage(messages.narrow),
                figure: intl.formatMessage(messages.narrowFigure),
                description: intl.formatMessage(messages.narrowDescription),
              },
              {
                id: "mm80",
                title: intl.formatMessage(messages.wide),
                figure: intl.formatMessage(messages.wideFigure),
                description: intl.formatMessage(messages.wideDescription),
              },
            ]}
            {...fieldProps(field)}
            isReadOnly={isReadOnly}
          />
        )}
      </form.Field>
      <form.Field name="orderTicketEnabled">
        {(field) => (
          <Checkbox
            label={intl.formatMessage(messages.orderTicket)}
            description={
              <FormattedMessage {...messages.orderTicketDescription} />
            }
            {...fieldProps(field)}
            isReadOnly={isReadOnly}
          />
        )}
      </form.Field>
      {mayWrite && (
        <Button type="submit" isPending={isSaving} unavailableReason={locked}>
          <FormattedMessage {...messages.save} />
        </Button>
      )}
    </form>
  );
}

type Input = {
  headerText: string;
  footerText: string;
  paperWidth: string | null;
  orderTicketEnabled: boolean;
};

function toInput(saved: ReceiptSettings): Input {
  const { headerText, footerText, paperWidth, orderTicketEnabled } = saved;
  return {
    headerText: headerText ?? "",
    footerText: footerText ?? "",
    paperWidth,
    orderTicketEnabled,
  };
}
