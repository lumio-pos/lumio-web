import {
  createRootRoute,
  createRouter,
  RouterContextProvider,
} from "@tanstack/react-router";
import { render, screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { IntlProvider } from "react-intl";
import { expect, test, vi } from "vitest";
import { ApiError, ApiTimeoutError } from "../../lib/api/request.ts";
import { LoadFailedPage } from "./load-failed-page.tsx";

const onRetry = vi.fn();

type State = { error: Error | null; isRetrying: boolean };

function renderFailure(error: Error) {
  const router = createRouter({ routeTree: createRootRoute() });
  const card = (state: State) => (
    <IntlProvider locale="id" defaultLocale="id">
      <RouterContextProvider router={router}>
        <LoadFailedPage
          title="Beranda belum bisa dibuka"
          onRetry={onRetry}
          {...state}
        />
      </RouterContextProvider>
    </IntlProvider>
  );
  const { rerender } = render(card({ error, isRetrying: false }));
  return { show: (state: State) => rerender(card(state)) };
}

const noAnswer =
  "Data belum sampai ke sini. Cek koneksi internet kamu, lalu coba lagi.";
const outage = "Data belum sampai ke sini. Coba lagi sebentar lagi.";

test.each([
  { name: "no connection", error: new ApiError(null), text: noAnswer },
  { name: "a timeout", error: new ApiTimeoutError(), text: noAnswer },
  { name: "an outage", error: new ApiError(503), text: outage },
  { name: "a refusal", error: new ApiError(400), text: outage },
  { name: "a bug of the app", error: new TypeError("broken"), text: outage },
])("says what to do after $name", ({ error, text }) => {
  renderFailure(error);

  const alert = screen.getByRole("alert");
  expect(alert).toContainElement(
    screen.getByRole("heading", {
      level: 2,
      name: "Beranda belum bisa dibuka",
    }),
  );
  expect(alert).toContainElement(screen.getByText(text));
});

test("keeps its text while the query asks again and has no error", async () => {
  const user = userEvent.setup();
  const { show } = renderFailure(new ApiError(null));

  await user.click(screen.getByRole("button", { name: "Coba lagi" }));
  expect(onRetry).toHaveBeenCalledOnce();
  show({ error: null, isRetrying: true });

  expect(screen.getByText(noAnswer)).toBeInTheDocument();
  expect(screen.getByRole("button")).toHaveAccessibleName(/^Memuat/);

  show({ error: new ApiError(503), isRetrying: false });

  expect(screen.getByText(outage)).toBeInTheDocument();
});
