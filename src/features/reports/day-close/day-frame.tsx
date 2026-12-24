import type { ReactNode, Ref } from "react";
import {
  defineMessage,
  defineMessages,
  FormattedMessage,
  useIntl,
} from "react-intl";
import emptySearch from "../../../assets/empty-search.svg";
import { LoadFailedPage } from "../../../components/layout/load-failed-page.tsx";
import { NoOutletAccess } from "../../../components/layout/no-outlet-access.tsx";
import { PageHeader } from "../../../components/layout/page-header.tsx";
import { Page } from "../../../components/layout/page.tsx";
import { StateCard } from "../../../components/layout/state-card.tsx";
import { ButtonLink } from "../../../components/ui/button/button-link.tsx";
import type { DayView } from "./day-query.ts";

const messages = defineMessages({
  failed: {
    id: "reports.day.failed",
    defaultMessage: "Tutup hari belum bisa dibuka",
  },
  notFoundTitle: {
    id: "reports.day.notFound.title",
    defaultMessage: "Hari bisnis ini tidak ditemukan",
  },
  notFound: {
    id: "reports.day.notFound",
    defaultMessage: "Tautannya mungkin salah, atau harinya belum mulai.",
  },
  toDays: {
    id: "reports.day.notFound.toDays",
    defaultMessage: "Lihat tutup hari",
  },
});
const documentTitleMessage = defineMessage<{ page: string }>({
  id: "reports.day.documentTitle",
  defaultMessage: "{page} · Lumio",
});

type DayFrameProps = {
  view: DayView;
  backLink: ReactNode;
  title: string;
  titleId?: string;
  titleRef: Ref<HTMLHeadingElement>;
  /** Left out when there is no day to say something about. */
  subtitle: ReactNode;
  actions?: ReactNode;
  onRetry: () => void;
  /** What the page shows of the day. */
  children: ReactNode;
};

/** Stands around the pages of a day: their header, and why there is no day. */
export function DayFrame({
  view: { isForeign, isUnknown, failed },
  backLink,
  title,
  titleId,
  titleRef,
  subtitle,
  actions,
  onRetry,
  children,
}: DayFrameProps) {
  const intl = useIntl();
  if (isUnknown) return <DayNotFoundPage />;
  const failure = failed.at(0);
  const hasDay = !isForeign && !failure;
  return (
    <Page
      documentTitle={intl.formatMessage(documentTitleMessage, { page: title })}
    >
      {backLink}
      <PageHeader
        ref={titleRef}
        titleId={titleId}
        title={title}
        subtitle={hasDay && subtitle}
        actions={hasDay && actions}
      />
      {renderContent()}
    </Page>
  );

  function renderContent() {
    if (isForeign) return <NoOutletAccess hasOtherOutlets={false} />;
    if (failure) {
      return (
        <LoadFailedPage
          title={intl.formatMessage(messages.failed)}
          error={failure.error}
          isRetrying={failed.some(({ isFetching }) => isFetching)}
          onRetry={onRetry}
        />
      );
    }
    return children;
  }
}

/** For an address without a business day behind it. */
export function DayNotFoundPage() {
  const intl = useIntl();
  const title = intl.formatMessage(messages.notFoundTitle);
  return (
    <Page
      documentTitle={intl.formatMessage(documentTitleMessage, { page: title })}
    >
      <StateCard
        illustration={emptySearch}
        title={title}
        action={
          // Or the router calls the list the open page.
          <ButtonLink to="/reports/day-close" activeOptions={{ exact: true }}>
            <FormattedMessage {...messages.toDays} />
          </ButtonLink>
        }
      >
        <FormattedMessage {...messages.notFound} />
      </StateCard>
    </Page>
  );
}
