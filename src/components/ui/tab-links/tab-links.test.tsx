import { screen, waitFor } from "@testing-library/react";
import { expect, test } from "vitest";
import { renderInRouter } from "../../../testing/render-in-router.tsx";
import { TabLinks } from "./tab-links.tsx";

const tabs = (
  <TabLinks
    label="Bagian masuk"
    tabs={[
      { id: "email", name: "Email", to: "/forgot-password" },
      { id: "sent", name: "Terkirim", to: "/forgot-password/sent" },
    ]}
  />
);

const selected = () =>
  screen
    .getAllByRole("link")
    .filter((tab) => tab.getAttribute("aria-current") === "page")
    .map((tab) => tab.textContent);

test.each([
  { url: "/forgot-password", name: "Email" },
  { url: "/forgot-password?search=kopi&page=2", name: "Email" },
  { url: "/forgot-password/sent", name: "Terkirim" },
])("$url selects one tab, $name", async ({ url, name }) => {
  await renderInRouter(tabs, url);

  expect(
    screen.getByRole("navigation", { name: "Bagian masuk" }),
  ).toBeInTheDocument();
  expect(selected()).toEqual([name]);
});

test("a tab opens its address by keyboard", async () => {
  const { user, router } = await renderInRouter(tabs, "/forgot-password");

  await user.tab();
  await user.tab();
  await user.keyboard("{Enter}");

  await waitFor(() =>
    expect(router.state.location.pathname).toBe("/forgot-password/sent"),
  );
  expect(selected()).toEqual(["Terkirim"]);
});
