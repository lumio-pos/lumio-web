import { defineMessages, FormattedMessage, useIntl } from "react-intl";
import { Button } from "../../components/ui/button/button.tsx";
import { StatusBanner } from "../../components/ui/status-banner/status-banner.tsx";
import { useGetStaff } from "../../lib/api/generated/endpoints.ts";
import type {
  Session,
  Staff,
} from "../../lib/api/generated/model/index.valibot.ts";
import { useBusinessName } from "../../lib/display-name.ts";
import { profileActions } from "./profile-actions.ts";
import type { StaffNames } from "./staff-queries.ts";

const messages = defineMessages({
  title: {
    id: "staff.ownProfile.title",
    defaultMessage: "Lengkapi profil kasirmu",
  },
  description: {
    id: "staff.ownProfile.description",
    defaultMessage: "Ganti nama profilmu, lalu atur PIN untuk masuk di tablet.",
  },
  complete: { id: "staff.ownProfile.complete", defaultMessage: "Lengkapi" },
});

type OwnProfileBannerProps = {
  session: Session;
  names: StaffNames;
  onComplete: (profile: Staff) => void;
};

/**
 * For an owner who has just signed up. Sign-up names the profile after the
 * business, and the till would greet a person by that.
 */
export function OwnProfileBanner({
  session,
  names,
  onComplete,
}: OwnProfileBannerProps) {
  const intl = useIntl();
  const businessName = useBusinessName();
  const { data } = useGetStaff(session.staffId, {
    query: { staleTime: 5 * 60_000 },
  });
  const profile = data?.result;
  if (!profile || profile.name !== businessName) return null;

  const start = () => onComplete(profile);
  const canEdit = profileActions(intl, profile, names, session, start).some(
    ({ id, unavailableReason }) => id === "edit" && !unavailableReason,
  );
  return (
    canEdit && (
      <StatusBanner
        tone="neutral"
        title={intl.formatMessage(messages.title)}
        isStatic
        action={
          <Button variant="secondary" onPress={start}>
            <FormattedMessage {...messages.complete} />
          </Button>
        }
      >
        <FormattedMessage {...messages.description} />
      </StatusBanner>
    )
  );
}
