import { defineMessages, FormattedMessage, useIntl } from "react-intl";
import profileLocked from "../../assets/status-profile-locked.svg";
import { ButtonLink } from "../ui/button/button-link.tsx";
import { StateCard } from "./state-card.tsx";

const messages = defineMessages({
  title: {
    id: "app.noOutletAccess.title",
    defaultMessage: "Kamu tidak punya akses ke outlet ini",
  },
  description: {
    id: "app.noOutletAccess.description",
    defaultMessage:
      "Outlet ini tidak termasuk outlet yang kamu kelola. Pilih outlet lain, atau minta pemilik usaha menambahkannya.",
  },
  onlyOutletDescription: {
    id: "app.noOutletAccess.onlyOutletDescription",
    defaultMessage:
      "Outlet ini tidak termasuk outlet yang kamu kelola. Minta pemilik usaha menambahkannya.",
  },
  home: { id: "app.noOutletAccess.home", defaultMessage: "Ke Beranda" },
});

type NoOutletAccessProps = {
  /** The page has a select with other outlets. */
  hasOtherOutlets: boolean;
  /** For Beranda, which stays where it is. */
  onHome?: () => void;
};

/** Takes the place of the content when the address names an outlet of others. */
export function NoOutletAccess({
  hasOtherOutlets,
  onHome,
}: NoOutletAccessProps) {
  const intl = useIntl();
  return (
    <StateCard
      illustration={profileLocked}
      title={intl.formatMessage(messages.title)}
      headingLevel={2}
      action={
        <ButtonLink
          to="/"
          // Or the router calls it the open page, whatever the search is.
          activeOptions={{ exact: true }}
          onClick={onHome}
        >
          <FormattedMessage {...messages.home} />
        </ButtonLink>
      }
    >
      <FormattedMessage
        {...(hasOtherOutlets
          ? messages.description
          : messages.onlyOutletDescription)}
      />
    </StateCard>
  );
}
