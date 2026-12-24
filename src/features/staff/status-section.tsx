import type { Ref } from "react";
import { defineMessages, FormattedMessage, useIntl } from "react-intl";
import {
  DetailsSection,
  DetailsText,
} from "../../components/ui/details-section/details-section.tsx";
import type { Staff } from "../../lib/api/generated/model/index.valibot.ts";
import { DetailsButton } from "./details-button.tsx";
import type { ProfileAction } from "./profile-actions.ts";

const messages = defineMessages({
  title: { id: "staff.status.title", defaultMessage: "Status" },
  delete: { id: "staff.status.delete", defaultMessage: "Hapus staf" },
  active: {
    id: "staff.status.active",
    defaultMessage:
      "Staf nonaktif tidak bisa masuk ke kasir atau back office. Riwayat penjualannya tetap ada.",
  },
  own: {
    id: "staff.status.own",
    defaultMessage:
      "Kamu tidak bisa menonaktifkan profilmu sendiri. Minta pemilik lain kalau perlu.",
  },
});
const messagesWithName = defineMessages<
  Record<"neverUsed" | "inactive" | "inactiveWithoutPin", { name: string }>
>({
  neverUsed: {
    id: "staff.status.neverUsed",
    defaultMessage:
      "{name} belum punya PIN atau akun, jadi profilnya bisa dihapus. Nonaktifkan saja kalau profilnya masih mau disimpan.",
  },
  inactive: {
    id: "staff.status.inactive",
    defaultMessage:
      "{name} bisa bekerja lagi dengan peran, outlet, dan PIN yang sama.",
  },
  inactiveWithoutPin: {
    id: "staff.status.inactiveWithoutPin",
    defaultMessage:
      "{name} bisa bekerja lagi dengan peran dan outlet yang sama.",
  },
});

type StatusSectionProps = {
  profile: Staff;
  /** What to call the person in a sentence. */
  name: string;
  /** Undefined for the own profile, which nobody can deactivate. */
  action: ProfileAction | undefined;
  /** Why nobody can be deleted now. */
  unavailableReason: string | undefined;
  onDelete: () => void;
  titleRef: Ref<HTMLHeadingElement>;
};

export function StatusSection({
  profile: { isActive, isPinSet, hasBackOfficeAccess, lockState },
  name,
  action,
  unavailableReason,
  onDelete,
  titleRef,
}: StatusSectionProps) {
  const intl = useIntl();
  // As far as the profile tells. The API knows about a history too.
  const isNeverUsed = !isPinSet && !hasBackOfficeAccess;
  return (
    <DetailsSection
      title={intl.formatMessage(messages.title)}
      titleRef={titleRef}
      actions={
        action && (
          <>
            <DetailsButton
              variant={actionVariant()}
              unavailableReason={action.unavailableReason}
              onPress={action.onAction}
            >
              {action.label}
            </DetailsButton>
            {isNeverUsed && (
              <DetailsButton
                variant="danger"
                unavailableReason={unavailableReason}
                onPress={onDelete}
              >
                <FormattedMessage {...messages.delete} />
              </DetailsButton>
            )}
          </>
        )
      }
    >
      <DetailsText>{renderText()}</DetailsText>
    </DetailsSection>
  );

  function actionVariant() {
    if (!isActive) return "primary";
    return isNeverUsed ? "secondary" : "danger";
  }

  function renderText() {
    if (!action) return <FormattedMessage {...messages.own} />;
    if (!isActive) {
      const message =
        isPinSet && lockState !== "hard"
          ? messagesWithName.inactive
          : messagesWithName.inactiveWithoutPin;
      return <FormattedMessage {...message} values={{ name }} />;
    }
    return isNeverUsed ? (
      <FormattedMessage {...messagesWithName.neverUsed} values={{ name }} />
    ) : (
      <FormattedMessage {...messages.active} />
    );
  }
}
