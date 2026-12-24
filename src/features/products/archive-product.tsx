import type { ComponentProps, RefObject } from "react";
import { defineMessage, FormattedMessage, useIntl } from "react-intl";
import { ButtonLink } from "../../components/ui/button/button-link.tsx";
import type {
  Item,
  Session,
} from "../../lib/api/generated/model/index.valibot.ts";
import { ApiError } from "../../lib/api/request.ts";
import { ArchiveDialog } from "./archive-dialog.tsx";
import { describeRefusals, useChangeProduct } from "./product-writes.ts";
import { useTurnOn } from "./use-turn-on.tsx";

const editMessage = defineMessage({
  id: "products.turnOn.edit",
  defaultMessage: "Ubah produk",
});

type ArchiveProductProps = Pick<
  ComponentProps<typeof ArchiveDialog>,
  "session" | "onClose" | "returnFocusTo"
> & { product: Item };

export function ArchiveProduct({ product, ...props }: ArchiveProductProps) {
  return (
    <ArchiveDialog
      {...props}
      part="products"
      record={product}
      change={useChangeProduct()}
    />
  );
}

type TurnOnOptions = {
  session: Session;
  returnFocusTo: RefObject<HTMLElement | null>;
  /** What is in the way can be changed on the page of the product. */
  hasLinkToProduct?: boolean;
  onDone?: () => void;
};

export function useTurnOnProduct({
  hasLinkToProduct = false,
  ...options
}: TurnOnOptions) {
  const intl = useIntl();
  const change = useChangeProduct();
  const { turnOn, failureDialog } = useTurnOn({
    ...options,
    part: "products",
    change,
    findObstacle: ({ record, error }) => {
      if (!(error instanceof ApiError)) return undefined;
      const refusals = describeRefusals(intl, error);
      const text = error.errors.map(({ code }) => refusals[code]).find(Boolean);
      if (text === undefined) return undefined;
      const action = hasLinkToProduct && (
        <ButtonLink
          to="/products/$itemId"
          params={{ itemId: record.id }}
          variant="secondary"
          size="small"
        >
          <FormattedMessage {...editMessage} />
        </ButtonLink>
      );
      return { text, action };
    },
  });
  return { turnOn, isTurningOn: change.isPending, failureDialog };
}
