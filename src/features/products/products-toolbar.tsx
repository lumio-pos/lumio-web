import { useQuery } from "@tanstack/react-query";
import { defineMessage, defineMessages, useIntl } from "react-intl";
import { Toolbar } from "../../components/layout/toolbar.tsx";
import { SearchField } from "../../components/ui/search-field/search-field.tsx";
import { Select } from "../../components/ui/select/select.tsx";
import { toCategoryOptions } from "./category-names.ts";
import styles from "./products-toolbar.module.css";
import { categoriesQuery, type ProductFilters } from "./queries.ts";
import { StatusSelect } from "./status.tsx";

const messages = defineMessages({
  search: {
    id: "products.toolbar.search",
    defaultMessage: "Cari nama atau barcode",
  },
  category: { id: "products.toolbar.category", defaultMessage: "Kategori" },
  allCategories: {
    id: "products.toolbar.allCategories",
    defaultMessage: "Semua kategori",
  },
});
const countMessage = defineMessage<{ count: number }>({
  id: "products.toolbar.count",
  defaultMessage: "{count, number} produk",
});

const allCategories = "all";

type ProductsToolbarProps = {
  filters: ProductFilters;
  onFilterChange: (changes: ProductFilters) => void;
  /** Of all pages together. Undefined while it loads. */
  total: number | undefined;
};

export function ProductsToolbar({
  filters: { search = "", categoryId = allCategories, status },
  onFilterChange,
  total,
}: ProductsToolbarProps) {
  const intl = useIntl();
  const { data: categories = [] } = useQuery(categoriesQuery);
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
      <div className={styles.category}>
        <Select
          label={intl.formatMessage(messages.category)}
          value={categoryId}
          onChange={(id) =>
            onFilterChange({
              categoryId: id === allCategories ? undefined : id,
            })
          }
          isDisabled={categories.length === 0}
          options={[
            {
              id: allCategories,
              name: intl.formatMessage(messages.allCategories),
            },
            ...toCategoryOptions(intl, categories),
          ]}
        />
      </div>
      <StatusSelect
        status={status}
        onChange={(next) => onFilterChange({ status: next })}
      />
    </Toolbar>
  );
}
