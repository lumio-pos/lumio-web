import { StorefrontIcon } from "@phosphor-icons/react";
import type { UseQueryResult } from "@tanstack/react-query";
import type { ReactNode } from "react";
import {
  defineMessage,
  defineMessages,
  FormattedMessage,
  useIntl,
} from "react-intl";
import { LoadFailedPage } from "../../components/layout/load-failed-page.tsx";
import { NoOutletAccess } from "../../components/layout/no-outlet-access.tsx";
import { PageHeader } from "../../components/layout/page-header.tsx";
import { Page } from "../../components/layout/page.tsx";
import { OutletSelect } from "../../components/outlet-select.tsx";
import { PendingStatus } from "../../components/pending-status.tsx";
import { Button } from "../../components/ui/button/button.tsx";
import { EmptyState } from "../../components/ui/empty-state/empty-state.tsx";
import { TabLinks } from "../../components/ui/tab-links/tab-links.tsx";
import type {
  ReportKind,
  Session,
} from "../../lib/api/generated/model/index.valibot.ts";
import { hasFailed, useRetry } from "../../lib/query-state.ts";
import { DownloadFailed, useReportDownload } from "./report-download.tsx";
import styles from "./report-frame.module.css";
import { tabsFor } from "./report-tabs.ts";
import type { ReportFilters, ReportView } from "./report-view.ts";

const messages = defineMessages({
  documentTitle: {
    id: "reports.frame.documentTitle",
    defaultMessage: "Laporan · Lumio",
  },
  title: { id: "reports.frame.title", defaultMessage: "Laporan" },
  subtitle: {
    id: "reports.frame.subtitle",
    defaultMessage:
      "Angka dihitung per hari bisnis tiap outlet. Laporan tetap bisa dibuka dan diunduh saat langganan berhenti.",
  },
  download: { id: "reports.frame.download", defaultMessage: "Unduh CSV" },
  tabs: { id: "reports.frame.tabs", defaultMessage: "Bagian laporan" },
  noOutletTitle: {
    id: "reports.frame.noOutlet.title",
    defaultMessage: "Belum ada outlet",
  },
  noOutletDescription: {
    id: "reports.frame.noOutlet.description",
    defaultMessage:
      "Penjualan tampil di sini setelah ada outlet dan kasir mulai jualan.",
  },
});
const archivedMessage = defineMessage<{ name: string }>({
  id: "reports.frame.archivedOutlet",
  defaultMessage: "{name} (diarsipkan)",
});

export type ReportPageProps = {
  session: Session;
  filters: ReportFilters;
  /** Takes only what changes. */
  onFilterChange: (changes: ReportFilters) => void;
};

type ReportFrameProps = {
  session: Session;
  view: ReportView;
  onFilterChange: (changes: ReportFilters) => void;
  /** For the table of the tab, which the title names. */
  titleId: string;
  /** What the tab is about. */
  report: UseQueryResult;
  /** Shown when it cannot be loaded. */
  failedTitle: string;
  /** The file of the tab. None when there is nothing to put in it. */
  csv?: ReportKind;
  /** What the tab is for besides reading, in place of the file. */
  action?: ReactNode;
  /** The filters of the tab. They stay when its report cannot be loaded. */
  toolbar: ReactNode;
  /** What the report says. */
  children: ReactNode;
};

/** Stands around every tab: the header, the tabs and the choice of the outlet. */
export function ReportFrame({
  session,
  view,
  onFilterChange,
  titleId,
  report,
  failedTitle,
  csv,
  action,
  toolbar,
  children,
}: ReportFrameProps) {
  const intl = useIntl();
  const download = useReportDownload();
  const { filters, outletList, isForeign, outlets, params } = view;
  const { outletId, from, to } = filters;
  const failed = [outletList, report].find(hasFailed);
  const { titleRef, retry } = useRetry([failed ?? report]);
  const hasSelect = (outletList.data ?? session.outletIds).length > 1;
  const hasOutlet = !isForeign && outlets?.length !== 0;

  return (
    <Page documentTitle={intl.formatMessage(messages.documentTitle)}>
      <PageHeader
        ref={titleRef}
        titleId={titleId}
        title={intl.formatMessage(messages.title)}
        subtitle={<FormattedMessage {...messages.subtitle} />}
        actions={
          hasOutlet &&
          (action ??
            (csv && session.permissions.includes("reports.export") && (
              <Button
                variant="secondary"
                isPending={download.isPending}
                isDisabled={!params}
                onPress={() =>
                  params && download.start({ report: csv, params })
                }
              >
                <FormattedMessage {...messages.download} />
              </Button>
            )))
        }
      />
      <DownloadFailed error={download.error} />
      <div className={styles.tabsRow}>
        <TabLinks
          label={intl.formatMessage(messages.tabs)}
          tabs={tabsFor(session).map((tab) => ({
            id: tab.id,
            name: intl.formatMessage(tab.name),
            to: tab.to,
            search: { outletId, from, to },
          }))}
        />
        {hasSelect && (
          <div className={styles.outlet}>
            <OutletSelect
              outlets={outletList.data && toOptions()}
              outletId={view.outletId}
              hasAll={!view.isAboutOneOutlet}
              onChange={(id) => onFilterChange({ outletId: id })}
            />
          </div>
        )}
      </div>
      {renderContent()}
    </Page>
  );

  /** The archived ones last. Their sales stay in the reports. */
  function toOptions() {
    const all = outletList.data ?? [];
    return [
      ...all.filter(({ isActive }) => isActive),
      ...all
        .filter(({ isActive }) => !isActive)
        .map(({ id, name }) => ({
          id,
          name: intl.formatMessage(archivedMessage, { name }),
        })),
    ];
  }

  function renderContent() {
    if (isForeign) return <NoOutletAccess hasOtherOutlets={hasSelect} />;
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
        <PendingStatus isPending={!failed && report.data === undefined} />
        {/* Without the outlets nobody knows which day is today. */}
        {failed !== outletList && toolbar}
        {failed ? (
          <LoadFailedPage
            title={failedTitle}
            error={failed.error}
            isRetrying={failed.isFetching}
            onRetry={() => void retry()}
          />
        ) : (
          children
        )}
      </>
    );
  }
}
