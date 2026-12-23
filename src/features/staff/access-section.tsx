import {
  defineMessage,
  defineMessages,
  FormattedMessage,
  useIntl,
} from "react-intl";
import type { Staff } from "../../lib/api/generated/model/index.valibot.ts";
import { DetailsSection, DetailsText } from "./details-section.tsx";
import { AccessBadge } from "./staff-badges.tsx";

const titleMessage = defineMessage({
  id: "staff.access.title",
  defaultMessage: "Akses back office",
});
const messages = defineMessages<
  Record<"hasAccess" | "hasStopped", { name: string }>
>({
  hasAccess: {
    id: "staff.access.hasAccess",
    defaultMessage:
      "{name} bisa masuk ke back office dengan email dan kata sandinya.",
  },
  hasStopped: {
    id: "staff.access.hasStopped",
    defaultMessage:
      "Akun {name} masih tersimpan. Aksesnya kembali setelah {name} aktif, tapi {name} perlu masuk lagi.",
  },
});

type AccessSectionProps = {
  profile: Staff;
  /** What to call the person in a sentence. */
  name: string;
};

export function AccessSection({ profile, name }: AccessSectionProps) {
  const intl = useIntl();
  return (
    <DetailsSection title={intl.formatMessage(titleMessage)}>
      {profile.hasBackOfficeAccess ? (
        <>
          <div>
            <AccessBadge profile={profile} />
          </div>
          <DetailsText>
            <FormattedMessage
              {...(profile.isActive ? messages.hasAccess : messages.hasStopped)}
              values={{ name }}
            />
          </DetailsText>
        </>
      ) : (
        <DetailsText>—</DetailsText>
      )}
    </DetailsSection>
  );
}
