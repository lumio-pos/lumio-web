import { screen } from "@testing-library/react";
import { http } from "msw";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { apiServer, ok } from "../../testing/api-server.ts";
import { renderApp } from "../../testing/render-app.tsx";
import { session } from "../../testing/session.ts";
import { staff } from "../../testing/tenant.ts";

beforeEach(() => {
  apiServer.use(http.get("/api/auth/get-session", () => ok(session())));
});
afterEach(() => {
  vi.useRealTimers();
});

/** Without an offset, so the time is the one of the browser in every zone. */
function setClock(time: string) {
  vi.useFakeTimers({ toFake: ["Date"], now: new Date(`2026-12-20T${time}`) });
}

test.each([
  { time: "03:59", greeting: "Selamat malam" },
  { time: "04:00", greeting: "Selamat pagi" },
  { time: "10:59", greeting: "Selamat pagi" },
  { time: "11:00", greeting: "Selamat siang" },
  { time: "14:59", greeting: "Selamat siang" },
  { time: "15:00", greeting: "Selamat sore" },
  { time: "17:59", greeting: "Selamat sore" },
  { time: "18:00", greeting: "Selamat malam" },
])("at $time it says $greeting and the date", async ({ time, greeting }) => {
  setClock(time);
  renderApp("/");

  expect(await screen.findByRole("heading", { level: 1 })).toHaveTextContent(
    greeting,
  );
  expect(screen.getByText("Minggu, 20 Des 2026")).toBeInTheDocument();
});

test.each([
  { name: "Rina Wijaya", greeting: "Selamat sore, Rina" },
  { name: "Siti", greeting: "Selamat sore, Siti" },
  { name: "Al Farisi", greeting: "Selamat sore, Al Farisi" },
  { name: "Ni. Luh Ayu", greeting: "Selamat sore, Ni. Luh Ayu" },
])("greets $name with $greeting", async ({ name, greeting }) => {
  setClock("16:00");
  apiServer.use(http.get("/api/staff/:staffId", () => ok(staff({ name }))));
  renderApp("/");

  expect(
    await screen.findByRole("heading", { level: 1, name: greeting }),
  ).toBeInTheDocument();
});
