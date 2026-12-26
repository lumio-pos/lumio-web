import {
  defineMessages,
  type IntlShape,
  type MessageDescriptor,
} from "react-intl";
import { readOnlyReason } from "../../lib/access.ts";
import type {
  Session,
  Staff,
} from "../../lib/api/generated/model/index.valibot.ts";
import type { StaffNames } from "./staff-queries.ts";
import { mayChange } from "./staff-rights.ts";

const messages = defineMessages({
  edit: { id: "staff.action.edit", defaultMessage: "Ubah profil" },
  setPin: { id: "staff.action.setPin", defaultMessage: "Atur PIN" },
  resetPin: { id: "staff.action.resetPin", defaultMessage: "Atur ulang PIN" },
  unlockPin: { id: "staff.action.unlockPin", defaultMessage: "Atur PIN baru" },
  deactivate: {
    id: "staff.action.deactivate",
    defaultMessage: "Nonaktifkan staf",
  },
  reactivate: {
    id: "staff.action.reactivate",
    defaultMessage: "Aktifkan lagi",
  },
});

type ActionId = "edit" | "pin" | "deactivate" | "reactivate";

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
  names: StaffNames,
  session: Session,
  onStart: (action: StartedAction) => void,
): ProfileAction[] {
  if (!mayChange(profile, names.roles, session)) return [];
  const toAction = (
    id: ActionId,
    message: MessageDescriptor,
  ): ProfileAction => ({
    id,
    label: intl.formatMessage(message),
    // A business that may only read can still shut somebody out.
    unavailableReason:
      id === "deactivate" ? undefined : readOnlyReason(intl, session),
    onAction: () => onStart({ id, profile }),
  });
  const actions = [toAction("pin", pinMessage(profile))];
  // The form offers all of them by name.
  if (names.roles && names.outlets) {
    actions.unshift(toAction("edit", messages.edit));
  }
  // Nobody shuts themselves out by mistake.
  if (profile.id !== session.staffId) {
    actions.push(
      profile.isActive
        ? toAction("deactivate", messages.deactivate)
        : toAction("reactivate", messages.reactivate),
    );
  }
  return actions;
}

function pinMessage({ lockState, isPinSet }: Staff) {
  if (lockState === "hard") return messages.unlockPin;
  return isPinSet ? messages.resetPin : messages.setPin;
}
