import { defineMessages, FormattedMessage } from "react-intl";
import { Badge } from "../../components/ui/badge/badge.tsx";
import type { Staff } from "../../lib/api/generated/model/index.valibot.ts";

const messages = defineMessages({
  locked: { id: "staff.pin.locked", defaultMessage: "Terkunci" },
  set: { id: "staff.pin.set", defaultMessage: "Sudah diatur" },
  notSet: { id: "staff.pin.notSet", defaultMessage: "Belum diatur" },
  access: { id: "staff.access.active", defaultMessage: "Punya akses" },
  stopped: { id: "staff.access.stopped", defaultMessage: "Akses berhenti" },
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

/** For a profile with an account. */
export function AccessBadge({ profile }: { profile: Staff }) {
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
