import { MoneyIcon, PlusIcon } from "@phosphor-icons/react";
import { useQuery } from "@tanstack/react-query";
import { useId, useRef, useState } from "react";
import {
  defineMessage,
  defineMessages,
  FormattedMessage,
  useIntl,
} from "react-intl";
import { Toolbar } from "../../../components/layout/toolbar.tsx";
import { Button } from "../../../components/ui/button/button.tsx";
import { EmptyState } from "../../../components/ui/empty-state/empty-state.tsx";
import type { MenuAction } from "../../../components/ui/menu/row-menu.tsx";
import { Pagination } from "../../../components/ui/pagination/pagination.tsx";
import { readOnlyReason } from "../../../lib/access.ts";
import type {
  Expense,
  Outlet,
  Session,
} from "../../../lib/api/generated/model/index.valibot.ts";
import { addDays, todayRange } from "../../../lib/business-date.ts";
import { ReportDates } from "../report-dates.tsx";
import { ReportFrame } from "../report-frame.tsx";
import {
  datesAt,
  maxDays,
  outletsInView,
  type ReportFilters,
  useReportView,
} from "../report-view.ts";
import { CreateExpense } from "./create-expense.tsx";
import { DeleteExpense } from "./delete-expense.tsx";
import { type ExpenseValues, wholeBusiness } from "./expense-input.ts";
import { expensesQuery } from "./expenses-query.ts";
import { ExpensesTable } from "./expenses-table.tsx";
import styles from "./expenses.module.css";

const messages = defineMessages({
  create: { id: "reports.expenses.create", defaultMessage: "Catat biaya" },
  remove: { id: "reports.expenses.remove", defaultMessage: "Hapus biaya" },
  failed: {
    id: "reports.expenses.failed",
    defaultMessage: "Daftar biaya belum bisa dibuka",
  },
  emptyTitle: {
    id: "reports.expenses.empty.title",
    defaultMessage: "Belum ada biaya di rentang ini",
  },
  emptyDescription: {
    id: "reports.expenses.empty.description",
    defaultMessage:
      "Catat biaya yang tidak dibayar dari laci, misalnya sewa atau gaji lewat transfer, supaya laba bersih dihitung dengan benar.",
  },
  wholeBusiness: {
    id: "reports.expenses.wholeBusiness",
    defaultMessage: "Seluruh usaha",
  },
  noun: { id: "reports.expenses.noun", defaultMessage: "biaya" },
  noEdit: {
    id: "reports.expenses.noEdit",
    defaultMessage:
      "Biaya tidak bisa diubah. Kalau ada yang salah, hapus lalu catat lagi.",
  },
  withoutBusiness: {
    id: "reports.expenses.withoutBusiness",
    defaultMessage: "Biaya untuk seluruh usaha hanya tampil di Semua outlet.",
  },
});
const countMessage = defineMessage<{ count: number }>({
  id: "reports.expenses.count",
  defaultMessage: "{count, number} biaya",
});
const archivedMessage = defineMessage<{ name: string }>({
  id: "reports.expenses.archivedOutlet",
  defaultMessage: "{name} (diarsipkan)",
});

type ExpenseFilters = ReportFilters & { page?: number };

type ExpensesPageProps = {
  session: Session;
  filters: ExpenseFilters;
  /** Takes only what changes. Without a page the list starts at its first. */
  onFilterChange: (changes: ExpenseFilters) => void;
};

type OpenLayer =
  /** With the outlets it opened with: a list that loads again keeps the form. */
  { kind: "create"; outlets: Outlet[] } | { kind: "delete"; expense: Expense };

/** The costs that were not paid from a drawer: to enter, to read, to delete. */
export function ExpensesPage({
  session,
  filters,
  onFilterChange,
}: ExpensesPageProps) {
  const intl = useIntl();
  const titleId = useId();
  const datesRef = useRef<HTMLButtonElement>(null);
  const [layer, setLayer] = useState<OpenLayer>();
  const closeLayer = () => setLayer(undefined);
  const view = useReportView(session, filters);
  const { page = 1 } = filters;
  const list = useQuery(expensesQuery(session, view, page));
  const locked = readOnlyReason(intl, session);
  const { rows, total = 0 } = list.data ?? {};
  // No cost with the filter of before says nothing about the one of now, and
  // the pager leaves a page after the last one by itself.
  const isWaiting =
    !rows || (rows.length === 0 && (list.isPlaceholderData || total > 0));

  const places = toPlaces(view.outletList.data ?? []);

  return (
    <>
      <ReportFrame
        session={session}
        view={view}
        onFilterChange={onFilterChange}
        titleId={titleId}
        report={list}
        failedTitle={intl.formatMessage(messages.failed)}
        action={renderCreateButton("primary")}
        toolbar={
          <Toolbar
            end={
              isWaiting
                ? undefined
                : intl.formatMessage(countMessage, { count: total })
            }
          >
            <ReportDates
              ref={datesRef}
              view={view}
              onFilterChange={onFilterChange}
            />
          </Toolbar>
        }
      >
        <ExpensesTable
          aria-labelledby={titleId}
          expenses={isWaiting ? undefined : rows}
          isBusy={isWaiting || list.isPlaceholderData}
          toPlaceName={(outletId) =>
            places.find(({ id }) => id === (outletId ?? wholeBusiness))?.name
          }
          toActions={toActions}
        >
          <EmptyState
            icon={MoneyIcon}
            title={intl.formatMessage(messages.emptyTitle)}
            headingLevel={2}
            description={<FormattedMessage {...messages.emptyDescription} />}
            action={renderCreateButton("secondary")}
          />
        </ExpensesTable>
        {rows && (
          <Pagination
            page={page}
            total={total}
            noun={intl.formatMessage(messages.noun)}
            onChange={(next) => onFilterChange({ page: next })}
          />
        )}
        <p className={`lumio-text-caption ${styles.note}`}>
          <FormattedMessage {...messages.noEdit} />
          {filters.outletId && session.hasAllOutlets && (
            <>
              {" "}
              <FormattedMessage {...messages.withoutBusiness} />
            </>
          )}
        </p>
      </ReportFrame>
      {renderLayer()}
    </>
  );

  function toPlaces(outlets: Outlet[]) {
    return [
      // First, or it would hide below fifty outlets.
      ...(session.hasAllOutlets
        ? [
            {
              id: wholeBusiness,
              name: intl.formatMessage(messages.wholeBusiness),
            },
          ]
        : []),
      ...outlets
        // An archived one last: its last bill can come after it closed.
        .toSorted((a, b) => Number(b.isActive) - Number(a.isActive))
        .map(({ id, name, isActive }) => ({
          id,
          name: isActive ? name : intl.formatMessage(archivedMessage, { name }),
        })),
    ];
  }

  function renderCreateButton(variant: "primary" | "secondary") {
    return (
      <Button
        variant={variant}
        icon={<PlusIcon />}
        unavailableReason={locked}
        isDisabled={!view.today}
        onPress={() =>
          setLayer({ kind: "create", outlets: view.outletList.data ?? [] })
        }
      >
        <FormattedMessage {...messages.create} />
      </Button>
    );
  }

  function toActions(expense: Expense): MenuAction[] {
    return [
      {
        id: "delete",
        label: intl.formatMessage(messages.remove),
        unavailableReason: locked,
        onAction: () => setLayer({ kind: "delete", expense }),
      },
    ];
  }

  // Beside the frame, so that a list that fails takes no open form away.
  function renderLayer() {
    if (layer?.kind === "delete") {
      return (
        <DeleteExpense
          session={session}
          expense={layer.expense}
          onClose={closeLayer}
          returnFocusTo={datesRef}
        />
      );
    }
    if (!layer) return null;
    const { outlets } = layer;
    const onlyOutletId = outlets.length === 1 ? outlets[0].id : null;
    return (
      <CreateExpense
        session={session}
        places={toPlaces(outlets)}
        defaultPlaceId={filters.outletId ?? onlyOutletId}
        todayAt={(outletId) => todayAt(outlets, outletId)}
        onCreated={(expense) => {
          closeLayer();
          showInList(expense);
        }}
        onFoundStored={showInList}
        onClose={closeLayer}
        returnFocusTo={datesRef}
      />
    );
  }

  /** The filters could hide the new cost. */
  function showInList({ outletId, businessDate: date }: ExpenseValues) {
    const { range } = view;
    if (!range) return;
    const from = date < range.from ? date : range.from;
    const to = date > range.to ? date : range.to;
    const isHidden = from !== range.from || to !== range.to;
    const fits = to < addDays(from, maxDays);
    onFilterChange({
      ...(isHidden && (fits ? { from, to } : { from: date, to: date })),
      ...(filters.outletId !== (outletId ?? undefined) && {
        outletId: undefined,
      }),
    });
  }
}

/** Null for the whole business, which has the today of its first outlet to get there. */
function todayAt(outlets: Outlet[], outletId: string | null): string {
  const dates = datesAt(
    new Date(),
    outletsInView(outlets, outletId ?? undefined),
  );
  return todayRange(dates.map((today) => ({ today }))).to;
}
