import {
  createBrowserHistory,
  createRootRoute,
  createRouter,
  Link,
  RouterProvider,
} from "@tanstack/react-router";
import { act, screen, waitFor } from "@testing-library/react";
import { type ComponentProps, useState } from "react";
import { expect, test, vi } from "vitest";
import { renderInRouter } from "../testing/render-in-router.tsx";
import { renderPart } from "../testing/render-part.tsx";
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

test("nothing leaves and nothing is asked while a request runs", async () => {
  const { router } = await openForm({ isDirty: true, isBusy: true });

  expect(question()).not.toBeInTheDocument();
  expect(router.state.location.href).toBe("/");
});

test("Lanjut mengisi goes to the title of the page when the link is gone", async () => {
  function MenuLink() {
    const [isShown, setIsShown] = useState(true);
    return (
      isShown && (
        <Link to="/sign-in" onClick={() => setIsShown(false)}>
          Masuk
        </Link>
      )
    );
  }
  const { user } = await renderInRouter(
    <>
      <MenuLink />
      <h1 tabIndex={-1}>Pengaturan</h1>
      <DiscardGuard isDirty />
    </>,
  );
  await user.click(screen.getByRole("link", { name: "Masuk" }));

  await user.click(screen.getByRole("button", { name: "Lanjut mengisi" }));

  const title = screen.getByRole("heading", { name: "Pengaturan" });
  await waitFor(() => expect(title).toHaveFocus());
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

test.each([true, false])(
  "a reload asks only when something is typed: %s",
  async (isDirty) => {
    // The memory history of the other tests knows no reload.
    const history = createBrowserHistory();
    const router = createRouter({
      routeTree: createRootRoute({
        component: () => (
          <main>
            <DiscardGuard isDirty={isDirty} />
          </main>
        ),
      }),
      history,
    });
    renderPart(<RouterProvider router={router} />);
    await screen.findByRole("main");

    const reload = new Event("beforeunload", { cancelable: true });
    window.dispatchEvent(reload);

    expect(reload.defaultPrevented).toBe(isDirty);
    history.destroy();
  },
);
