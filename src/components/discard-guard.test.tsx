import { Link } from "@tanstack/react-router";
import { act, screen, waitFor } from "@testing-library/react";
import type { ComponentProps } from "react";
import { expect, test, vi } from "vitest";
import { renderInRouter } from "../testing/render-in-router.tsx";
import { DiscardGuard } from "./discard-guard.tsx";

async function openForm(guard: ComponentProps<typeof DiscardGuard>) {
  const { user, router } = await renderInRouter(
    <>
      <DiscardGuard {...guard} />
      <Link to="/sign-in">Masuk</Link>
    </>,
  );
  const link = screen.getByRole("link", { name: "Masuk" });
  await user.click(link);
  return { user, router, link };
}

const question = () =>
  screen.queryByRole("alertdialog", { name: "Buang perubahan?" });

test("lets a link through while nothing is typed", async () => {
  const { router } = await openForm({ isDirty: false });

  await waitFor(() => expect(router.state.location.href).toBe("/sign-in"));
  expect(question()).not.toBeInTheDocument();
});

test("asks before a link leads away, and Lanjut mengisi stays", async () => {
  const { user, router, link } = await openForm({ isDirty: true });

  expect(question()).toHaveAccessibleDescription(
    "Perubahan yang belum disimpan akan hilang.",
  );
  expect(screen.getByRole("button", { name: "Lanjut mengisi" })).toHaveFocus();
  await user.keyboard("{Enter}");

  expect(question()).not.toBeInTheDocument();
  await waitFor(() => expect(link).toHaveFocus());
  expect(router.state.location.href).toBe("/");
});

test("Buang leads on", async () => {
  const { user, router } = await openForm({ isDirty: true });

  await user.click(screen.getByRole("button", { name: "Buang" }));

  await waitFor(() => expect(router.state.location.href).toBe("/sign-in"));
  expect(question()).not.toBeInTheDocument();
});

test("tells the form to empty itself only after Buang", async () => {
  const onDiscard = vi.fn();
  const { user, link } = await openForm({ isDirty: true, onDiscard });
  await user.click(screen.getByRole("button", { name: "Lanjut mengisi" }));
  expect(onDiscard).not.toHaveBeenCalled();

  await user.click(link);
  await user.click(screen.getByRole("button", { name: "Buang" }));

  expect(onDiscard).toHaveBeenCalledOnce();
});

test("does not ask when a save leads away", async () => {
  const { user, router } = await openForm({ isDirty: true });
  await user.keyboard("{Escape}");

  await act(() => router.navigate({ to: "/sign-up", ignoreBlocker: true }));

  expect(router.state.location.href).toBe("/sign-up");
  expect(question()).not.toBeInTheDocument();
});
