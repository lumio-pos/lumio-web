import { useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useId, useState } from "react";
import {
  defineMessage,
  defineMessages,
  FormattedMessage,
  useIntl,
} from "react-intl";
import { BackLink } from "../../components/layout/back-link.tsx";
import { LoadFailedPage } from "../../components/layout/load-failed-page.tsx";
import { NoOutletAccess } from "../../components/layout/no-outlet-access.tsx";
import { PageHeader } from "../../components/layout/page-header.tsx";
import { Page } from "../../components/layout/page.tsx";
import { useListLink } from "../../components/layout/use-list-link.ts";
import { PendingStatus } from "../../components/pending-status.tsx";
import { ButtonLink } from "../../components/ui/button/button-link.tsx";
import { Button } from "../../components/ui/button/button.tsx";
import { SkeletonBar } from "../../components/ui/skeleton-bar/skeleton-bar.tsx";
import { StatusBanner } from "../../components/ui/status-banner/status-banner.tsx";
import { readOnlyReason } from "../../lib/access.ts";
import type {
  Outlet,
  Session,
  StockCount,
} from "../../lib/api/generated/model/index.valibot.ts";
import { hasFailed, useRetry } from "../../lib/query-state.ts";
import { CountForm } from "./count-form.tsx";
import formStyles from "./goods-in.module.css";
import { NoOutlet } from "./no-outlet.tsx";
import { countQuery } from "./stock-queries.ts";
import styles from "./stock.module.css";
import { useStockOutlet } from "./use-stock-outlet.ts";

export const newCountMessage = defineMessage({
  id: "stock.newCount.title",
  defaultMessage: "Stock opname",
});
const messages = defineMessages({
  documentTitle: {
    id: "stock.newCount.documentTitle",
    defaultMessage: "Stock opname · Lumio",
  },
  subtitle: {
    id: "stock.newCount.subtitle",
    defaultMessage:
      "Hitung barang di rak, lalu isi jumlahnya. Item yang dikosongkan tidak diubah.",
  },
  back: { id: "stock.newCount.back", defaultMessage: "Stok" },
  cancel: { id: "stock.newCount.cancel", defaultMessage: "Batal" },
  apply: { id: "stock.newCount.apply", defaultMessage: "Terapkan opname" },
  noDraft: {
    id: "stock.newCount.noDraft",
    defaultMessage:
      "Opname tidak bisa disimpan sebagai draf. Selesaikan dalam satu kali, sebaiknya saat outlet tutup.",
  },
  failed: {
    id: "stock.newCount.failed",
    defaultMessage: "Stock opname belum bisa dibuka",
  },
});

type CountPageProps = {
  session: Session;
  /** Of the address. */
  outletId: string | undefined;
};

/** Replaces what is recorded in an outlet with what somebody has counted. */
export function CountPage({ session, outletId }: CountPageProps) {
  const intl = useIntl();
  const formId = useId();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { outletList, outlets, outlet, isForeign } = useStockOutlet(
    session,
    outletId,
  );
  const { titleRef, retry } = useRetry([outletList]);
  const listSearch = { outletId: outlet?.id };
  const listLink = useListLink("/stock/counts", listSearch);
  // The form keeps the outlets that it opened with. A newer answer could
  // otherwise send what is typed to another one, or take the form away.
  const [opened, setOpened] = useState<{ outlets: Outlet[]; outlet: Outlet }>();
  if (!opened && outlets && outlet) setOpened({ outlets, outlet });

  function showResult(count: StockCount) {
    queryClient.setQueryData(
      countQuery(count.outletId, count.id).queryKey,
      count,
    );
    // Back must not lead to an empty form.
    void navigate({
      to: "/stock/counts/$stockCountId",
      params: { stockCountId: count.id },
      search: { outletId: count.outletId },
      replace: true,
      ignoreBlocker: true,
    });
  }

  return (
    <Page documentTitle={intl.formatMessage(messages.documentTitle)}>
      <BackLink to="/stock/counts" search={listSearch}>
        {intl.formatMessage(messages.back)}
      </BackLink>
      <PageHeader
        ref={titleRef}
        title={intl.formatMessage(newCountMessage)}
        subtitle={intl.formatMessage(messages.subtitle)}
        actions={
          opened && (
            <div className={styles.actions}>
              <ButtonLink {...listLink} variant="secondary">
                <FormattedMessage {...messages.cancel} />
              </ButtonLink>
              <Button
                type="submit"
                form={formId}
                unavailableReason={readOnlyReason(intl, session)}
              >
                <FormattedMessage {...messages.apply} />
              </Button>
            </div>
          )
        }
      />
      {renderContent()}
    </Page>
  );

  function renderContent() {
    if (opened) {
      return (
        <>
          <StatusBanner isStatic tone="neutral">
            <FormattedMessage {...messages.noDraft} />
          </StatusBanner>
          <CountForm
            id={formId}
            session={session}
            addressOutletId={outletId}
            outlets={opened.outlets}
            outlet={opened.outlet}
            onSaved={showResult}
          />
        </>
      );
    }
    if (isForeign) return <NoOutletAccess hasOtherOutlets={false} />;
    if (hasFailed(outletList)) {
      return (
        <LoadFailedPage
          title={intl.formatMessage(messages.failed)}
          error={outletList.error}
          isRetrying={outletList.isFetching}
          onRetry={() => void retry()}
        />
      );
    }
    if (outlets?.length === 0) return <NoOutlet />;
    return (
      <>
        <PendingStatus isPending />
        <div aria-busy className={`${styles.box} ${formStyles.details}`}>
          <SkeletonBar width={200} />
          <SkeletonBar width={200} />
        </div>
      </>
    );
  }
}
