import { expect, test } from "vitest";
import type { Permission } from "../../lib/api/generated/model/index.valibot.ts";
import { allPermissions, without } from "../../testing/permissions.ts";
import { areasOf } from "./permissions.ts";

test("every permission of the API stands in one area", () => {
  const areas = areasOf({ isOwner: true, permissions: allPermissions });

  expect(areas.flatMap(({ held }) => held).toSorted()).toEqual(
    allPermissions.toSorted(),
  );
});

test("only the role of the owner can hold the right to change roles", () => {
  const areas = areasOf({ isOwner: false, permissions: allPermissions });

  expect(areas.flatMap(({ permissions }) => permissions).toSorted()).toEqual(
    without("roles.manage").toSorted(),
  );
});

test("a permission that is newer than the web app belongs to no area", () => {
  const permissions = ["sales.sell", "loyalty.view"] as Permission[];
  const areas = areasOf({ isOwner: false, permissions });

  expect(areas.flatMap(({ held }) => held)).toEqual(["sales.sell"]);
});
