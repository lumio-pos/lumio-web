import type { Ref } from "react";
import { defineMessages, useIntl } from "react-intl";
import { DateRangeFilter } from "../../components/date-range-filter.tsx";
import styles from "./report-frame.module.css";
import { maxDays, type ReportFilters, type ReportView } from "./report-view.ts";

const messages = defineMessages({
  label: { id: "reports.dates.label", defaultMessage: "Tanggal" },
  hint: {
    id: "reports.dates.hint",
    defaultMessage:
      "Hari bisnis tiap outlet. Maksimal 93 hari dalam satu laporan.",
  },
});

type ReportDatesProps = {
  view: ReportView;
  onFilterChange: (changes: ReportFilters) => void;
  /** The button that opens the dates. */
  ref?: Ref<HTMLButtonElement>;
};

/** The dates of a tab, in its toolbar. */
export function ReportDates({
  view: { today, range },
  onFilterChange,
  ref,
}: ReportDatesProps) {
  const intl = useIntl();
  return (
    <div className={styles.dates}>
      {today && (
        <DateRangeFilter
          ref={ref}
          label={intl.formatMessage(messages.label)}
          value={range}
          onChange={(next) =>
            onFilterChange({ from: next?.from, to: next?.to })
          }
          today={today}
          maxDays={maxDays}
          hint={intl.formatMessage(messages.hint)}
        />
      )}
    </div>
  );
}
