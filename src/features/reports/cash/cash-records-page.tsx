import { MoneyIcon, XIcon } from "@phosphor-icons/react";
import { useQuery } from "@tanstack/react-query";
import { useId, useRef } from "react";
import {
  defineMessage,
  defineMessages,
  FormattedMessage,
  useIntl,
} from "react-intl";
import { Toolbar } from "../../../components/layout/toolbar.tsx";
import { Button } from "../../../components/ui/button/button.tsx";
import { EmptyState } from "../../../components/ui/empty-state/empty-state.tsx";
import { Pagination } from "../../../components/ui/pagination/pagination.tsx";
import type { Session } from "../../../lib/api/generated/model/index.valibot.ts";
import { ChangeDatesButton } from "../no-sales.tsx";
import { NoRecords } from "../no-records.tsx";
import { ReportDates } from "../report-dates.tsx";
import { ReportFrame } from "../report-frame.tsx";
import { type ReportFilters, useReportView } from "../report-view.ts";
import { cashRecordsQuery } from "./cash-queries.ts";
import { CashRecordsTable } from "./cash-records-table.tsx";
import { reasonName } from "./reasons.ts";

const messages = defineMessages({
  failed: {
    id: "reports.cashRecords.failed",
    defaultMessage: "Catatan kas belum bisa dibuka",
  },
  removeReason: {
    id: "reports.cashRecords.removeReason",
    defaultMessage: "Kembali ke semua alasan",
  },
  empty: {
    id: "reports.cashRecords.empty",
    defaultMessage: "Belum ada catatan dengan alasan ini di rentang ini",
  },
  tooMuch: {
    id: "reports.cashRecords.tooMuch.title",
    defaultMessage: "Rentang ini terlalu besar",
  },
});
const tooMuchHint = defineMessage<{ several: string }>({
  id: "reports.cashRecords.tooMuch.hint",
  defaultMessage:
    "Pilih {several, select, true {satu outlet atau } other {}}tanggal yang lebih pendek.",
});
const countMessage = defineMessage<{ count: number }>({
  id: "reports.cashRecords.count",
  defaultMessage: "{count, number} catatan",
});

export type CashFilters = ReportFilters & {
  /** A word of the API, also of a newer one, or `noReason`. */
  reason?: string;
  /** From the second one on. */
  page?: number;
};

type CashRecordsPageProps = {
  session: Session;
  reason: string;
  filters: CashFilters;
  /** Takes only what changes. Without a page the list starts at its first. */
  onFilterChange: (changes: CashFilters) => void;
};

/** The cash records behind a reason, the newest first. */
export function CashRecordsPage({
  session,
  reason,
  filters,
  onFilterChange,
}: CashRecordsPageProps) {
  const intl = useIntl();
  const titleId = useId();
  const removeId = useId();
  const datesRef = useRef<HTMLButtonElement>(null);
  const view = useReportView(session, filters);
  const { page = 1 } = filters;
  const list = useQuery(cashRecordsQuery(session, view, reason, page));
  const { records, total = 0, isComplete } = list.data ?? {};
  // No rows can also be the answer to the dates of before, or a page after the
  // last one, which the pager leaves by itself.
  const isOutdated = list.isPlaceholderData || total > 0;
  const shown = records?.length === 0 && isOutdated ? undefined : records;

  return (
    <ReportFrame
      session={session}
      view={view}
      onFilterChange={onFilterChange}
      titleId={titleId}
      report={list}
      failedTitle={intl.formatMessage(messages.failed)}
      toolbar={
        <Toolbar
          end={
            shown && isComplete
              ? intl.formatMessage(countMessage, { count: total })
              : undefined
          }
        >
          <Button
            variant="secondary"
            size="small"
            icon={<XIcon />}
            aria-describedby={removeId}
            onPress={() => onFilterChange({ reason: undefined })}
          >
            {reasonName(intl, reason)}
          </Button>
          <span id={removeId} hidden>
            <FormattedMessage {...messages.removeReason} />
          </span>
          <ReportDates
            ref={datesRef}
            view={view}
            onFilterChange={onFilterChange}
          />
        </Toolbar>
      }
    >
      <CashRecordsTable
        aria-labelledby={titleId}
        records={shown}
        isBusy={!shown || list.isPlaceholderData}
        outlets={view.outletList.data ?? []}
        hasOutletNames={!view.outletId && session.outletIds.length > 1}
      >
        {isComplete ? (
          <NoRecords
            title={intl.formatMessage(messages.empty)}
            datesRef={datesRef}
          />
        ) : (
          <EmptyState
            icon={MoneyIcon}
            title={intl.formatMessage(messages.tooMuch)}
            headingLevel={2}
            description={intl.formatMessage(tooMuchHint, {
              several: String((view.outlets ?? []).length > 1),
            })}
            action={<ChangeDatesButton datesRef={datesRef} />}
          />
        )}
      </CashRecordsTable>
      {/* Without a total every page but the first would be past the end. */}
      {list.data && (
        <Pagination
          page={page}
          total={total}
          onChange={(next) => onFilterChange({ page: next })}
        />
      )}
    </ReportFrame>
  );
}
