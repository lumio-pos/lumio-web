import { PackageIcon } from "@phosphor-icons/react";
import { useQuery } from "@tanstack/react-query";
import type { ReactNode } from "react";
import {
  defineMessages,
  FormattedMessage,
  type IntlShape,
  useIntl,
} from "react-intl";
import {
  type MenuAction,
  RowMenu,
} from "../../components/ui/menu/row-menu.tsx";
import { SkeletonBar } from "../../components/ui/skeleton-bar/skeleton-bar.tsx";
import {
  Table,
  TableActionCell,
  TableCell,
  TableHeaderCell,
  TableLinkCell,
  TableMessage,
  TableRow,
  TableSkeleton,
} from "../../components/ui/table/table.tsx";
import type {
  Category,
  Item,
  Outlet,
  Session,
} from "../../lib/api/generated/model/index.valibot.ts";
import { formatRupiah } from "../../lib/format.ts";
import { outletsQuery } from "../../lib/outlets.ts";
import { isLoading } from "../../lib/query-state.ts";
import { describeAvailability } from "./availability.ts";
import { noCategoryMessage } from "./category-names.ts";
import { categoriesQuery } from "./queries.ts";
import { StatusBadge } from "./status.tsx";

const messages = defineMessages({
  product: { id: "products.table.product", defaultMessage: "Produk" },
  category: { id: "products.table.category", defaultMessage: "Kategori" },
  price: { id: "products.table.price", defaultMessage: "Harga" },
  soldAt: { id: "products.table.soldAt", defaultMessage: "Dijual di" },
  status: { id: "products.table.status", defaultMessage: "Status" },
  actions: { id: "products.table.actions", defaultMessage: "Aksi" },
});
const messagesWithValues = defineMessages<{
  groups: { count: number };
  barcode: { barcode: string };
}>({
  groups: {
    id: "products.table.groups",
    defaultMessage: "{count, number} grup pilihan",
  },
  barcode: {
    id: "products.table.barcode",
    defaultMessage: "Barcode {barcode}",
  },
});

type ProductsTableProps = {
  "aria-labelledby": string;
  session: Session;
  /** Undefined while they load. */
  products: Item[] | undefined;
  isBusy: boolean;
  /** Undefined for a person who can only read. */
  toActions: ((product: Item) => MenuAction[]) | undefined;
  /** Takes the place of the rows when there is none. */
  children: ReactNode;
};

export function ProductsTable({
  "aria-labelledby": labelledBy,
  session,
  products,
  isBusy,
  toActions,
  children,
}: ProductsTableProps) {
  const canViewOutlets = session.permissions.includes("outlets.view");
  const categories = useQuery(categoriesQuery);
  const outlets = useQuery({
    ...outletsQuery(session),
    enabled: canViewOutlets,
  });
  const columns = 4 + (canViewOutlets ? 1 : 0) + (toActions ? 1 : 0);
  return (
    <Table
      aria-labelledby={labelledBy}
      // Leaves 240 for the names.
      minWidth={710 + (canViewOutlets ? 170 : 0) + (toActions ? 72 : 0)}
      isBusy={isBusy}
    >
      <thead>
        <tr>
          <TableHeaderCell>
            <FormattedMessage {...messages.product} />
          </TableHeaderCell>
          <TableHeaderCell width={180}>
            <FormattedMessage {...messages.category} />
          </TableHeaderCell>
          <TableHeaderCell align="right" width={140}>
            <FormattedMessage {...messages.price} />
          </TableHeaderCell>
          {canViewOutlets && (
            <TableHeaderCell width={170}>
              <FormattedMessage {...messages.soldAt} />
            </TableHeaderCell>
          )}
          <TableHeaderCell width={150}>
            <FormattedMessage {...messages.status} />
          </TableHeaderCell>
          {toActions && (
            <TableHeaderCell width={72} isLabelHidden>
              <FormattedMessage {...messages.actions} />
            </TableHeaderCell>
          )}
        </tr>
      </thead>
      <tbody>{renderRows()}</tbody>
    </Table>
  );

  function renderRows() {
    if (!products) return <TableSkeleton rows={6} columns={columns} />;
    if (products.length === 0) {
      return <TableMessage columns={columns}>{children}</TableMessage>;
    }
    return products.map((product) => (
      <ProductRow
        key={product.id}
        product={product}
        categories={categories}
        outlets={canViewOutlets ? outlets : undefined}
        actions={toActions?.(product)}
      />
    ));
  }
}

/** A list that names what the products only have the ids of. */
type Names<Row> = { data: Row[] | undefined; errorUpdateCount: number };

type ProductRowProps = {
  product: Item;
  categories: Names<Category>;
  /** Undefined for a role that may not see them. */
  outlets: Names<Outlet> | undefined;
  actions: MenuAction[] | undefined;
};

function ProductRow({
  product,
  categories,
  outlets,
  actions,
}: ProductRowProps) {
  const intl = useIntl();
  const { name, categoryId, price, isActive } = product;
  return (
    <TableRow>
      <TableLinkCell
        to="/products/$itemId"
        params={{ itemId: product.id }}
        icon={PackageIcon}
        secondary={describeProduct(intl, product)}
      >
        {name}
      </TableLinkCell>
      <TableCell>{renderCategory()}</TableCell>
      <TableCell align="right">
        {/* Only an ingredient has no price. */}
        {price === null ? "—" : formatRupiah(intl, price)}
      </TableCell>
      {outlets && <TableCell>{renderOutlets(outlets)}</TableCell>}
      <TableCell>
        <StatusBadge isActive={isActive} />
      </TableCell>
      {actions && (
        <TableActionCell>
          <RowMenu name={name} actions={actions} />
        </TableActionCell>
      )}
    </TableRow>
  );

  function renderCategory() {
    if (categoryId === null) return intl.formatMessage(noCategoryMessage);
    if (isLoading(categories)) return <SkeletonBar width={90} />;
    return categories.data?.find(({ id }) => id === categoryId)?.name ?? "–";
  }

  function renderOutlets(list: Names<Outlet>) {
    if (isLoading(list)) return <SkeletonBar width={90} />;
    if (!list.data) return "–";
    const active = list.data.filter((outlet) => outlet.isActive);
    return describeAvailability(intl, product, active);
  }
}

function describeProduct(
  intl: IntlShape,
  { modifierGroupIds, barcode }: Item,
): string | undefined {
  if (modifierGroupIds.length > 0) {
    return intl.formatMessage(messagesWithValues.groups, {
      count: modifierGroupIds.length,
    });
  }
  if (barcode === null) return undefined;
  return intl.formatMessage(messagesWithValues.barcode, { barcode });
}
