import { defineMessages, useIntl } from "react-intl";
import { SaveFailed } from "../../components/save-failed.tsx";
import type { Session } from "../../lib/api/generated/model/index.valibot.ts";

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

type SettingNotSavedProps = {
  error: Error | null;
  session: Session;
  title: string;
};

/** Why the form of a card was not saved. Stands above the cards. */
export function SettingNotSaved({
  error,
  session,
  title,
}: SettingNotSavedProps) {
  const intl = useIntl();
  return (
    <SaveFailed
      error={error}
      session={session}
      title={title}
      messages={{
        "E-110011": intl.formatMessage(texts.lostRight),
        "E-140005": intl.formatMessage(texts.otherMethods),
        "E-180004": intl.formatMessage(texts.archived),
      }}
    />
  );
}
