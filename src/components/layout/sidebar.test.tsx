import { HouseIcon } from "@phosphor-icons/react";
import { act, screen, waitFor, within } from "@testing-library/react";
import type { UserEvent } from "@testing-library/user-event";
import type { ComponentProps, ReactNode } from "react";
import { expect, test, vi } from "vitest";
import { pressOutside } from "../../testing/open-layer.tsx";
import { renderInRouter } from "../../testing/render-in-router.tsx";
import { resizeWindow } from "../../testing/resize-window.ts";
import { DiscardGuard } from "../discard-guard.tsx";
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
const items = names.map((name, index) => ({
  // Most of these pages do not exist yet, so the types refuse their address.
  to: (index === 0 ? "/" : `/${name.toLowerCase()}`) as "/",
  icon: HouseIcon,
  name: { id: `test.${name}`, defaultMessage: name },
}));

type RenderOptions = Partial<ComponentProps<typeof Sidebar>> & {
  url?: string;
  /** Stands on the page beside its title. */
  page?: ReactNode;
};

async function renderSidebar({
  url = "/",
  page,
  ...changes
}: RenderOptions = {}) {
  const onSignOut = vi.fn();
  const app = await renderInRouter(
    <>
      <Sidebar
        items={items}
        businessName="Kopi Senja"
        userName="Rina Wijaya"
        isNameLoading={false}
        email="rina.wijaya@gmail.example"
        roleName="Pemilik"
        isSigningOut={false}
        onSignOut={onSignOut}
        {...changes}
      />
      <h1 tabIndex={-1}>Judul</h1>
      {page}
    </>,
    url,
  );
  return { ...app, onSignOut };
}

const findNavigation = async () =>
  within(await screen.findByRole("navigation", { name: "Menu utama" }));

test("shows eleven items in their order", async () => {
  await renderSidebar();

  const navigation = await findNavigation();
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
  await renderSidebar({ url });

  const navigation = await findNavigation();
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

const menuButton = () => screen.getByRole("button", { name: "Menu" });
const menu = () => screen.queryByRole("dialog", { name: "Menu utama" });
const link = (name: string) => screen.getByRole("link", { name });
const title = () => screen.getByRole("heading", { name: "Judul" });

/** Opens the menu of a window that has no room for the sidebar. */
async function openMenu(options?: RenderOptions) {
  resizeWindow(1023);
  const app = await renderSidebar(options);
  await app.user.click(menuButton());
  return app;
}

test("a narrow window has a button that opens the same as a layer", async () => {
  resizeWindow(1023);
  const { user } = await renderSidebar();
  expect(screen.getByText("Kopi Senja")).toBeInTheDocument();
  expect(screen.queryByRole("navigation")).not.toBeInTheDocument();
  expect(menuButton()).toHaveAttribute("aria-haspopup", "dialog");
  expect(menuButton()).toHaveAttribute("aria-expanded", "false");
  const button = menuButton();

  await user.click(button);

  expect(button).toHaveAttribute("aria-expanded", "true");
  const layer = within(menu()!);
  expect(layer.getByText("Kopi Senja")).toBeInTheDocument();
  expect(
    within(layer.getByRole("navigation", { name: "Menu utama" }))
      .getAllByRole("link")
      .map(({ textContent }) => textContent),
  ).toEqual(names);
  expect(
    layer.getByRole("button", { name: "Akun Rina Wijaya Pemilik" }),
  ).toBeInTheDocument();
  expect(layer.getByRole("button", { name: "Keluar" })).toBeInTheDocument();
});

test.each([
  { url: "/staf/rina", first: "Staf" },
  { url: "/akun", first: "Beranda" },
])(
  "opened on $url the menu starts at $first, and Tab stays in it",
  async ({ url, first }) => {
    const { user } = await openMenu({ url });

    expect(link(first)).toHaveFocus();

    // The close button, eleven pages, the person and the sign-out.
    for (let stop = 0; stop < 14; stop += 1) {
      await user.tab();
      expect(menu()).toContainElement(document.activeElement as HTMLElement);
    }
    expect(link(first)).toHaveFocus();
  },
);

const waysToClose: [string, (user: UserEvent) => Promise<void>][] = [
  ["Escape", (user) => user.keyboard("{Escape}")],
  [
    "the close button",
    (user) => user.click(screen.getByRole("button", { name: "Tutup menu" })),
  ],
  ["a press outside", pressOutside],
];
test.each(waysToClose)(
  "%s closes the menu, and its button has the focus again",
  async (_way, close) => {
    const { user, router } = await openMenu();

    await close(user);

    expect(menu()).not.toBeInTheDocument();
    await waitFor(() => expect(menuButton()).toHaveFocus());
    expect(router.state.location.href).toBe("/");
  },
);

test.each([
  { choice: "another page", name: "Produk", href: "/produk" },
  { choice: "the open page", name: "Staf", href: "/staf" },
])(
  "the choice of $choice closes the menu, and the title gets the focus",
  async ({ name, href }) => {
    const { user, router } = await openMenu({ url: "/staf" });
    const wentBack = vi.fn();
    screen
      .getByRole("button", { name: "Menu", hidden: true })
      .addEventListener("focus", wentBack);

    await user.click(link(name));

    expect(menu()).not.toBeInTheDocument();
    await waitFor(() => expect(title()).toHaveFocus());
    expect(router.state.location.href).toBe(href);
    expect(wentBack).not.toHaveBeenCalled();
  },
);

test.each(["/", "/account"])(
  "the menu of the person opens in it on %s, and a choice closes both",
  async (url) => {
    const { user, router } = await openMenu({ url });
    await user.click(screen.getByRole("button", { name: /^Akun Rina/ }));

    await user.keyboard("{Escape}");
    expect(screen.queryByRole("menuitem")).not.toBeInTheDocument();
    expect(menu()).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /^Akun Rina/ }));
    await user.click(screen.getByRole("menuitem", { name: "Akun saya" }));

    await waitFor(() => expect(router.state.location.href).toBe("/account"));
    expect(menu()).not.toBeInTheDocument();
    expect(screen.queryByRole("menuitem")).not.toBeInTheDocument();
    await waitFor(() => expect(title()).toHaveFocus());
  },
);

test("a page with typed input asks above the page, and Lanjut mengisi leaves the menu closed", async () => {
  const { user, router } = await openMenu({ page: <DiscardGuard isDirty /> });

  await user.click(link("Produk"));

  expect(
    screen.getByRole("alertdialog", { name: "Buang perubahan?" }),
  ).toBeInTheDocument();
  expect(menu()).not.toBeInTheDocument();
  await user.click(screen.getByRole("button", { name: "Lanjut mengisi" }));

  expect(router.state.location.href).toBe("/");
  expect(menu()).not.toBeInTheDocument();
  await waitFor(() => expect(title()).toHaveFocus());

  await user.click(menuButton());
  await user.click(link("Produk"));
  await user.click(screen.getByRole("button", { name: "Buang" }));

  await waitFor(() => expect(router.state.location.href).toBe("/produk"));
});

test("Ganti kata sandi on a page with typed input leaves the menu closed", async () => {
  const { user, router } = await openMenu({ page: <DiscardGuard isDirty /> });
  await user.click(screen.getByRole("button", { name: /^Akun Rina/ }));
  await user.click(screen.getByRole("menuitem", { name: "Ganti kata sandi" }));

  await user.click(screen.getByRole("button", { name: "Lanjut mengisi" }));

  expect(router.state.location.href).toBe("/");
  expect(menu()).not.toBeInTheDocument();
});

test("a page that replaces its own address leaves the menu open", async () => {
  const { router } = await openMenu({ url: "/staf" });

  await act(() =>
    router.navigate({ href: "/staf?search=rina", replace: true }),
  );

  expect(router.state.location.href).toBe("/staf?search=rina");
  expect(menu()).toBeInTheDocument();
});

test("Back closes the menu with the page below it", async () => {
  const { user, router } = await openMenu({ url: "/staf" });
  await user.click(link("Produk"));
  await user.click(menuButton());
  expect(link("Produk")).toHaveFocus();

  act(() => router.history.back());

  await waitFor(() => expect(menu()).not.toBeInTheDocument());
  expect(router.state.location.href).toBe("/staf");
});

test.each([
  {
    way: "its button",
    signOut: (user: UserEvent) =>
      user.click(screen.getByRole("button", { name: "Keluar" })),
  },
  {
    way: "the menu of the person",
    signOut: async (user: UserEvent) => {
      await user.click(screen.getByRole("button", { name: /^Akun Rina/ }));
      await user.click(screen.getByRole("menuitem", { name: "Keluar" }));
    },
  },
])("signing out by $way closes the menu", async ({ signOut }) => {
  const { user, onSignOut } = await openMenu();

  await signOut(user);

  expect(onSignOut).toHaveBeenCalledOnce();
  expect(menu()).not.toBeInTheDocument();
  await waitFor(() => expect(menuButton()).toHaveFocus());
});

test("while it signs out, the button of the menu says so and opens nothing", async () => {
  resizeWindow(1023);
  const { user } = await renderSidebar({ isSigningOut: true });

  await user.click(screen.getByRole("button", { name: /^Memuat/ }));

  expect(menu()).not.toBeInTheDocument();
});

test("a window that grows gets the sidebar, and nothing of the menu stays", async () => {
  await openMenu();
  expect(document.documentElement).toHaveStyle({ overflow: "hidden" });

  resizeWindow(1024);

  expect(menu()).not.toBeInTheDocument();
  expect(screen.getAllByRole("navigation")).toHaveLength(1);
  expect(screen.queryByRole("button", { name: "Menu" })).toBeNull();
  expect(document.documentElement).not.toHaveStyle({ overflow: "hidden" });
  await waitFor(() => expect(title()).toHaveFocus());

  resizeWindow(1023);

  expect(menuButton()).toHaveAttribute("aria-expanded", "false");
  expect(menu()).not.toBeInTheDocument();
});

test.each([
  { part: "the sidebar", role: "link", name: "Staf", from: 1024, to: 1023 },
  { part: "the bar", role: "button", name: "Menu", from: 1023, to: 1024 },
])(
  "the title takes the focus of $part that goes with the width",
  async ({ role, name, from, to }) => {
    resizeWindow(from);
    await renderSidebar();
    act(() => screen.getByRole(role, { name }).focus());

    resizeWindow(to);

    expect(title()).toHaveFocus();
  },
);

test("the width changes nothing for a focus on the page, or for none", async () => {
  await renderSidebar({ page: <input aria-label="Cari" /> });

  resizeWindow(1023);
  expect(menuButton()).toBeInTheDocument();
  expect(document.body).toHaveFocus();

  const field = screen.getByRole("textbox", { name: "Cari" });
  field.focus();
  resizeWindow(1024);
  expect(field).toHaveFocus();
});
