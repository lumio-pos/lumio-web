import { defineMessages, FormattedMessage } from "react-intl";
import { Badge } from "../../components/ui/badge/badge.tsx";
import type { Device } from "../../lib/api/generated/model/index.valibot.ts";

export const stateNames = defineMessages({
  active: { id: "devices.state.active", defaultMessage: "Aktif" },
  locked: { id: "devices.state.locked", defaultMessage: "Terkunci" },
  revoked: { id: "devices.state.revoked", defaultMessage: "Dicabut" },
});

const tones = {
  active: "success",
  locked: "warning",
  revoked: "neutral",
} as const;

export function DeviceBadge({ state }: Pick<Device, "state">) {
  return (
    <Badge tone={tones[state]}>
      <FormattedMessage {...stateNames[state]} />
    </Badge>
  );
}
