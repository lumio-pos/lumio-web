import { KeyIcon } from "@phosphor-icons/react";
import type { Ref } from "react";
import {
  defineMessage,
  defineMessages,
  FormattedMessage,
  useIntl,
} from "react-intl";
import {
  DetailsSection,
  DetailsText,
} from "../../components/ui/details-section/details-section.tsx";
import type { Staff } from "../../lib/api/generated/model/index.valibot.ts";
import { DetailsButton } from "./details-button.tsx";
import type { ProfileAction } from "./profile-actions.ts";
import { PinBadge } from "./staff-badges.tsx";

const titleMessage = defineMessage({
  id: "staff.pin.title",
  defaultMessage: "PIN kasir",
});
const messages = defineMessages<
  Record<
    "locked" | "set" | "notSet" | "setAndInactive" | "notSetAndInactive",
    { name: string }
  >
>({
  locked: {
    id: "staff.pin.lockedText",
    defaultMessage:
      "PIN baru langsung membuka kunci di semua tablet setelah sinkron.",
  },
  set: {
    id: "staff.pin.setText",
    defaultMessage:
      "Atur ulang kalau {name} lupa PIN. PIN lama berhenti berlaku di tablet setelah sinkron.",
  },
  notSet: {
    id: "staff.pin.notSetText",
    defaultMessage:
      "{name} belum bisa masuk ke kasir. Atur PIN supaya {name} bisa mulai bekerja.",
  },
  setAndInactive: {
    id: "staff.pin.setAndInactiveText",
    defaultMessage:
      "PIN lama berlaku lagi setelah {name} aktif. Kamu juga bisa menggantinya sekarang.",
  },
  notSetAndInactive: {
    id: "staff.pin.notSetAndInactiveText",
    defaultMessage: "{name} belum punya PIN. Kamu bisa mengaturnya sekarang.",
  },
});

type PinSectionProps = {
  profile: Staff;
  /** What to call the person in a sentence. */
  name: string;
  /** Undefined for somebody who may not change it. */
  action: ProfileAction | undefined;
  titleRef: Ref<HTMLHeadingElement>;
};

export function PinSection({
  profile,
  name,
  action,
  titleRef,
}: PinSectionProps) {
  const intl = useIntl();
  const isWaitedFor =
    profile.isActive && (profile.lockState === "hard" || !profile.isPinSet);
  return (
    <DetailsSection
      title={intl.formatMessage(titleMessage)}
      titleRef={titleRef}
      actions={
        action && (
          <DetailsButton
            variant={isWaitedFor ? "primary" : "secondary"}
            icon={<KeyIcon />}
            unavailableReason={action.unavailableReason}
            onPress={action.onAction}
          >
            {action.label}
          </DetailsButton>
        )
      }
    >
      <div>
        <PinBadge profile={profile} />
      </div>
      {action && (
        <DetailsText>
          <FormattedMessage {...textMessage(profile)} values={{ name }} />
        </DetailsText>
      )}
    </DetailsSection>
  );
}

function textMessage({ lockState, isPinSet, isActive }: Staff) {
  if (lockState === "hard") return messages.locked;
  if (isActive) return isPinSet ? messages.set : messages.notSet;
  return isPinSet ? messages.setAndInactive : messages.notSetAndInactive;
}
