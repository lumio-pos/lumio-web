import { expect, test } from "vitest";
import type { Permission } from "../../lib/api/generated/model/index.valibot.ts";
import { permissionTexts } from "../../lib/permissions.ts";
import { allPermissions, without } from "../../testing/permissions.ts";
import { canGive, clear, tick, whatNeeds } from "./permission-pairs.ts";

test.each<{ added: Permission[]; held: Permission[]; then: Permission[] }>([
  { held: [], added: ["sales.sell"], then: ["sales.sell"] },
  // A till refunds without it.
  { held: [], added: ["sales.refund"], then: ["sales.refund"] },
  // One of its needs stands in another card.
  {
    held: ["devices.view"],
    added: ["printers.manage"],
    then: ["devices.view", "printers.manage", "selling-settings.view"],
  },
  {
    held: ["stock.view"],
    added: ["stock.view", "stock.manage"],
    then: ["stock.view", "stock.manage"],
  },
])("ticking $added brings what they need", ({ held, added, then }) => {
  expect(tick(held, added)).toEqual(then);
});

test.each<{ removed: Permission[]; held: Permission[]; then: Permission[] }>([
  {
    held: ["sales.sell", "sales.view"],
    removed: ["sales.sell"],
    then: ["sales.view"],
  },
  {
    held: ["reports.export", "reports.view"],
    removed: ["reports.view"],
    then: [],
  },
  {
    held: ["reports.export", "reports.view"],
    removed: ["reports.export"],
    then: ["reports.view"],
  },
  {
    held: [
      "catalogue.view",
      "catalogue.manage",
      "recipes.manage",
      "stock.view",
    ],
    removed: ["catalogue.view"],
    then: ["stock.view"],
  },
  // Two cards further down.
  {
    held: ["selling-settings.view", "devices.view", "printers.manage"],
    removed: ["selling-settings.view"],
    then: ["devices.view"],
  },
])(
  "clearing $removed takes away what needs them",
  ({ held, removed, then }) => {
    expect(clear(held, removed)).toEqual(then);
  },
);

test("a permission that is newer than the web app stays through every change", () => {
  const held = ["loyalty.view", "stock.view"] as Permission[];

  expect(clear(tick(held, ["stock.manage"]), ["stock.view"])).toEqual([
    "loyalty.view",
  ]);
});

test("a role that lacks what one of its permissions needs is found, not repaired", () => {
  const held: Permission[] = ["recipes.manage", "catalogue.manage"];

  expect(whatNeeds("catalogue.view", held)).toEqual(held);
  expect(whatNeeds("stock.view", held)).toEqual([]);
  expect(tick(held, ["sales.sell"])).toEqual([...held, "sales.sell"]);
});

test("nobody gives a permission that they lack, nor one that would bring it", () => {
  const own = without("roles.view");

  expect(canGive(own, "roles.view")).toBe(false);
  expect(canGive(own, "staff.manage")).toBe(false);
  expect(canGive(own, "staff.view")).toBe(true);
  expect(allPermissions.every((each) => canGive(allPermissions, each))).toBe(
    true,
  );
});

test("the note of a permission names what it needs", () => {
  const nameOf = (permission: Permission) =>
    permissionTexts[permission].name.defaultMessage as string;
  const noteOf = (permission: Permission) =>
    permissionTexts[permission].note.defaultMessage as string;

  const unnamed = allPermissions.flatMap((permission) =>
    tick([], [permission])
      .slice(1)
      .filter((need) => !noteOf(permission).includes(nameOf(need))),
  );
  // Their card says it once, in the note of what they need.
  expect(new Set(unnamed)).toEqual(new Set(["selling-settings.view"]));
  // And the other way round: whoever names one in its note needs it.
  const needless = allPermissions.filter(
    (permission) =>
      noteOf(permission).includes("Perlu ") &&
      tick([], [permission]).length === 1,
  );
  expect(needless).toEqual([]);
});
