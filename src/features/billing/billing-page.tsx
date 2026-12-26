import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useEffectEvent, useRef } from "react";
import { defineMessage, defineMessages, useIntl } from "react-intl";
import { LoadFailedPage } from "../../components/layout/load-failed-page.tsx";
import { LoadFailed } from "../../components/layout/load-failed.tsx";
import { PageHeader } from "../../components/layout/page-header.tsx";
import { Page } from "../../components/layout/page.tsx";
import { PendingStatus } from "../../components/pending-status.tsx";
import { StatusBanner } from "../../components/ui/status-banner/status-banner.tsx";
import {
  useGetBillingPlan,
  useGetSubscription,
  useListInvoices,
} from "../../lib/api/generated/endpoints.ts";
import type {
  Invoice,
  Session,
  Subscription,
} from "../../lib/api/generated/model/index.valibot.ts";
import { invalidateReads } from "../../lib/api/invalidate.ts";
import { hasFailed, isLoading, useRetry } from "../../lib/query-state.ts";
import { suspendedSince } from "../../lib/suspension.ts";
import styles from "./billing-page.module.css";
import { CardSkeleton } from "./card-skeleton.tsx";
import cardStyles from "./card.module.css";
import { InvoiceCard } from "./invoice-card.tsx";
import { InvoiceDrawer } from "./invoice-drawer.tsx";
import { InvoiceTable } from "./invoice-table.tsx";
import { StatusCard } from "./status-card.tsx";
import {
  describeBanner,
  isInvoiceLate,
  type OpenInvoice,
} from "./status-texts.ts";

const messages = defineMessages({
  documentTitle: {
    id: "billing.page.documentTitle",
    defaultMessage: "Langganan · Lumio",
  },
  title: { id: "billing.page.title", defaultMessage: "Langganan" },
  subtitle: {
    id: "billing.page.subtitle",
    defaultMessage: "Satu paket dengan semua fitur, dibayar per outlet.",
  },
  failed: {
    id: "billing.page.failed",
    defaultMessage: "Langganan belum bisa dibuka",
  },
  invoicesFailed: {
    id: "billing.page.invoicesFailed",
    defaultMessage: "Tagihan belum bisa dibuka",
  },
});
// A browser proposes it as the name of the file.
const invoiceTitleMessage = defineMessage<{ number: string }>({
  id: "billing.page.invoiceTitle",
  defaultMessage: "Tagihan {number} · Lumio",
});

type BillingPageProps = {
  session: Session;
  /** Of the invoice that stands open beside the list. */
  invoiceId: string | undefined;
  onInvoiceOpen: (id: string) => void;
  onInvoiceClose: () => void;
};

export function BillingPage({
  session,
  invoiceId,
  onInvoiceOpen,
  onInvoiceClose,
}: BillingPageProps) {
  const intl = useIntl();
  const queryClient = useQueryClient();
  const now = Date.now();
  const subscription = useGetSubscription();
  const plan = useGetBillingPlan({ query: { staleTime: 5 * 60_000 } });
  // One a month, so a page of the most that the API gives holds 16 years.
  const invoices = useListInvoices({ pageSize: 200, sort: "-issuedAt" });
  const { titleRef, retry } = useRetry(
    [subscription, plan, invoices].filter(hasFailed),
  );
  const onRetry = () => void retry();

  const isStateOfSessionOld =
    subscription.isSuccess &&
    !subscription.isFetching &&
    (subscription.data.result.status.state !==
      session.subscriptionStatus.state ||
      suspendedSince(subscription.data.result.status) !==
        suspendedSince(session.subscriptionStatus));
  useEffect(() => {
    if (!isStateOfSessionOld) return;
    // A payment has come in, a time has run out, or Lumio has acted. The banner
    // above the other pages and what may be changed there follow the session.
    void invalidateReads(queryClient, "/api/auth/get-session");
  }, [isStateOfSessionOld, queryClient]);

  const namedInvoice = invoices.data?.result.find(({ id }) => id === invoiceId);
  const isUnknown =
    invoiceId !== undefined &&
    !namedInvoice &&
    invoices.isSuccess &&
    !invoices.isFetching;
  const takeOffUnknown = useEffectEvent(onInvoiceClose);
  useEffect(() => {
    if (isUnknown) takeOffUnknown();
  }, [isUnknown]);

  // The subscription tells whether the invoice is late.
  const shownInvoice = subscription.data && namedInvoice;
  // Paper shows the invoice that stands open, so one from the list opens first.
  const isPrintDue = useRef(false);
  const printFromList = ({ id }: Invoice) => {
    isPrintDue.current = true;
    onInvoiceOpen(id);
  };
  useEffect(() => {
    // Whoever goes back before it has opened wants no paper any more.
    if (!invoiceId) isPrintDue.current = false;
    if (!shownInvoice || !isPrintDue.current) return;
    isPrintDue.current = false;
    window.print();
  }, [invoiceId, shownInvoice]);

  return (
    <Page
      documentTitle={
        shownInvoice
          ? intl.formatMessage(invoiceTitleMessage, shownInvoice)
          : intl.formatMessage(messages.documentTitle)
      }
    >
      <PageHeader
        ref={titleRef}
        title={intl.formatMessage(messages.title)}
        subtitle={intl.formatMessage(messages.subtitle)}
      />
      {renderContent()}
    </Page>
  );

  function renderContent() {
    if (hasFailed(subscription)) {
      return (
        <LoadFailedPage
          title={intl.formatMessage(messages.failed)}
          error={subscription.error}
          isRetrying={subscription.isFetching}
          onRetry={onRetry}
        />
      );
    }
    const openInvoice =
      invoices.data &&
      (invoices.data.result.find(({ status }) => status === "open") ?? null);
    // Each text about the state depends on the invoice.
    const state = isLoading(invoices) ? undefined : subscription.data?.result;
    return (
      <>
        <PendingStatus isPending={!state || isLoading(plan)} />
        {state && renderBanner(state, openInvoice)}
        <div className={styles.columns}>
          <div className={styles.invoice}>
            {renderInvoiceCard(state, openInvoice)}
          </div>
          <div className={styles.status}>
            {state && !isLoading(plan) ? (
              <StatusCard
                session={session}
                subscription={state}
                openInvoice={openInvoice}
                now={now}
                plan={plan}
                onRetry={onRetry}
              />
            ) : (
              <CardSkeleton />
            )}
          </div>
          <div className={styles.history}>
            <InvoiceTable
              invoices={invoices.data?.result}
              hasFailed={hasFailed(invoices)}
              onPrint={printFromList}
            />
          </div>
        </div>
        {state && shownInvoice && (
          <InvoiceDrawer
            invoice={shownInvoice}
            isLate={isInvoiceLate(state.status, shownInvoice, now)}
            onClose={onInvoiceClose}
            returnFocusTo={titleRef}
          />
        )}
      </>
    );
  }

  function renderInvoiceCard(
    state: Subscription | undefined,
    openInvoice: OpenInvoice,
  ) {
    if (hasFailed(invoices)) {
      return (
        <div className={cardStyles.card}>
          <LoadFailed
            title={intl.formatMessage(messages.invoicesFailed)}
            isRetrying={invoices.isFetching}
            onRetry={onRetry}
          />
        </div>
      );
    }
    // Only the estimate needs the price.
    if (
      !state ||
      openInvoice === undefined ||
      (!openInvoice && isLoading(plan))
    ) {
      return <CardSkeleton />;
    }
    return (
      <InvoiceCard
        subscription={state}
        openInvoice={openInvoice}
        price={plan.data?.result}
        now={now}
      />
    );
  }

  function renderBanner(state: Subscription, openInvoice: OpenInvoice) {
    const banner = describeBanner(intl, state, openInvoice);
    return (
      banner && (
        <StatusBanner tone={banner.tone} title={banner.title} isStatic>
          {banner.text}
        </StatusBanner>
      )
    );
  }
}
