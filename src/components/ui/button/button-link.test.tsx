import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router";
import { render, screen, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { expect, test } from "vitest";
import { ButtonLink } from "./button-link.tsx";

async function renderLink({ isDisabled }: { isDisabled: boolean }) {
  const rootRoute = createRootRoute();
  const router = createRouter({
    routeTree: rootRoute.addChildren([
      createRoute({
        getParentRoute: () => rootRoute,
        path: "/",
        component: () => <h1>Beranda</h1>,
      }),
      createRoute({
        getParentRoute: () => rootRoute,
        path: "/start",
        component: () => (
          <ButtonLink
            to="/"
            isDisabled={isDisabled}
            icon={
              <svg>
                <title>Rumah</title>
              </svg>
            }
          >
            Ke beranda
          </ButtonLink>
        ),
      }),
    ]),
  });
  render(
    <RouterProvider
      router={router}
      history={createMemoryHistory({ initialEntries: ["/start"] })}
    />,
  );
  const link = await screen.findByRole("link", { name: "Ke beranda" });
  return { link, router, user: userEvent.setup() };
}

test("has a real address and opens its route without a page load", async () => {
  const { link, user } = await renderLink({ isDisabled: false });
  expect(link).toHaveAttribute("href", "/");

  await user.click(link);

  // jsdom cannot load a page, so only the router can bring this heading.
  expect(
    await screen.findByRole("heading", { name: "Beranda" }),
  ).toBeInTheDocument();
});

test("an icon stands beside the label and stays out of the name", async () => {
  const { link } = await renderLink({ isDisabled: false });

  expect(link).toHaveAccessibleName("Ke beranda");
  expect(within(link).getByTitle("Rumah")).toBeInTheDocument();
});

test("a disabled link has no address, takes no focus and opens nothing", async () => {
  const { link, router, user } = await renderLink({ isDisabled: true });
  expect(link).not.toHaveAttribute("href");
  expect(link).toHaveAttribute("aria-disabled", "true");

  await user.click(link);
  await user.tab();

  expect(link).not.toHaveFocus();
  expect(router.state.location.pathname).toBe("/start");
});
