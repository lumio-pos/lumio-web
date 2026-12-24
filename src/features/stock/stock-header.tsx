import type { ReactNode, Ref } from "react";
import { defineMessages, useIntl } from "react-intl";
import { PageHeader } from "../../components/layout/page-header.tsx";
import { OutletSelect } from "../../components/outlet-select.tsx";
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
});

type StockHeaderProps = {
  session: Session;
  titleId?: string;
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
      {hasSelect && (
        <div className={styles.outletRow}>
          <div className={styles.outlet}>
            <OutletSelect
              outlets={outlets}
              outletId={outlet?.id}
              onChange={onOutletChange}
              hasAll={false}
            />
          </div>
        </div>
      )}
    </>
  );
}
