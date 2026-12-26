import { useQuery } from "@tanstack/react-query";
import {
  getListAuditEventsQueryKey,
  getStaff,
  listAuditEvents,
} from "../../lib/api/generated/endpoints.ts";
import type {
  Device,
  Session,
} from "../../lib/api/generated/model/index.valibot.ts";

/**
 * Who cut off a device. Undefined when the role may not look it up, or when
 * the API does not show that profile to the person.
 */
export function useRevokerName(
  device: Device | undefined,
  { permissions }: Session,
): string | undefined {
  const params = {
    entityType: "device",
    entityId: device?.id,
    action: "device.revoke",
    limit: 1,
  };
  const { data } = useQuery({
    queryKey: [...getListAuditEventsQueryKey(params), "staff"],
    queryFn: async ({ signal }) => {
      const { result } = await listAuditEvents(params, { signal });
      const staffId = result.at(0)?.actorStaffId;
      return staffId ? getStaff(staffId, { signal }) : null;
    },
    enabled:
      device?.state === "revoked" &&
      permissions.includes("audit.view") &&
      permissions.includes("staff.view"),
    staleTime: 5 * 60_000,
  });
  return data?.result.name;
}
