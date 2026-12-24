import { defineMessages, type IntlShape } from "react-intl";
import * as v from "valibot";
import type {
  Outlet,
  Role,
  Staff,
  StaffUpdate,
} from "../../lib/api/generated/model/index.valibot.ts";

const messages = defineMessages({
  nameEmpty: {
    id: "staff.input.nameEmpty",
    defaultMessage: "Tulis nama staf.",
  },
  nameTooLong: {
    id: "staff.input.nameTooLong",
    defaultMessage: "Nama terlalu panjang. Pakai maksimal 100 karakter.",
  },
  noRole: { id: "staff.input.noRole", defaultMessage: "Pilih peran." },
  noOutlet: {
    id: "staff.input.noOutlet",
    defaultMessage: "Pilih minimal satu outlet.",
  },
  tooManyOutlets: {
    id: "staff.input.tooManyOutlets",
    defaultMessage: "Pilih maksimal 50 outlet, atau semua outlet.",
  },
});

/** Which outlets somebody works in. */
export type OutletsInput = {
  /** Those of later too. */
  hasAll: boolean;
  /** Sorted, so that a box taken off and put back is no change. */
  ids: string[];
};

/** What the fields of a profile hold. */
export type StaffInput = {
  name: string;
  roleId: string | null;
  outlets: OutletsInput;
};

/** What the person may choose from. It can change while the form is open. */
export type StaffChoices = {
  roles: Role[];
  /** The active ones. */
  outlets: Outlet[];
  /** Nobody gives all outlets who does not have them. */
  canGiveAll: boolean;
  /** The outlets of the profile as it is saved. */
  heldOutletIds: string[];
};

/**
 * The choice without what nobody can take back, because its box is gone. An
 * outlet that the profile holds stays without a box: it is archived, or newer
 * than the list.
 */
export function offeredOutlets(
  { hasAll, ids }: OutletsInput,
  { outlets, canGiveAll, heldOutletIds }: StaffChoices,
): OutletsInput {
  const offered = [...heldOutletIds, ...outlets.map(({ id }) => id)];
  return {
    hasAll: hasAll && canGiveAll,
    ids: ids.filter((id) => offered.includes(id)),
  };
}

/** Turns the input into what the API takes. */
export function staffSchema(intl: IntlShape, choices: StaffChoices) {
  const noRole = intl.formatMessage(messages.noRole);
  return v.pipe(
    v.object({
      name: v.pipe(
        v.string(),
        v.trim(),
        v.nonEmpty(intl.formatMessage(messages.nameEmpty)),
        v.maxCodePoints(100, intl.formatMessage(messages.nameTooLong)),
      ),
      roleId: v.pipe(
        v.string(noRole),
        v.check((id) => choices.roles.some((role) => role.id === id), noRole),
      ),
      outlets: v.pipe(
        v.object({ hasAll: v.boolean(), ids: v.array(v.string()) }),
        v.transform((outlets) => offeredOutlets(outlets, choices)),
        v.check(
          ({ hasAll, ids }) => hasAll || ids.length > 0,
          intl.formatMessage(messages.noOutlet),
        ),
        v.check(
          ({ hasAll, ids }) => hasAll || ids.length <= 50,
          intl.formatMessage(messages.tooManyOutlets),
        ),
      ),
    }),
    v.transform(({ name, roleId, outlets: { hasAll, ids } }) => ({
      name,
      roleId,
      hasAllOutlets: hasAll,
      outletIds: hasAll ? [] : ids,
    })),
  );
}

export type StaffValues = v.InferOutput<ReturnType<typeof staffSchema>>;

export function toStaffInput(profile: Staff): StaffInput {
  const { name, roleId, hasAllOutlets, outletIds } = profile;
  return {
    name,
    roleId,
    outlets: { hasAll: hasAllOutlets, ids: [...outletIds].sort() },
  };
}

/**
 * What differs from the profile as it was. The rest stays out of the request,
 * or it would undo what somebody else has saved since. What an earlier try has
 * sent goes out again, because it can be stored although no answer came.
 */
export function changesTo(
  profile: Staff,
  values: StaffValues,
  sentBefore: StaffUpdate = {},
): StaffUpdate {
  const { name, roleId, hasAllOutlets, outletIds } = values;
  const hasSameOutlets =
    hasAllOutlets === profile.hasAllOutlets &&
    outletIds.join() === [...profile.outletIds].sort().join();
  return {
    ...((name !== profile.name || "name" in sentBefore) && { name }),
    ...((roleId !== profile.roleId || "roleId" in sentBefore) && { roleId }),
    // Both, because the API checks the one against the other.
    ...((!hasSameOutlets || "outletIds" in sentBefore) && {
      hasAllOutlets,
      outletIds,
    }),
  };
}
