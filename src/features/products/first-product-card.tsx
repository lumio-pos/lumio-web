import { PlusIcon } from "@phosphor-icons/react";
import { useId } from "react";
import { defineMessages, FormattedMessage } from "react-intl";
import { ButtonLink } from "../../components/ui/button/button-link.tsx";
import firstProduct from "./assets/first-product.svg";
import styles from "./first-product-card.module.css";

const messages = defineMessages({
  title: {
    id: "products.first.title",
    defaultMessage: "Tambahkan produk pertamamu",
  },
  intro: {
    id: "products.first.intro",
    defaultMessage:
      "Produk yang kamu tambahkan muncul di kasir setiap outlet setelah tablet sinkron. Mulai dari tiga langkah ini.",
  },
  import: {
    id: "products.first.import",
    defaultMessage: "Sudah punya daftarnya di file? Impor sekaligus.",
  },
  add: { id: "products.first.add", defaultMessage: "Tambah produk" },
  categoryFirst: {
    id: "products.first.categoryFirst",
    defaultMessage: "Buat kategori dulu",
  },
  importFile: {
    id: "products.first.importFile",
    defaultMessage: "Impor produk",
  },
});
const steps = [
  defineMessages({
    title: {
      id: "products.first.category",
      defaultMessage: "Buat kategori",
    },
    description: {
      id: "products.first.categoryDescription",
      defaultMessage: "Jadi tab di kasir, misalnya Kopi atau Makanan.",
    },
  }),
  defineMessages({
    title: { id: "products.first.product", defaultMessage: "Tambah produk" },
    description: {
      id: "products.first.productDescription",
      defaultMessage: "Nama, harga, dan foto. Barcode untuk barang kemasan.",
    },
  }),
  defineMessages({
    title: {
      id: "products.first.groups",
      defaultMessage: "Pasang grup pilihan",
    },
    description: {
      id: "products.first.groupsDescription",
      defaultMessage: "Untuk ukuran, suhu, atau level gula.",
    },
  }),
];

/** Stands in for the list as long as the business has no product. */
export function FirstProductCard({
  unavailableReason,
}: {
  unavailableReason: string | undefined;
}) {
  const titleId = useId();
  return (
    <section aria-labelledby={titleId} className={styles.card}>
      <div className={styles.copy}>
        <div className={styles.head}>
          <h2 id={titleId} className={`lumio-text-title-l ${styles.title}`}>
            <FormattedMessage {...messages.title} />
          </h2>
          <p className={`lumio-text-body-l ${styles.secondary}`}>
            <FormattedMessage {...messages.intro} />
          </p>
        </div>
        <ol className={styles.steps}>
          {steps.map(({ title, description }, index) => (
            <li key={title.id} className={styles.step}>
              <span aria-hidden className={`lumio-text-label ${styles.number}`}>
                {index + 1}
              </span>
              <div className={styles.text}>
                <span className="lumio-text-label">
                  <FormattedMessage {...title} />
                </span>
                <span className={`lumio-text-body-m ${styles.secondary}`}>
                  <FormattedMessage {...description} />
                </span>
              </div>
            </li>
          ))}
        </ol>
        <p className={`lumio-text-body-m ${styles.secondary} ${styles.hint}`}>
          <FormattedMessage {...messages.import} />
        </p>
        <div className={styles.actions}>
          <ButtonLink
            to="/products/new"
            icon={<PlusIcon />}
            unavailableReason={unavailableReason}
          >
            <FormattedMessage {...messages.add} />
          </ButtonLink>
          <ButtonLink to="/products/categories" variant="secondary">
            <FormattedMessage {...messages.categoryFirst} />
          </ButtonLink>
          <ButtonLink
            to="/products/import"
            variant="secondary"
            unavailableReason={unavailableReason}
          >
            <FormattedMessage {...messages.importFile} />
          </ButtonLink>
        </div>
      </div>
      <img src={firstProduct} alt="" width={480} height={360} />
    </section>
  );
}
