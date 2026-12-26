import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { defineMessages, FormattedMessage, useIntl } from "react-intl";
import { ConfirmDialog } from "../../components/ui/dialog/confirm-dialog.tsx";
import type { LayerProps } from "../../components/ui/dialog/layer.tsx";
import { useToast } from "../../components/ui/toast/toast.tsx";
import {
  deactivateStaff,
  getGetStaffQueryKey,
  reactivateStaff,
} from "../../lib/api/generated/endpoints.ts";
import type {
  Outlet,
  Session,
  Staff,
} from "../../lib/api/generated/model/index.valibot.ts";
import { describeOutlets, outletNames, useShortName } from "./staff-names.ts";
import { readStaffAgain } from "./staff-queries.ts";
import { StaffSaveFailed } from "./staff-save-failed.tsx";

const messages = defineMessages({
  deactivate: { id: "staff.status.deactivate", defaultMessage: "Nonaktifkan" },
  reactivate: { id: "staff.status.reactivate", defaultMessage: "Aktifkan" },
  allOutlets: { id: "staff.status.allOutlets", defaultMessage: "semua outlet" },
  failed: {
    id: "staff.status.failed",
    defaultMessage: "Perubahan belum tersimpan",
  },
});
const messagesWithName = defineMessages<
  Record<
    | "deactivateTitle"
    | "deactivateText"
    | "deactivated"
    | "reactivateTitle"
    | "accountToo"
    | "reactivated",
    { name: string }
  >
>({
  deactivateTitle: {
    id: "staff.status.deactivateTitle",
    defaultMessage: "Nonaktifkan {name}?",
  },
  deactivateText: {
    id: "staff.status.deactivateText",
    defaultMessage:
      "{name} langsung keluar dari back office dan hilang dari kasir setelah sinkron berikutnya. Riwayat penjualannya tetap ada.",
  },
  deactivated: {
    id: "staff.status.deactivated",
    defaultMessage: "{name} dinonaktifkan",
  },
  reactivateTitle: {
    id: "staff.status.reactivateTitle",
    defaultMessage: "Aktifkan lagi {name}?",
  },
  accountToo: {
    id: "staff.status.accountToo",
    defaultMessage:
      "{name} juga bisa masuk lagi ke back office dengan akunnya.",
  },
  reactivated: {
    id: "staff.status.reactivated",
    defaultMessage: "{name} aktif lagi",
  },
});
const reactivateMessages = defineMessages<
  Record<"withPin" | "withoutPin" | "locked", { name: string; outlets: string }>
>({
  withPin: {
    id: "staff.status.reactivateWithPin",
    defaultMessage:
      "{name} muncul lagi di kasir {outlets} setelah sinkron berikutnya, dengan PIN lama.",
  },
  withoutPin: {
    id: "staff.status.reactivateWithoutPin",
    defaultMessage:
      "{name} muncul lagi di kasir {outlets} setelah sinkron berikutnya. Atur PIN supaya {name} bisa masuk.",
  },
  locked: {
    id: "staff.status.reactivateLocked",
    defaultMessage:
      "{name} muncul lagi di kasir {outlets} setelah sinkron berikutnya. PIN-nya masih terkunci, jadi atur PIN baru.",
  },
});

const questions = {
  deactivate: {
    run: deactivateStaff,
    tone: "danger",
    title: messagesWithName.deactivateTitle,
    confirm: messages.deactivate,
    done: messagesWithName.deactivated,
  },
  reactivate: {
    run: reactivateStaff,
    tone: "primary",
    title: messagesWithName.reactivateTitle,
    confirm: messages.reactivate,
    done: messagesWithName.reactivated,
  },
} as const;

type StatusQuestionProps = Pick<LayerProps, "onClose" | "returnFocusTo"> & {
  /** Given, because the profile can change while the question is open. */
  action: keyof typeof questions;
  profile: Staff;
  outlets: Outlet[] | undefined;
  session: Session;
  /** For somebody who chose something else, which cannot be done. */
  wording?: { title: string; text: ReactNode };
};

/** Takes a person out of work, or back in. */
export function StatusQuestion({
  action,
  profile,
  outlets,
  session,
  wording,
  onClose,
  returnFocusTo,
}: StatusQuestionProps) {
  const intl = useIntl();
  const showToast = useToast();
  const queryClient = useQueryClient();
  const name = useShortName()(profile.name);
  const { run, tone, title, confirm, done } = questions[action];
  const { mutate, isPending, error } = useMutation({
    mutationFn: () => run(profile.id),
    onSuccess: (answer) => {
      queryClient.setQueryData(getGetStaffQueryKey(profile.id), answer);
      onClose();
      showToast(intl.formatMessage(done, { name: profile.name }));
    },
    onSettled: (_, refusal) => void readStaffAgain(queryClient, refusal),
  });

  return (
    <ConfirmDialog
      title={
        wording?.title ?? intl.formatMessage(title, { name: profile.name })
      }
      confirmLabel={intl.formatMessage(confirm)}
      tone={tone}
      isPending={isPending}
      failure={
        error && (
          <StaffSaveFailed
            error={error}
            session={session}
            title={intl.formatMessage(messages.failed)}
          />
        )
      }
      onConfirm={mutate}
      onClose={onClose}
      returnFocusTo={returnFocusTo}
    >
      {wording?.text ?? renderText()}
    </ConfirmDialog>
  );

  function renderText() {
    if (action === "deactivate") {
      return (
        <FormattedMessage
          {...messagesWithName.deactivateText}
          values={{ name }}
        />
      );
    }
    return (
      <>
        <FormattedMessage
          {...reactivateMessage(profile)}
          values={{ name, outlets: describePlace() }}
        />
        {profile.hasBackOfficeAccess && (
          <>
            {" "}
            <FormattedMessage
              {...messagesWithName.accountToo}
              values={{ name }}
            />
          </>
        )}
      </>
    );
  }

  function describePlace() {
    // In the middle of a sentence it starts with a small letter.
    if (profile.hasAllOutlets) return intl.formatMessage(messages.allOutlets);
    return describeOutlets(intl, profile, outletNames(intl, profile, outlets));
  }
}

function reactivateMessage({ lockState, isPinSet }: Staff) {
  if (lockState === "hard") return reactivateMessages.locked;
  return isPinSet ? reactivateMessages.withPin : reactivateMessages.withoutPin;
}
