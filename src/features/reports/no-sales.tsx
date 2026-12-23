import type { RefObject } from "react";
import { defineMessages, FormattedMessage, useIntl } from "react-intl";
import { Button } from "../../components/ui/button/button.tsx";
import { EmptyState } from "../../components/ui/empty-state/empty-state.tsx";
import emptySalesPeriod from "./assets/empty-sales-period.svg";

const messages = defineMessages({
  title: {
    id: "reports.noSales.title",
    defaultMessage: "Belum ada penjualan di rentang ini",
  },
  oneOutlet: {
    id: "reports.noSales.oneOutlet",
    defaultMessage:
      "Pilih tanggal lain, atau cek apakah tablet kasir di outlet ini sudah sinkron.",
  },
  allOutlets: {
    id: "reports.noSales.allOutlets",
    defaultMessage:
      "Pilih tanggal lain, atau cek apakah tablet kasir di outletmu sudah sinkron.",
  },
  changeDates: {
    id: "reports.noSales.changeDates",
    defaultMessage: "Ubah tanggal",
  },
});

type ChangeDatesProps = {
  /** The button of the ReportDates above. */
  datesRef: RefObject<HTMLButtonElement | null>;
};

type NoSalesProps = ChangeDatesProps & {
  /** The report is about several outlets. */
  isAboutSeveral: boolean;
};

/** Stands under the header of a table that has no line for its dates. */
export function NoSales({ isAboutSeveral, datesRef }: NoSalesProps) {
  const intl = useIntl();
  return (
    <EmptyState
      illustration={emptySalesPeriod}
      title={intl.formatMessage(messages.title)}
      headingLevel={2}
      description={
        <FormattedMessage
          {...(isAboutSeveral ? messages.allOutlets : messages.oneOutlet)}
        />
      }
      action={<ChangeDatesButton datesRef={datesRef} />}
    />
  );
}

/** Opens the dates of the toolbar. */
export function ChangeDatesButton({ datesRef }: ChangeDatesProps) {
  return (
    <Button
      variant="secondary"
      onPress={() => {
        // The focus first. It comes back there when the dates close, and this
        // button can be gone by then.
        datesRef.current?.focus();
        datesRef.current?.click();
      }}
    >
      <FormattedMessage {...messages.changeDates} />
    </Button>
  );
}
