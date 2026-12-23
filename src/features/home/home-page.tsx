import { StorefrontIcon } from "@phosphor-icons/react";
import { useIsFetching, useQuery } from "@tanstack/react-query";
import {
  defineMessage,
  defineMessages,
  FormattedMessage,
  type IntlShape,
  useIntl,
} from "react-intl";
import profileLocked from "../../assets/status-profile-locked.svg";
import { LoadFailedPage } from "../../components/layout/load-failed-page.tsx";
import { PageHeader } from "../../components/layout/page-header.tsx";
import { Page } from "../../components/layout/page.tsx";
import { StateCard } from "../../components/layout/state-card.tsx";
import { OutletSelect } from "../../components/outlet-select.tsx";
import { PendingStatus } from "../../components/pending-status.tsx";
import { ButtonLink } from "../../components/ui/button/button-link.tsx";
import { EmptyState } from "../../components/ui/empty-state/empty-state.tsx";
import type { Session } from "../../lib/api/generated/model/index.valibot.ts";
import { useDisplayName } from "../../lib/display-name.ts";
import { formatDateRange, formatTime } from "../../lib/format.ts";
import { outletsQuery } from "../../lib/outlets.ts";
import { hasFailed, isLoading, useRetry } from "../../lib/query-state.ts";
import { AttentionCard } from "./attention-card.tsx";
import styles from "./home-page.module.css";
import { KpiTiles } from "./kpi-tiles.tsx";
import { OutletTable } from "./outlet-table.tsx";
import { type HomeOutlet, outletsInView, todayRange } from "./outlets.ts";
import { SalesChartCard } from "./sales-chart-card.tsx";
import { salesSummaryQuery } from "./sales-summary.ts";
import { TopProductsCard } from "./top-products-card.tsx";

const messages = defineMessages({
  documentTitle: {
    id: "home.documentTitle",
    defaultMessage: "Beranda · Lumio",
  },
  pageFailed: {
    id: "home.pageFailed.title",
    defaultMessage: "Beranda belum bisa dibuka",
  },
  noAccessTitle: {
    id: "home.noAccess.title",
    defaultMessage: "Kamu tidak punya akses ke outlet ini",
  },
  noAccessDescription: {
    id: "home.noAccess.description",
    defaultMessage:
      "Outlet ini tidak termasuk outlet yang kamu kelola. Pilih outlet lain, atau minta pemilik usaha menambahkannya.",
  },
  noAccessOnlyOutletDescription: {
    id: "home.noAccess.onlyOutletDescription",
    defaultMessage:
      "Outlet ini tidak termasuk outlet yang kamu kelola. Minta pemilik usaha menambahkannya.",
  },
  home: { id: "home.noAccess.home", defaultMessage: "Ke Beranda" },
  noOutletTitle: {
    id: "home.noOutlet.title",
    defaultMessage: "Belum ada outlet",
  },
  noOutletDescription: {
    id: "home.noOutlet.description",
    defaultMessage:
      "Penjualan tampil di sini setelah ada outlet dan kasir mulai jualan.",
  },
});
const greetings = defineMessages({
  morning: { id: "home.greeting.morning", defaultMessage: "Selamat pagi" },
  midday: { id: "home.greeting.midday", defaultMessage: "Selamat siang" },
  afternoon: { id: "home.greeting.afternoon", defaultMessage: "Selamat sore" },
  evening: { id: "home.greeting.evening", defaultMessage: "Selamat malam" },
});

const greetingWithName = defineMessage<{ greeting: string; name: string }>({
  id: "home.greeting.withName",
  defaultMessage: "{greeting}, {name}",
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
  const now = new Date();
  const outletList = useQuery(outletsQuery(session));
  const sales = useQuery(salesSummaryQuery(session, now));
  const { titleRef, retry } = useRetry([outletList]);
  // Each part asks for what it shows, so only the cache knows when all of it is
  // there.
  const loadingCount = useIsFetching({
    predicate: ({ state }) => isLoading(state),
  });

  const isForeign =
    outletId !== undefined && !session.outletIds.includes(outletId);
  const inView =
    outletList.data && !isForeign
      ? outletsInView(outletList.data, { outletId, report: sales.data, now })
      : undefined;
  // An empty list is not the last word before the sales are there: an archived
  // outlet joins it when it sold today.
  const outlets = inView?.length === 0 && isLoading(sales) ? undefined : inView;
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

  const greeting = intl.formatMessage(greetingAt(now.getHours()));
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
        subtitle={describeData(intl, {
          outlets,
          dataAsOf: sales.data?.dataAsOf,
          now,
        })}
        actions={
          hasSelect && (
            <OutletSelect
              outlets={activeOutlets}
              outletId={isNoChoice ? undefined : outletId}
              onChange={onOutletChange}
            />
          )
        }
      />
      {renderContent()}
    </Page>
  );

  function renderContent() {
    if (isForeign) {
      return (
        <StateCard
          illustration={profileLocked}
          title={intl.formatMessage(messages.noAccessTitle)}
          headingLevel={2}
          action={
            <ButtonLink
              to="/"
              // Or the router calls it the open page, whatever the search is.
              activeOptions={{ exact: true }}
              // The link goes away with the card, and the header stays.
              onClick={() => titleRef.current?.focus({ preventScroll: true })}
            >
              <FormattedMessage {...messages.home} />
            </ButtonLink>
          }
        >
          <FormattedMessage
            {...(hasSelect
              ? messages.noAccessDescription
              : messages.noAccessOnlyOutletDescription)}
          />
        </StateCard>
      );
    }
    if (hasFailed(outletList)) {
      return (
        <LoadFailedPage
          title={intl.formatMessage(messages.pageFailed)}
          error={outletList.error}
          isRetrying={outletList.isFetching}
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
        <div className={styles.columns}>
          <SalesChartCard sales={sales} outlets={outlets} />
          <AttentionCard
            outlets={datedOutlets}
            serverLead={serverLead}
            session={session}
          />
        </div>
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
    time: timeInView(intl, dataAsOf, outlets),
  });
}

/**
 * The time where the outlets are, or here when they are in several zones. It
 * names its zone when an outlet has another time than the browser.
 */
function timeInView(
  intl: IntlShape,
  instant: string,
  outlets: HomeOutlet[],
): string {
  const here = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const zones = [...new Set(outlets.map(({ timeZone }) => timeZone))];
  const timeIn = (timeZone: string, hasZoneLabel: boolean) =>
    formatTime(intl, instant, { timeZone, hasZoneLabel });
  const hasZoneLabel = zones.some(
    (zone) => timeIn(zone, false) !== timeIn(here, false),
  );
  return timeIn(zones.length === 1 ? zones[0] : here, hasZoneLabel);
}

function greetingAt(hour: number) {
  if (hour < 4 || hour >= 18) return greetings.evening;
  if (hour < 11) return greetings.morning;
  if (hour < 15) return greetings.midday;
  return greetings.afternoon;
}

/** The first word, unless it is only a part of a name, like "M." or "Al". */
function shortName(name: string): string {
  const [first] = name.split(" ");
  const letters = first.match(/\p{L}/gu) ?? [];
  return letters.length >= 3 ? first : name;
}
