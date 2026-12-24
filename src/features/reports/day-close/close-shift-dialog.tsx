import { revalidateLogic, useForm } from "@tanstack/react-form";
import { useRef, useState } from "react";
import {
  defineMessage,
  defineMessages,
  FormattedMessage,
  useIntl,
} from "react-intl";
import * as v from "valibot";
import { fieldProps } from "../../../components/form/field-props.ts";
import { focusFirstInvalidField } from "../../../components/form/focus-field.ts";
import {
  refusedTextMessage,
  showRefusal,
} from "../../../components/form/show-refusal.ts";
import { SaveFailed } from "../../../components/save-failed.tsx";
import { Button } from "../../../components/ui/button/button.tsx";
import { CloseButton } from "../../../components/ui/dialog/close-button.tsx";
import { Dialog } from "../../../components/ui/dialog/dialog.tsx";
import type { LayerProps } from "../../../components/ui/dialog/layer.tsx";
import { MoneyField } from "../../../components/ui/money-field/money-field.tsx";
import { TextField } from "../../../components/ui/text-field/text-field.tsx";
import { useToast } from "../../../components/ui/toast/toast.tsx";
import type {
  ErrorDetail,
  Session,
  Shift,
} from "../../../lib/api/generated/model/index.valibot.ts";
import { useCloseShift } from "./shift-query.ts";

const messages = defineMessages({
  countedCash: {
    id: "reports.closeShift.countedCash",
    defaultMessage: "Kas dihitung (opsional)",
  },
  countedCashHelper: {
    id: "reports.closeShift.countedCashHelper",
    defaultMessage: "Kosongkan kalau laci kas tidak bisa dihitung.",
  },
  tooMuch: {
    id: "reports.closeShift.tooMuch",
    defaultMessage: "Jumlah terlalu besar.",
  },
  note: { id: "reports.closeShift.note", defaultMessage: "Alasan" },
  noteHelper: {
    id: "reports.closeShift.noteHelper",
    defaultMessage: "Wajib. Tersimpan di riwayat shift.",
  },
  noteEmpty: {
    id: "reports.closeShift.noteEmpty",
    defaultMessage: "Tulis alasannya.",
  },
  noteTooLong: {
    id: "reports.closeShift.noteTooLong",
    defaultMessage: "Maksimal 200 karakter.",
  },
  cancel: { id: "reports.closeShift.cancel", defaultMessage: "Batal" },
  close: { id: "reports.closeShift.close", defaultMessage: "Tutup shift" },
  closed: { id: "reports.closeShift.closed", defaultMessage: "Shift ditutup" },
  closedBefore: {
    id: "reports.closeShift.closedBefore",
    defaultMessage: "Shift ini sudah ditutup.",
  },
  notClosed: {
    id: "reports.closeShift.notClosed",
    defaultMessage: "Shift belum ditutup",
  },
});
const titleMessage = defineMessage<{ name: string }>({
  id: "reports.closeShift.title",
  defaultMessage: "Tutup shift {name} dari sini?",
});
const titleAtTillMessage = defineMessage<{ till: string }>({
  id: "reports.closeShift.titleAtTill",
  defaultMessage: "Tutup shift di {till} dari sini?",
});
const subtitleMessage = defineMessage<{ till: string }>({
  id: "reports.closeShift.subtitle",
  defaultMessage:
    "Penjualan yang masih di {till} tetap diterima kalau tablet itu sinkron nanti, dan shift ini akan ditandai.",
});

/** More the API does not take. */
const maxCountedCash = 10_000_000_000_000;

type CloseShiftDialogProps = Pick<LayerProps, "onClose" | "returnFocusTo"> & {
  session: Session;
  shift: Shift;
};

/** Asks for the count and the reason before a shift is closed from here. */
export function CloseShiftDialog({
  session,
  shift,
  onClose,
  returnFocusTo,
}: CloseShiftDialogProps) {
  const intl = useIntl();
  const showToast = useToast();
  const formRef = useRef<HTMLFormElement>(null);
  const { mutateAsync: closeShift, isPending } = useCloseShift(shift);
  const [failure, setFailure] = useState<Error | null>(null);

  const schema = v.object({
    countedCash: v.nullable(
      v.pipe(
        v.number(),
        v.maxValue(maxCountedCash, intl.formatMessage(messages.tooMuch)),
      ),
    ),
    note: v.pipe(
      v.string(),
      v.trim(),
      v.nonEmpty(intl.formatMessage(messages.noteEmpty)),
      v.maxCodePoints(200, intl.formatMessage(messages.noteTooLong)),
    ),
  });
  const defaultValues: v.InferInput<typeof schema> = {
    countedCash: null,
    note: "",
  };
  const form = useForm({
    defaultValues,
    validationLogic: revalidateLogic(),
    validators: { onDynamic: schema },
    onSubmitInvalid: ({ formApi }) =>
      focusFirstInvalidField(formRef.current, formApi),
    onSubmit: async ({ value, formApi }) => {
      try {
        const input = v.parse(schema, value);
        const { shift: closed } = await closeShift(input);
        // Also after a try whose answer got lost, unless that one had another
        // count: then the count of now is not the one that is kept.
        const isOwn =
          closed.closeSource === "back_office" &&
          closed.closedBy?.id === session.staffId &&
          closed.countedCash === input.countedCash;
        showToast(
          intl.formatMessage(isOwn ? messages.closed : messages.closedBefore),
        );
      } catch (error) {
        if (!showRefusal(formRef.current, formApi, error, toRefusedField)) {
          setFailure(error as Error);
        }
        return;
      }
      onClose();
    },
  });

  function toRefusedField({ code, field }: ErrorDetail) {
    return code === "E-100005" && field === "note"
      ? { name: field, message: intl.formatMessage(refusedTextMessage) }
      : undefined;
  }

  const { openedBy, deviceName: till } = shift;
  return (
    <Dialog
      title={
        openedBy.name === null
          ? intl.formatMessage(titleAtTillMessage, { till })
          : intl.formatMessage(titleMessage, { name: openedBy.name })
      }
      subtitle={intl.formatMessage(subtitleMessage, { till })}
      formRef={formRef}
      isBusy={isPending}
      onClose={onClose}
      returnFocusTo={returnFocusTo}
      banner={
        <SaveFailed
          error={failure}
          session={session}
          title={intl.formatMessage(messages.notClosed)}
        />
      }
      onSubmit={() => {
        if (form.state.isSubmitting) return;
        setFailure(null);
        void form.handleSubmit();
      }}
      footer={
        <>
          <CloseButton>
            <FormattedMessage {...messages.cancel} />
          </CloseButton>
          <Button type="submit" variant="danger" isPending={isPending}>
            <FormattedMessage {...messages.close} />
          </Button>
        </>
      }
    >
      <form.Field name="countedCash">
        {(field) => (
          <MoneyField
            label={intl.formatMessage(messages.countedCash)}
            description={intl.formatMessage(messages.countedCashHelper)}
            autoFocus
            {...fieldProps(field)}
            isReadOnly={isPending}
          />
        )}
      </form.Field>
      <form.Field name="note">
        {(field) => (
          <TextField
            label={intl.formatMessage(messages.note)}
            description={intl.formatMessage(messages.noteHelper)}
            autoComplete="off"
            {...fieldProps(field)}
            isReadOnly={isPending}
          />
        )}
      </form.Field>
    </Dialog>
  );
}
