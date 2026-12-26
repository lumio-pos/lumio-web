import { useId, useState } from "react";
import {
  defineMessage,
  defineMessages,
  FormattedMessage,
  useIntl,
} from "react-intl";
import { Toolbar } from "../../components/layout/toolbar.tsx";
import { Badge } from "../../components/ui/badge/badge.tsx";
import {
  pageSize,
  Pagination,
} from "../../components/ui/pagination/pagination.tsx";
import { Select } from "../../components/ui/select/select.tsx";
import {
  Table,
  TableCell,
  TableHeaderCell,
  TableRow,
} from "../../components/ui/table/table.tsx";
import { formatDecimal } from "../../lib/decimal.ts";
import { formatRupiah } from "../../lib/format.ts";
import type { ImportResult } from "./import-results.ts";
import styles from "./import-table.module.css";
import { describeResult } from "./import-texts.ts";

const messages = defineMessages({
  title: {
    id: "products.import.table.title",
    defaultMessage: "Rincian per baris",
  },
  product: { id: "products.import.table.product", defaultMessage: "Produk" },
  price: { id: "products.import.table.price", defaultMessage: "Harga jual" },
  noName: { id: "products.import.table.noName", defaultMessage: "Tanpa nama" },
  filter: { id: "products.import.table.filter", defaultMessage: "Hasil" },
  noun: { id: "products.import.table.noun", defaultMessage: "baris" },
});
export const filterNames = defineMessages({
  all: { id: "products.import.filter.all", defaultMessage: "Semua baris" },
  skipped: {
    id: "products.import.filter.skipped",
    defaultMessage: "Dilewati",
  },
  doubtful: {
    id: "products.import.filter.doubtful",
    defaultMessage: "Perlu dicek",
  },
  created: { id: "products.import.filter.created", defaultMessage: "Baru" },
  updated: { id: "products.import.filter.updated", defaultMessage: "Berubah" },
  unchanged: {
    id: "products.import.filter.unchanged",
    defaultMessage: "Tetap",
  },
});
const optionMessage = defineMessage<{ name: string; count: number }>({
  id: "products.import.filter.option",
  defaultMessage: "{name} ({count, number})",
});
const rowsMessage = defineMessage<{ count: number }>({
  id: "products.import.table.rows",
  defaultMessage: "{count, number} baris",
});
const cellMessages = defineMessages<{
  line: { line: number };
  stock: { stock: string };
  previousPrice: { price: string };
}>({
  line: {
    id: "products.import.table.line",
    defaultMessage: "Baris {line, number}",
  },
  stock: {
    id: "products.import.table.stock",
    defaultMessage: "Stok {stock}",
  },
  previousPrice: {
    id: "products.import.table.previousPrice",
    defaultMessage: "Semula {price}",
  },
});

type Filter = keyof typeof filterNames;
const filters = Object.keys(filterNames) as Filter[];

const tones = {
  created: "success",
  updated: "success",
  unchanged: "neutral",
  skipped: "error",
} as const;

function fits({ status, doubts }: ImportResult, filter: Filter): boolean {
  if (filter === "all") return true;
  if (filter === "doubtful") return doubts.length > 0;
  return status === filter;
}

/** Every row of the file, and what becomes of it. */
export function ImportTable({ results }: { results: ImportResult[] }) {
  const intl = useIntl();
  const titleId = useId();
  const [chosen, setChosen] = useState<Filter>();
  const [page, setPage] = useState(1);
  const countOf = (filter: Filter) =>
    results.filter((result) => fits(result, filter)).length;
  // Until somebody chooses, the rows that need the person come first.
  const filter =
    ([chosen, "skipped", "doubtful"] as const).find(
      (each) => each && countOf(each) > 0,
    ) ?? "all";
  const shown = results.filter((result) => fits(result, filter));

  return (
    // No section: the pager and the filter belong to the table of that name.
    <div className={styles.block}>
      <h2 id={titleId} className={`lumio-text-title-m ${styles.title}`}>
        <FormattedMessage {...messages.title} />
      </h2>
      <Toolbar end={intl.formatMessage(rowsMessage, { count: shown.length })}>
        <div className={styles.filter}>
          <Select
            label={intl.formatMessage(messages.filter)}
            value={filter}
            onChange={(next) => {
              setChosen(next as Filter);
              setPage(1);
            }}
            options={filters.flatMap((each) => {
              const count = countOf(each);
              const name = intl.formatMessage(filterNames[each]);
              return count === 0
                ? []
                : {
                    id: each,
                    name: intl.formatMessage(optionMessage, { name, count }),
                  };
            })}
          />
        </div>
      </Toolbar>
      <Table aria-labelledby={titleId}>
        <thead>
          <tr>
            <TableHeaderCell>
              <FormattedMessage {...messages.product} />
            </TableHeaderCell>
            <TableHeaderCell align="right" width={130}>
              <FormattedMessage {...messages.price} />
            </TableHeaderCell>
          </tr>
        </thead>
        <tbody>
          {shown.slice((page - 1) * pageSize, page * pageSize).map((result) => (
            <ResultRow key={result.row.line} result={result} />
          ))}
        </tbody>
      </Table>
      <Pagination
        page={page}
        total={shown.length}
        noun={intl.formatMessage(messages.noun)}
        onChange={setPage}
      />
    </div>
  );
}

function ResultRow({ result }: { result: ImportResult }) {
  const intl = useIntl();
  const { row, status, outcome } = result;
  const { name, barcode, categoryName, price } = row.fields;
  const before = outcome?.previousPrice ?? undefined;
  const shownPrice = price ?? before;
  const details = [
    intl.formatMessage(cellMessages.line, { line: row.line }),
    barcode,
    categoryName,
    row.stock &&
      intl.formatMessage(cellMessages.stock, {
        stock: formatDecimal(intl, row.stock),
      }),
  ];
  return (
    <TableRow>
      <TableCell isRowHeader isWrapped>
        <span className={styles.texts}>
          <span className={styles.name}>
            {name || (
              <span className={styles.secondary}>
                <FormattedMessage {...messages.noName} />
              </span>
            )}
            <Badge tone={tones[status]}>
              <FormattedMessage {...filterNames[status]} />
            </Badge>
          </span>
          <span className={`lumio-text-caption ${styles.secondary}`}>
            {details.filter(Boolean).join(" · ")}
          </span>
          {describeResult(intl, result).map((text) => (
            <span key={text}>{text}</span>
          ))}
        </span>
      </TableCell>
      <TableCell
        align="right"
        isWrapped
        secondary={
          before !== undefined &&
          before !== shownPrice &&
          intl.formatMessage(cellMessages.previousPrice, {
            price: formatRupiah(intl, before),
          })
        }
      >
        {shownPrice === undefined ? "–" : formatRupiah(intl, shownPrice)}
      </TableCell>
    </TableRow>
  );
}
