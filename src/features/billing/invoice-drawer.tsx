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
import { InvoiceSheet } from "./invoice-sheet.tsx";

const messages = defineMessages({
  print: { id: "billing.invoice.print", defaultMessage: "Cetak" },
  done: { id: "billing.invoice.done", defaultMessage: "Selesai" },
});

type InvoiceDrawerProps = InvoiceDetailsProps &
  Pick<LayerProps, "onClose" | "returnFocusTo">;

/** An invoice beside the list. While it is open, paper shows it alone. */
export function InvoiceDrawer({
  invoice,
  isLate,
  ...layerProps
}: InvoiceDrawerProps) {
  return (
    <>
      <Drawer
        {...layerProps}
        title={invoice.number}
        footer={
          <>
            <Button variant="secondary" onPress={() => window.print()}>
              <FormattedMessage {...messages.print} />
            </Button>
            <DoneButton />
          </>
        }
      >
        <InvoiceDetails invoice={invoice} isLate={isLate} />
      </Drawer>
      <InvoiceSheet invoice={invoice} isLate={isLate} />
    </>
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
