import { PlusIcon } from "@phosphor-icons/react";
import { type RefObject, useState } from "react";
import { defineMessages, FormattedMessage, useIntl } from "react-intl";
import { ButtonLink } from "../../components/ui/button/button-link.tsx";
import { Button } from "../../components/ui/button/button.tsx";
import { readOnlyReason } from "../../lib/access.ts";
import type {
  Outlet,
  Session,
} from "../../lib/api/generated/model/index.valibot.ts";
import { StockWaste, wasteMessage } from "./stock-waste.tsx";
import styles from "./stock.module.css";

const messages = defineMessages({
  goodsIn: { id: "stock.actions.goodsIn", defaultMessage: "Barang masuk" },
});

type StockActionsProps = {
  session: Session;
  /** Of the address. */
  outletId: string | undefined;
  /** Undefined while the outlets load. */
  outlet: Outlet | undefined;
  /** False where there is no stock to change. */
  hasButtons: boolean;
  returnFocusTo: RefObject<HTMLElement | null>;
};

/** What a person can enter, in the header of the stock. */
export function StockActions({
  session,
  outletId,
  outlet,
  hasButtons,
  returnFocusTo,
}: StockActionsProps) {
  const intl = useIntl();
  const locked = readOnlyReason(intl, session);
  // The drawer stays with the outlet that it was opened for, and stays open when
  // the right to write goes, so that nothing typed gets lost.
  const [wasteOutlet, setWasteOutlet] = useState<Outlet>();

  return (
    <>
      {hasButtons && session.permissions.includes("stock.manage") && (
        <div className={styles.actions}>
          <Button
            variant="secondary"
            isDisabled={!outlet}
            unavailableReason={locked}
            onPress={() => setWasteOutlet(outlet)}
          >
            <FormattedMessage {...wasteMessage} />
          </Button>
          <ButtonLink
            to="/stock/goods-in"
            search={{ outletId: outlet?.id ?? outletId }}
            icon={<PlusIcon />}
            unavailableReason={locked}
          >
            <FormattedMessage {...messages.goodsIn} />
          </ButtonLink>
        </div>
      )}
      {wasteOutlet && (
        <StockWaste
          session={session}
          outlet={wasteOutlet}
          onClose={() => setWasteOutlet(undefined)}
          returnFocusTo={returnFocusTo}
        />
      )}
    </>
  );
}
