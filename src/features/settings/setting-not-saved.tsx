import type { ComponentProps } from "react";
import { defineMessages, useIntl } from "react-intl";
import { SaveFailed } from "../../components/save-failed.tsx";

const texts = defineMessages({
  lostRight: {
    id: "settings.notSaved.lostRight",
    defaultMessage:
      "Peranmu tidak lagi bisa mengubah pengaturan ini. Isianmu tetap ada di sini. Minta pemilik usaha mengubah peranmu, lalu tekan Simpan lagi.",
  },
  otherMethods: {
    id: "settings.notSaved.otherMethods",
    defaultMessage:
      "Metode bayar usaha baru saja berubah. Periksa daftarnya, lalu simpan lagi.",
  },
  archived: {
    id: "settings.notSaved.archived",
    defaultMessage:
      "Outlet ini sudah diarsipkan, jadi pengaturannya tidak bisa diubah.",
  },
});

/** Why a setting was not saved. For a form, whose input stays. */
export function SettingNotSaved({
  messages,
  ...props
}: ComponentProps<typeof SaveFailed>) {
  const intl = useIntl();
  return (
    <SaveFailed
      {...props}
      messages={{
        "E-110011": intl.formatMessage(texts.lostRight),
        "E-140005": intl.formatMessage(texts.otherMethods),
        "E-180004": intl.formatMessage(texts.archived),
        ...messages,
      }}
    />
  );
}
