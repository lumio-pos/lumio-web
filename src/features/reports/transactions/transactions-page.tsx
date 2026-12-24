import { XIcon } from "@phosphor-icons/react";
import { useInfiniteQuery } from "@tanstack/react-query";
import { useId, useRef } from "react";
import {
  defineMessage,
  defineMessages,
  FormattedMessage,
  useIntl,
} from "react-intl";
import { Toolbar } from "../../../components/layout/toolbar.tsx";
import { Button } from "../../../components/ui/button/button.tsx";
import { NoResults } from "../../../components/ui/empty-state/no-results.tsx";
import { LoadMore } from "../../../components/ui/load-more/load-more.tsx";
import { SearchField } from "../../../components/ui/search-field/search-field.tsx";
import { Select } from "../../../components/ui/select/select.tsx";
import { useGetShift } from "../../../lib/api/generated/endpoints.ts";
import type {
  SaleSummary,
  Tender,
} from "../../../lib/api/generated/model/index.valibot.ts";
import { isLoading } from "../../../lib/query-state.ts";
import { NoSales } from "../no-sales.tsx";
import { ReportDates } from "../report-dates.tsx";
import { ReportFrame, type ReportPageProps } from "../report-frame.tsx";
import { type ReportFilters, useReportView } from "../report-view.ts";
import {
  saleStatuses,
  statusMessages,
  tenderKindMessages,
  tenderKinds,
} from "./labels.ts";
import { salesQuery } from "./sales-query.ts";
import { useSellerNames } from "./seller-names.ts";
import styles from "./transactions-page.module.css";
import { TransactionsTable } from "./transactions-table.tsx";

const messages = defineMessages({
  failed: {
    id: "reports.transactions.failed",
    defaultMessage: "Daftar transaksi belum bisa dibuka",
  },
  search: {
    id: "reports.transactions.search",
    defaultMessage: "No. struk atau no. pesanan",
  },
  methods: {
    id: "reports.transactions.methods",
    defaultMessage: "Metode",
  },
  allMethods: {
    id: "reports.transactions.allMethods",
    defaultMessage: "Semua metode",
  },
  statuses: {
    id: "reports.transactions.statuses",
    defaultMessage: "Status",
  },
  allStatuses: {
    id: "reports.transactions.allStatuses",
    defaultMessage: "Semua status",
  },
  shift: { id: "reports.transactions.shift", defaultMessage: "Shift" },
  removeShift: {
    id: "reports.transactions.removeShift",
    defaultMessage: "Hapus filter shift",
  },
  csvHint: {
    id: "reports.transactions.csvHint",
    defaultMessage:
      "CSV mengikuti tanggal dan outlet saja. Pencarian, metode, dan status tidak ikut.",
  },
  notFoundTitle: {
    id: "reports.transactions.notFound.title",
    defaultMessage: "Transaksi tidak ditemukan",
  },
  notFound: {
    id: "reports.transactions.notFound",
    defaultMessage:
      "Tulis nomor struk atau nomor pesanan selengkapnya, atau ubah filternya.",
  },
});
const shiftOfMessage = defineMessage<{ name: string }>({
  id: "reports.transactions.shiftOf",
  defaultMessage: "Shift {name}",
});

export type TransactionFilters = ReportFilters & {
  search?: string;
  method?: Tender["kind"];
  status?: SaleSummary["status"];
  shiftId?: string;
};

type TransactionsPageProps = Pick<ReportPageProps, "session"> & {
  filters: TransactionFilters;
  /** Takes only what changes. */
  onFilterChange: (changes: TransactionFilters) => void;
};

/** Every sale, to find a receipt. */
export function TransactionsPage({
  session,
  filters,
  onFilterChange,
}: TransactionsPageProps) {
  const intl = useIntl();
  const titleId = useId();
  const removeId = useId();
  const datesRef = useRef<HTMLButtonElement>(null);
  const view = useReportView(session, filters);
  const names = useSellerNames(session);

  const { search, method, status } = filters;
  // Only a page about shifts leads here with one.
  const shiftId = session.permissions.includes("shifts.view")
    ? filters.shiftId
    : undefined;
  const shift = useGetShift(shiftId ?? "", {
    query: {
      enabled: shiftId !== undefined && !view.isForeign,
      staleTime: 60 * 1000,
      select: ({ result }) => result.shift,
    },
  });
  const shiftOutletId = filters.outletId ?? shift.data?.outletId;
  // Nothing is asked for before the outlets are there, because the times of the
  // sales are theirs.
  const ofShift =
    view.params && !isLoading(shift)
      ? {
          // The dates of the address can leave out a part of the shift. Only a
          // search in one that nobody knows goes by them, because the API takes
          // no search without an outlet or dates.
          ...(search && !shiftOutletId && view.params),
          shiftId,
          outletId: shiftOutletId,
        }
      : undefined;
  const scope = shiftId ? ofShift : view.params;
  const sales = useInfiniteQuery(
    salesQuery(
      session,
      scope && { ...scope, tenderKind: method, status },
      search,
    ),
  );

  const rows = sales.data?.pages.flatMap((part) => part.sales);
  // No sale with the filter of before says nothing about the one of now.
  const isWaiting = !rows || (rows.length === 0 && sales.isPlaceholderData);
  const hasFilter = [search, method, status, shiftId].some(Boolean);
  const { outletList, range } = view;
  const openedBy = shift.data?.openedBy.name;

  return (
    <ReportFrame
      session={session}
      view={view}
      // Another outlet has other shifts.
      onFilterChange={(changes) =>
        onFilterChange({ ...changes, shiftId: undefined })
      }
      titleId={titleId}
      report={sales}
      failedTitle={intl.formatMessage(messages.failed)}
      // Also without a sale, because it has the refunds of these dates.
      csv={shiftId ? undefined : "sales_refunds"}
      toolbar={
        <Toolbar>
          {shiftId ? (
            <>
              <Button
                variant="secondary"
                size="small"
                icon={<XIcon />}
                aria-describedby={removeId}
                onPress={() => removeFilters({ shiftId: undefined })}
              >
                {openedBy
                  ? intl.formatMessage(shiftOfMessage, { name: openedBy })
                  : intl.formatMessage(messages.shift)}
              </Button>
              <span id={removeId} hidden>
                <FormattedMessage {...messages.removeShift} />
              </span>
            </>
          ) : (
            <ReportDates
              ref={datesRef}
              view={view}
              onFilterChange={onFilterChange}
            />
          )}
          <div className={styles.search}>
            <SearchField
              label={intl.formatMessage(messages.search)}
              value={search ?? ""}
              onChange={(text) => onFilterChange({ search: text || undefined })}
            />
          </div>
          <div className={styles.method}>
            <Select
              label={intl.formatMessage(messages.methods)}
              value={method ?? "all"}
              onChange={(id) =>
                onFilterChange({
                  method: tenderKinds.find((kind) => kind === id),
                })
              }
              options={[
                { id: "all", name: intl.formatMessage(messages.allMethods) },
                ...tenderKinds.map((kind) => ({
                  id: kind,
                  name: intl.formatMessage(tenderKindMessages[kind]),
                })),
              ]}
            />
          </div>
          <div className={styles.status}>
            <Select
              label={intl.formatMessage(messages.statuses)}
              value={status ?? "all"}
              onChange={(id) =>
                onFilterChange({
                  status: saleStatuses.find((saleStatus) => saleStatus === id),
                })
              }
              options={[
                { id: "all", name: intl.formatMessage(messages.allStatuses) },
                ...saleStatuses.map((saleStatus) => ({
                  id: saleStatus,
                  name: intl.formatMessage(statusMessages[saleStatus]),
                })),
              ]}
            />
          </div>
          {!shiftId && session.permissions.includes("reports.export") && (
            <p className={`lumio-text-caption ${styles.csvHint}`}>
              <FormattedMessage {...messages.csvHint} />
            </p>
          )}
        </Toolbar>
      }
    >
      <TransactionsTable
        aria-labelledby={titleId}
        sales={isWaiting ? undefined : rows}
        isBusy={isWaiting || sales.isPlaceholderData}
        outlets={outletList.data ?? []}
        hasOutletNames={!scope?.outletId && session.outletIds.length > 1}
        hasDates={Boolean(shiftId) || range?.from !== range?.to}
        names={names}
      >
        {hasFilter ? (
          <NoResults
            title={intl.formatMessage(messages.notFoundTitle)}
            description={intl.formatMessage(messages.notFound)}
            onClear={() =>
              removeFilters({
                search: undefined,
                method: undefined,
                status: undefined,
                shiftId: undefined,
              })
            }
          />
        ) : (
          <NoSales
            isAboutSeveral={(view.outlets ?? []).length > 1}
            datesRef={datesRef}
          />
        )}
      </TransactionsTable>
      {!isWaiting && rows.length > 0 && (
        <LoadMore
          hasMore={sales.hasNextPage}
          isLoading={sales.isFetchingNextPage}
          hasFailed={sales.isFetchNextPageError}
          onLoadMore={() => void sales.fetchNextPage()}
        />
      )}
    </ReportFrame>
  );

  /** For a button that goes away with its filters. */
  function removeFilters(removed: TransactionFilters) {
    onFilterChange(removed);
    document.getElementById(titleId)?.focus();
  }
}
