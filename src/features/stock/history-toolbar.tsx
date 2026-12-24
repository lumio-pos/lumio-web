import { defineMessages, useIntl } from "react-intl";
import {
  type DateRange,
  DateRangeFilter,
} from "../../components/date-range-filter.tsx";
import { Toolbar } from "../../components/layout/toolbar.tsx";
import { Select } from "../../components/ui/select/select.tsx";
import type { Session } from "../../lib/api/generated/model/index.valibot.ts";
import styles from "./history.module.css";
import { ItemPicker } from "./item-picker.tsx";
import { movementMessages, movementTypes } from "./movement-types.ts";
import type { HistoryFilters, StockItem } from "./stock-queries.ts";

const messages = defineMessages({
  item: { id: "stock.history.filter.item", defaultMessage: "Item" },
  type: { id: "stock.history.filter.type", defaultMessage: "Jenis" },
  allTypes: {
    id: "stock.history.filter.allTypes",
    defaultMessage: "Semua jenis",
  },
  dates: { id: "stock.history.filter.dates", defaultMessage: "Tanggal" },
});

const allTypes = "all";

type HistoryToolbarProps = {
  session: Session;
  /** What the filters are about. Undefined while the outlet loads. */
  view: { outletId: string; today: string; range: DateRange } | undefined;
  item: StockItem | null;
  type: HistoryFilters["type"];
  /** Takes only what changes. */
  onFilterChange: (changes: HistoryFilters) => void;
};

export function HistoryToolbar({
  session,
  view,
  item,
  type,
  onFilterChange,
}: HistoryToolbarProps) {
  const intl = useIntl();
  return (
    <Toolbar>
      <div className={styles.item}>
        {view && (
          <ItemPicker
            label={intl.formatMessage(messages.item)}
            isLabelHidden
            size="small"
            isFilter
            session={session}
            outletId={view.outletId}
            value={item}
            onChange={(next) => onFilterChange({ itemId: next?.id })}
          />
        )}
      </div>
      <div className={styles.type}>
        <Select
          label={intl.formatMessage(messages.type)}
          value={type ?? allTypes}
          onChange={(id) =>
            onFilterChange({ type: movementTypes.find((each) => each === id) })
          }
          options={[
            { id: allTypes, name: intl.formatMessage(messages.allTypes) },
            ...movementTypes.map((each) => ({
              id: each,
              name: intl.formatMessage(movementMessages[each]),
            })),
          ]}
        />
      </div>
      <div className={styles.dates}>
        {view && (
          <DateRangeFilter
            label={intl.formatMessage(messages.dates)}
            value={view.range}
            onChange={(range) =>
              onFilterChange({ from: range?.from, to: range?.to })
            }
            today={{ from: view.today, to: view.today }}
          />
        )}
      </div>
    </Toolbar>
  );
}
