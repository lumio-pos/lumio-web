import { useEffect } from "react";
import { createPortal } from "react-dom";
import { defineMessage, FormattedMessage } from "react-intl";
import {
  InvoiceDetails,
  type InvoiceDetailsProps,
} from "./invoice-details.tsx";
import styles from "./invoice-sheet.module.css";

const sellerMessage = defineMessage({
  id: "billing.sheet.seller",
  defaultMessage: "Lumio",
});
const titleMessage = defineMessage<{ number: string }>({
  id: "billing.sheet.title",
  defaultMessage: "Tagihan {number}",
});

/**
 * The invoice on paper, where it takes the place of the whole page. Not the
 * drawer itself, whose layer is as high as the window and scrolls.
 */
export function InvoiceSheet({ invoice, isLate }: InvoiceDetailsProps) {
  useEffect(() => {
    const { classList } = document.body;
    classList.add(styles.hasSheet);
    return () => classList.remove(styles.hasSheet);
  }, []);
  return createPortal(
    <div hidden className={styles.sheet}>
      <p className="lumio-text-title-l">
        <FormattedMessage {...sellerMessage} />
      </p>
      <h1 className="lumio-text-title-m">
        <FormattedMessage
          {...titleMessage}
          values={{ number: invoice.number }}
        />
      </h1>
      <InvoiceDetails invoice={invoice} isLate={isLate} />
    </div>,
    document.body,
  );
}
