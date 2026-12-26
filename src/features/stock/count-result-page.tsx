import { useQuery } from "@tanstack/react-query";
import { useId } from "react";
import {
  defineMessage,
  defineMessages,
  FormattedMessage,
  type IntlShape,
  useIntl,
} from "react-intl";
import emptySearch from "../../assets/empty-search.svg";
import { BackLink } from "../../components/layout/back-link.tsx";
import { LoadFailedPage } from "../../components/layout/load-failed-page.tsx";
import { NoOutletAccess } from "../../components/layout/no-outlet-access.tsx";
import { PageHeader } from "../../components/layout/page-header.tsx";
import { Page } from "../../components/layout/page.tsx";
import { StateCard } from "../../components/layout/state-card.tsx";
import { PendingStatus } from "../../components/pending-status.tsx";
import { ButtonLink } from "../../components/ui/button/button-link.tsx";
import { SkeletonBar } from "../../components/ui/skeleton-bar/skeleton-bar.tsx";
import type {
  Outlet,
  Session,
  StockCount,
} from "../../lib/api/generated/model/index.valibot.ts";
import { formatDate, formatOutletTime } from "../../lib/format.ts";
import { hasFailed, useRetry } from "../../lib/query-state.ts";
import { CountResult } from "./count-result.tsx";
import { countMessage } from "./counts-table.tsx";
import { NoOutlet } from "./no-outlet.tsx";
import { type StaffNames, useStaffNames } from "./staff-names.ts";
import { countQuery } from "./stock-queries.ts";
import { useStockOutlet } from "./use-stock-outlet.ts";

const messages = defineMessages({
  failed: {
    id: "stock.countResult.failed",
    defaultMessage: "Hasil opname belum bisa dibuka",
  },
  notFoundTitle: {
    id: "stock.countResult.notFound.title",
    defaultMessage: "Opname tidak ditemukan",
  },
  notFoundDescription: {
    id: "stock.countResult.notFound.description",
    defaultMessage: "Opname ini tidak ada di outlet ini.",
  },
  toList: {
    id: "stock.countResult.notFound.toList",
    defaultMessage: "Ke daftar opname",
  },
});
const documentTitleMessage = defineMessage<{ page: string }>({
  id: "stock.countResult.documentTitle",
  defaultMessage: "{page} · Lumio",
});
type Applied = { outlet: string; date: string; time: string };
const appliedMessage = defineMessage<Applied>({
  id: "stock.countResult.applied",
  defaultMessage: "{outlet} · hari bisnis {date} · diterapkan {time}",
});
const appliedByMessage = defineMessage<Applied & { person: string }>({
  id: "stock.countResult.appliedBy",
  defaultMessage:
    "{outlet} · hari bisnis {date} · diterapkan {time} oleh {person}",
});

type CountResultPageProps = {
  session: Session;
  /** Of the address. */
  outletId: string | undefined;
  countId: string;
};

/** One stock count. Nobody can change it any more. */
export function CountResultPage({
  session,
  outletId,
  countId,
}: CountResultPageProps) {
  const intl = useIntl();
  const titleId = useId();
  const { outletList, outlets, outlet, isForeign } = useStockOutlet(
    session,
    outletId,
  );
  const result = useQuery({
    ...countQuery(outlet?.id ?? "", countId),
    enabled: outlet !== undefined,
  });
  const names = useStaffNames(session);
  const failed = [outletList, result].find(hasFailed);
  const { titleRef, retry } = useRetry([failed ?? result]);

  if (result.data === null) return <CountNotFoundPage outletId={outlet?.id} />;
  const count = result.data;
  const title = count?.name ?? intl.formatMessage(countMessage);
  const obstacle = renderObstacle();
  return (
    <Page
      documentTitle={intl.formatMessage(documentTitleMessage, { page: title })}
    >
      <BackLink to="/stock/counts" search={{ outletId: outlet?.id }}>
        {intl.formatMessage(countMessage)}
      </BackLink>
      <PageHeader
        ref={titleRef}
        titleId={titleId}
        title={title}
        subtitle={
          !obstacle &&
          (count && outlet && !names?.isLoading ? (
            describe(intl, count, outlet, names)
          ) : (
            <SkeletonBar width={320} />
          ))
        }
      />
      {obstacle ?? (
        <>
          <PendingStatus isPending={!count} />
          <CountResult
            session={session}
            outletId={outlet?.id}
            count={count}
            titleId={titleId}
          />
        </>
      )}
    </Page>
  );

  /** Why there is no result to show. */
  function renderObstacle() {
    if (isForeign) return <NoOutletAccess hasOtherOutlets={false} />;
    if (failed) {
      return (
        <LoadFailedPage
          title={intl.formatMessage(messages.failed)}
          error={failed.error}
          isRetrying={failed.isFetching}
          onRetry={() => void retry()}
        />
      );
    }
    return outlets?.length === 0 ? <NoOutlet /> : undefined;
  }
}

/** Where and when it was applied, and by whom when the person may know it. */
function describe(
  intl: IntlShape,
  { businessDate, countedAt, countedBy }: StockCount,
  outlet: Outlet,
  names: StaffNames | undefined,
): string {
  const applied = {
    outlet: outlet.name,
    date: formatDate(intl, businessDate),
    time: formatOutletTime(intl, countedAt, [outlet]),
  };
  const person = names?.byId?.get(countedBy);
  return person === undefined
    ? intl.formatMessage(appliedMessage, applied)
    : intl.formatMessage(appliedByMessage, { ...applied, person });
}

/** For an address without a count behind it. */
export function CountNotFoundPage({
  outletId,
}: Pick<CountResultPageProps, "outletId">) {
  const intl = useIntl();
  const title = intl.formatMessage(messages.notFoundTitle);
  return (
    <Page
      documentTitle={intl.formatMessage(documentTitleMessage, { page: title })}
    >
      <BackLink to="/stock/counts" search={{ outletId }}>
        {intl.formatMessage(countMessage)}
      </BackLink>
      <StateCard
        illustration={emptySearch}
        title={title}
        action={
          // Or the router calls the list the open page.
          <ButtonLink
            to="/stock/counts"
            search={{ outletId }}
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
