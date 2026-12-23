import { act, cleanup, render, screen } from "@testing-library/react";
import type { ComponentProps } from "react";
import { defineMessages } from "react-intl";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { StatusBanner } from "../../../components/ui/status-banner/status-banner.tsx";
import { ApiError, type ErrorCode } from "../../../lib/api/request.ts";
import { createQueryClient } from "../../../lib/query-client.ts";
import { Providers } from "../../../providers.tsx";
import { FailureBanner } from "./failure-banner.tsx";

const messages = defineMessages<{ tooMany: { minutes: number } }>({
  tooMany: {
    id: "test.tooMany",
    defaultMessage: "Terlalu banyak percobaan. Tunggu {minutes} menit.",
  },
});

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

const pass = (ms: number) => {
  act(() => {
    vi.advanceTimersByTime(ms);
  });
};

function apiError(status: number, code: ErrorCode, retryAfterSeconds?: number) {
  const detail = { code, field: "_root", message: "Not for people." };
  return new ApiError(status, [detail], retryAfterSeconds);
}

function renderBanner(
  error: Error | null,
  rateLimitMessage?: typeof messages.tooMany,
) {
  const banner = (shown: Error | null) => (
    <Providers queryClient={queryClient}>
      <FailureBanner error={shown} rateLimitMessage={rateLimitMessage} />
    </Providers>
  );
  const queryClient = createQueryClient();
  const { rerender } = render(banner(error));
  return { show: (next: Error | null) => rerender(banner(next)) };
}

const outage = "Lumio sedang ada gangguan. Coba lagi beberapa menit lagi.";
const brokenPage = "Halaman ini bermasalah. Muat ulang, lalu coba lagi.";

type Tone = ComponentProps<typeof StatusBanner>["tone"];

function expectBanner(tone: Tone, text: string) {
  const { outerHTML } = screen.getByRole("alert");
  cleanup();
  render(<StatusBanner tone={tone}>{text}</StatusBanner>);
  expect(outerHTML).toBe(screen.getByRole("alert").outerHTML);
}

test.each<[string, Error, Tone, string]>([
  [
    "no answer",
    new ApiError(null),
    "warning",
    "Tidak bisa terhubung ke Lumio. Cek internetmu, lalu coba lagi.",
  ],
  [
    "a busy server",
    apiError(429, "E-110009"),
    "warning",
    "Server sedang sibuk. Coba lagi sebentar.",
  ],
  [
    "too many requests",
    apiError(429, "E-100007", 480),
    "warning",
    "Terlalu sering. Coba lagi dalam 8 menit.",
  ],
  ["500", apiError(500, "E-100001"), "warning", outage],
  ["503", apiError(503, "E-100004"), "warning", outage],
  ["a proxy error", new ApiError(522), "warning", outage],
  ["a 200 that cannot be read", new ApiError(200), "warning", outage],
  ["a 404 that cannot be read", new ApiError(404), "warning", outage],
  ["a bug of the app", new TypeError("x is undefined"), "warning", outage],
  ["403 E-110007", apiError(403, "E-110007"), "error", brokenPage],
  ["400 E-100005", apiError(400, "E-100005"), "error", brokenPage],
  ["a code nobody expects", apiError(409, "E-160001"), "error", brokenPage],
])("tells what to do after %s", (_failure, error, tone, text) => {
  renderBanner(error);

  expectBanner(tone, text);
});

test.each([
  [1, 1],
  [60, 1],
  [61, 2],
  [720, 12],
  [undefined, 1],
])("rounds a wait of %s seconds up to %i minutes", (seconds, minutes) => {
  renderBanner(apiError(429, "E-100007", seconds));

  expect(screen.getByRole("alert")).toHaveTextContent(
    `Terlalu sering. Coba lagi dalam ${minutes} menit.`,
  );
});

test("takes the text of the page for too many requests", () => {
  renderBanner(apiError(429, "E-100007", 480), messages.tooMany);

  expect(screen.getByRole("alert")).toHaveTextContent(
    "Terlalu banyak percobaan. Tunggu 8 menit.",
  );
});

test.each([
  [90, 90_000],
  [undefined, 60_000],
])("goes away when a wait of %s seconds is over", (seconds, waitMs) => {
  const { show } = renderBanner(apiError(429, "E-100007", seconds));

  pass(waitMs - 1);
  expect(screen.getByRole("alert")).toBeInTheDocument();
  pass(1);
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();

  show(apiError(429, "E-100007", seconds));
  expect(screen.getByRole("alert")).toBeInTheDocument();
});

test("goes away after a wait that ended while the computer slept", () => {
  renderBanner(apiError(429, "E-100007", 480));

  // The clock goes on while no timer fires.
  vi.setSystemTime(Date.now() + 3_600_000);
  pass(1000);

  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
});

test("the wait of an older failure does not take a newer one away", () => {
  const { show } = renderBanner(apiError(429, "E-100007", 60));
  pass(30_000);

  show(null);
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  show(apiError(503, "E-100004"));
  pass(3_600_000);

  expect(screen.getByRole("alert")).toHaveTextContent(outage);
});

test("the wait of an older failure does not bring a newer one back", () => {
  const { show } = renderBanner(apiError(429, "E-100007", 90));
  // Half a second, so that the two waits never end in the same tick.
  pass(500);

  show(null);
  show(apiError(429, "E-100007", 60));
  pass(89_500);

  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
});
