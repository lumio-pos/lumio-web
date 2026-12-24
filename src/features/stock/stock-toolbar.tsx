import { defineMessage, defineMessages, useIntl } from "react-intl";
import { Toolbar } from "../../components/layout/toolbar.tsx";
import { SearchField } from "../../components/ui/search-field/search-field.tsx";
import { Select } from "../../components/ui/select/select.tsx";
import type { LevelFilters } from "./stock-queries.ts";
import styles from "./stock.module.css";

const messages = defineMessages({
  search: {
    id: "stock.toolbar.search",
    defaultMessage: "Cari produk atau bahan",
  },
  status: { id: "stock.toolbar.status", defaultMessage: "Status" },
  allStatuses: {
    id: "stock.toolbar.allStatuses",
    defaultMessage: "Semua status",
  },
  low: { id: "stock.toolbar.low", defaultMessage: "Menipis atau minus" },
  negative: { id: "stock.toolbar.negative", defaultMessage: "Minus" },
});
const countMessage = defineMessage<{ count: number }>({
  id: "stock.toolbar.count",
  defaultMessage: "{count, number} item",
});

const allStatuses = "all";

type StockToolbarProps = {
  filters: LevelFilters;
  onFilterChange: (changes: LevelFilters) => void;
  /** Of all pages together. Undefined while it loads. */
  total: number | undefined;
};

export function StockToolbar({
  filters: { search = "", status },
  onFilterChange,
  total,
}: StockToolbarProps) {
  const intl = useIntl();
  return (
    <Toolbar
      end={
        total === undefined
          ? undefined
          : intl.formatMessage(countMessage, { count: total })
      }
    >
      <div className={styles.search}>
        <SearchField
          label={intl.formatMessage(messages.search)}
          value={search}
          onChange={(text) => onFilterChange({ search: text || undefined })}
        />
      </div>
      <div className={styles.status}>
        <Select
          label={intl.formatMessage(messages.status)}
          value={status ?? allStatuses}
          onChange={(id) =>
            onFilterChange({
              status: id === "low" || id === "negative" ? id : undefined,
            })
          }
          options={[
            {
              id: allStatuses,
              name: intl.formatMessage(messages.allStatuses),
            },
            { id: "low", name: intl.formatMessage(messages.low) },
            { id: "negative", name: intl.formatMessage(messages.negative) },
          ]}
        />
      </div>
    </Toolbar>
  );
}
