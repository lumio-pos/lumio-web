import { defineMessages, FormattedMessage } from "react-intl";
import { Button } from "../../components/ui/button/button.tsx";
import {
  type LayerProps,
  useLayer,
} from "../../components/ui/dialog/layer.tsx";
import { Drawer } from "../../components/ui/drawer/drawer.tsx";
import {
  InvoiceDetails,
  type InvoiceDetailsProps,
} from "./invoice-details.tsx";

const messages = defineMessages({
  done: { id: "billing.invoice.done", defaultMessage: "Selesai" },
});

type InvoiceDrawerProps = InvoiceDetailsProps &
  Pick<LayerProps, "onClose" | "returnFocusTo">;

/** An invoice beside the list. */
export function InvoiceDrawer({
  invoice,
  isLate,
  ...layerProps
}: InvoiceDrawerProps) {
  return (
    <Drawer {...layerProps} title={invoice.number} footer={<DoneButton />}>
      <InvoiceDetails invoice={invoice} isLate={isLate} />
    </Drawer>
  );
}

function DoneButton() {
  const { close } = useLayer();
  return (
    <Button onPress={close}>
      <FormattedMessage {...messages.done} />
    </Button>
  );
}
