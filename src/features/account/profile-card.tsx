import { useQuery } from "@tanstack/react-query";
import {
  defineMessage,
  defineMessages,
  FormattedMessage,
  type IntlShape,
  useIntl,
} from "react-intl";
import { PendingStatus } from "../../components/pending-status.tsx";
import { ButtonLink } from "../../components/ui/button/button-link.tsx";
import { Card } from "../../components/ui/card/card.tsx";
import { DetailList } from "../../components/ui/detail-list/detail-list.tsx";
import { SkeletonBar } from "../../components/ui/skeleton-bar/skeleton-bar.tsx";
import { useGetStaff } from "../../lib/api/generated/endpoints.ts";
import type {
  Outlet,
  Session,
} from "../../lib/api/generated/model/index.valibot.ts";
import { outletsQuery } from "../../lib/outlets.ts";
import { hasFailed, isLoading } from "../../lib/query-state.ts";

const messages = defineMessages({
  title: { id: "account.profile.title", defaultMessage: "Profil" },
  changedInStaff: {
    id: "account.profile.changedInStaff",
    defaultMessage:
      "Nama, peran, outlet, dan PIN kasir diatur di halaman Staf.",
  },
  askOwner: {
    id: "account.profile.askOwner",
    defaultMessage: "Hubungi pemilik untuk mengubahnya.",
  },
  openStaff: {
    id: "account.profile.openStaff",
    defaultMessage: "Buka di Staf",
  },
  name: { id: "account.profile.name", defaultMessage: "Nama" },
  email: { id: "account.profile.email", defaultMessage: "Email" },
  role: { id: "account.profile.role", defaultMessage: "Peran" },
  outlets: { id: "account.profile.outlets", defaultMessage: "Outlet" },
  allOutlets: {
    id: "account.profile.allOutlets",
    defaultMessage: "Semua outlet",
  },
  failed: {
    id: "account.profile.failed",
    defaultMessage: "Belum bisa dimuat",
  },
});
const archivedMessage = defineMessage<{ name: string }>({
  id: "account.profile.archivedOutlet",
  defaultMessage: "{name} (diarsipkan)",
});
const moreMessage = defineMessage<{ names: string; count: number }>({
  id: "account.profile.moreOutlets",
  defaultMessage: "{names} dan {count, number} lainnya",
});

const shownOutlets = 5;

/** Leaves out what the role may not see. */
export function ProfileCard({ session }: { session: Session }) {
  const intl = useIntl();
  const { permissions } = session;
  const canViewStaff = permissions.includes("staff.view");
  const canViewOutlets = permissions.includes("outlets.view");
  const canChange = canViewStaff && permissions.includes("staff.manage");
  const staff = useGetStaff(session.staffId, {
    query: { staleTime: 5 * 60_000, enabled: canViewStaff },
  });
  // A role that lost the permission can still have the profile in the cache.
  const profile = canViewStaff ? staff.data?.result : undefined;
  const isProfileLoading = canViewStaff && isLoading(staff);
  const needsOutlets =
    canViewOutlets && !isProfileLoading && !profile?.hasAllOutlets;
  const outlets = useQuery({
    ...outletsQuery(session),
    enabled: needsOutlets,
  });
  const failed = intl.formatMessage(messages.failed);
  const outletNames = renderOutlets();

  return (
    <Card
      title={intl.formatMessage(messages.title)}
      description={
        <FormattedMessage
          {...(canChange ? messages.changedInStaff : messages.askOwner)}
        />
      }
    >
      <PendingStatus
        isPending={isProfileLoading || (needsOutlets && isLoading(outlets))}
      />
      <DetailList
        items={[
          canViewStaff && {
            label: intl.formatMessage(messages.name),
            value: isProfileLoading ? (
              <SkeletonBar width={96} />
            ) : (
              (profile?.name ?? failed)
            ),
          },
          { label: intl.formatMessage(messages.email), value: session.email },
          {
            label: intl.formatMessage(messages.role),
            value: session.role.name,
          },
          outletNames && {
            label: intl.formatMessage(messages.outlets),
            value: outletNames,
          },
        ].filter((item) => !!item)}
      />
      {canChange && (
        <ButtonLink
          variant="secondary"
          size="small"
          to="/staff"
          search={{ staffId: session.staffId }}
        >
          <FormattedMessage {...messages.openStaff} />
        </ButtonLink>
      )}
    </Card>
  );

  function renderOutlets() {
    if (profile?.hasAllOutlets) return intl.formatMessage(messages.allOutlets);
    if (!canViewOutlets) return undefined;
    if (hasFailed(outlets)) return failed;
    if (!outlets.data) return <SkeletonBar width={160} />;
    return describeOutlets(intl, outlets.data);
  }
}

function describeOutlets(intl: IntlShape, outlets: Outlet[]): string {
  const names = outlets
    .slice(0, shownOutlets)
    .map(({ name, isActive }) =>
      isActive ? name : intl.formatMessage(archivedMessage, { name }),
    )
    .join(", ");
  const count = outlets.length - shownOutlets;
  return count > 0 ? intl.formatMessage(moreMessage, { names, count }) : names;
}
