import { screen, waitFor, within } from "@testing-library/react";
import { expect, test } from "vitest";
import type { Permission } from "../../lib/api/generated/model/index.valibot.ts";
import { openPage } from "../../testing/open-page.tsx";
import { without } from "../../testing/permissions.ts";

const parts = async () => {
  const navigation = await screen.findByRole("navigation", {
    name: "Bagian pengaturan",
  });
  return within(navigation).getAllByRole("link");
};

test("opens with the first part, and Back does not lead into a circle", async () => {
  const { router } = openPage("/settings");

  expect((await parts()).map(({ textContent }) => textContent)).toEqual([
    "Usaha",
    "Pembayaran",
    "Pajak",
    "Struk",
    "Riwayat aktivitas",
    "Akses tim Lumio",
  ]);
  expect(screen.getByRole("link", { name: "Usaha" })).toHaveAttribute(
    "aria-current",
    "page",
  );
  expect(router.state.location.href).toBe("/settings/business");
  expect(router.history.length).toBe(1);
  expect(
    screen.getByRole("heading", { level: 1, name: "Pengaturan" }),
  ).toBeInTheDocument();
  expect(
    screen.getByText("Atur data usaha dan cara outlet berjualan."),
  ).toBeInTheDocument();
  await waitFor(() =>
    expect(document.title).toBe("Usaha · Pengaturan · Lumio"),
  );
});

test("the menu keeps Pengaturan lit on every part", async () => {
  openPage("/settings/business");

  const menu = await screen.findByRole("navigation", { name: "Menu utama" });
  expect(
    within(menu).getByRole("link", { name: "Pengaturan" }),
  ).toHaveAttribute("aria-current", "page");
});

test.each<[Permission[], string[]]>([
  [["outlets.manage"], ["Usaha"]],
  [["audit.view"], ["Usaha", "Riwayat aktivitas"]],
  [["support-access.manage"], ["Usaha", "Akses tim Lumio"]],
  [["selling-settings.view"], ["Usaha", "Pembayaran", "Pajak"]],
  [
    ["selling-settings.view", "outlets.view"],
    ["Usaha", "Pembayaran", "Pajak", "Struk"],
  ],
])("%j opens %j and nothing else", async (permissions, names) => {
  openPage("/settings", { permissions });

  expect((await parts()).map(({ textContent }) => textContent)).toEqual(names);
});

test("a role without any of its rights has no way in", async () => {
  const { asked } = openPage("/settings/business", {
    permissions: without(
      "selling-settings.view",
      "audit.view",
      "outlets.manage",
      "support-access.manage",
    ),
  });

  expect(
    await screen.findByRole("heading", { level: 1, name: "Pengaturan" }),
  ).toBeInTheDocument();
  expect(
    screen.queryByRole("navigation", { name: "Bagian pengaturan" }),
  ).not.toBeInTheDocument();
  expect(
    screen.queryByRole("link", { name: "Pengaturan" }),
  ).not.toBeInTheDocument();
  expect(asked.filter((url) => url.startsWith("/api/tenders"))).toEqual([]);
});
