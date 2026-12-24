import { StorefrontIcon } from "@phosphor-icons/react";
import { useIsFetching, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  defineMessage,
  defineMessages,
  FormattedMessage,
  type IntlShape,
  useIntl,
} from "react-intl";
import { LoadFailedPage } from "../../components/layout/load-failed-page.tsx";
import { NoOutletAccess } from "../../components/layout/no-outlet-access.tsx";
import { PageHeader } from "../../components/layout/page-header.tsx";
import { Page } from "../../components/layout/page.tsx";
import { OutletSelect } from "../../components/outlet-select.tsx";
import { PendingStatus } from "../../components/pending-status.tsx";
import { EmptyState } from "../../components/ui/empty-state/empty-state.tsx";
import { useWorksInAllOutlets } from "../../lib/access.ts";
import type { Session } from "../../lib/api/generated/model/index.valibot.ts";
import { todayRange } from "../../lib/business-date.ts";
import {
  shortName,
  useBusinessName,
  useDisplayName,
} from "../../lib/display-name.ts";
import { formatDateRange, formatOutletTime } from "../../lib/format.ts";
import { outletsQuery } from "../../lib/outlets.ts";
import { hasFailed, isLoading, useRetry } from "../../lib/query-state.ts";
import { AttentionCard } from "./attention-card.tsx";
import { FirstStepsCard } from "./first-steps-card.tsx";
import { firstStepsQuery, mayDoFirstSteps } from "./first-steps.ts";
import { FocusHandover } from "./focus-handover.tsx";
import styles from "./home-page.module.css";
import { KpiTiles } from "./kpi-tiles.tsx";
import { OutletTable } from "./outlet-table.tsx";
import { type HomeOutlet, outletsInView } from "./outlets.ts";
import { SalesChartCard } from "./sales-chart-card.tsx";
import { salesSummaryQuery } from "./sales-summary.ts";
import { TopProductsCard } from "./top-products-card.tsx";
import { useUndatedQuery } from "./use-undated-query.ts";

const messages = defineMessages({
  documentTitle: {
    id: "home.documentTitle",
    defaultMessage: "Beranda · Lumio",
  },
  pageFailed: {
    id: "home.pageFailed.title",
    defaultMessage: "Beranda belum bisa dibuka",
  },
  noOutletTitle: {
    id: "home.noOutlet.title",
    defaultMessage: "Belum ada outlet",
  },
  noOutletDescription: {
    id: "home.noOutlet.description",
    defaultMessage:
      "Penjualan tampil di sini setelah ada outlet dan kasir mulai jualan.",
  },
  setUp: {
    id: "home.setUp",
    defaultMessage:
      "Siapkan tokomu dalam 5 langkah. Kasir bisa mulai jualan setelah perangkat kasir terhubung.",
  },
});
const greetings = defineMessages({
  morning: { id: "home.greeting.morning", defaultMessage: "Selamat pagi" },
  midday: { id: "home.greeting.midday", defaultMessage: "Selamat siang" },
  afternoon: { id: "home.greeting.afternoon", defaultMessage: "Selamat sore" },
  evening: { id: "home.greeting.evening", defaultMessage: "Selamat malam" },
  firstTime: {
    id: "home.greeting.firstTime",
    defaultMessage: "Selamat datang di Lumio",
  },
});

const greetingWithName = defineMessage<{ greeting: string; name: string }>({
  id: "home.greeting.withName",
  defaultMessage: "{greeting}, {name}",
});
const setUpWithName = defineMessage<{ business: string }>({
  id: "home.setUpWithName",
  defaultMessage:
    "Siapkan {business} dalam 5 langkah. Kasir bisa mulai jualan setelah perangkat kasir terhubung.",
});
const dataAsOfMessage = defineMessage<{ date: string; time: string }>({
  id: "home.dataAsOf",
  defaultMessage:
    "{date} · Data per {time}. Penjualan dari tablet yang belum sinkron belum masuk.",
});

type HomePageProps = {
  session: Session;
  /** Of the address. Undefined for all outlets. */
  outletId: string | undefined;
  onOutletChange: (outletId: string | undefined) => void;
};

export function HomePage({ session, outletId, onOutletChange }: HomePageProps) {
  const intl = useIntl();
  const { displayName } = useDisplayName(session);
  const businessName = useBusinessName();
  const now = new Date();
  const outletList = useQuery(outletsQuery(session));
  const sales = useQuery(salesSummaryQuery(session, now));
  // Each part asks for what it shows, so only the cache knows when all of it is
  // there.
  const loadingCount = useIsFetching({
    predicate: ({ state }) => isLoading(state),
  });

  const isForeign =
    outletId !== undefined && !session.outletIds.includes(outletId);
  // The answer for somebody who works in some outlets is always null.
  const worksInSome = useWorksInAllOutlets(session) === false;
  const mayGetSteps = !isForeign && !worksInSome && mayDoFirstSteps(session);
  const stepsQuery = firstStepsQuery(session);
  const hasSteps = Boolean(useQueryClient().getQueryData(stepsQuery.queryKey));
  // One row in the report tells that the business is not new, and a shop that
  // sells pays for no further request. After midnight and with another outlet
  // the report starts anew, and the steps on the screen stay until it is there.
  const mayBeNew = sales.data
    ? sales.data.rows.length === 0
    : hasSteps && isLoading(sales);
  const firstSteps = useUndatedQuery({
    ...stepsQuery,
    enabled: mayGetSteps && mayBeNew,
  });
  const steps = firstSteps.data;

  const inView =
    outletList.data && !isForeign
      ? outletsInView(outletList.data, { outletId, report: sales.data, now })
      : undefined;
  // The page says nothing about outlets and sales before these are there. An
  // empty list is not the last word without the sales: an archived outlet joins
  // it when it sold today, and a new business gets its first steps.
  const needed = [
    outletList,
    ...(firstSteps.canView ? [firstSteps] : []),
    ...(inView?.length === 0 ? [sales] : []),
  ];
  const failed = needed.filter(hasFailed);
  const { titleRef, retry } = useRetry(failed);
  // Outlets that show before the report would go away again when it has no row
  // and the page asks for the steps.
  const isWaiting = needed.some(isLoading) || (mayGetSteps && isLoading(sales));
  const outlets = isWaiting ? undefined : inView;
  // The clock of a laptop can be wrong, and the sales tell by how many
  // milliseconds.
  const serverLead = sales.data
    ? Date.parse(sales.data.dataAsOf) - sales.dataUpdatedAt
    : 0;
  // Which day is today in an outlet is sure when the sales have told the time of
  // the server, or when nobody can tell it.
  const datedOutlets = isLoading(sales) ? undefined : outlets;
  const activeOutlets = outletList.data?.filter(({ isActive }) => isActive);
  const outletCount = activeOutlets?.length ?? session.outletIds.length;
  const hasSelect = outletCount > 1;
  // An own outlet that is not active is no choice, and the page shows all.
  const isNoChoice =
    outlets && !activeOutlets?.some(({ id }) => id === outletId);

  const greeting = intl.formatMessage(
    steps ? greetings.firstTime : greetingAt(now.getHours()),
  );
  return (
    <Page documentTitle={intl.formatMessage(messages.documentTitle)}>
      <PageHeader
        ref={titleRef}
        title={
          displayName
            ? intl.formatMessage(greetingWithName, {
                greeting,
                name: shortName(displayName),
              })
            : greeting
        }
        subtitle={
          steps
            ? describeSetUp(intl, businessName)
            : describeData(intl, {
                outlets,
                dataAsOf: sales.data?.dataAsOf,
                now,
              })
        }
        actions={
          hasSelect &&
          !steps && (
            <div className={styles.outletSelect}>
              <OutletSelect
                outlets={activeOutlets}
                outletId={isNoChoice ? undefined : outletId}
                onChange={onOutletChange}
              />
            </div>
          )
        }
      />
      {renderContent()}
    </Page>
  );

  function renderContent() {
    if (isForeign) {
      return (
        <NoOutletAccess
          hasOtherOutlets={hasSelect}
          // The link goes away with the card, and the header stays.
          onHome={() => titleRef.current?.focus({ preventScroll: true })}
        />
      );
    }
    if (steps) {
      return (
        <>
          <FirstStepsCard steps={steps} session={session} titleRef={titleRef} />
          {/* Zero in every outlet, because the business has not sold yet. */}
          <KpiTiles sales={sales} outlets={[]} />
        </>
      );
    }
    if (failed.length > 0) {
      return (
        <LoadFailedPage
          title={intl.formatMessage(messages.pageFailed)}
          error={failed[0].error}
          isRetrying={failed.some(({ isFetching }) => isFetching)}
          onRetry={() => {
            void retry();
            if (hasFailed(sales)) void sales.refetch();
          }}
        />
      );
    }
    if (outlets?.length === 0) {
      return (
        <div className={styles.noOutlet}>
          <EmptyState
            icon={StorefrontIcon}
            title={intl.formatMessage(messages.noOutletTitle)}
            headingLevel={2}
            description={<FormattedMessage {...messages.noOutletDescription} />}
          />
        </div>
      );
    }
    return (
      <>
        <PendingStatus isPending={loadingCount > 0} />
        <KpiTiles sales={sales} outlets={outlets} />
        {/* The chart goes away with its button for another try when that brings
            the first steps. */}
        <FocusHandover titleRef={titleRef} className={styles.columns}>
          <SalesChartCard sales={sales} outlets={outlets} />
          <AttentionCard
            outlets={datedOutlets}
            serverLead={serverLead}
            session={session}
          />
        </FocusHandover>
        <div className={styles.columns}>
          <OutletTable
            sales={sales}
            outlets={outlets}
            serverLead={serverLead}
            session={session}
          />
          <TopProductsCard outlets={datedOutlets} session={session} />
        </div>
      </>
    );
  }
}

function describeSetUp(intl: IntlShape, business: string | undefined): string {
  return business
    ? intl.formatMessage(setUpWithName, { business })
    : intl.formatMessage(messages.setUp);
}

type DataInView = {
  outlets: HomeOutlet[] | undefined;
  dataAsOf: string | undefined;
  now: Date;
};

/** The day of the page, and how old its figures are as soon as they are there. */
function describeData(
  intl: IntlShape,
  { outlets, dataAsOf, now }: DataInView,
): string {
  if (!outlets?.length) {
    return intl.formatDate(now, {
      weekday: "long",
      day: "numeric",
      month: "short",
      year: "numeric",
    });
  }
  const { from, to } = todayRange(outlets);
  const date = formatDateRange(intl, from, to);
  if (!dataAsOf) return date;
  return intl.formatMessage(dataAsOfMessage, {
    date,
    time: formatOutletTime(intl, dataAsOf, outlets),
  });
}

function greetingAt(hour: number) {
  if (hour < 4 || hour >= 18) return greetings.evening;
  if (hour < 11) return greetings.morning;
  if (hour < 15) return greetings.midday;
  return greetings.afternoon;
}
