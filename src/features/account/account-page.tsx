import { useEffect, useRef, useState } from "react";
import { defineMessages, FormattedMessage, useIntl } from "react-intl";
import { PageHeader } from "../../components/layout/page-header.tsx";
import { Page } from "../../components/layout/page.tsx";
import { Button } from "../../components/ui/button/button.tsx";
import { Card } from "../../components/ui/card/card.tsx";
import { StatusBanner } from "../../components/ui/status-banner/status-banner.tsx";
import type { Session } from "../../lib/api/generated/model/index.valibot.ts";
import { ChangePasswordDialog } from "./change-password-dialog.tsx";
import { ProfileCard } from "./profile-card.tsx";

const messages = defineMessages({
  documentTitle: {
    id: "account.page.documentTitle",
    defaultMessage: "Akun saya · Lumio",
  },
  title: { id: "account.page.title", defaultMessage: "Akun saya" },
  subtitle: {
    id: "account.page.subtitle",
    defaultMessage: "Data akun yang kamu pakai untuk masuk ke back office.",
  },
  password: { id: "account.page.password", defaultMessage: "Kata sandi" },
  passwordUse: {
    id: "account.page.passwordUse",
    defaultMessage: "Dipakai untuk masuk ke back office dan aplikasi pemilik.",
  },
  changePassword: {
    id: "account.page.changePassword",
    defaultMessage: "Ganti kata sandi",
  },
  passwordSaved: {
    id: "account.page.passwordSaved",
    defaultMessage:
      "Kata sandi baru tersimpan. Kamu tetap masuk di sini. Perangkat lain dan aplikasi pemilik sudah keluar.",
  },
});

type AccountPageProps = {
  session: Session;
  /** The address says so, because the menu of the shell opens the dialog too. */
  isChangingPassword: boolean;
  onChangePassword: () => void;
  onDialogClose: () => void;
};

export function AccountPage({
  session,
  isChangingPassword,
  onChangePassword,
  onDialogClose,
}: AccountPageProps) {
  const intl = useIntl();
  const titleRef = useRef<HTMLHeadingElement>(null);
  const [isPasswordSaved, setIsPasswordSaved] = useState(false);
  // An answer got lost, so the new password may count already. Outlives the
  // dialog, which starts fresh each time it opens.
  const isCurrentUnsure = useRef(false);

  // The message of the last save says nothing about the change that starts now.
  useEffect(() => {
    if (isChangingPassword) setIsPasswordSaved(false);
  }, [isChangingPassword]);

  return (
    <Page documentTitle={intl.formatMessage(messages.documentTitle)}>
      <PageHeader
        ref={titleRef}
        title={intl.formatMessage(messages.title)}
        subtitle={<FormattedMessage {...messages.subtitle} />}
      />
      {/* Not before the dialog is gone. It hides the page from screen readers,
          and nobody would hear the message. */}
      {isPasswordSaved && !isChangingPassword && (
        <StatusBanner
          tone="success"
          onClose={() => {
            setIsPasswordSaved(false);
            titleRef.current?.focus();
          }}
        >
          <FormattedMessage {...messages.passwordSaved} />
        </StatusBanner>
      )}
      <ProfileCard session={session} />
      <Card
        title={intl.formatMessage(messages.password)}
        description={<FormattedMessage {...messages.passwordUse} />}
      >
        <Button variant="secondary" size="small" onPress={onChangePassword}>
          <FormattedMessage {...messages.changePassword} />
        </Button>
      </Card>
      {isChangingPassword && (
        <ChangePasswordDialog
          session={session}
          isCurrentUnsure={isCurrentUnsure}
          onSaved={() => {
            isCurrentUnsure.current = false;
            setIsPasswordSaved(true);
          }}
          onClose={onDialogClose}
          returnFocusTo={titleRef}
        />
      )}
    </Page>
  );
}
