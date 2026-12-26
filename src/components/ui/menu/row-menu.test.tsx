import { screen, waitFor } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { renderInRouter } from "../../../testing/render-in-router.tsx";
import { RowMenu } from "./row-menu.tsx";

afterEach(() => {
  vi.unstubAllGlobals();
});

// The open menu hides it from the queries by role.
const tooltip = () => document.querySelector("[role=tooltip]");

const reason = "Langganan berhenti. Bayar tagihan untuk mengubah data.";

test("the keyboard opens the menu, moves in it and starts an action", async () => {
  const onEdit = vi.fn();
  const onArchive = vi.fn();
  const { user } = await renderInRouter(
    <RowMenu
      name="Kopi Senja · Kemang"
      actions={[
        { id: "edit", label: "Ubah", onAction: onEdit },
        { id: "archive", label: "Arsipkan", onAction: onArchive },
      ]}
    />,
  );
  const button = screen.getByRole("button", {
    name: "Aksi untuk Kopi Senja · Kemang",
  });

  await user.tab();
  expect(button).toHaveFocus();
  await user.keyboard("{Enter}");
  await waitFor(() =>
    expect(screen.getByRole("menuitem", { name: "Ubah" })).toHaveFocus(),
  );
  await user.keyboard("{ArrowDown}{Enter}");

  expect(onArchive).toHaveBeenCalledOnce();
  expect(onEdit).not.toHaveBeenCalled();
  expect(screen.queryByRole("menu")).not.toBeInTheDocument();
  await waitFor(() => expect(button).toHaveFocus());
});

test("Escape closes the menu and gives the focus back", async () => {
  const { user } = await renderInRouter(
    <RowMenu
      name="Kemang"
      actions={[{ id: "edit", label: "Ubah", onAction: vi.fn() }]}
    />,
  );
  const button = screen.getByRole("button", { name: "Aksi untuk Kemang" });

  await user.click(button);
  expect(screen.getByRole("menu")).toBeInTheDocument();
  await user.keyboard("{Escape}");

  expect(screen.queryByRole("menu")).not.toBeInTheDocument();
  await waitFor(() => expect(button).toHaveFocus());
});

test("the button has the focus again before the next frame", async () => {
  const { user } = await renderInRouter(
    <RowMenu
      name="Kemang"
      actions={[{ id: "open", label: "Lihat", link: { to: "/sign-in" } }]}
    />,
  );
  const button = screen.getByRole("button", { name: "Aksi untuk Kemang" });
  await user.click(button);
  const menu = screen.getByRole("menu");
  await waitFor(() => expect(button).not.toHaveFocus());

  vi.stubGlobal("requestAnimationFrame", vi.fn());
  await user.click(screen.getByRole("menuitem", { name: "Lihat" }));

  expect(menu).not.toBeInTheDocument();
  await waitFor(() => expect(button).toHaveFocus());
});

test("a link opens its page through the router", async () => {
  const { user, router } = await renderInRouter(
    <RowMenu
      name="Kemang"
      actions={[{ id: "open", label: "Lihat", link: { to: "/sign-in" } }]}
    />,
  );

  await user.click(screen.getByRole("button", { name: "Aksi untuk Kemang" }));
  const item = screen.getByRole("menuitem", { name: "Lihat" });
  expect(item).toHaveAttribute("href", "/sign-in");
  await user.click(item);

  await waitFor(() => expect(router.state.location.pathname).toBe("/sign-in"));
  expect(screen.queryByRole("menu")).not.toBeInTheDocument();
});

test.each([
  { width: 1440, place: "beside the menu" },
  { width: 320, place: "below the menu" },
])(
  "an item that cannot be used is reached by the arrows and says why, $place at $width",
  async ({ width }) => {
    vi.stubGlobal("innerWidth", width);
    const onEdit = vi.fn();
    const { user } = await renderInRouter(
      <RowMenu
        name="Kemang"
        actions={[
          { id: "open", label: "Lihat", link: { to: "/sign-in" } },
          {
            id: "edit",
            label: "Ubah",
            unavailableReason: reason,
            onAction: onEdit,
          },
        ]}
      />,
    );

    await user.tab();
    await user.keyboard("{Enter}");
    await waitFor(() =>
      expect(screen.getByRole("menuitem", { name: "Lihat" })).toHaveFocus(),
    );
    expect(tooltip()).not.toBeInTheDocument();
    await user.keyboard("{ArrowDown}");

    const item = screen.getByRole("menuitem", { name: "Ubah" });
    expect(item).toHaveFocus();
    expect(item).toHaveAttribute("aria-disabled", "true");
    expect(item).toHaveAccessibleDescription(reason);
    expect(tooltip()).toHaveTextContent(reason);

    await user.keyboard("{Enter} ");
    await user.click(item);
    expect(screen.getByRole("menu")).toBeInTheDocument();
    expect(onEdit).not.toHaveBeenCalled();
  },
);

test("without an action there is no menu", async () => {
  await renderInRouter(<RowMenu name="Kemang" actions={[]} />);

  expect(screen.queryByRole("button")).not.toBeInTheDocument();
});
