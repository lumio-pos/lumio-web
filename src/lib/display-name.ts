import { useGetTenant } from "./api/generated/endpoints.ts";
import type { Session } from "./api/generated/model/index.valibot.ts";

const staleTime = 5 * 60_000;

/** Undefined while it loads, and when it cannot be loaded. */
export function useBusinessName(): string | undefined {
  const { data } = useGetTenant({ query: { staleTime } });
  return data?.result.name;
}

/** The name of the signed-in person. Undefined as long as there is none to show. */
export function useDisplayName(session: Session) {
  const tenant = useGetTenant({ query: { staleTime } });
  const businessName = tenant.data?.result.name;
  const name = session.staffName;
  // Sign-up names the profile of the owner after the business. That is no name
  // of a person, and nobody can tell before the business has answered.
  const isPerson = businessName !== undefined && name !== businessName;
  return {
    displayName: isPerson ? name : undefined,
    isLoading: tenant.isLoading,
  };
}

/** The first word, unless it is only a part of a name, like "M." or "Al". */
export function shortName(name: string): string {
  const [first] = name.split(" ");
  const letters = first.match(/\p{L}/gu) ?? [];
  return letters.length >= 3 ? first : name;
}
