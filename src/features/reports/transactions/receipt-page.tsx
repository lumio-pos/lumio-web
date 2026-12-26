import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import {
  defineMessage,
  defineMessages,
  FormattedMessage,
  type IntlShape,
  useIntl,
} from "react-intl";
import emptySearch from "../../../assets/empty-search.svg";
import { BackLink } from "../../../components/layout/back-link.tsx";
import { LoadFailedPage } from "../../../components/layout/load-failed-page.tsx";
import { PageHeader } from "../../../components/layout/page-header.tsx";
import { Page } from "../../../components/layout/page.tsx";
import { StateCard } from "../../../components/layout/state-card.tsx";
import { PendingStatus } from "../../../components/pending-status.tsx";
import { ButtonLink } from "../../../components/ui/button/button-link.tsx";
import { Button } from "../../../components/ui/button/button.tsx";
import { SkeletonBar } from "../../../components/ui/skeleton-bar/skeleton-bar.tsx";
import { StatusBanner } from "../../../components/ui/status-banner/status-banner.tsx";
import { readOnlyReason } from "../../../lib/access.ts";
import type {
  Outlet,
  Sale,
  Session,
} from "../../../lib/api/generated/model/index.valibot.ts";
import { formatTime } from "../../../lib/format.ts";
import { outletsQuery } from "../../../lib/outlets.ts";
import { hasFailed, useRetry } from "../../../lib/query-state.ts";
import { checkMessage, describeFlag, orderMessage } from "./labels.ts";
import { zoneOf } from "./outlet-zone.ts";
import { ReceiptItems } from "./receipt-items.tsx";
import styles from "./receipt-page.module.css";
import { ReceiptPayments } from "./receipt-payments.tsx";
import { ReceiptRefunds } from "./receipt-refunds.tsx";
import { RefundDrawer } from "./refund-drawer.tsx";
import { quantityLeft } from "./refund-rules.ts";
import { saleQuery } from "./sale-query.ts";
import { type SellerNames, useSellerNames } from "./seller-names.ts";

const messages = defineMessages({
  receipt: { id: "reports.receipt.receipt", defaultMessage: "Struk" },
  transactions: {
    id: "reports.receipt.transactions",
    defaultMessage: "Transaksi",
  },
  failed: {
    id: "reports.receipt.failed",
    defaultMessage: "Struk belum bisa dibuka",
  },
  refund: { id: "reports.receipt.refund", defaultMessage: "Refund" },
  notFoundTitle: {
    id: "reports.receipt.notFound.title",
    defaultMessage: "Struk ini tidak ditemukan",
  },
  notFoundDescription: {
    id: "reports.receipt.notFound.description",
    defaultMessage:
      "Tautannya mungkin salah, atau struk ini dari outlet yang tidak bisa kamu buka. Periksa lagi tautannya, atau cari di daftar transaksi.",
  },
  toList: {
    id: "reports.receipt.notFound.toList",
    defaultMessage: "Lihat transaksi",
  },
});
const titleMessage = defineMessage<{ number: string }>({
  id: "reports.receipt.title",
  defaultMessage: "Struk {number}",
});
const reasonsMessage = defineMessage<{ reasons: string }>({
  id: "reports.receipt.reasons",
  defaultMessage: "Alasannya: {reasons}.",
});
const documentTitleMessage = defineMessage<{ page: string }>({
  id: "reports.receipt.documentTitle",
  defaultMessage: "{page} · Lumio",
});

type ReceiptPageProps = { session: Session; saleId: string };

/** One sale, with what was paid back of it. */
export function ReceiptPage({ session, saleId }: ReceiptPageProps) {
  const intl = useIntl();
  const receipt = useQuery(saleQuery(saleId));
  const outletList = useQuery(outletsQuery(session));
  const names = useSellerNames(session);
  const { titleRef, retry } = useRetry([receipt, outletList]);
  // The name of the outlet from when the form opened. When the outlets of the
  // person change, the list of them starts anew, and the form must not go away
  // with it.
  const [refundOutletName, setRefundOutletName] = useState<string>();

  const { data: sale } = receipt;
  if (sale === null) return <ReceiptNotFoundPage />;

  const outlet =
    sale && outletList.data?.find(({ id }) => id === sale.outletId);
  // The person can have got the outlet after the list of them was read. The
  // clock of the receipt is that of its outlet.
  const isOutletMissing = Boolean(sale && outletList.data && !outlet);
  const isFailed = [receipt, outletList].some(hasFailed) || isOutletMissing;
  const title = sale
    ? intl.formatMessage(titleMessage, { number: sale.receiptNumber })
    : intl.formatMessage(messages.receipt);
  const canRefund =
    session.permissions.includes("sales.refund") &&
    sale?.lines.some((line) => quantityLeft(line) > 0);

  return (
    <Page
      documentTitle={intl.formatMessage(documentTitleMessage, { page: title })}
    >
      <PendingStatus isPending={!outlet && !isFailed} />
      <BackLink to="/reports/transactions">
        {intl.formatMessage(messages.transactions)}
      </BackLink>
      <PageHeader
        ref={titleRef}
        title={title}
        subtitle={
          !isFailed &&
          (sale && outlet && !names.isLoading ? (
            describe(intl, sale, outlet, names)
          ) : (
            <SkeletonBar width={320} />
          ))
        }
        actions={
          outlet &&
          canRefund && (
            <Button
              unavailableReason={readOnlyReason(intl, session)}
              onPress={() => setRefundOutletName(outlet.name)}
            >
              <FormattedMessage {...messages.refund} />
            </Button>
          )
        }
      />
      {isFailed ? (
        <LoadFailedPage
          title={intl.formatMessage(messages.failed)}
          error={receipt.error ?? outletList.error}
          isRetrying={receipt.isFetching || outletList.isFetching}
          onRetry={() => void retry()}
        />
      ) : (
        <>
          {sale && sale.flags.length > 0 && (
            <StatusBanner
              isStatic
              tone="warning"
              title={intl.formatMessage(checkMessage)}
            >
              {intl.formatMessage(reasonsMessage, {
                reasons: intl.formatList(
                  sale.flags.map((flag) => describeFlag(intl, flag)),
                ),
              })}
            </StatusBanner>
          )}
          <div className={styles.cards}>
            <ReceiptItems sale={sale} />
            <ReceiptPayments sale={sale} outlet={outlet} />
          </div>
          {sale && outlet && sale.refunds.length > 0 && (
            <ReceiptRefunds
              refunds={sale.refunds}
              outlet={outlet}
              names={names}
            />
          )}
        </>
      )}
      {refundOutletName !== undefined && sale && (
        <RefundDrawer
          session={session}
          sale={sale}
          outletName={refundOutletName}
          onClose={() => setRefundOutletName(undefined)}
          returnFocusTo={titleRef}
        />
      )}
    </Page>
  );
}

/** When, where and by whom it was sold. What nobody told is left out. */
function describe(
  intl: IntlShape,
  { soldAt, deviceId, staffId, orderNumber }: Sale,
  { name, timeZone }: Outlet,
  { staff, tills }: SellerNames,
): string {
  const date = intl.formatDate(soldAt, {
    timeZone,
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
  });
  const time = formatTime(intl, soldAt, zoneOf(intl, soldAt, timeZone));
  const parts = [
    `${date}, ${time}`,
    name,
    tills?.get(deviceId),
    staff?.get(staffId),
    intl.formatMessage(orderMessage, { number: orderNumber }),
  ];
  return parts.filter(Boolean).join(" · ");
}

/** For an address without a receipt behind it. */
export function ReceiptNotFoundPage() {
  const intl = useIntl();
  const title = intl.formatMessage(messages.notFoundTitle);
  return (
    <Page
      documentTitle={intl.formatMessage(documentTitleMessage, { page: title })}
    >
      <BackLink to="/reports/transactions">
        {intl.formatMessage(messages.transactions)}
      </BackLink>
      <StateCard
        illustration={emptySearch}
        title={title}
        action={
          // Or the router calls the list the open page.
          <ButtonLink
            to="/reports/transactions"
            activeOptions={{ exact: true }}
          >
            <FormattedMessage {...messages.toList} />
          </ButtonLink>
        }
      >
        <FormattedMessage {...messages.notFoundDescription} />
      </StateCard>
    </Page>
  );
}
