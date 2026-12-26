import { useQueries, useQuery } from "@tanstack/react-query";
import { useId, useState } from "react";
import {
  defineMessage,
  defineMessages,
  FormattedMessage,
  useIntl,
} from "react-intl";
import { LoadFailed } from "../../components/layout/load-failed.tsx";
import { Button } from "../../components/ui/button/button.tsx";
import { Card } from "../../components/ui/card/card.tsx";
import { RowMenu } from "../../components/ui/menu/row-menu.tsx";
import { SkeletonBar } from "../../components/ui/skeleton-bar/skeleton-bar.tsx";
import {
  Table,
  TableActionCell,
  TableCell,
  TableHeaderCell,
  TableSkeleton,
} from "../../components/ui/table/table.tsx";
import { readOnlyReason } from "../../lib/access.ts";
import { useGetBillSettings } from "../../lib/api/generated/endpoints.ts";
import type {
  Outlet,
  Session,
} from "../../lib/api/generated/model/index.valibot.ts";
import { formatDecimal } from "../../lib/decimal.ts";
import { outletsQuery } from "../../lib/outlets.ts";
import { hasFailed, useRetry } from "../../lib/query-state.ts";
import { NoOutlet, outletsFailedMessage } from "./no-outlet.tsx";
import { type OutletRate, OutletRateDialog } from "./outlet-rate-dialog.tsx";
import { outletRateQuery } from "./outlet-rate-query.ts";

const messages = defineMessages({
  title: {
    id: "settings.outletRates.title",
    defaultMessage: "Tarif per outlet",
  },
  description: {
    id: "settings.outletRates.description",
    defaultMessage: "Outlet di daerah lain bisa punya tarif sendiri.",
  },
  outlet: { id: "settings.outletRates.outlet", defaultMessage: "Outlet" },
  actions: { id: "settings.outletRates.actions", defaultMessage: "Aksi" },
  change: { id: "settings.outletRates.change", defaultMessage: "Ubah tarif" },
  rowFailed: {
    id: "settings.outletRates.rowFailed",
    defaultMessage: "Tarif belum bisa dimuat",
  },
  retry: { id: "settings.outletRates.retry", defaultMessage: "Coba lagi" },
});
const ownRateMessage = defineMessage<{ rate: string }>({
  id: "settings.outletRates.ownRate",
  defaultMessage: "{rate}% · tarif sendiri",
});
const businessRateMessage = defineMessage<{ rate: string }>({
  id: "settings.outletRates.businessRate",
  defaultMessage: "{rate}% · ikut tarif usaha",
});

/** The rate of each outlet: the one of the business, or one of its own. */
export function OutletRatesCard({ session }: { session: Session }) {
  const intl = useIntl();
  const titleId = useId();
  const outletList = useQuery(outletsQuery(session));
  // An archived one takes no changes.
  const outlets = outletList.data?.filter(({ isActive }) => isActive);
  const business = useGetBillSettings();
  const rates = useQueries({
    queries: (outlets ?? []).map(({ id }) => outletRateQuery(id)),
  });
  const failed = [outletList, business, ...rates].filter(hasFailed);
  const { titleRef, retry } = useRetry(failed);
  const isRetrying = failed.some(({ isFetching }) => isFetching);
  const [edited, setEdited] = useState<OutletRate>();
  const canManage = session.permissions.includes("bill-settings.manage");
  const locked = readOnlyReason(intl, session);

  return (
    <>
      <Card
        ref={titleRef}
        title={intl.formatMessage(messages.title)}
        titleId={titleId}
        description={<FormattedMessage {...messages.description} />}
      >
        {renderContent()}
      </Card>
      {/* Not tied to the rights of now: what is typed in it stays when the
          person loses them. */}
      {edited && (
        <OutletRateDialog
          {...edited}
          session={session}
          onClose={() => setEdited(undefined)}
          returnFocusTo={titleRef}
        />
      )}
    </>
  );

  function renderContent() {
    if (hasFailed(outletList)) {
      return (
        <LoadFailed
          title={intl.formatMessage(outletsFailedMessage)}
          isRetrying={isRetrying}
          onRetry={() => void retry()}
        />
      );
    }
    if (outlets?.length === 0) return <NoOutlet />;
    return (
      <>
        <Table aria-labelledby={titleId} isBusy={!outlets}>
          <thead>
            <tr>
              <TableHeaderCell>
                <FormattedMessage {...messages.outlet} />
              </TableHeaderCell>
              {canManage && (
                <TableHeaderCell width={72} isLabelHidden>
                  <FormattedMessage {...messages.actions} />
                </TableHeaderCell>
              )}
            </tr>
          </thead>
          <tbody>
            {outlets?.map((outlet, index) => renderRow(outlet, index)) ?? (
              <TableSkeleton rows={3} columns={canManage ? 2 : 1} />
            )}
          </tbody>
        </Table>
        {failed.length > 0 && (
          <Button
            variant="secondary"
            isPending={isRetrying}
            aria-describedby={titleId}
            onPress={() => void retry()}
          >
            <FormattedMessage {...messages.retry} />
          </Button>
        )}
      </>
    );
  }

  function renderRow(outlet: Outlet, index: number) {
    const rate = toRate(outlet, index);
    const isLoading = !rate && !hasFailed(business) && !hasFailed(rates[index]);
    return (
      <tr key={outlet.id}>
        <TableCell
          isRowHeader
          secondary={
            rate ? (
              describe(rate)
            ) : isLoading ? (
              <SkeletonBar width={120} />
            ) : (
              intl.formatMessage(messages.rowFailed)
            )
          }
        >
          {outlet.name}
        </TableCell>
        {canManage && (
          <TableActionCell>
            {!isLoading && (
              <RowMenu
                name={outlet.name}
                actions={[
                  {
                    id: "change",
                    label: intl.formatMessage(messages.change),
                    unavailableReason:
                      locked ??
                      (rate
                        ? undefined
                        : intl.formatMessage(messages.rowFailed)),
                    onAction: () => setEdited(rate),
                  },
                ]}
              />
            )}
          </TableActionCell>
        )}
      </tr>
    );
  }

  /** Undefined until both the business and the outlet are read. */
  function toRate(outlet: Outlet, index: number): OutletRate | undefined {
    const businessRate = business.data?.result.pbjtRate;
    const own = rates[index].data?.result;
    if (businessRate === undefined || !own) return undefined;
    return { outlet, businessRate, ownRate: own.pbjtRate };
  }

  function describe({ businessRate, ownRate }: OutletRate) {
    return ownRate === null
      ? intl.formatMessage(businessRateMessage, {
          rate: formatDecimal(intl, businessRate),
        })
      : intl.formatMessage(ownRateMessage, {
          rate: formatDecimal(intl, ownRate),
        });
  }
}
