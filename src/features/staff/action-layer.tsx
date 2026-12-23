import type { LayerProps } from "../../components/ui/dialog/layer.tsx";
import type {
  Outlet,
  Session,
} from "../../lib/api/generated/model/index.valibot.ts";
import { EditStaff } from "./edit-staff.tsx";
import { PinDialog } from "./pin-dialog.tsx";
import type { StartedAction } from "./profile-actions.ts";
import { StatusQuestion } from "./status-question.tsx";

type ActionLayerProps = Pick<LayerProps, "onClose" | "returnFocusTo"> & {
  started: StartedAction;
  outlets: Outlet[] | undefined;
  session: Session;
};

/** Where an action goes on that somebody chose for a profile. */
export function ActionLayer({
  started: { id, profile },
  outlets,
  session,
  ...layerProps
}: ActionLayerProps) {
  if (id === "edit") {
    return (
      <EditStaff
        {...layerProps}
        profile={profile}
        session={session}
        onSaved={layerProps.onClose}
      />
    );
  }
  if (id === "pin") {
    return <PinDialog {...layerProps} profile={profile} session={session} />;
  }
  return (
    <StatusQuestion
      {...layerProps}
      action={id}
      profile={profile}
      outlets={outlets}
      session={session}
    />
  );
}
