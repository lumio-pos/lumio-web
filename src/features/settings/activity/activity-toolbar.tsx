import {
  defineMessages,
  FormattedMessage,
  type IntlShape,
  useIntl,
} from "react-intl";
import { DateRangeFilter } from "../../../components/date-range-filter.tsx";
import { Toolbar } from "../../../components/layout/toolbar.tsx";
import { Button } from "../../../components/ui/button/button.tsx";
import { Select } from "../../../components/ui/select/select.tsx";
import type { Session } from "../../../lib/api/generated/model/index.valibot.ts";
import { ActorFilter } from "./actor-filter.tsx";
import styles from "./activity.module.css";
import {
  actionNames,
  actionsOf,
  dataGroups,
  dataNames,
} from "./entry-actions.ts";
import { type LookUp, recordTitle, watched } from "./entry-records.ts";
import { actionTitle } from "./entry-texts.ts";
import {
  dataIn,
  isWithoutSales,
  type LogFilters,
  onlyActionOf,
  rangeIn,
  saleAction,
} from "./log-query.ts";
import { useNames } from "./use-names.ts";

const messages = defineMessages({
  dates: { id: "settings.activity.filter.dates", defaultMessage: "Tanggal" },
  allDates: {
    id: "settings.activity.filter.allDates",
    defaultMessage: "Semua tanggal",
  },
  data: { id: "settings.activity.filter.data", defaultMessage: "Data" },
  allData: {
    id: "settings.activity.filter.allData",
    defaultMessage: "Semua data",
  },
  oneRecord: {
    id: "settings.activity.filter.oneRecord",
    defaultMessage: "Data yang dipilih",
  },
  action: {
    id: "settings.activity.filter.action",
    defaultMessage: "Aktivitas",
  },
  allActions: {
    id: "settings.activity.filter.allActions",
    defaultMessage: "Semua aktivitas",
  },
  withoutSales: {
    id: "settings.activity.filter.withoutSales",
    defaultMessage: "Tanpa penjualan",
  },
  clear: {
    id: "settings.activity.filter.clear",
    defaultMessage: "Hapus filter",
  },
});

const all = "all";
const withoutSales = "without-sales";

type ActivityToolbarProps = {
  session: Session;
  filters: LogFilters;
  /** Takes only what changes. */
  onFilterChange: (changes: LogFilters) => void;
  /** Takes every filter off. Left out when there is none. */
  onClear?: () => void;
  /** The date of now where the outlets are. Undefined while they load. */
  today: string | undefined;
};

export function ActivityToolbar({
  session,
  filters,
  onFilterChange,
  onClear,
  today,
}: ActivityToolbarProps) {
  const intl = useIntl();
  return (
    <Toolbar>
      <div className={styles.dates}>
        {today && (
          <DateRangeFilter
            label={intl.formatMessage(messages.dates)}
            allLabel={intl.formatMessage(messages.allDates)}
            value={rangeIn(filters)}
            onChange={(range) =>
              onFilterChange({ from: range?.from, to: range?.to })
            }
            today={{ from: today, to: today }}
          />
        )}
      </div>
      <ActorFilter
        session={session}
        filters={filters}
        onFilterChange={onFilterChange}
      />
      <DataFilter
        session={session}
        filters={filters}
        onFilterChange={onFilterChange}
      />
      <ActionFilter filters={filters} onFilterChange={onFilterChange} />
      {onClear && (
        <Button variant="ghost" size="small" onPress={onClear}>
          <FormattedMessage {...messages.clear} />
        </Button>
      )}
    </Toolbar>
  );
}

type FilterProps = Pick<ActivityToolbarProps, "filters" | "onFilterChange">;

/** A kind of data, or the one record whose entries the list shows. */
function DataFilter({
  session,
  filters,
  onFilterChange,
}: FilterProps & { session: Session }) {
  const intl = useIntl();
  const data = dataIn(filters);
  const { entityId } = filters;
  const recordName = useNames(session, (lookUp) =>
    nameRecord(intl, filters, lookUp),
  );
  return (
    <div className={styles.data}>
      <Select
        label={intl.formatMessage(messages.data)}
        value={entityId ?? data ?? all}
        onChange={(id) =>
          onFilterChange({
            entityType: dataNames.find((name) => name === id),
            action: undefined,
            excludeAction: undefined,
            entityId: undefined,
          })
        }
        options={[
          { id: all, name: intl.formatMessage(messages.allData) },
          ...(entityId ? [{ id: entityId, name: recordName }] : []),
          ...dataNames.map((name) => ({
            id: name,
            name: intl.formatMessage(dataGroups[name].name),
          })),
        ]}
      />
    </div>
  );
}

function nameRecord(
  intl: IntlShape,
  filters: LogFilters,
  lookUp: LookUp,
): string {
  const data = dataIn(filters);
  const kind = data && dataGroups[data].subject?.kind;
  const { value: record, isLoading } = watched({ lookUp }, (watching) =>
    kind && filters.entityId
      ? watching.lookUp(kind, filters.entityId)
      : undefined,
  );
  if (isLoading) return "";
  return !kind || !record || record.state === "unknown"
    ? intl.formatMessage(messages.oneRecord)
    : recordTitle(intl, kind, record);
}

/** Follows the kind of data. */
function ActionFilter({ filters, onFilterChange }: FilterProps) {
  const intl = useIntl();
  const data = dataIn(filters);
  const onlyAction = onlyActionOf(data);
  const actions = data ? actionsOf(data) : actionNames;
  return (
    <div className={styles.action}>
      <Select
        label={intl.formatMessage(messages.action)}
        isDisabled={onlyAction !== undefined}
        value={
          isWithoutSales(filters)
            ? withoutSales
            : (filters.action ?? onlyAction ?? all)
        }
        onChange={(id) => {
          const isAction = id !== all && id !== withoutSales;
          onFilterChange({
            action: isAction ? id : undefined,
            excludeAction: id === withoutSales ? saleAction : undefined,
            entityType: isAction ? undefined : data,
          });
        }}
        options={[
          { id: all, name: intl.formatMessage(messages.allActions) },
          ...(data
            ? []
            : [
                {
                  id: withoutSales,
                  name: intl.formatMessage(messages.withoutSales),
                },
              ]),
          ...actions.map((action) => ({
            id: action,
            name: actionTitle(intl, action),
          })),
        ]}
      />
    </div>
  );
}
