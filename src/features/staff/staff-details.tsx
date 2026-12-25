import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { defineMessages, FormattedMessage, useIntl } from "react-intl";
import { LoadFailed } from "../../components/layout/load-failed.tsx";
import { PartlyFailed } from "../../components/layout/partly-failed.tsx";
import { PendingStatus } from "../../components/pending-status.tsx";
import { Avatar } from "../../components/ui/avatar/avatar.tsx";
import { DetailList } from "../../components/ui/detail-list/detail-list.tsx";
import {
  DetailsSection,
  DetailsText,
} from "../../components/ui/details-section/details-section.tsx";
import type { LayerProps } from "../../components/ui/dialog/layer.tsx";
import { Drawer } from "../../components/ui/drawer/drawer.tsx";
import { SkeletonBar } from "../../components/ui/skeleton-bar/skeleton-bar.tsx";
import { StatusBanner } from "../../components/ui/status-banner/status-banner.tsx";
import { readOnlyReason } from "../../lib/access.ts";
import { getListStaffQueryKey } from "../../lib/api/generated/endpoints.ts";
import type {
  Session,
  Staff,
} from "../../lib/api/generated/model/index.valibot.ts";
import { hasFailed, useRetry } from "../../lib/query-state.ts";
import { AccessSection } from "./access-section.tsx";
import { ActionLayer } from "./action-layer.tsx";
import { DeleteQuestion } from "./delete-question.tsx";
import { DetailsButton } from "./details-button.tsx";
import { InviteDialog } from "./invite-dialog.tsx";
import { PinSection } from "./pin-section.tsx";
import { profileActions, type StartedAction } from "./profile-actions.ts";
import styles from "./staff-details.module.css";
import {
  describeOutlets,
  outletNames,
  roleName,
  useShortName,
} from "./staff-names.ts";
import { profileQuery, useStaffLookups } from "./staff-queries.ts";
import { StaffSaveFailed } from "./staff-save-failed.tsx";
import { StatusSection } from "./status-section.tsx";
import {
  type FailedInvitation,
  useInvitationActions,
} from "./use-invitation-actions.ts";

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
  Record<
    "inactive" | "locked" | "notAllOutlets" | "notInvitable",
    { name: string }
  >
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
  notAllOutlets: {
    id: "staff.details.notAllOutlets",
    defaultMessage:
      "{name} juga bekerja di outlet yang tidak kamu kelola. Minta orang yang mengelola semua outlet {name} untuk mengirim ulang. Undangan lama tidak dibatalkan.",
  },
  notInvitable: {
    id: "staff.details.notInvitable",
    defaultMessage: "{name} sudah diundang, sudah punya akses, atau nonaktif.",
  },
});

type StaffDetailsProps = Pick<LayerProps, "onClose" | "returnFocusTo"> & {
  staffId: string;
  /** What the list knows, until the profile itself is there. */
  row: Staff | undefined;
  session: Session;
};

/** What stands above the details. The row offers less. */
type Started =
  | StartedAction
  | { id: "invite"; profile: Staff; failed?: FailedInvitation }
  | { id: "delete"; profile: Staff };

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
  const accessTitleRef = useRef<HTMLHeadingElement>(null);
  const statusTitleRef = useRef<HTMLHeadingElement>(null);
  // Here and not in its section, which can go back to loading below it.
  const [started, setStarted] = useState<Started>();
  // What opened the details. After the form they come back as a new drawer, which
  // takes the form for its opener.
  const [opener] = useState(() => document.activeElement as HTMLElement | null);
  const [wasInForm, setWasInForm] = useState(false);
  const openerOrTitle = {
    get current() {
      // Opened by their address they have none, and a row can be gone by now.
      const isThere = opener?.isConnected && opener !== document.body;
      return isThere ? opener : (layerProps.returnFocusTo?.current ?? null);
    },
  };
  const { running, failure, forgetFailure, sendAgain, cancel } =
    useInvitationActions({
      session,
      onNotReplaced: (person, failed) =>
        setStarted({ id: "invite", profile: person, failed }),
    });
  const details = useQuery(profileQuery(staffId));
  const {
    names,
    invitations,
    areLoading,
    failed: failedLookups,
  } = useStaffLookups(session);

  const isGone = details.data === null;
  useEffect(() => {
    if (!isGone) return;
    // The list still shows whom the API no longer finds.
    void queryClient.invalidateQueries({ queryKey: getListStaffQueryKey() });
  }, [isGone, queryClient]);

  const known = details.data?.result ?? row;
  const isUnknown = known === undefined && hasFailed(details);
  const profile = areLoading ? undefined : known;
  const failed = [...(isUnknown ? [details] : []), ...failedLookups];
  const isRetrying = failed.some(({ isFetching }) => isFetching);
  const { titleRef, retry } = useRetry(failed);
  const onRetry = () => void retry();

  // A drawer never stands over a drawer. It comes back after the form.
  if (started?.id === "edit") return renderLayer();
  if (isGone) {
    return (
      <Drawer
        // Another one than that of the person. It takes the focus, which may
        // have been on something that is gone, and is read out.
        key="gone"
        {...layerProps}
        title={intl.formatMessage(messages.goneTitle)}
      >
        <DetailsText>
          <FormattedMessage {...messages.gone} />
        </DetailsText>
      </Drawer>
    );
  }

  const name = profile ? toShortName(profile.name) : "";
  const actions = profile
    ? profileActions(intl, profile, names, session, start)
    : [];
  const edit = actions.find(({ id }) => id === "edit");
  const role = profile && roleName(profile, names.roles, session);
  const outlets = profile && outletNames(intl, profile, names.outlets);
  return (
    <Drawer
      {...layerProps}
      returnFocusTo={wasInForm ? openerOrTitle : layerProps.returnFocusTo}
      title={profile?.name ?? intl.formatMessage(messages.title)}
      subtitle={
        profile &&
        [role, describeOutlets(intl, profile, outlets)]
          .filter(Boolean)
          .join(" · ")
      }
      icon={profile && <Avatar name={profile.name} size={40} />}
      isBusy={running !== undefined}
      // Back would hide that an invitation has ended and the new one failed.
      isDirty={running !== undefined}
      banner={
        failure && (
          <StaffSaveFailed
            {...failure}
            session={session}
            messages={{
              "E-110016": intl.formatMessage(messagesWithName.notInvitable, {
                name,
              }),
              "E-180002": intl.formatMessage(messagesWithName.notAllOutlets, {
                name,
              }),
            }}
          />
        )
      }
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
              <DetailsButton
                variant="secondary"
                unavailableReason={edit.unavailableReason}
                onPress={edit.onAction}
              >
                {edit.label}
              </DetailsButton>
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
            <AccessSection
              profile={profile}
              name={name}
              invitations={invitations}
              isEditable={actions.length > 0}
              unavailableReason={readOnlyReason(intl, session)}
              running={running}
              onInvite={() => start({ id: "invite", profile })}
              onSendAgain={(invitation) => void sendAgain(profile, invitation)}
              onCancel={(invitation) => void cancel(profile, invitation)}
              titleRef={accessTitleRef}
            />
            {actions.length > 0 && (
              <StatusSection
                profile={profile}
                name={name}
                action={actions.find(({ id }) =>
                  ["deactivate", "reactivate"].includes(id),
                )}
                unavailableReason={readOnlyReason(intl, session)}
                onDelete={() => start({ id: "delete", profile })}
                titleRef={statusTitleRef}
              />
            )}
          </>
        )}
      </div>
      {renderLayer()}
    </Drawer>
  );

  function start(action: Started) {
    forgetFailure();
    setStarted(action);
  }

  function renderLayer() {
    if (!started) return null;
    const onClose = () => {
      setStarted(undefined);
      if (started.id === "edit") setWasInForm(true);
    };
    if (started.id === "invite") {
      return (
        <InviteDialog
          profile={started.profile}
          role={roleName(started.profile, names.roles, session)}
          failed={started.failed}
          session={session}
          onClose={onClose}
          returnFocusTo={accessTitleRef}
        />
      );
    }
    if (started.id === "delete") {
      return (
        <DeleteQuestion
          profile={started.profile}
          session={session}
          onDeleted={() => {
            // The row is still there now, and goes a moment later.
            setWasInForm(false);
            layerProps.onClose();
          }}
          onClose={onClose}
          returnFocusTo={statusTitleRef}
        />
      );
    }
    return (
      <ActionLayer
        started={started}
        outlets={names.outlets}
        session={session}
        onClose={onClose}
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
  }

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
        {failedLookups.length > 0 && (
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
