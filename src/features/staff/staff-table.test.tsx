import { screen, waitFor } from "@testing-library/react";
import { http } from "msw";
import { expect, test } from "vitest";
import type {
  Session,
  Staff,
} from "../../lib/api/generated/model/index.valibot.ts";
import { apiServer, ok } from "../../testing/api-server.ts";
import { openStaff, readOnly } from "../../testing/open-staff.tsx";
import { sudirman } from "../../testing/outlets.ts";
import { andi, budi, dewi, rina, sari } from "../../testing/people.ts";
import { without } from "../../testing/permissions.ts";
import { managerRole } from "../../testing/roles.ts";

const menuButton = (name: string) =>
  screen.getByRole("button", { name: `Aksi untuk ${name}` });
/** The focus moves in the frame after a layer or a menu has gone. */
const expectFocus = (element: () => HTMLElement) =>
  waitFor(() => expect(element()).toHaveFocus());

type MenuPage = { people?: Staff[]; url?: string; user?: Partial<Session> };

/** Opens the menu in the row of a person. */
async function openMenu(name: string, page: MenuPage = {}) {
  const opened = openStaff(page);
  const button = await screen.findByRole("button", {
    name: `Aksi untuk ${name}`,
  });
  await opened.user.click(button);
  const items = () =>
    screen.getAllByRole("menuitem").map(({ textContent }) => textContent);
  const choose = async (label: string) => {
    await opened.user.click(screen.getByRole("menuitem", { name: label }));
    await waitFor(() =>
      expect(screen.queryByRole("menu")).not.toBeInTheDocument(),
    );
  };
  return { ...opened, items, choose };
}

test.each<[string, string, string[], MenuPage?]>([
  ["with a PIN", "Sari Dewi", ["Atur ulang PIN", "Nonaktifkan staf"]],
  ["without a PIN", "Dewi Lestari", ["Atur PIN", "Nonaktifkan staf"]],
  ["with a locked PIN", "Andi Pratama", ["Atur PIN baru", "Nonaktifkan staf"]],
  ["who is oneself", "Rina Wijaya", ["Atur ulang PIN"]],
  [
    "who has left",
    "Fajar Nugroho",
    ["Atur ulang PIN", "Aktifkan lagi"],
    { url: "/staff?status=inactive" },
  ],
])("the menu of a person %s", async (_, name, actions, page) => {
  const { items } = await openMenu(name, page);

  expect(items()).toEqual(["Lihat detail", "Ubah profil", ...actions]);
});

test("nobody gets an action for a person with more rights", async () => {
  const { user, items } = await openMenu("Rina Wijaya", {
    user: {
      staffId: budi.id,
      role: managerRole,
      permissions: managerRole.permissions,
    },
  });
  expect(items()).toEqual(["Lihat detail"]);

  await user.keyboard("{Escape}");
  await user.click(menuButton("Sari Dewi"));
  expect(items()).toEqual([
    "Lihat detail",
    "Ubah profil",
    "Atur ulang PIN",
    "Nonaktifkan staf",
  ]);
});

test("a role that only looks finds the way to the details", async () => {
  const { items, choose, router } = await openMenu("Sari Dewi", {
    user: { permissions: without("staff.manage") },
  });
  expect(items()).toEqual(["Lihat detail"]);

  await choose("Lihat detail");

  await screen.findByRole("dialog", { name: "Sari Dewi" });
  expect(router.state.location.search).toEqual({ staffId: sari.id });
});

test("only shutting somebody out works while the business may only read", async () => {
  await openMenu("Sari Dewi", { user: readOnly });

  for (const [name, isAvailable] of [
    ["Lihat detail", true],
    ["Ubah profil", false],
    ["Atur ulang PIN", false],
    ["Nonaktifkan staf", true],
  ] as const) {
    const item = screen.getByRole("menuitem", { name });
    if (isAvailable) {
      expect(item).not.toHaveAccessibleDescription();
    } else {
      expect(item).toHaveAccessibleDescription(
        "Langganan berhenti. Bayar tagihan untuk mengubah data.",
      );
    }
  }
});

test("a form that is left gives the focus back to its row", async () => {
  const { user, choose } = await openMenu("Sari Dewi");

  await choose("Ubah profil");
  await screen.findByRole("dialog", { name: "Ubah profil" });
  await expectFocus(() => screen.getByRole("textbox", { name: "Nama" }));
  await user.keyboard("{Escape}");

  await expectFocus(() => menuButton("Sari Dewi"));
});

test("somebody who is shut out leaves the list", async () => {
  const people = [andi, rina, sari];
  const { user, choose } = await openMenu("Sari Dewi", { people });
  apiServer.use(
    http.post("/api/staff/:staffId/deactivate", () => {
      people[2] = { ...sari, isActive: false };
      return ok(people[2]);
    }),
  );

  await choose("Nonaktifkan staf");
  await user.click(await screen.findByRole("button", { name: "Nonaktifkan" }));

  await screen.findByText("Sari Dewi dinonaktifkan");
  await screen.findByText("2 staf");
  await expectFocus(() => screen.getByRole("heading", { level: 1 }));
});

test("a changed name and a new PIN show in the row", async () => {
  const people = [rina, { ...dewi, outletIds: [sudirman.id] }];
  const { user, choose } = await openMenu("Dewi Lestari", { people });
  apiServer.use(
    http.patch("/api/staff/:staffId", async ({ request }) => {
      people[1] = {
        ...people[1],
        ...((await request.json()) as Partial<Staff>),
      };
      return ok(people[1]);
    }),
    http.put("/api/staff/:staffId/pin", () => {
      people[1] = { ...people[1], isPinSet: true };
      return ok(null);
    }),
  );

  await choose("Ubah profil");
  const name = await screen.findByRole("textbox", { name: "Nama" });
  await user.clear(name);
  await user.type(name, "Dewi L.");
  await user.click(screen.getByRole("button", { name: "Simpan" }));
  await screen.findByRole("row", { name: /^Dewi L\. .* Belum diatur/ });

  await user.click(menuButton("Dewi L."));
  await choose("Atur PIN");
  await screen.findByRole("dialog", { name: "PIN untuk Dewi L." });
  await user.click(screen.getByRole("button", { name: "Simpan PIN" }));

  await screen.findByRole("row", { name: /^Dewi L\. .* Sudah diatur/ });
});
