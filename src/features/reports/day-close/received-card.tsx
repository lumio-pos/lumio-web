import {
  defineMessage,
  defineMessages,
  FormattedMessage,
  useIntl,
} from "react-intl";
import { Card } from "../../../components/ui/card/card.tsx";
import { formatRupiah } from "../../../lib/format.ts";
import { Amount, AmountList } from "../amount-list.tsx";
import { figureNames } from "../sales-summary.ts";
import styles from "./cards.module.css";

export const titleMessage = defineMessage({
  id: "reports.received.title",
  defaultMessage: "Diterima dan penjualan",
});
const messages = defineMessages({
  received: { id: "reports.received.received", defaultMessage: "Diterima" },
  why: {
    id: "reports.received.why",
    defaultMessage:
      "Diterima juga berisi uang titipan: uang pelanggan yang hanya lewat di toko, jadi tidak termasuk penjualan.",
  },
  whyOnDay: {
    id: "reports.received.whyOnDay",
    defaultMessage:
      "Diterima juga berisi uang titipan: uang pelanggan yang hanya lewat di toko, jadi tidak termasuk penjualan. Di sini uang titipan sudah dikurangi yang kembali karena refund, dan kedua angka dihitung menurut tanggal transaksi. Jumlahnya bisa beda dari Diterima kalau ada refund atau shift yang lewat pergantian hari.",
  },
});

type ReceivedCardProps = {
  grossAmount: number;
  passThroughAmount: number;
  /**
   * The two add up to what a shift received. For a day they come from the sales
   * report, which counts by other dates and takes refunds off.
   */
  isShift?: boolean;
};

/**
 * Why more was received than sold. Shows nothing without money that the shop
 * only hands on.
 */
export function ReceivedCard({
  grossAmount,
  passThroughAmount,
  isShift = false,
}: ReceivedCardProps) {
  const intl = useIntl();
  if (passThroughAmount === 0) return null;
  return (
    <Card title={intl.formatMessage(titleMessage)}>
      <AmountList>
        <Amount label={intl.formatMessage(figureNames.gross)}>
          {formatRupiah(intl, grossAmount)}
        </Amount>
        <Amount label={intl.formatMessage(figureNames.passThrough)}>
          {formatRupiah(intl, passThroughAmount)}
        </Amount>
        {isShift && (
          <Amount isTotal label={intl.formatMessage(messages.received)}>
            {formatRupiah(intl, grossAmount + passThroughAmount)}
          </Amount>
        )}
      </AmountList>
      <p className={`lumio-text-caption ${styles.note}`}>
        <FormattedMessage {...(isShift ? messages.why : messages.whyOnDay)} />
      </p>
    </Card>
  );
}
