import { createFileRoute } from "@tanstack/react-router";
import * as v from "valibot";
import { AccountPage } from "../../features/account/account-page.tsx";
import { useSession } from "../../features/auth/session.ts";
import { opensRecord, useCloseRecord } from "../../lib/record-in-address.ts";
import { choiceParam } from "../../lib/search-params.ts";

export const Route = createFileRoute("/_signed-in/account")({
  validateSearch: v.object({ dialog: choiceParam("change-password") }),
  component: AccountRoute,
});

function AccountRoute() {
  const session = useSession();
  const { dialog } = Route.useSearch();
  const navigate = Route.useNavigate();
  const closeDialog = useCloseRecord(
    () =>
      void navigate({
        search: {},
        replace: true,
        resetScroll: false,
        ignoreBlocker: true,
      }),
  );
  return (
    session && (
      <AccountPage
        session={session}
        isChangingPassword={dialog === "change-password"}
        onChangePassword={() =>
          void navigate({
            search: { dialog: "change-password" },
            ...opensRecord,
          })
        }
        onDialogClose={closeDialog}
      />
    )
  );
}
