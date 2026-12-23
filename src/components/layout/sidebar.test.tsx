import { HouseIcon } from "@phosphor-icons/react";
import {
  createMemoryHistory,
  createRootRoute,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router";
import { render, screen, within } from "@testing-library/react";
import { IntlProvider } from "react-intl";
import { expect, test } from "vitest";
import { Sidebar } from "./sidebar.tsx";

const names = [
  "Beranda",
  "Laporan",
  "Produk",
  "Diskon",
  "Stok",
  "Staf",
  "Peran",
  "Perangkat",
  "Outlet",
  "Pengaturan",
  "Langganan",
];

async function renderSidebar({
  url = "/",
  businessName = "Kopi Senja",
  userName = "Rina Wijaya",
} = {}) {
  const items = names.map((name, index) => ({
    // Most of these pages do not exist yet, so the types refuse their address.
    to: (index === 0 ? "/" : `/${name.toLowerCase()}`) as "/",
    icon: HouseIcon,
    name: { id: `test.${name}`, defaultMessage: name },
  }));
  const router = createRouter({
    routeTree: createRootRoute({
      component: () => (
        <Sidebar
          items={items}
          businessName={businessName}
          userName={userName}
          isNameLoading={false}
          roleName="Pemilik"
          isSigningOut={false}
          onSignOut={() => {}}
        />
      ),
      notFoundComponent: () => null,
    }),
  });
  render(
    <IntlProvider locale="id" defaultLocale="id">
      <RouterProvider
        router={router}
        history={createMemoryHistory({ initialEntries: [url] })}
      />
    </IntlProvider>,
  );
  return within(await screen.findByRole("navigation"));
}

test("shows eleven items in their order", async () => {
  const navigation = await renderSidebar();

  expect(
    navigation.getAllByRole("link").map((link) => link.textContent),
  ).toEqual(names);
});

test.each([
  { url: "/", selected: ["Beranda"] },
  { url: "/?outletId=semua", selected: ["Beranda"] },
  { url: "/staf", selected: ["Staf"] },
  { url: "/staf/rina?tab=akses", selected: ["Staf"] },
  { url: "/akun", selected: [] },
])("on $url the selected items are $selected", async ({ url, selected }) => {
  const navigation = await renderSidebar({ url });

  expect(
    navigation
      .getAllByRole("link")
      .filter((link) => link.getAttribute("aria-current") === "page")
      .map((link) => link.textContent),
  ).toEqual(selected);
});

test("names that are cut off can be read in full", async () => {
  const businessName = "Kopi Senja Nusantara Cabang Jakarta Selatan dan Depok";
  const userName = "raden.ajeng.kartini.djojohadikoesoemo@kopisenja.example";
  await renderSidebar({ businessName, userName });

  for (const name of [businessName, userName]) {
    expect(screen.getByText(name)).toHaveAttribute("title", name);
  }
});

test.each([
  { userName: "Rina Wijaya", initials: "RW" },
  { userName: "raden ajeng kartini", initials: "RK" },
  { userName: "Rina", initials: "R" },
  { userName: "siti@warungsiti.example", initials: "S" },
])(
  "the avatar of $userName shows $initials",
  async ({ userName, initials }) => {
    await renderSidebar({ userName });

    expect(screen.getByText(initials)).toBeInTheDocument();
  },
);
