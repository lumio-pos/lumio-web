import {
  CheckCircleIcon,
  PencilSimpleIcon,
  PlusCircleIcon,
  XCircleIcon,
} from "@phosphor-icons/react";
import { defineMessages, useIntl } from "react-intl";
import {
  MetricTile,
  MetricTiles,
} from "../../components/ui/metric-tile/metric-tile.tsx";
import { countStatus, type ImportResult } from "./import-results.ts";
import { filterNames } from "./import-table.tsx";

const figures = defineMessages<Record<"products" | "rows", { count: number }>>({
  products: {
    id: "products.import.tile.products",
    defaultMessage: "{count, number} produk",
  },
  rows: {
    id: "products.import.tile.rows",
    defaultMessage: "{count, number} baris",
  },
});

const captions = defineMessages({
  created: {
    id: "products.import.tile.createdHint",
    defaultMessage: "Belum ada di Lumio",
  },
  updated: {
    id: "products.import.tile.updatedHint",
    defaultMessage: "Sudah ada, isinya diperbarui",
  },
  unchanged: {
    id: "products.import.tile.unchangedHint",
    defaultMessage: "Isinya sudah sama",
  },
  skipped: {
    id: "products.import.tile.skippedHint",
    defaultMessage: "Tidak ikut diimpor",
  },
});

const tiles = [
  { status: "created", icon: PlusCircleIcon, figure: figures.products },
  { status: "updated", icon: PencilSimpleIcon, figure: figures.products },
  { status: "unchanged", icon: CheckCircleIcon, figure: figures.products },
  { status: "skipped", icon: XCircleIcon, figure: figures.rows },
] as const;

/** How many rows of the file the import adds, changes and leaves out. */
export function ImportTiles({ results }: { results: ImportResult[] }) {
  const intl = useIntl();
  return (
    <MetricTiles>
      {tiles.map(({ status, icon, figure }) => (
        <MetricTile
          key={status}
          icon={icon}
          label={intl.formatMessage(filterNames[status])}
          figure={intl.formatMessage(figure, {
            count: countStatus(results, status),
          })}
          caption={intl.formatMessage(captions[status])}
        />
      ))}
    </MetricTiles>
  );
}
