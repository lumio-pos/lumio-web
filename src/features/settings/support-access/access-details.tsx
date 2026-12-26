import { useInfiniteQuery } from "@tanstack/react-query";
import { Fragment } from "react";
import {
  defineMessage,
  defineMessages,
  type IntlShape,
  useIntl,
} from "react-intl";
import { LoadFailed } from "../../../components/layout/load-failed.tsx";
import { PendingStatus } from "../../../components/pending-status.tsx";
import { DetailList } from "../../../components/ui/detail-list/detail-list.tsx";
import {
  DetailsSection,
  DetailsText,
} from "../../../components/ui/details-section/details-section.tsx";
import type { LayerProps } from "../../../components/ui/dialog/layer.tsx";
import { Drawer } from "../../../components/ui/drawer/drawer.tsx";
import { LoadMore } from "../../../components/ui/load-more/load-more.tsx";
import { SkeletonBar } from "../../../components/ui/skeleton-bar/skeleton-bar.tsx";
import type { SupportAccessRequest } from "../../../lib/api/generated/model/index.valibot.ts";
import { hasFailed, useRetry } from "../../../lib/query-state.ts";
import { describeRead, isRead } from "./read-texts.ts";
import { eventsQuery } from "./request-queries.ts";
import {
  formatHours,
  formatMoment,
  formatStartDate,
  isOver,
  outcomeOf,
  type PageZone,
  startDateOf,
} from "./request-texts.ts";
import styles from "./support-access.module.css";

const messages = defineMessages({
  reason: { id: "settings.support.reason", defaultMessage: "Alasan" },
  allowed: {
    id: "settings.support.fact.allowed",
    defaultMessage: "Diizinkan",
  },
  over: { id: "settings.support.fact.over", defaultMessage: "Berakhir" },
  opened: { id: "settings.support.opened", defaultMessage: "Yang dibuka" },
  nothing: {
    id: "settings.support.nothingOpened",
    defaultMessage: "Tim Lumio belum membuka apa pun.",
  },
  failed: {
    id: "settings.support.openedFailed",
    defaultMessage: "Daftar ini belum bisa dibuka",
  },
});
const titleMessage = defineMessage<{ date: string }>({
  id: "settings.support.detailsTitle",
  defaultMessage: "Akses {date}",
});
const templates = defineMessages<{
  subtitle: { name: string; hours: string };
  fact: { who: string; time: string };
}>({
  subtitle: {
    id: "settings.support.detailsSubtitle",
    defaultMessage: "{name} · {hours}",
  },
  fact: { id: "settings.support.fact", defaultMessage: "{who}, {time}" },
});

type AccessDetailsProps = Pick<LayerProps, "onClose" | "returnFocusTo"> & {
  request: SupportAccessRequest;
  zone: PageZone;
};

/** One access beside the list: who allowed and ended it, and what was opened. */
export function AccessDetails({
  request,
  zone,
  ...layerProps
}: AccessDetailsProps) {
  const intl = useIntl();
  return (
    <Drawer
      {...layerProps}
      title={intl.formatMessage(titleMessage, {
        date: formatStartDate(intl, request, zone),
      })}
      subtitle={intl.formatMessage(templates.subtitle, {
        name: request.staffName,
        hours: formatHours(intl, request, zone),
      })}
    >
      <div className={styles.details}>
        <DetailList items={factsOf(intl, request, zone)} />
        <OpenedSection request={request} zone={zone} />
      </div>
    </Drawer>
  );
}

function factsOf(
  intl: IntlShape,
  request: SupportAccessRequest,
  zone: PageZone,
) {
  const { reason, answeredAt, answeredByName, endedAt, expiresAt } = request;
  const startDate = startDateOf(request, zone);
  const say = (who: string, instant: string) =>
    intl.formatMessage(templates.fact, {
      who,
      time: formatMoment(intl, instant, startDate, zone),
    });
  const facts = [{ label: intl.formatMessage(messages.reason), value: reason }];
  if (expiresAt !== null && answeredAt !== null && answeredByName !== null) {
    facts.push({
      label: intl.formatMessage(messages.allowed),
      value: say(answeredByName, answeredAt),
    });
  }
  if (!isOver(request)) return facts;
  const { status, by } = outcomeOf(intl, request);
  // A refused request has no end of its own.
  const overAt = endedAt ?? answeredAt;
  if (overAt !== null) {
    facts.push(
      by === undefined
        ? {
            label: intl.formatMessage(messages.over),
            value: say(status, overAt),
          }
        : { label: status, value: say(by, overAt) },
    );
  }
  return facts;
}

function OpenedSection({
  request,
  zone,
}: Pick<AccessDetailsProps, "request" | "zone">) {
  const intl = useIntl();
  const startDate = startDateOf(request, zone);
  const events = useInfiniteQuery(eventsQuery(request.id));
  const { titleRef, retry } = useRetry([events]);
  const reads = events.data?.pages.flatMap(({ result }) =>
    result.filter(isRead),
  );
  return (
    <DetailsSection
      title={intl.formatMessage(messages.opened)}
      titleRef={titleRef}
    >
      <PendingStatus isPending={events.isPending} />
      {renderReads()}
    </DetailsSection>
  );

  function renderReads() {
    if (hasFailed(events)) {
      return (
        <LoadFailed
          title={intl.formatMessage(messages.failed)}
          isRetrying={events.isFetching}
          onRetry={() => void retry()}
        />
      );
    }
    if (!reads) return <SkeletonBar width={280} />;
    if (reads.length === 0 && !events.hasNextPage) {
      return <DetailsText>{intl.formatMessage(messages.nothing)}</DetailsText>;
    }
    return (
      <>
        <dl className={`lumio-text-body-m ${styles.reads}`}>
          {reads.map((event) => (
            <Fragment key={event.id}>
              <dt className={styles.muted}>
                {formatMoment(intl, event.at, startDate, zone)}
              </dt>
              <dd>{describeRead(intl, event)}</dd>
            </Fragment>
          ))}
        </dl>
        <LoadMore
          hasMore={events.hasNextPage}
          isLoading={events.isFetchingNextPage}
          hasFailed={events.isFetchNextPageError}
          onLoadMore={() => void events.fetchNextPage()}
        />
      </>
    );
  }
}
