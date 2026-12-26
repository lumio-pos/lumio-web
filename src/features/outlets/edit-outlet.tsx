import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { defineMessages, FormattedMessage, useIntl } from "react-intl";
import { Button } from "../../components/ui/button/button.tsx";
import type { LayerProps } from "../../components/ui/dialog/layer.tsx";
import { useToast } from "../../components/ui/toast/toast.tsx";
import { useUpdateOutlet } from "../../lib/api/generated/endpoints.ts";
import type {
  Outlet,
  Session,
} from "../../lib/api/generated/model/index.valibot.ts";
import { invalidateReads } from "../../lib/api/invalidate.ts";
import { ArchiveOutlet } from "./archive-outlet.tsx";
import { OutletDrawer } from "./outlet-drawer.tsx";
import { changesTo } from "./outlet-input.ts";

const messages = defineMessages({
  save: { id: "outlets.edit.save", defaultMessage: "Simpan" },
  archive: { id: "outlets.edit.archive", defaultMessage: "Arsipkan outlet" },
  missingRight: {
    id: "outlets.edit.missingRight",
    defaultMessage:
      "Peranmu tidak lagi bisa mengubah outlet. Isianmu tetap ada di sini. Minta pemilik usaha mengubah peranmu, lalu tekan Simpan lagi.",
  },
  isArchived: {
    id: "outlets.edit.isArchived",
    defaultMessage: "Outlet ini sudah diarsipkan, jadi tidak bisa diubah lagi.",
  },
  done: { id: "outlets.edit.done", defaultMessage: "Perubahan disimpan" },
});

type EditOutletProps = Pick<LayerProps, "onClose" | "returnFocusTo"> & {
  session: Session;
  /** As the list had it when the drawer opened. */
  outlet: Outlet;
};

export function EditOutlet({
  session,
  outlet,
  onClose,
  returnFocusTo,
}: EditOutletProps) {
  const intl = useIntl();
  const queryClient = useQueryClient();
  const showToast = useToast();
  const [isArchiving, setIsArchiving] = useState(false);
  const update = useUpdateOutlet({
    mutation: {
      // After a failure too: somebody else can have archived it.
      onSettled: () => void invalidateReads(queryClient, "/api/outlets"),
    },
  });

  return (
    <OutletDrawer
      session={session}
      title={outlet.name}
      outlet={outlet}
      submitLabel={intl.formatMessage(messages.save)}
      isSaving={update.isPending}
      onSave={async (values) => {
        const changes = changesTo(outlet, values, update.variables?.data);
        if (Object.keys(changes).length > 0) {
          await update.mutateAsync({ outletId: outlet.id, data: changes });
          showToast(intl.formatMessage(messages.done));
        }
        onClose();
      }}
      failureMessages={{
        "E-110011": intl.formatMessage(messages.missingRight),
        "E-180004": intl.formatMessage(messages.isArchived),
      }}
      footerStart={
        <Button
          variant="ghost"
          isDisabled={update.isPending}
          onPress={() => setIsArchiving(true)}
        >
          <FormattedMessage {...messages.archive} />
        </Button>
      }
      onClose={onClose}
      returnFocusTo={returnFocusTo}
    >
      {isArchiving && (
        <ArchiveOutlet
          session={session}
          outlet={outlet}
          onClose={() => setIsArchiving(false)}
          onArchived={onClose}
          returnFocusTo={returnFocusTo}
        />
      )}
    </OutletDrawer>
  );
}
