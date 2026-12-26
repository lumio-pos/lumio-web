import { MoneyIcon } from "@phosphor-icons/react";
import type { RefObject } from "react";
import { defineMessages, FormattedMessage } from "react-intl";
import { EmptyState } from "../../components/ui/empty-state/empty-state.tsx";
import { ChangeDatesButton } from "./no-sales.tsx";

const messages = defineMessages({
  hint: {
    id: "reports.noRecords.hint",
    defaultMessage:
      "Pilih tanggal lain, atau cek apakah tablet kasir sudah sinkron.",
  },
});

type NoRecordsProps = {
  title: string;
  /** The button of the ReportDates above. */
  datesRef: RefObject<HTMLButtonElement | null>;
};

/** Stands under the header of a table that has nothing for its dates. */
export function NoRecords({ title, datesRef }: NoRecordsProps) {
  return (
    <EmptyState
      icon={MoneyIcon}
      title={title}
      headingLevel={2}
      description={<FormattedMessage {...messages.hint} />}
      action={<ChangeDatesButton datesRef={datesRef} />}
    />
  );
}
