import { type QueryClient, useQueryClient } from "@tanstack/react-query";
import { useEffect, useEffectEvent } from "react";
import { defineMessages, useIntl } from "react-intl";
import { SaveFailed } from "../../components/save-failed.tsx";
import { ConfirmDialog } from "../../components/ui/dialog/confirm-dialog.tsx";
import { useToast } from "../../components/ui/toast/toast.tsx";
import {
  getGetSubscriptionQueryKey,
  useUpdateSubscriptionInterval,
} from "../../lib/api/generated/endpoints.ts";
import type {
  BillingInterval,
  PlanPrice,
  Session,
} from "../../lib/api/generated/model/index.valibot.ts";
import { invalidateReads } from "../../lib/api/invalidate.ts";
import { formatRupiah } from "../../lib/format.ts";
import type { OpenInvoice } from "./status-texts.ts";

type Chosen = { interval: BillingInterval };

const messages = defineMessages<{
  title: Chosen;
  price: Chosen & { price: string };
  openInvoice: { number: string };
  confirm: Chosen;
  done: Chosen;
}>({
  title: {
    id: "billing.change.title",
    defaultMessage:
      "Ganti ke bayar {interval, select, yearly {tahunan} other {bulanan}}?",
  },
  price: {
    id: "billing.change.price",
    defaultMessage:
      "Mulai tagihan berikutnya kamu bayar {price} per outlet per {interval, select, yearly {tahun} other {bulan}}.",
  },
  openInvoice: {
    id: "billing.change.openInvoice",
    defaultMessage:
      "Tagihan {number} yang belum dibayar ikut dihitung ulang, nomornya tetap. Kalau kamu sudah transfer, tunggu sampai tagihannya lunas dulu.",
  },
  confirm: {
    id: "billing.change.confirm",
    defaultMessage:
      "Ganti ke {interval, select, yearly {tahunan} other {bulanan}}",
  },
  done: {
    id: "billing.change.done",
    defaultMessage:
      "Cara bayar diganti ke {interval, select, yearly {tahunan} other {bulanan}}",
  },
});
const texts = defineMessages({
  someInvoice: {
    id: "billing.change.someInvoice",
    defaultMessage:
      "Tagihan yang belum dibayar ikut dihitung ulang, nomornya tetap. Kalau kamu sudah transfer, tunggu sampai tagihannya lunas dulu.",
  },
  failed: {
    id: "billing.change.failed",
    defaultMessage: "Cara bayar belum diganti",
  },
  forbidden: {
    id: "billing.change.forbidden",
    defaultMessage: "Peranmu tidak lagi bisa mengganti cara bayar.",
  },
});

type ChangeIntervalProps = {
  session: Session;
  /** The one to change to. */
  interval: BillingInterval;
  price: PlanPrice;
  openInvoice: OpenInvoice;
  onClose: () => void;
};

/** Asks before the business pays in the other way. */
export function ChangeInterval({
  session,
  interval,
  price: { monthlyPerOutlet, yearlyPerOutlet },
  openInvoice,
  onClose,
}: ChangeIntervalProps) {
  const intl = useIntl();
  const queryClient = useQueryClient();
  const showToast = useToast();
  const change = useUpdateSubscriptionInterval({
    mutation: {
      onSuccess: async (answer) => {
        const queryKey = getGetSubscriptionQueryKey();
        // An older answer that is still on its way would replace this one.
        await queryClient.cancelQueries({ queryKey });
        queryClient.setQueryData(queryKey, answer);
        await readInvoicesAgain(queryClient);
        showToast(intl.formatMessage(messages.done, { interval }));
      },
      // Without a clear answer the change can have been made all the same.
      onError: () => {
        void invalidateReads(queryClient, "/api/subscription");
        void readInvoicesAgain(queryClient);
      },
    },
  });

  const isDone = change.isSuccess;
  const close = useEffectEvent(onClose);
  // Not in onSuccess, which runs a moment before the page has the new invoices:
  // the old amount would stand there without the question above it.
  useEffect(() => {
    if (isDone) close();
  }, [isDone]);

  const amount = interval === "yearly" ? yearlyPerOutlet : monthlyPerOutlet;
  return (
    <ConfirmDialog
      title={intl.formatMessage(messages.title, { interval })}
      confirmLabel={intl.formatMessage(messages.confirm, { interval })}
      tone="primary"
      isPending={change.isPending}
      failure={
        <SaveFailed
          error={change.error}
          session={session}
          title={intl.formatMessage(texts.failed)}
          messages={{ "E-110011": intl.formatMessage(texts.forbidden) }}
        />
      }
      onConfirm={() => change.mutate({ data: { billingInterval: interval } })}
      onClose={onClose}
    >
      {intl.formatMessage(messages.price, {
        interval,
        price: formatRupiah(intl, amount),
      })}{" "}
      {describeOpenInvoice()}
    </ConfirmDialog>
  );

  function describeOpenInvoice(): string | undefined {
    if (openInvoice === null) return undefined;
    return openInvoice
      ? intl.formatMessage(messages.openInvoice, { number: openInvoice.number })
      : intl.formatMessage(texts.someInvoice);
  }
}

/**
 * The change also changes an open invoice, or brings one. When the new amount
 * cannot be read, the old one does not stay for somebody to transfer it.
 */
async function readInvoicesAgain(queryClient: QueryClient): Promise<void> {
  await invalidateReads(queryClient, "/api/invoices");
  const unread = queryClient.getQueryCache().findAll({
    queryKey: ["/api/invoices"],
    predicate: ({ state }) => state.status === "error",
  });
  for (const query of unread) query.setState({ data: undefined });
}
