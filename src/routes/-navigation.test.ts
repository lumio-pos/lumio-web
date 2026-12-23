import { HouseIcon } from "@phosphor-icons/react";
import { expect, test } from "vitest";
import { session } from "../testing/session.ts";
import { canOpen, navigation, type NavigationItem } from "./-navigation.ts";

test("every page has a place of its own, and Beranda comes first", () => {
  const places = navigation.map(({ position }) => position);

  expect(new Set(places).size).toBe(places.length);
  expect(places).toEqual(places.toSorted((a, b) => a - b));
  expect(navigation[0].to).toBe("/");
});

const page: NavigationItem = {
  position: 1,
  to: "/",
  icon: HouseIcon,
  name: { id: "test.page", defaultMessage: "Laporan" },
  permissions: ["outlets.view", "reports.view"],
};

test.each<[NavigationItem["permissions"], boolean]>([
  [["outlets.view", "reports.view", "staff.view"], true],
  [["outlets.view"], false],
  [[], false],
])("a page that needs two permissions opens for %j: %s", (held, isOpen) => {
  expect(canOpen(page, session({ permissions: held }))).toBe(isOpen);
});

test.each<[NavigationItem["permissions"], boolean]>([
  [["outlets.view", "sales.view"], true],
  [["outlets.view", "reports.view", "sales.view"], true],
  [["outlets.view"], false],
  [["reports.view", "sales.view"], false],
])(
  "a page that needs one permission and any of two opens for %j: %s",
  (held, isOpen) => {
    const pageWithParts: NavigationItem = {
      ...page,
      permissions: ["outlets.view"],
      anyOf: ["reports.view", "sales.view"],
    };

    expect(canOpen(pageWithParts, session({ permissions: held }))).toBe(isOpen);
  },
);
