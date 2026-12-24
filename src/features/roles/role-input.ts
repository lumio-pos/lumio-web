import type { QueryClient } from "@tanstack/react-query";
import { defineMessage, defineMessages, type IntlShape } from "react-intl";
import * as v from "valibot";
import { refusedTextMessage } from "../../components/form/show-refusal.ts";
import type {
  ErrorDetail,
  Permission,
  Role,
  RoleUpdate,
} from "../../lib/api/generated/model/index.valibot.ts";
import { allRolesQuery } from "../../lib/roles.ts";

const messages = defineMessages({
  nameEmpty: {
    id: "roles.input.nameEmpty",
    defaultMessage: "Tulis nama peran.",
  },
  nameTooLong: {
    id: "roles.input.nameTooLong",
    defaultMessage: "Nama peran terlalu panjang. Pakai maksimal 60 karakter.",
  },
  nameTaken: {
    id: "roles.input.nameTaken",
    defaultMessage: "Nama ini sudah dipakai peran lain. Coba nama lain.",
  },
});
const nameTakenByMessage = defineMessage<{ name: string }>({
  id: "roles.input.nameTakenBy",
  defaultMessage: "Nama ini sudah dipakai peran {name}. Coba nama lain.",
});

export function roleNameField(intl: IntlShape) {
  return v.pipe(
    v.string(),
    v.trim(),
    v.nonEmpty(intl.formatMessage(messages.nameEmpty)),
    v.maxCodePoints(60, intl.formatMessage(messages.nameTooLong)),
  );
}

/** What the API has against the name, if it is about the name. */
export function describeRefusedName(
  intl: IntlShape,
  queryClient: QueryClient,
  name: string,
  { code, field }: ErrorDetail,
): string | undefined {
  if (code === "E-130002") {
    const wanted = name.trim().toLowerCase();
    const taken = queryClient
      .getQueryData(allRolesQuery.queryKey)
      ?.rows.find((role) => role.name.toLowerCase() === wanted);
    return taken
      ? intl.formatMessage(nameTakenByMessage, { name: taken.name })
      : intl.formatMessage(messages.nameTaken);
  }
  return code === "E-100005" && field === "name"
    ? intl.formatMessage(refusedTextMessage)
    : undefined;
}

export type RoleInput = { name: string; permissions: Permission[] };

/**
 * What differs from the role that the form started from. The rest stays out of
 * the request, or it would undo what somebody else has saved since. What an
 * earlier try has sent goes out again, because it can be stored although no
 * answer came. The API takes the permissions only as a whole list, so it also
 * has those that the web app does not know.
 */
export function changesTo(
  base: Role,
  { name, permissions }: RoleInput,
  sentBefore: RoleUpdate = {},
): RoleUpdate {
  const changes: RoleUpdate = {};
  if (name.trim() !== base.name || "name" in sentBefore) {
    changes.name = name.trim();
  }
  // In another order they are the same.
  const isSame =
    permissions.length === base.permissions.length &&
    permissions.every((permission) => base.permissions.includes(permission));
  if (!isSame || "permissions" in sentBefore) changes.permissions = permissions;
  return changes;
}
