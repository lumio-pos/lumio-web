import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useId } from "react";
import { defineMessages, FormattedMessage, useIntl } from "react-intl";
import { SaveFailed } from "../../components/save-failed.tsx";
import { Avatar } from "../../components/ui/avatar/avatar.tsx";
import { ButtonLink } from "../../components/ui/button/button-link.tsx";
import { CloseButton } from "../../components/ui/dialog/close-button.tsx";
import { ConfirmDialog } from "../../components/ui/dialog/confirm-dialog.tsx";
import type { LayerProps } from "../../components/ui/dialog/layer.tsx";
import { useToast } from "../../components/ui/toast/toast.tsx";
import { deleteRole } from "../../lib/api/generated/endpoints.ts";
import type {
  Role,
  Session,
  Staff,
} from "../../lib/api/generated/model/index.valibot.ts";
import { invalidateReads } from "../../lib/api/invalidate.ts";
import { ApiError, type ErrorCode } from "../../lib/api/request.ts";
import { outletsQuery } from "../../lib/outlets.ts";
import styles from "./delete-role.module.css";
import { useHolders } from "./holders.ts";

const messages = defineMessages({
  nobody: {
    id: "roles.delete.nobody",
    defaultMessage: "Belum ada staf dengan peran ini.",
  },
  forGood: {
    id: "roles.delete.forGood",
    defaultMessage: "Peran yang dihapus tidak bisa dikembalikan.",
  },
  confirm: { id: "roles.delete.confirm", defaultMessage: "Hapus peran" },
  notDeleted: {
    id: "roles.delete.notDeleted",
    defaultMessage: "Peran belum dihapus",
  },
  done: { id: "roles.delete.done", defaultMessage: "Peran dihapus" },
  inUse: {
    id: "roles.delete.inUse",
    defaultMessage: "Peran ini masih dipakai",
  },
  inUseUnseen: {
    id: "roles.delete.inUseUnseen",
    defaultMessage:
      "Ada staf dengan peran ini yang tidak bisa kamu lihat. Ganti dulu peran mereka.",
  },
  changeFirst: {
    id: "roles.delete.changeFirst",
    defaultMessage:
      "Ganti dulu peran staf di bawah ini lewat profilnya. Setelah itu peran ini bisa dihapus.",
  },
  allOutlets: {
    id: "roles.delete.allOutlets",
    defaultMessage: "Semua outlet",
  },
  deactivated: { id: "roles.delete.deactivated", defaultMessage: "Nonaktif" },
  profile: { id: "roles.delete.profile", defaultMessage: "Buka profil" },
  close: { id: "roles.delete.close", defaultMessage: "Tutup" },
});
const roleMessages = defineMessages<{
  title: { name: string };
  inUseBy: { name: string; count: number };
  inUseInScope: { name: string; count: number };
}>({
  title: { id: "roles.delete.title", defaultMessage: "Hapus {name}?" },
  inUseBy: {
    id: "roles.delete.inUseBy",
    defaultMessage: "{name} masih dipakai {count, number} staf",
  },
  inUseInScope: {
    id: "roles.delete.inUseInScope",
    defaultMessage: "{name} masih dipakai {count, number} staf di outletmu",
  },
});

type DeleteRoleProps = Pick<LayerProps, "onClose" | "returnFocusTo"> & {
  session: Session;
  role: Role;
  /** Leaves the page of the role, or only closes the question. */
  onDeleted: () => Promise<void> | void;
};

/** Asks first. A role that somebody holds stays, and it says who that is. */
export function DeleteRole({
  session,
  role,
  onDeleted,
  ...layerProps
}: DeleteRoleProps) {
  const intl = useIntl();
  const queryClient = useQueryClient();
  const showToast = useToast();
  // Somebody can have got or lost the role since the page was opened.
  const holders = useHolders(session, { staleTime: 0 });
  const remove = useMutation({
    mutationFn: async () => {
      try {
        await deleteRole(role.id);
      } catch (error) {
        // Somebody else was faster.
        if (!hasCode(error, "E-130003")) throw error;
      }
    },
    onSuccess: async () => {
      showToast(intl.formatMessage(messages.done));
      // Before the reads: the page of the role would say that there is none.
      await onDeleted();
      void invalidateReads(queryClient, "/api/roles");
    },
    // Waited for, so that the names are there when the question goes.
    onError: (error) =>
      hasCode(error, "E-130004")
        ? invalidateReads(queryClient, "/api/staff")
        : undefined,
  });
  const people = holders.of(role);
  const isInUse = hasCode(remove.error, "E-130004");

  function describeRefusal() {
    const footer = (
      <CloseButton>
        <FormattedMessage {...messages.close} />
      </CloseButton>
    );
    if (people && people.length > 0) {
      return {
        title: intl.formatMessage(
          holders.isScoped ? roleMessages.inUseInScope : roleMessages.inUseBy,
          { name: role.name, count: people.length },
        ),
        subtitle: <FormattedMessage {...messages.changeFirst} />,
        children: <People people={people} session={session} />,
        footer,
      };
    }
    if (!isInUse) return undefined;
    return {
      title: intl.formatMessage(messages.inUse),
      subtitle: <FormattedMessage {...messages.inUseUnseen} />,
      footer,
    };
  }

  return (
    <ConfirmDialog
      {...layerProps}
      title={intl.formatMessage(roleMessages.title, { name: role.name })}
      confirmLabel={intl.formatMessage(messages.confirm)}
      tone="danger"
      isPending={remove.isPending}
      failure={
        <SaveFailed
          error={remove.error}
          session={session}
          title={intl.formatMessage(messages.notDeleted)}
        />
      }
      refusal={describeRefusal()}
      onConfirm={() => remove.mutate()}
    >
      {people && !holders.isScoped && (
        <>
          <FormattedMessage {...messages.nobody} />{" "}
        </>
      )}
      <FormattedMessage {...messages.forGood} />
    </ConfirmDialog>
  );
}

function People({ people, session }: { people: Staff[]; session: Session }) {
  const intl = useIntl();
  const idPrefix = useId();
  const canViewOutlets = session.permissions.includes("outlets.view");
  const outlets = useQuery({
    ...outletsQuery(session),
    enabled: canViewOutlets,
  });

  function describePlace({ hasAllOutlets, outletIds, isActive }: Staff) {
    const names = hasAllOutlets
      ? [intl.formatMessage(messages.allOutlets)]
      : outlets.data
          ?.filter(({ id }) => outletIds.includes(id))
          .map(({ name }) => name);
    return [
      canViewOutlets && names?.join(", "),
      !isActive && intl.formatMessage(messages.deactivated),
    ]
      .filter(Boolean)
      .join(" · ");
  }

  return (
    <ul className={styles.people}>
      {people.map((person) => (
        <li key={person.id} className={styles.person}>
          <Avatar name={person.name} size={40} />
          <div className={styles.who}>
            <p id={`${idPrefix}-${person.id}`} className="lumio-text-label">
              {person.name}
            </p>
            <p className={`lumio-text-caption ${styles.place}`}>
              {describePlace(person)}
            </p>
          </div>
          <ButtonLink
            variant="secondary"
            size="small"
            aria-describedby={`${idPrefix}-${person.id}`}
            to="/staff"
            search={{ staffId: person.id }}
          >
            <FormattedMessage {...messages.profile} />
          </ButtonLink>
        </li>
      ))}
    </ul>
  );
}

const hasCode = (error: unknown, code: ErrorCode) =>
  error instanceof ApiError && error.hasCode(code);
