import type { ReactNode, Ref } from "react";
import { defineMessages, useIntl } from "react-intl";
import { PageHeader } from "../../components/layout/page-header.tsx";
import { OutletSelect } from "../../components/outlet-select.tsx";
import { TabLinks } from "../../components/ui/tab-links/tab-links.tsx";
import type {
  Outlet,
  Session,
} from "../../lib/api/generated/model/index.valibot.ts";
import styles from "./stock.module.css";

const messages = defineMessages({
  title: { id: "stock.header.title", defaultMessage: "Stok" },
  subtitle: {
    id: "stock.header.subtitle",
    defaultMessage:
      "Stok per outlet. Penjualan mengurangi stok setelah tablet sinkron.",
  },
  tabs: { id: "stock.header.tabs", defaultMessage: "Bagian stok" },
  levels: { id: "stock.header.levels", defaultMessage: "Stok" },
  counts: { id: "stock.header.counts", defaultMessage: "Opname" },
  history: { id: "stock.header.history", defaultMessage: "Riwayat" },
});

type StockHeaderProps = {
  session: Session;
  titleId?: string;
  /** Of the address. It goes along to the other tabs. */
  outletId: string | undefined;
  /** The active ones. Undefined while they load. */
  outlets: Outlet[] | undefined;
  outlet: Outlet | undefined;
  onOutletChange: (outletId: string | undefined) => void;
  actions?: ReactNode;
  ref: Ref<HTMLHeadingElement>;
};

/** Stands above every part of the stock. */
export function StockHeader({
  session,
  titleId,
  outletId,
  outlets,
  outlet,
  onOutletChange,
  actions,
  ref,
}: StockHeaderProps) {
  const intl = useIntl();
  const hasSelect = (outlets ?? session.outletIds).length > 1;
  return (
    <>
      <PageHeader
        ref={ref}
        titleId={titleId}
        title={intl.formatMessage(messages.title)}
        subtitle={intl.formatMessage(messages.subtitle)}
        actions={actions}
      />
      <div className={styles.tabsRow}>
        <TabLinks
          label={intl.formatMessage(messages.tabs)}
          tabs={[
            {
              id: "levels",
              name: intl.formatMessage(messages.levels),
              to: "/stock",
              search: { outletId },
            },
            {
              id: "counts",
              name: intl.formatMessage(messages.counts),
              to: "/stock/counts",
              search: { outletId },
            },
            {
              id: "history",
              name: intl.formatMessage(messages.history),
              to: "/stock/history",
              search: { outletId },
            },
          ]}
        />
        {hasSelect && (
          <div className={styles.outlet}>
            <OutletSelect
              outlets={outlets}
              outletId={outlet?.id}
              onChange={onOutletChange}
              hasAll={false}
            />
          </div>
        )}
      </div>
    </>
  );
}
