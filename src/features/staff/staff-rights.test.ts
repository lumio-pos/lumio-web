import { expect, test } from "vitest";
import type { Session } from "../../lib/api/generated/model/index.valibot.ts";
import {
  andi,
  budi,
  everybody,
  maya,
  rina,
  sari,
  yoga,
} from "../../testing/people.ts";
import { kemang } from "../../testing/outlets.ts";
import { without } from "../../testing/permissions.ts";
import {
  cashierRole,
  managerRole,
  ownerRole,
  roles,
  seniorCashierRole,
} from "../../testing/roles.ts";
import { session } from "../../testing/session.ts";
import {
  isLastOwner,
  mayChange,
  rolesToGive,
  usualRole,
} from "./staff-rights.ts";

const as = ({ id, name, permissions }: typeof ownerRole): Session =>
  session({ role: { id, name }, permissions });

test("nobody gives a role that holds more than their own", () => {
  expect(rolesToGive(roles, as(ownerRole))).toEqual(roles);
  expect(rolesToGive(roles, as(managerRole))).toEqual([
    managerRole,
    cashierRole,
    seniorCashierRole,
  ]);
  // A permission of the role that nobody told this app about.
  expect(
    rolesToGive(
      [cashierRole],
      as({ ...ownerRole, permissions: without("sales.sell") }),
    ),
  ).toEqual([]);
});

test("a manager changes the others, but nobody with more rights", () => {
  const mayManagerChange = (profile: typeof rina) =>
    mayChange(profile, roles, as(managerRole));

  expect(mayManagerChange(sari)).toBe(true);
  expect(mayManagerChange(yoga)).toBe(true);
  // Another manager, and the manager's own profile.
  expect(mayManagerChange(budi)).toBe(true);
  expect(mayManagerChange(rina)).toBe(false);
});

test("nobody changes a profile without the permission", () => {
  const user = as({ ...ownerRole, permissions: without("staff.manage") });
  expect(everybody.some((profile) => mayChange(profile, roles, user))).toBe(
    false,
  );
});

test("a role that nobody can look up may hold more", () => {
  expect(mayChange(sari, undefined, as(ownerRole))).toBe(false);
  expect(mayChange(sari, [ownerRole, managerRole], as(ownerRole))).toBe(false);
  // The own role is in the session.
  expect(mayChange(budi, undefined, as(managerRole))).toBe(true);
});

const read = (rows = everybody, isComplete = true) => ({ rows, isComplete });

test("the only owner with access to all outlets is the last one", () => {
  expect(isLastOwner(rina, read(), roles)).toBe(true);
  // Not an owner.
  expect(isLastOwner(budi, read(), roles)).toBe(false);
});

test.each([
  ["is active, has access and works in all outlets", {}, false],
  [
    "works in one outlet",
    { hasAllOutlets: false, outletIds: [kemang.id] },
    true,
  ],
  ["is inactive", { isActive: false }, true],
  ["has no account yet", { hasBackOfficeAccess: false }, true],
])("another owner who %s", (_, changes, isLast) => {
  const other = {
    ...maya,
    isActive: true,
    roleId: ownerRole.id,
    hasAllOutlets: true,
    outletIds: [],
    ...changes,
  };
  expect(isLastOwner(rina, read([...everybody, other]), roles)).toBe(isLast);
});

test("somebody who does not see everybody cannot tell", () => {
  expect(isLastOwner(rina, read(everybody, false), roles)).toBe(false);
  const ownerOfSome = { ...rina, hasAllOutlets: false, outletIds: ["one"] };
  expect(isLastOwner(ownerOfSome, read([ownerOfSome, andi]), roles)).toBe(
    false,
  );
});

test("proposes the role that sells and does the least", () => {
  expect(usualRole(roles)).toBe(cashierRole);
  expect(usualRole([ownerRole, managerRole])).toBe(managerRole);
  expect(usualRole([{ ...cashierRole, permissions: ["stock.view"] }])).toBe(
    undefined,
  );
});
