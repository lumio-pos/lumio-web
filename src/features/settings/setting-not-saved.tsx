import type { ComponentProps } from "react";
import { defineMessage, defineMessages, useIntl } from "react-intl";
import { SaveFailed } from "../../components/save-failed.tsx";
import { StatusBanner } from "../../components/ui/status-banner/status-banner.tsx";
import type { Outlet } from "../../lib/api/generated/model/index.valibot.ts";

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

const lostOutletMessage = defineMessage<{ outlet: string }>({
  id: "settings.notSaved.lostOutlet",
  defaultMessage: "Kamu tidak lagi bekerja di {outlet}.",
});

type SettingNotSavedProps = ComponentProps<typeof SaveFailed> & {
  /** Goes before any error, because the card shows another outlet by then. */
  lostOutlet?: Outlet;
};

/** Why a setting was not saved. For a form, whose input stays. */
export function SettingNotSaved({
  lostOutlet,
  messages,
  ...props
}: SettingNotSavedProps) {
  const intl = useIntl();
  if (lostOutlet) {
    return (
      <StatusBanner tone="error" title={props.title}>
        {intl.formatMessage(lostOutletMessage, { outlet: lostOutlet.name })}
      </StatusBanner>
    );
  }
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
