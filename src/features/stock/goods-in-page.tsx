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
import { useToast } from "../../components/ui/toast/toast.tsx";
import { readOnlyReason } from "../../lib/access.ts";
import { useCreateStockReceipt } from "../../lib/api/generated/endpoints.ts";
import type {
  Outlet,
  Session,
} from "../../lib/api/generated/model/index.valibot.ts";
import { hasFailed, useRetry } from "../../lib/query-state.ts";
import { GoodsInForm } from "./goods-in-form.tsx";
import styles from "./goods-in.module.css";
import { NoOutlet } from "./no-outlet.tsx";
import { stockWrite } from "./stock-write.ts";
import stockStyles from "./stock.module.css";
import { useStockOutlet } from "./use-stock-outlet.ts";

export const goodsInMessage = defineMessage({
  id: "stock.goodsIn.title",
  defaultMessage: "Barang masuk",
});
const messages = defineMessages({
  documentTitle: {
    id: "stock.goodsIn.documentTitle",
    defaultMessage: "Barang masuk · Lumio",
  },
  subtitle: {
    id: "stock.goodsIn.subtitle",
    defaultMessage:
      "Catat barang yang diterima dari pemasok. Stok dan biaya rata-rata langsung diperbarui.",
  },
  back: { id: "stock.goodsIn.back", defaultMessage: "Stok" },
  cancel: { id: "stock.goodsIn.cancel", defaultMessage: "Batal" },
  save: { id: "stock.goodsIn.save", defaultMessage: "Simpan barang masuk" },
  done: { id: "stock.goodsIn.done", defaultMessage: "Barang masuk tercatat" },
  failed: {
    id: "stock.goodsIn.failed",
    defaultMessage: "Barang masuk belum bisa dibuka",
  },
});

type GoodsInPageProps = {
  session: Session;
  /** Of the address. */
  outletId: string | undefined;
};

/** Records what a supplier has delivered to an outlet. */
export function GoodsInPage({ session, outletId }: GoodsInPageProps) {
  const intl = useIntl();
  const formId = useId();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const showToast = useToast();
  const { outletList, outlets, outlet, isForeign } = useStockOutlet(
    session,
    outletId,
  );
  const { titleRef, retry } = useRetry([outletList]);
  const create = useCreateStockReceipt({ mutation: stockWrite(queryClient) });
  const listSearch = { outletId: outlet?.id };
  const listLink = useListLink("/stock", listSearch);
  // The form keeps the outlets that it opened with. A newer answer could
  // otherwise send what is typed to another one, or take the form away.
  const [opened, setOpened] = useState<{ outlets: Outlet[]; outlet: Outlet }>();
  if (!opened && outlets && outlet) setOpened({ outlets, outlet });

  return (
    <Page documentTitle={intl.formatMessage(messages.documentTitle)}>
      <BackLink to="/stock" search={listSearch}>
        {intl.formatMessage(messages.back)}
      </BackLink>
      <PageHeader
        ref={titleRef}
        title={intl.formatMessage(goodsInMessage)}
        subtitle={intl.formatMessage(messages.subtitle)}
        actions={
          opened && (
            <div className={stockStyles.actions}>
              <ButtonLink {...listLink} variant="secondary">
                <FormattedMessage {...messages.cancel} />
              </ButtonLink>
              <Button
                type="submit"
                form={formId}
                isPending={create.isPending}
                unavailableReason={readOnlyReason(intl, session)}
              >
                <FormattedMessage {...messages.save} />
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
        <GoodsInForm
          id={formId}
          session={session}
          addressOutletId={outletId}
          outlets={opened.outlets}
          outlet={opened.outlet}
          isSaving={create.isPending}
          onSave={create.mutateAsync}
          onSaved={(savedAt) => {
            showToast(intl.formatMessage(messages.done));
            // Without the filters of before, which could hide what came in.
            // Back must not lead to an empty form.
            void navigate({
              to: "/stock",
              search: { outletId: savedAt },
              replace: true,
              ignoreBlocker: true,
            });
          }}
        />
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
        <div aria-busy className={`${stockStyles.box} ${styles.details}`}>
          <SkeletonBar width={200} />
          <SkeletonBar width={200} />
          <SkeletonBar width={200} />
        </div>
      </>
    );
  }
}
