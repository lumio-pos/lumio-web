import { type ReactNode, useId } from "react";
import { defineMessages, FormattedMessage, useIntl } from "react-intl";
import { LoadFailed } from "../../components/layout/load-failed.tsx";
import { ButtonLink } from "../../components/ui/button/button-link.tsx";
import { SkeletonBar } from "../../components/ui/skeleton-bar/skeleton-bar.tsx";
import {
  Table,
  TableCell,
  TableHeaderCell,
} from "../../components/ui/table/table.tsx";
import type { Session } from "../../lib/api/generated/model/index.valibot.ts";
import { todayRange } from "../../lib/business-date.ts";
import { formatRupiah } from "../../lib/format.ts";
import { hasFailed, isLoading, useRetry } from "../../lib/query-state.ts";
import type { HomeOutlet } from "./outlets.ts";
import styles from "./top-products-card.module.css";
import {
  itemSalesQuery,
  type TopProduct,
  topProducts,
} from "./top-products.ts";
import { useUndatedQuery } from "./use-undated-query.ts";

const messages = defineMessages({
  title: { id: "home.topProducts.title", defaultMessage: "Terlaris hari ini" },
  product: { id: "home.topProducts.product", defaultMessage: "Produk" },
  sales: { id: "home.topProducts.sales", defaultMessage: "Penjualan" },
  unnamed: {
    id: "home.topProducts.unnamed",
    defaultMessage: "Produk tanpa nama",
  },
  empty: {
    id: "home.topProducts.empty",
    defaultMessage: "Belum ada produk terjual hari ini.",
  },
  tooMany: {
    id: "home.topProducts.tooMany",
    defaultMessage: "Pilih satu outlet untuk melihat produk terlaris.",
  },
  failed: {
    id: "home.topProducts.failed",
    defaultMessage: "Produk terlaris belum bisa dibuka",
  },
  openReport: {
    id: "home.topProducts.openReport",
    defaultMessage: "Lihat laporan produk",
  },
});
const messagesWithValues = defineMessages<{ sold: { quantity: number } }>({
  sold: {
    id: "home.topProducts.sold",
    defaultMessage: "{quantity, number} terjual",
  },
});

type TopProductsCardProps = {
  /** Those in view, at least one. Undefined while they load. */
  outlets: HomeOutlet[] | undefined;
  session: Session;
};

/** Needs `reports.view`, like the whole page. */
export function TopProductsCard({ outlets, session }: TopProductsCardProps) {
  const intl = useIntl();
  const titleId = useId();
  const query = useUndatedQuery(itemSalesQuery(session, outlets));
  const { titleRef, retry } = useRetry([query]);

  if (!query.canView) return null;
  return (
    <section
      aria-labelledby={titleId}
      aria-busy={isLoading(query)}
      className={styles.section}
    >
      <h2
        ref={titleRef}
        id={titleId}
        tabIndex={-1}
        className={`lumio-text-title-m ${styles.title}`}
      >
        <FormattedMessage {...messages.title} />
      </h2>
      {hasFailed(query) ? (
        <div className={styles.failed}>
          <LoadFailed
            title={intl.formatMessage(messages.failed)}
            isRetrying={query.isFetching}
            onRetry={() => void retry()}
          />
        </div>
      ) : (
        <Table aria-labelledby={titleId}>
          <thead>
            <tr>
              <TableHeaderCell>
                <FormattedMessage {...messages.product} />
              </TableHeaderCell>
              {/* The design has 130, which cuts an amount of nine digits. */}
              <TableHeaderCell align="right" width={140}>
                <FormattedMessage {...messages.sales} />
              </TableHeaderCell>
            </tr>
          </thead>
          <tbody>{renderRows()}</tbody>
        </Table>
      )}
      {outlets && query.data && query.data.rows.length > 0 && (
        <div>
          <ButtonLink
            variant="ghost"
            size="small"
            to="/reports/items"
            search={{
              outletId: outlets.length === 1 ? outlets[0].id : undefined,
              ...todayRange(outlets),
            }}
          >
            <FormattedMessage {...messages.openReport} />
          </ButtonLink>
        </div>
      )}
    </section>
  );

  function renderRows() {
    if (!query.data || !outlets) {
      return [0, 1, 2, 3].map((row) => <SkeletonRow key={row} />);
    }
    const { rows, isComplete } = query.data;
    if (!isComplete) {
      return (
        <NoteRow>
          <FormattedMessage {...messages.tooMany} />
        </NoteRow>
      );
    }
    const products = topProducts(rows, outlets);
    if (products.length === 0) {
      return (
        <NoteRow>
          <FormattedMessage {...messages.empty} />
        </NoteRow>
      );
    }
    return products.map((product) => (
      <ProductRow key={product.itemId} {...product} />
    ));
  }
}

function ProductRow({ name, quantity, amount }: TopProduct) {
  const intl = useIntl();
  return (
    <tr>
      <TableCell
        isRowHeader
        secondary={intl.formatMessage(messagesWithValues.sold, { quantity })}
      >
        {name || intl.formatMessage(messages.unnamed)}
      </TableCell>
      <TableCell align="right">{formatRupiah(intl, amount)}</TableCell>
    </tr>
  );
}

function NoteRow({ children }: { children: ReactNode }) {
  return (
    <tr>
      <td colSpan={2} className={`lumio-text-body-m ${styles.note}`}>
        {children}
      </td>
    </tr>
  );
}

function SkeletonRow() {
  return (
    <tr>
      <TableCell>
        <SkeletonBar width={160} />
      </TableCell>
      <TableCell align="right">
        <SkeletonBar width={80} />
      </TableCell>
    </tr>
  );
}
