import { defineMessages, FormattedMessage } from "react-intl";
import { Badge } from "../../components/ui/badge/badge.tsx";
import type {
  Invitation,
  Staff,
} from "../../lib/api/generated/model/index.valibot.ts";
import { invitationOf } from "./invitations.ts";

const messages = defineMessages({
  locked: { id: "staff.pin.locked", defaultMessage: "Terkunci" },
  set: { id: "staff.pin.set", defaultMessage: "Sudah diatur" },
  notSet: { id: "staff.pin.notSet", defaultMessage: "Belum diatur" },
  access: { id: "staff.access.active", defaultMessage: "Punya akses" },
  stopped: { id: "staff.access.stopped", defaultMessage: "Akses berhenti" },
  invited: { id: "staff.access.invited", defaultMessage: "Diundang" },
});

/** Whether the person can sign in at the till. */
export function PinBadge({ profile }: { profile: Staff }) {
  if (profile.lockState === "hard") {
    return (
      <Badge tone="error">
        <FormattedMessage {...messages.locked} />
      </Badge>
    );
  }
  return profile.isPinSet ? (
    <Badge tone="neutral">
      <FormattedMessage {...messages.set} />
    </Badge>
  ) : (
    <Badge tone="warning">
      <FormattedMessage {...messages.notSet} />
    </Badge>
  );
}

type AccessBadgeProps = {
  profile: Staff;
  /** Undefined while nobody can tell. */
  invitations: Invitation[] | undefined;
};

/** Whether the person can open the back office, or is invited to it. */
export function AccessBadge({ profile, invitations }: AccessBadgeProps) {
  if (profile.hasBackOfficeAccess) {
    return profile.isActive ? (
      <Badge tone="success">
        <FormattedMessage {...messages.access} />
      </Badge>
    ) : (
      <Badge tone="neutral">
        <FormattedMessage {...messages.stopped} />
      </Badge>
    );
  }
  if (invitationOf(profile, invitations)) {
    return (
      <Badge tone="neutral">
        <FormattedMessage {...messages.invited} />
      </Badge>
    );
  }
  // The long one says that there is none.
  return invitations ? "—" : "–";
}
