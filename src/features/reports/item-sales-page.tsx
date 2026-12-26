import { ChartBarIcon } from "@phosphor-icons/react";
import { useQuery } from "@tanstack/react-query";
import { useId, useRef } from "react";
import { defineMessage, defineMessages, useIntl } from "react-intl";
import { Toolbar } from "../../components/layout/toolbar.tsx";
import { EmptyState } from "../../components/ui/empty-state/empty-state.tsx";
import {
  pageSize,
  Pagination,
} from "../../components/ui/pagination/pagination.tsx";
import type { Session } from "../../lib/api/generated/model/index.valibot.ts";
import { formatOutletTime } from "../../lib/format.ts";
import { itemSalesQuery } from "./item-sales.ts";
import { extraColumnsFor, ItemSalesTable } from "./item-sales-table.tsx";
import { ChangeDatesButton, NoSales } from "./no-sales.tsx";
import { PassThroughDaysCard } from "./pass-through-days-card.tsx";
import { ReportDates } from "./report-dates.tsx";
import { ReportFrame } from "./report-frame.tsx";
import { type ReportFilters, useReportView } from "./report-view.ts";

const messages = defineMessages({
  failed: {
    id: "reports.items.failed",
    defaultMessage: "Laporan produk belum bisa dibuka",
  },
  noun: { id: "reports.items.noun", defaultMessage: "produk" },
  tooMuch: {
    id: "reports.items.tooMuch.title",
    defaultMessage: "Rentang ini terlalu besar",
  },
});
const noteMessage = defineMessage<{ afterRefunds: string }>({
  id: "reports.items.note",
  defaultMessage:
    "harga sesuai yang tercatat di kasir, {afterRefunds, select, profit {refund hanya dikurangi dari modal dan laba} passThrough {refund hanya dikurangi dari uang titipan} both {refund hanya dikurangi dari modal, laba, dan uang titipan} other {refund belum dikurangi}}",
});
const dataAsOfMessage = defineMessage<{ time: string }>({
  id: "reports.items.dataAsOf",
  defaultMessage: "Data per {time} · nama produk sesuai saat terjual",
});
const tooMuchHint = defineMessage<{ several: string; canExport: string }>({
  id: "reports.items.tooMuch.hint",
  defaultMessage:
    "Pilih {several, select, true {satu outlet atau } other {}}tanggal yang lebih pendek{canExport, select, true {, atau unduh CSV} other {}}.",
});

type ItemFilters = ReportFilters & { page?: number };

type ItemSalesPageProps = {
  session: Session;
  filters: ItemFilters;
  /** Takes only what changes. Without a page the list starts at its first. */
  onFilterChange: (changes: ItemFilters) => void;
};

/** What each product sold over the outlets and the dates, the highest first. */
export function ItemSalesPage({
  session,
  filters,
  onFilterChange,
}: ItemSalesPageProps) {
  const intl = useIntl();
  const titleId = useId();
  const datesRef = useRef<HTMLButtonElement>(null);
  const view = useReportView(session, filters);
  const { outlets = [] } = view;
  const sales = useQuery(itemSalesQuery(session, view));
  const { products, isComplete } = sales.data ?? {};
  const extraColumns = extraColumnsFor(products ?? []);
  const { range } = view;
  const { page = 1 } = filters;
  const shown = products?.slice((page - 1) * pageSize, page * pageSize);
  // The pager leaves a page after the last one by itself.
  const isPastEnd = shown?.length === 0 && products?.length !== 0;

  return (
    <ReportFrame
      session={session}
      view={view}
      onFilterChange={onFilterChange}
      titleId={titleId}
      report={sales}
      failedTitle={intl.formatMessage(messages.failed)}
      csv={isComplete && products?.length === 0 ? undefined : "item_sales"}
      toolbar={
        <Toolbar end={isComplete ? describeData() : undefined}>
          <ReportDates
            ref={datesRef}
            view={view}
            onFilterChange={onFilterChange}
          />
        </Toolbar>
      }
    >
      <ItemSalesTable
        aria-labelledby={titleId}
        products={isPastEnd ? undefined : shown}
        extraColumns={extraColumns}
      >
        {isComplete ? (
          <NoSales isAboutSeveral={outlets.length > 1} datesRef={datesRef} />
        ) : (
          renderTooMuch(2)
        )}
      </ItemSalesTable>
      {products && (
        <Pagination
          page={page}
          total={products.length}
          noun={intl.formatMessage(messages.noun)}
          note={intl.formatMessage(noteMessage, {
            afterRefunds: nameAfterRefunds(),
          })}
          onChange={(next) => onFilterChange({ page: next })}
        />
      )}
      {/* The table above has the figures of a single day already. */}
      {range &&
        range.from !== range.to &&
        extraColumns.includes("passThrough") && (
          <PassThroughDaysCard
            // Another range starts at its first page.
            key={`${view.outletId} ${range.from} ${range.to}`}
            session={session}
            view={view}
            tooMuch={renderTooMuch(3)}
          />
        )}
    </ReportFrame>
  );

  /** Which columns have the refunds taken off. */
  function nameAfterRefunds() {
    const hasProfit = extraColumns.includes("profit");
    if (!extraColumns.includes("passThrough")) {
      return hasProfit ? "profit" : "none";
    }
    return hasProfit ? "both" : "passThrough";
  }

  /** This report does not tell when its figures were read. */
  function describeData() {
    const answeredAt = new Date(sales.dataUpdatedAt).toISOString();
    return intl.formatMessage(dataAsOfMessage, {
      time: formatOutletTime(intl, answeredAt, outlets),
    });
  }

  function renderTooMuch(headingLevel: 2 | 3) {
    return (
      <EmptyState
        icon={ChartBarIcon}
        title={intl.formatMessage(messages.tooMuch)}
        headingLevel={headingLevel}
        description={intl.formatMessage(tooMuchHint, {
          several: String(outlets.length > 1),
          canExport: String(session.permissions.includes("reports.export")),
        })}
        action={<ChangeDatesButton datesRef={datesRef} />}
      />
    );
  }
}
