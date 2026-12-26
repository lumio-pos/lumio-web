import { Permission } from "../lib/api/generated/model/index.valibot.ts";

/** As the contract lists them, so a new one needs no edit here. */
export const allPermissions: Permission[] = [...Permission.options];

/** What a role holds that lacks only these. */
export function without(...missing: Permission[]): Permission[] {
  return allPermissions.filter((permission) => !missing.includes(permission));
}
