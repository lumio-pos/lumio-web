import { defineMessages, type IntlShape } from "react-intl";
import { readOnlyReason } from "../../lib/access.ts";
import type {
  Role,
  Session,
  Staff,
} from "../../lib/api/generated/model/index.valibot.ts";
import { mayChange } from "./staff-rights.ts";

const messages = defineMessages({
  setPin: { id: "staff.action.setPin", defaultMessage: "Atur PIN" },
  resetPin: { id: "staff.action.resetPin", defaultMessage: "Atur ulang PIN" },
  unlockPin: { id: "staff.action.unlockPin", defaultMessage: "Atur PIN baru" },
});

type ActionId = "pin";

export type ProfileAction = {
  id: ActionId;
  label: string;
  /** Why it cannot be done now. */
  unavailableReason?: string;
  onAction: () => void;
};

/** An action that waits for an answer, and whom it is about. */
export type StartedAction = { id: ActionId; profile: Staff };

/**
 * What the person may do with a profile. Nothing at all with somebody who has
 * more rights.
 */
export function profileActions(
  intl: IntlShape,
  profile: Staff,
  roles: Role[] | undefined,
  session: Session,
  onStart: (action: StartedAction) => void,
): ProfileAction[] {
  if (!mayChange(profile, roles, session)) return [];
  const unavailableReason = readOnlyReason(intl, session);
  return [
    {
      id: "pin",
      label: intl.formatMessage(pinMessage(profile)),
      unavailableReason,
      onAction: () => onStart({ id: "pin", profile }),
    },
  ];
}

function pinMessage({ lockState, isPinSet }: Staff) {
  if (lockState === "hard") return messages.unlockPin;
  return isPinSet ? messages.resetPin : messages.setPin;
}
