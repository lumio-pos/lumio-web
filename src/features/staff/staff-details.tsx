import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { defineMessages, FormattedMessage, useIntl } from "react-intl";
import { LoadFailed } from "../../components/layout/load-failed.tsx";
import { PendingStatus } from "../../components/pending-status.tsx";
import { Avatar } from "../../components/ui/avatar/avatar.tsx";
import { Button } from "../../components/ui/button/button.tsx";
import { DetailList } from "../../components/ui/detail-list/detail-list.tsx";
import type { LayerProps } from "../../components/ui/dialog/layer.tsx";
import { Drawer } from "../../components/ui/drawer/drawer.tsx";
import { SkeletonBar } from "../../components/ui/skeleton-bar/skeleton-bar.tsx";
import { StatusBanner } from "../../components/ui/status-banner/status-banner.tsx";
import {
  getListStaffQueryKey,
  useGetStaff,
} from "../../lib/api/generated/endpoints.ts";
import type {
  Session,
  Staff,
} from "../../lib/api/generated/model/index.valibot.ts";
import { ApiError } from "../../lib/api/request.ts";
import { hasFailed, useRetry } from "../../lib/query-state.ts";
import { AccessSection } from "./access-section.tsx";
import { ActionLayer } from "./action-layer.tsx";
import { DetailsSection, DetailsText } from "./details-section.tsx";
import { PartlyFailed } from "./partly-failed.tsx";
import { PinSection } from "./pin-section.tsx";
import { profileActions, type StartedAction } from "./profile-actions.ts";
import styles from "./staff-details.module.css";
import {
  describeOutlets,
  outletNames,
  roleName,
  useShortName,
} from "./staff-names.ts";
import { useStaffNames } from "./staff-queries.ts";
import { StatusSection } from "./status-section.tsx";

const messages = defineMessages({
  title: { id: "staff.details.title", defaultMessage: "Profil staf" },
  failed: {
    id: "staff.details.failed",
    defaultMessage: "Profil staf belum bisa dibuka",
  },
  goneTitle: {
    id: "staff.details.goneTitle",
    defaultMessage: "Profil staf ini tidak ditemukan",
  },
  gone: {
    id: "staff.details.gone",
    defaultMessage:
      "Mungkin sudah dihapus atau pindah ke outlet yang tidak kamu kelola.",
  },
  inactiveTitle: {
    id: "staff.details.inactiveTitle",
    defaultMessage: "Staf nonaktif",
  },
  lockedTitle: {
    id: "staff.details.lockedTitle",
    defaultMessage: "PIN terkunci",
  },
  lockedForOthers: {
    id: "staff.details.lockedForOthers",
    defaultMessage: "Salah 10 kali.",
  },
  profile: { id: "staff.details.profile", defaultMessage: "Profil" },
  name: { id: "staff.details.name", defaultMessage: "Nama" },
  role: { id: "staff.details.role", defaultMessage: "Peran" },
  outlets: { id: "staff.details.outlets", defaultMessage: "Outlet" },
});
const messagesWithName = defineMessages<
  Record<"inactive" | "locked", { name: string }>
>({
  inactive: {
    id: "staff.details.inactive",
    defaultMessage:
      "{name} tidak bisa masuk ke kasir atau back office. Riwayatnya tetap ada.",
  },
  locked: {
    id: "staff.details.locked",
    defaultMessage:
      "Salah 10 kali. Atur PIN baru supaya {name} bisa masuk lagi.",
  },
});

type StaffDetailsProps = Pick<LayerProps, "onClose" | "returnFocusTo"> & {
  staffId: string;
  /** What the list knows, until the profile itself is there. */
  row: Staff | undefined;
  session: Session;
};

/** One person, beside the list. */
export function StaffDetails({
  staffId,
  row,
  session,
  ...layerProps
}: StaffDetailsProps) {
  const intl = useIntl();
  const queryClient = useQueryClient();
  const toShortName = useShortName();
  const pinTitleRef = useRef<HTMLHeadingElement>(null);
  const statusTitleRef = useRef<HTMLHeadingElement>(null);
  // Here and not in its section, which can go back to loading below it.
  const [started, setStarted] = useState<StartedAction>();
  const details = useGetStaff(staffId, { query: { staleTime: 60_000 } });
  const { names, areLoading, failed: failedNames } = useStaffNames(session);

  const isGone =
    details.error instanceof ApiError && details.error.hasCode("E-160001");
  useEffect(() => {
    if (!isGone) return;
    // The list still shows whom the API no longer finds.
    void queryClient.invalidateQueries({ queryKey: getListStaffQueryKey() });
  }, [isGone, queryClient]);

  const known = details.data?.result ?? row;
  const isUnknown = known === undefined && hasFailed(details);
  const profile = areLoading ? undefined : known;
  const failed = [...(isUnknown ? [details] : []), ...failedNames];
  const isRetrying = failed.some(({ isFetching }) => isFetching);
  const { titleRef, retry } = useRetry(failed);
  const onRetry = () => void retry();

  const layer = started && (
    <ActionLayer
      started={started}
      outlets={names.outlets}
      session={session}
      onClose={() => setStarted(undefined)}
      returnFocusTo={
        {
          edit: titleRef,
          pin: pinTitleRef,
          deactivate: statusTitleRef,
          reactivate: statusTitleRef,
        }[started.id]
      }
    />
  );
  // A drawer never stands over a drawer. It comes back after the form.
  if (started?.id === "edit") return layer;
  if (isGone) {
    return (
      <Drawer {...layerProps} title={intl.formatMessage(messages.goneTitle)}>
        <DetailsText>
          <FormattedMessage {...messages.gone} />
        </DetailsText>
      </Drawer>
    );
  }

  const name = profile ? toShortName(profile.name) : "";
  const actions = profile
    ? profileActions(intl, profile, names, session, setStarted)
    : [];
  const edit = actions.find(({ id }) => id === "edit");
  const role = profile && roleName(profile, names.roles, session);
  const outlets = profile && outletNames(intl, profile, names.outlets);
  return (
    <Drawer
      {...layerProps}
      title={profile?.name ?? intl.formatMessage(messages.title)}
      subtitle={
        profile &&
        [role, describeOutlets(intl, profile, outlets)]
          .filter(Boolean)
          .join(" · ")
      }
      icon={profile && <Avatar name={profile.name} size={40} />}
    >
      <PendingStatus isPending={!profile && !isUnknown} />
      <div className={styles.sections}>
        {profile && (
          <StateBanner
            profile={profile}
            name={name}
            isEditable={actions.length > 0}
          />
        )}
        <DetailsSection
          title={intl.formatMessage(messages.profile)}
          titleRef={titleRef}
          actions={
            edit && (
              <Button
                variant="secondary"
                size="small"
                unavailableReason={edit.unavailableReason}
                onPress={edit.onAction}
              >
                {edit.label}
              </Button>
            )
          }
        >
          {renderProfile()}
        </DetailsSection>
        {profile && (
          <>
            <PinSection
              profile={profile}
              name={name}
              action={actions.find(({ id }) => id === "pin")}
              titleRef={pinTitleRef}
            />
            <AccessSection profile={profile} name={name} />
            {actions.length > 0 && (
              <StatusSection
                profile={profile}
                name={name}
                action={actions.find(({ id }) =>
                  ["deactivate", "reactivate"].includes(id),
                )}
                titleRef={statusTitleRef}
              />
            )}
          </>
        )}
      </div>
      {layer}
    </Drawer>
  );

  function renderProfile() {
    if (isUnknown) {
      return (
        <LoadFailed
          title={intl.formatMessage(messages.failed)}
          isRetrying={isRetrying}
          onRetry={onRetry}
        />
      );
    }
    if (!profile) {
      return [240, 180, 280].map((width) => (
        <SkeletonBar key={width} width={width} />
      ));
    }
    return (
      <>
        <DetailList
          items={[
            { label: intl.formatMessage(messages.name), value: profile.name },
            { label: intl.formatMessage(messages.role), value: role ?? "–" },
            {
              label: intl.formatMessage(messages.outlets),
              // All of them by name, where the table only counts.
              value:
                outlets?.join(", ") || describeOutlets(intl, profile, outlets),
            },
          ]}
        />
        {failedNames.length > 0 && (
          <PartlyFailed isRetrying={isRetrying} onRetry={onRetry} />
        )}
      </>
    );
  }
}

type StateBannerProps = { profile: Staff; name: string; isEditable: boolean };

/** Why the person cannot work now. Who left has no use for a PIN. */
function StateBanner({ profile, name, isEditable }: StateBannerProps) {
  const intl = useIntl();
  if (!profile.isActive) {
    return (
      <StatusBanner
        tone="neutral"
        title={intl.formatMessage(messages.inactiveTitle)}
        isStatic
      >
        <FormattedMessage {...messagesWithName.inactive} values={{ name }} />
      </StatusBanner>
    );
  }
  if (profile.lockState === "hard") {
    return (
      <StatusBanner
        tone="error"
        title={intl.formatMessage(messages.lockedTitle)}
        isStatic
      >
        {isEditable ? (
          <FormattedMessage {...messagesWithName.locked} values={{ name }} />
        ) : (
          <FormattedMessage {...messages.lockedForOthers} />
        )}
      </StatusBanner>
    );
  }
  return null;
}
