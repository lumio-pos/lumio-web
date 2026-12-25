import { useStore } from "@tanstack/react-form";
import { useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { defineMessages, FormattedMessage, useIntl } from "react-intl";
import { fieldProps } from "../../../components/form/field-props.ts";
import {
  refusedTextMessage,
  showRefusal,
} from "../../../components/form/show-refusal.ts";
import { LoadFailedPage } from "../../../components/layout/load-failed-page.tsx";
import { PendingStatus } from "../../../components/pending-status.tsx";
import { SaveFailed } from "../../../components/save-failed.tsx";
import { Button } from "../../../components/ui/button/button.tsx";
import { CloseButton } from "../../../components/ui/dialog/close-button.tsx";
import type { LayerProps } from "../../../components/ui/dialog/layer.tsx";
import { Drawer } from "../../../components/ui/drawer/drawer.tsx";
import { SelectField } from "../../../components/ui/select-field/select-field.tsx";
import { SkeletonBar } from "../../../components/ui/skeleton-bar/skeleton-bar.tsx";
import { TextField } from "../../../components/ui/text-field/text-field.tsx";
import { useToast } from "../../../components/ui/toast/toast.tsx";
import { useCreateRefund } from "../../../lib/api/generated/endpoints.ts";
import type {
  ErrorDetail,
  RefundCreate,
  Sale,
  Session,
} from "../../../lib/api/generated/model/index.valibot.ts";
import { invalidateReads } from "../../../lib/api/invalidate.ts";
import { ApiError } from "../../../lib/api/request.ts";
import { formatRupiah } from "../../../lib/format.ts";
import { reasonMessages, refundReasons } from "./labels.ts";
import styles from "./refund-drawer.module.css";
import { chosenAmounts, noteMissingMessage } from "./refund-input.ts";
import { RefundLines } from "./refund-lines.tsx";
import { RefundPayment } from "./refund-payment.tsx";
import { includedTax, nextRefundId, refundLines } from "./refund-rules.ts";
import { useRefundChoices, useRefundForm } from "./use-refund-form.ts";

const messages = defineMessages({
  notLoaded: {
    id: "reports.refund.drawer.notLoaded",
    defaultMessage: "Refund belum bisa dibuat",
  },
  reason: { id: "reports.refund.drawer.reason", defaultMessage: "Alasan" },
  chooseReason: {
    id: "reports.refund.drawer.chooseReason",
    defaultMessage: "Pilih alasan",
  },
  note: {
    id: "reports.refund.drawer.note",
    defaultMessage: "Catatan (opsional)",
  },
  requiredNote: {
    id: "reports.refund.drawer.requiredNote",
    defaultMessage: "Catatan",
  },
  noteExample: {
    id: "reports.refund.drawer.noteExample",
    defaultMessage: "Contoh: pelanggan minta es kopi tanpa gula",
  },
  total: {
    id: "reports.refund.drawer.total",
    defaultMessage: "Total refund",
  },
  otherTender: {
    id: "reports.refund.drawer.otherTender",
    defaultMessage: "Pilih metode selain tunai.",
  },
  onlyOnTill: {
    id: "reports.refund.drawer.onlyOnTill",
    defaultMessage: "Tidak ada item yang bisa direfund di sini.",
  },
  cancel: { id: "reports.refund.drawer.cancel", defaultMessage: "Batal" },
  notSaved: {
    id: "reports.refund.drawer.notSaved",
    defaultMessage: "Refund belum tersimpan",
  },
  missingRight: {
    id: "reports.refund.drawer.missingRight",
    defaultMessage:
      "Peranmu tidak lagi bisa membuat refund. Isianmu tetap ada di sini.",
  },
  otherRefund: {
    id: "reports.refund.drawer.otherRefund",
    defaultMessage:
      "Struk ini sudah direfund. Tutup, lalu cek refund yang tersimpan sebelum membuat yang baru.",
  },
  otherReceipt: {
    id: "reports.refund.drawer.otherReceipt",
    defaultMessage: "Struk ini berubah. Tutup, lalu muat ulang halaman.",
  },
  otherQuantity: {
    id: "reports.refund.drawer.otherQuantity",
    defaultMessage: "Jumlah yang bisa direfund sudah berubah. Cek lagi.",
  },
  tenderGone: {
    id: "reports.refund.drawer.tenderGone",
    defaultMessage:
      "Metode ini tidak dipakai lagi di outlet ini. Pilih yang lain.",
  },
  shiftClosed: {
    id: "reports.refund.drawer.shiftClosed",
    defaultMessage:
      "Shift ini sudah ditutup. Pilih shift lain atau metode selain tunai.",
  },
});
const titleMessages = defineMessages<{ title: { number: string } }>({
  title: {
    id: "reports.refund.drawer.title",
    defaultMessage: "Refund struk {number}",
  },
});
const amountMessages = defineMessages<{
  submit: { amount: string };
  tax: { amount: string };
  done: { amount: string };
}>({
  submit: {
    id: "reports.refund.drawer.submit",
    defaultMessage: "Refund {amount}",
  },
  tax: {
    id: "reports.refund.drawer.tax",
    defaultMessage: "Termasuk PBJT {amount}",
  },
  done: {
    id: "reports.refund.drawer.done",
    defaultMessage: "Refund {amount} tersimpan",
  },
});

type RefundDrawerProps = Pick<LayerProps, "onClose" | "returnFocusTo"> & {
  session: Session;
  sale: Sale;
  outletName: string;
};

export function RefundDrawer({
  session,
  sale: shown,
  outletName,
  onClose,
  returnFocusTo,
}: RefundDrawerProps) {
  const intl = useIntl();
  const queryClient = useQueryClient();
  const showToast = useToast();
  const formRef = useRef<HTMLFormElement>(null);
  const [failure, setFailure] = useState<Error | null>(null);
  const {
    choices,
    canSeeShifts,
    isPending,
    hasFailed,
    error,
    isRetrying,
    retry,
    readSaleAgain,
  } = useRefundChoices(session, shown);
  const { sale, saleKinds, tenders, shifts } = choices;
  const lines = refundLines(sale, saleKinds);
  const isReady = !isPending && !hasFailed;

  const create = useCreateRefund({
    mutation: {
      // After a failure too. The refund can be stored although the answer got
      // lost, and a refusal says that a list here is an old one.
      onSettled: () =>
        void invalidateReads(
          queryClient,
          "/api/sales",
          "/api/refunds",
          "/api/shifts",
          "/api/reports",
          // The tenders, the day closes and the stock.
          `/api/outlets/${sale.outletId}`,
          "/api/stock-alerts",
        ),
    },
  });
  const isSaving = create.isPending;

  const form = useRefundForm({
    choices,
    formRef,
    onSubmit: async (refund) => {
      try {
        const { result } = await create.mutateAsync({
          saleId: sale.id,
          data: { id: nextRefundId(sale), ...refund },
        });
        const amount = formatRupiah(intl, result.totalAmount);
        showToast(intl.formatMessage(amountMessages.done, { amount }));
        onClose();
      } catch (error) {
        if (error instanceof ApiError && error.hasCode("E-400004")) {
          void readSaleAgain();
        }
        const isShown = showRefusal(formRef.current, form, error, (detail) =>
          toRefusedField(detail, refund),
        );
        if (!isShown) setFailure(error as Error);
      }
    },
  });
  const isDirty = useStore(form.store, (state) => !state.isDefaultValue);
  const values = useStore(form.store, (state) => state.values);

  function toRefusedField(
    { code, field }: ErrorDetail,
    { lines }: Pick<RefundCreate, "lines">,
  ) {
    const refusal = (name: string, message: { id: string }) => ({
      name,
      message: intl.formatMessage(message),
    });
    switch (code) {
      case "E-100005":
        return refusal(field, refusedTextMessage);
      case "E-400004": {
        // "lines.0.quantity", and only the chosen lines were sent.
        const refused = lines[Number(field.split(".")[1])];
        const index = sale.lines.findIndex(
          ({ id }) => id === refused?.saleLineId,
        );
        return refusal(`lines[${index}].isChosen`, messages.otherQuantity);
      }
      case "E-400005":
        return refusal("tenderId", messages.tenderGone);
      case "E-400006":
      case "E-400007":
        return refusal("shiftId", messages.shiftClosed);
      case "E-400008":
        return refusal("note", noteMissingMessage);
      default:
        return undefined;
    }
  }

  const amounts = chosenAmounts(values, lines);
  const total = amounts.reduce((sum, { amount }) => sum + amount, 0);
  const tax = includedTax(sale, amounts);
  const isCash =
    tenders.find(({ id }) => id === values.tenderId)?.kind === "cash";
  const noCashReason =
    isCash && shifts.length === 0
      ? intl.formatMessage(messages.otherTender)
      : undefined;
  const isOnlyOnTill =
    lines.every(({ left }) => left === 0) &&
    lines.some(({ refusal }) => refusal !== null);

  return (
    <Drawer
      title={intl.formatMessage(titleMessages.title, {
        number: shown.receiptNumber,
      })}
      formRef={formRef}
      isDirty={isDirty}
      isBusy={isSaving}
      onClose={onClose}
      returnFocusTo={returnFocusTo}
      banner={
        <>
          <PendingStatus isPending={isPending} />
          <SaveFailed
            error={failure}
            session={session}
            title={intl.formatMessage(messages.notSaved)}
            messages={{
              "E-100009": intl.formatMessage(messages.otherRefund),
              "E-110011": intl.formatMessage(messages.missingRight),
              "E-400001": intl.formatMessage(messages.otherReceipt),
              "E-400003": intl.formatMessage(messages.otherReceipt),
            }}
          />
        </>
      }
      onSubmit={() => {
        if (form.state.isSubmitting) return;
        setFailure(null);
        void form.handleSubmit();
      }}
      footer={
        isReady && (
          <>
            <CloseButton>
              <FormattedMessage {...messages.cancel} />
            </CloseButton>
            <Button
              type="submit"
              isPending={isSaving}
              unavailableReason={
                isOnlyOnTill
                  ? intl.formatMessage(messages.onlyOnTill)
                  : noCashReason
              }
            >
              {intl.formatMessage(amountMessages.submit, {
                amount: formatRupiah(intl, total),
              })}
            </Button>
          </>
        )
      }
    >
      {isPending && (
        <div aria-busy className={styles.loading}>
          <SkeletonBar width={160} />
          <SkeletonBar width={280} />
          <SkeletonBar width={220} />
        </div>
      )}
      {hasFailed && (
        <LoadFailedPage
          title={intl.formatMessage(messages.notLoaded)}
          error={error}
          isRetrying={isRetrying}
          onRetry={() => void retry()}
        />
      )}
      {isReady && (
        <>
          <RefundLines form={form} lines={lines} isReadOnly={isSaving} />
          <form.Field name="reason">
            {(field) => (
              <SelectField
                {...fieldProps(field)}
                label={intl.formatMessage(messages.reason)}
                placeholder={intl.formatMessage(messages.chooseReason)}
                options={refundReasons.map((id) => ({
                  id,
                  name: intl.formatMessage(reasonMessages[id]),
                }))}
                isReadOnly={isSaving}
              />
            )}
          </form.Field>
          <RefundPayment
            form={form}
            tenders={tenders}
            shifts={shifts}
            canSeeShifts={canSeeShifts}
            outletName={outletName}
            noCashReason={noCashReason}
            isReadOnly={isSaving}
          />
          <form.Field name="note">
            {(field) => (
              <TextField
                {...fieldProps(field)}
                label={intl.formatMessage(
                  values.reason === "other"
                    ? messages.requiredNote
                    : messages.note,
                )}
                placeholder={intl.formatMessage(messages.noteExample)}
                autoComplete="off"
                isReadOnly={isSaving}
              />
            )}
          </form.Field>
          <div className={styles.total}>
            <div className={styles.totalTexts}>
              <span className="lumio-text-label">
                <FormattedMessage {...messages.total} />
              </span>
              {tax !== 0 && (
                <span className={`lumio-text-caption ${styles.tax}`}>
                  {intl.formatMessage(amountMessages.tax, {
                    amount: formatRupiah(intl, tax),
                  })}
                </span>
              )}
            </div>
            <span className="lumio-text-title-l">
              {formatRupiah(intl, total)}
            </span>
          </div>
        </>
      )}
    </Drawer>
  );
}
