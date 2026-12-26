import { screen, waitFor, within } from "@testing-library/react";
import type { ComponentProps } from "react";
import { expect, test, vi } from "vitest";
import { renderInRouter } from "../../testing/render-in-router.tsx";
import { UserMenu } from "./user-menu.tsx";

const email = "rina.wijaya@gmail.example";
const item = (name: string) => screen.getByRole("menuitem", { name });

/** Beside a button, so that the focus has somewhere else to go. */
async function renderMenu(
  changes: Partial<ComponentProps<typeof UserMenu>> = {},
  url?: string,
) {
  const onSignOut = vi.fn();
  const page = await renderInRouter(
    <UserMenu
      userName="Rina Wijaya"
      isNameLoading={false}
      email={email}
      roleName="Pemilik"
      onSignOut={onSignOut}
      {...changes}
    />,
    url,
  );
  return { ...page, onSignOut, trigger: screen.getByRole("button") };
}

test("the keyboard opens the menu, moves through it and signs out", async () => {
  const { user, trigger, onSignOut } = await renderMenu();
  expect(trigger).toHaveAccessibleName("Akun Rina Wijaya Pemilik");
  expect(trigger).toHaveAttribute("aria-haspopup", "true");
  expect(trigger).toHaveAttribute("aria-expanded", "false");

  await user.tab();
  expect(trigger).toHaveFocus();
  await user.keyboard("{Enter}");

  await waitFor(() => expect(item("Akun saya")).toHaveFocus());
  expect(
    within(screen.getByRole("menu", { name: "Akun Rina Wijaya Pemilik" }))
      .getAllByRole("menuitem")
      .map(({ textContent }) => textContent),
  ).toEqual(["Akun saya", "Ganti kata sandi", "Keluar"]);
  expect(screen.getByRole("group")).toHaveAccessibleName(
    `Rina Wijaya ${email}`,
  );
  await user.keyboard("{ArrowDown}");
  expect(item("Ganti kata sandi")).toHaveFocus();
  await user.keyboard("{ArrowDown}");
  expect(item("Keluar")).toHaveFocus();
  expect(onSignOut).not.toHaveBeenCalled();
  await user.keyboard("{Enter}");

  expect(onSignOut).toHaveBeenCalledOnce();
  expect(screen.queryByRole("menu")).not.toBeInTheDocument();
  await waitFor(() => expect(trigger).toHaveFocus());
});

test("Escape closes the menu and gives the focus back", async () => {
  const { user, trigger, onSignOut } = await renderMenu();
  await user.click(trigger);
  expect(screen.getByRole("menu")).toBeInTheDocument();

  await user.keyboard("{Escape}");

  expect(screen.queryByRole("menu")).not.toBeInTheDocument();
  await waitFor(() => expect(trigger).toHaveFocus());
  expect(onSignOut).not.toHaveBeenCalled();
});

test("the email stands in for a name that nobody knows, and is there once", async () => {
  const { user, trigger } = await renderMenu({ userName: undefined });
  expect(trigger).toHaveAccessibleName(`Akun ${email} Pemilik`);
  expect(trigger).toHaveTextContent(`RAkun ${email} Pemilik`);

  await user.click(trigger);

  expect(screen.getByRole("group")).toHaveAccessibleName(email);
});

test.each([
  { name: "Akun saya", href: "/account" },
  { name: "Ganti kata sandi", href: "/account?dialog=change-password" },
])("$name leads to $href", async ({ name, href }) => {
  const { user, trigger, router } = await renderMenu();
  await user.click(trigger);
  expect(item(name)).toHaveAttribute("href", href);

  await user.click(item(name));

  await waitFor(() => expect(router.state.location.href).toBe(href));
  expect(screen.queryByRole("menu")).not.toBeInTheDocument();
});
