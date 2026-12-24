import { expect, test } from "vitest";
import type { Permission } from "../../lib/api/generated/model/index.valibot.ts";
import { cashierRole, role } from "../../testing/roles.ts";
import { changesTo } from "./role-input.ts";

const { name, permissions } = cashierRole;

test.each([
  { change: "nothing", input: { name, permissions }, sent: {} },
  {
    change: "a blank behind the name",
    input: { name: `${name} `, permissions },
    sent: {},
  },
  {
    change: "a permission that was cleared and ticked again",
    input: {
      name,
      permissions: [...permissions.slice(1), "sales.sell" as const],
    },
    sent: {},
  },
  {
    change: "the name",
    input: { name: " Kasir pagi", permissions },
    sent: { name: "Kasir pagi" },
  },
  {
    change: "another permission in place of one",
    input: {
      name,
      permissions: [...permissions.slice(1), "sales.view" as const],
    },
    sent: { permissions: [...permissions.slice(1), "sales.view"] },
  },
])("$change changes only that", ({ input, sent }) => {
  expect(changesTo(cashierRole, input)).toEqual(sent);
});

test("what an earlier try has sent goes out again when it was taken back", () => {
  const sentBefore = { name: "Kasir pagi", permissions: [] };

  expect(changesTo(cashierRole, { name, permissions }, sentBefore)).toEqual({
    name,
    permissions,
  });
});

test("a change keeps a permission that is newer than the web app", () => {
  const unknown = "loyalty.view" as Permission;
  const base = role({ permissions: ["sales.sell", unknown] });

  expect(
    changesTo(base, { name: base.name, permissions: [unknown, "sales.view"] }),
  ).toEqual({ permissions: [unknown, "sales.view"] });
});
