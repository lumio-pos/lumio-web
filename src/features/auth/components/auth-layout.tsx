import type { ReactNode } from "react";
import { defineMessage, defineMessages, FormattedMessage } from "react-intl";
import ownerWithSetupChecklist from "../../../assets/owner-with-setup-checklist.svg";
import { Logo } from "../../../components/ui/logo/logo.tsx";
import ownerAtLaptop from "../assets/owner-at-laptop.svg";
import ownerWavingAtOutlet from "../assets/owner-waving-at-outlet.svg";
import styles from "./auth-layout.module.css";

const messages = defineMessages({
  brand: { id: "auth.layout.brand", defaultMessage: "Lumio" },
  backOfficeTitle: {
    id: "auth.layout.backOffice.title",
    defaultMessage: "Semua outlet dalam satu layar",
  },
  backOfficeDescription: {
    id: "auth.layout.backOffice.description",
    defaultMessage:
      "Atur produk, harga, staf, dan lihat laporan penjualan dari browser mana pun.",
  },
  signUpTitle: {
    id: "auth.layout.signUp.title",
    defaultMessage: "Coba Lumio gratis 30 hari",
  },
  signUpDescription: {
    id: "auth.layout.signUp.description",
    defaultMessage:
      "Daftarkan usahamu, tambah outlet, lalu ajak staf mulai berjualan.",
  },
  invitationTitle: {
    id: "auth.layout.invitation.title",
    defaultMessage: "Bantu kelola usaha bersama",
  },
  invitationDescription: {
    id: "auth.layout.invitation.description",
    defaultMessage:
      "Dengan akun back office, kamu bisa membuka laporan dan pengaturan sesuai peranmu.",
  },
  firstOutletTitle: {
    id: "auth.layout.firstOutlet.title",
    defaultMessage: "Satu akun untuk semua outlet",
  },
  firstOutletDescription: {
    id: "auth.layout.firstOutlet.description",
    defaultMessage:
      "Tambah cabang kapan saja. Tiap outlet punya tablet kasir, staf, dan laporannya sendiri.",
  },
});

const copyright = defineMessage<{ year: number }>({
  id: "auth.layout.copyright",
  defaultMessage: "© {year} Lumio",
});

const panels = {
  "back-office": {
    illustration: { src: ownerAtLaptop, width: 512, height: 341 },
    title: messages.backOfficeTitle,
    description: messages.backOfficeDescription,
  },
  "sign-up": {
    illustration: { src: ownerWithSetupChecklist, width: 512, height: 342 },
    title: messages.signUpTitle,
    description: messages.signUpDescription,
  },
  invitation: {
    illustration: { src: ownerWavingAtOutlet, width: 480, height: 360 },
    title: messages.invitationTitle,
    description: messages.invitationDescription,
  },
  "first-outlet": {
    illustration: { src: ownerWithSetupChecklist, width: 512, height: 342 },
    title: messages.firstOutletTitle,
    description: messages.firstOutletDescription,
  },
};

type AuthLayoutProps = {
  panel: keyof typeof panels;
  headerEnd?: ReactNode;
  children: ReactNode;
};

export function AuthLayout({ panel, headerEnd, children }: AuthLayoutProps) {
  const { illustration, title, description } = panels[panel];
  return (
    <div className={styles.page}>
      <div className={styles.formSide}>
        <header className={`lumio-text-title-l ${styles.header}`}>
          <Logo size={32} />
          <FormattedMessage {...messages.brand} />
          {headerEnd && <div className={styles.headerEnd}>{headerEnd}</div>}
        </header>
        <main className={styles.form}>{children}</main>
        <footer className={`lumio-text-caption ${styles.footer}`}>
          <FormattedMessage
            {...copyright}
            values={{ year: new Date().getFullYear() }}
          />
        </footer>
      </div>
      <aside className={styles.panel}>
        {/* Lazy, so a narrow screen, which hides the panel, never downloads it. */}
        <img
          loading="lazy"
          alt=""
          className={styles.illustration}
          {...illustration}
        />
        <div className={styles.panelText}>
          <p className="lumio-text-headline">
            <FormattedMessage {...title} />
          </p>
          <p className={`lumio-text-body-l ${styles.panelDescription}`}>
            <FormattedMessage {...description} />
          </p>
        </div>
      </aside>
    </div>
  );
}
