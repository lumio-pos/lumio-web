import { defineMessages, useIntl } from "react-intl";
import type { FieldProps } from "../../components/form/field-props.ts";
import { OptionCards } from "../../components/ui/option-cards/option-cards.tsx";
import { type SaleKind, saleKinds } from "./product-fields.ts";

const messages = defineMessages({
  label: { id: "products.kind.label", defaultMessage: "Jenis" },
  changed: {
    id: "products.kind.changed",
    defaultMessage:
      "Kasir pakai jenis lama sampai sinkron. Penjualan sebelumnya tidak berubah.",
  },
});
const names = defineMessages<Record<SaleKind, object>>({
  goods: { id: "products.kind.goods.name", defaultMessage: "Barang" },
  open_price: {
    id: "products.kind.openPrice.name",
    defaultMessage: "Harga diketik",
  },
  pass_through: {
    id: "products.kind.passThrough.name",
    defaultMessage: "Titipan",
  },
  cash_withdrawal: {
    id: "products.kind.cashWithdrawal.name",
    defaultMessage: "Tarik tunai",
  },
});
/** What a kind means for the till, the stock and the reports. */
const descriptions = defineMessages<Record<SaleKind, object>>({
  goods: {
    id: "products.kind.goods.description",
    defaultMessage:
      "Dijual dengan harga tetap. Stoknya bisa dilacak, dan seluruh harganya masuk penjualan.",
  },
  open_price: {
    id: "products.kind.openPrice.description",
    defaultMessage:
      "Kasir mengetik harganya, kalau perannya boleh mengisi harga manual. Stok dan laporannya sama seperti barang.",
  },
  pass_through: {
    id: "products.kind.passThrough.description",
    defaultMessage:
      "Untuk isi pulsa, transfer, atau setor tunai. Kasir mengetik jumlah uangnya. Tanpa stok, dan hanya biaya admin yang masuk penjualan.",
  },
  cash_withdrawal: {
    id: "products.kind.cashWithdrawal.description",
    defaultMessage:
      "Pelanggan bayar nontunai, lalu kasir memberi uang dari laci. Tanpa stok, dan hanya biaya admin yang masuk penjualan.",
  },
});

type SaleKindFieldProps = Omit<
  FieldProps<SaleKind>,
  "label" | "description"
> & {
  /** The tills know the product as another kind. */
  isChanged: boolean;
};

export function SaleKindField({
  onChange,
  isChanged,
  ...fieldProps
}: SaleKindFieldProps) {
  const intl = useIntl();
  return (
    <OptionCards
      {...fieldProps}
      label={intl.formatMessage(messages.label)}
      description={isChanged && intl.formatMessage(messages.changed)}
      onChange={(id) => onChange(id as SaleKind)}
      options={saleKinds.map((kind) => ({
        id: kind,
        title: intl.formatMessage(names[kind]),
        description: intl.formatMessage(descriptions[kind]),
      }))}
    />
  );
}
