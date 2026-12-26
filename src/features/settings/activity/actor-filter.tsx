import { useQuery } from "@tanstack/react-query";
import { defineMessage, defineMessages, useIntl } from "react-intl";
import { ComboBox } from "../../../components/ui/combo-box/combo-box.tsx";
import type {
  Permission,
  Session,
} from "../../../lib/api/generated/model/index.valibot.ts";
import { devicesQuery } from "../../../lib/devices.ts";
import { outletsQuery } from "../../../lib/outlets.ts";
import { hasFailed, isLoading } from "../../../lib/query-state.ts";
import { allStaffQuery } from "../../../lib/staff.ts";
import styles from "./activity.module.css";
import { recordTitle, watched } from "./entry-records.ts";
import type { LogFilters } from "./log-query.ts";
import { useNames } from "./use-names.ts";

const messages = defineMessages({
  label: {
    id: "settings.activity.actorFilter.label",
    defaultMessage: "Staf dan tablet",
  },
  staff: { id: "settings.activity.actorFilter.staff", defaultMessage: "Staf" },
  tablet: {
    id: "settings.activity.actorFilter.tablet",
    defaultMessage: "Tablet",
  },
  none: {
    id: "settings.activity.actorFilter.none",
    defaultMessage: "Staf atau tablet tidak ditemukan",
  },
  failed: {
    id: "settings.activity.actorFilter.failed",
    defaultMessage: "Belum bisa dimuat.",
  },
});
const tabletAtMessage = defineMessage<{ outlet: string }>({
  id: "settings.activity.actorFilter.tabletAt",
  defaultMessage: "Tablet di {outlet}",
});

type ActorFilterProps = {
  session: Session;
  filters: LogFilters;
  /** Takes only what changes. */
  onFilterChange: (changes: LogFilters) => void;
};

/** Who acted: one of the staff or one of the tablets that the role may see. */
export function ActorFilter({
  session,
  filters: { staffId, deviceId },
  onFilterChange,
}: ActorFilterProps) {
  const intl = useIntl();
  const can = (permission: Permission) =>
    session.permissions.includes(permission);
  const staff = useQuery({
    ...allStaffQuery(session),
    enabled: can("staff.view"),
  });
  const devices = useQuery({
    ...devicesQuery(session),
    enabled: can("devices.view"),
  });
  const outlets = useQuery({
    ...outletsQuery(session),
    enabled: can("outlets.view"),
  });
  const kind = staffId === undefined ? "device" : "staff";
  const chosenId = staffId ?? deviceId;
  const chosenName = useNames(session, (lookUp) => {
    if (chosenId === undefined) return "";
    const { value, isLoading: isComing } = watched({ lookUp }, (watching) =>
      watching.lookUp(kind, chosenId),
    );
    return isComing ? "" : recordTitle(intl, kind, value);
  });

  // The cache can still hold a list that the role may no longer see.
  const people = (can("staff.view") && staff.data?.rows) || [];
  const tablets = (can("devices.view") && devices.data?.rows) || [];
  const lists = [
    ...(can("staff.view") ? [staff] : []),
    ...(can("devices.view") ? [devices] : []),
  ];
  if (lists.length === 0) return null;
  return (
    <div className={styles.actor}>
      <ComboBox
        label={intl.formatMessage(messages.label)}
        isLabelHidden
        size="small"
        allLabel={intl.formatMessage(messages.label)}
        value={
          chosenId === undefined ? null : { id: chosenId, name: chosenName }
        }
        onChange={(option) => {
          const isTablet = tablets.some(({ id }) => id === option?.id);
          onFilterChange({
            staffId: isTablet ? undefined : option?.id,
            deviceId: isTablet ? option?.id : undefined,
          });
        }}
        options={[
          ...people.map(({ id, name }) => ({
            id,
            name,
            secondary: intl.formatMessage(messages.staff),
          })),
          ...tablets.map(({ id, name, outletId }) => ({
            id,
            name,
            secondary: describePlace(outletId),
          })),
        ]}
        isLoading={lists.some(isLoading)}
        emptyText={intl.formatMessage(messages.none)}
        failure={
          lists.some(hasFailed)
            ? intl.formatMessage(messages.failed)
            : undefined
        }
      />
    </div>
  );

  /** Two outlets can have a tablet of the same name. */
  function describePlace(outletId: string): string {
    const outlet = outlets.data?.find(({ id }) => id === outletId);
    return outlet
      ? intl.formatMessage(tabletAtMessage, { outlet: outlet.name })
      : intl.formatMessage(messages.tablet);
  }
}
