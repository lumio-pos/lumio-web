import { useGetStaff, useGetTenant } from "./api/generated/endpoints.ts";
import type { Session } from "./api/generated/model/index.valibot.ts";

const staleTime = 5 * 60_000;

/** Undefined while it loads, and when it cannot be loaded. */
export function useBusinessName(): string | undefined {
  const { data } = useGetTenant({ query: { staleTime } });
  return data?.result.name;
}

/** The name of the signed-in person. Undefined as long as there is none to show. */
export function useDisplayName(session: Session): string | undefined {
  const businessName = useBusinessName();
  const { data } = useGetStaff(session.staffId, {
    query: { staleTime, enabled: session.permissions.includes("staff.view") },
  });
  const name = data?.result.name;
  // Sign-up names the profile of the owner after the business. That is no name
  // of a person, and nobody can tell before the business has answered.
  if (!name || !businessName || name === businessName) return undefined;
  return name;
}
