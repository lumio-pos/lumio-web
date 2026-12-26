import { screen } from "@testing-library/react";
import type { ComponentProps } from "react";
import { defineMessage } from "react-intl";
import { expect, test } from "vitest";
import { ApiError, type ErrorCode } from "../lib/api/request.ts";
import { subscriptions } from "../testing/billing.ts";
import { renderPart } from "../testing/render-part.tsx";
import { session } from "../testing/session.ts";
import { SaveFailed } from "./save-failed.tsx";

const refusal = (status: number, code: ErrorCode, retryAfterSeconds?: number) =>
  new ApiError(
    status,
    [{ code, field: "_root", message: "Not for people." }],
    retryAfterSeconds,
  );

function renderBanner(props: Partial<ComponentProps<typeof SaveFailed>>) {
  renderPart(
    <SaveFailed
      error={null}
      session={session()}
      title="Outlet belum tersimpan"
      {...props}
    />,
  );
  return screen.queryByRole("alert");
}

test.each<[number, ErrorCode, string]>([
  [
    403,
    "E-110011",
    "Peranmu tidak lagi bisa melakukan ini. Minta pemilik usaha mengubah peranmu, lalu coba lagi.",
  ],
  [
    403,
    "E-180002",
    "Akses outletmu tidak cukup untuk ini. Minta pemilik usaha mengubahnya, lalu coba lagi.",
  ],
  [403, "E-110007", "Coba sekali lagi."],
  [404, "E-180001", "Data ini tidak ditemukan lagi."],
])("says why under the title: %i %s", (status, code, text) => {
  expect(renderBanner({ error: refusal(status, code) })).toHaveTextContent(
    `Outlet belum tersimpan${text}`,
  );
});

test.each([
  [["billing.view"], "Langganan berhenti. Bayar tagihan untuk mengubah data."],
  [[], "Minta pemilik membayar langganan."],
] as const)(
  "tells a role with %j what to do about the subscription, before the session knows",
  (permissions, text) => {
    const error = refusal(403, "E-100010");

    expect(
      renderBanner({
        error,
        session: session({ permissions: [...permissions] }),
      }),
    ).toHaveTextContent(`Outlet belum tersimpan${text}`);
  },
);

test.each([
  [
    ["billing.view"],
    "Usahamu dihentikan oleh Lumio. Hubungi Lumio untuk mengubah data.",
  ],
  [[], "Minta pemilik menghubungi Lumio."],
] as const)(
  "tells a role with %j of a suspended business to contact Lumio",
  (permissions, text) => {
    expect(
      renderBanner({
        error: refusal(403, "E-100010"),
        session: session({
          permissions: [...permissions],
          subscriptionStatus: subscriptions.suspended.status,
        }),
      }),
    ).toHaveTextContent(`Outlet belum tersimpan${text}`);
  },
);

test("the words of the form win", () => {
  const messages = { "E-110011": "Peranmu tidak lagi bisa menambah outlet." };

  expect(
    renderBanner({ error: refusal(403, "E-110011"), messages }),
  ).toHaveTextContent(
    "Outlet belum tersimpanPeranmu tidak lagi bisa menambah outlet.",
  );
});

test("a record that is there with earlier input has no title that denies it", () => {
  const banner = renderBanner({ error: refusal(409, "E-100009") });

  expect(banner).toHaveTextContent(
    /^Data ini sudah tersimpan dengan isian sebelumnya\. Tutup, lalu ubah dari daftar\.$/,
  );
});

test.each<[string, Error, string]>([
  [
    "no answer",
    new ApiError(null),
    "Tidak bisa terhubung ke Lumio. Cek internetmu, lalu coba lagi.",
  ],
  [
    "a code that nobody knows",
    refusal(409, "E-160004"),
    "Halaman ini bermasalah. Muat ulang, lalu coba lagi.",
  ],
  [
    "a bug of the app",
    new TypeError("x is undefined"),
    "Lumio sedang ada gangguan. Coba lagi beberapa menit lagi.",
  ],
])("%s is told as everywhere", (_failure, error, text) => {
  expect(renderBanner({ error })?.textContent).toBe(text);
});

test("a form can say in its own words how long to wait", () => {
  const rateLimitMessage = defineMessage<{ minutes: number }>({
    id: "test.tooMany",
    defaultMessage: "Terlalu banyak percobaan. Tunggu {minutes} menit.",
  });

  const banner = renderBanner({
    error: refusal(429, "E-100007", 700),
    rateLimitMessage,
  });

  expect(banner?.textContent).toBe(
    "Terlalu banyak percobaan. Tunggu 12 menit.",
  );
});

test("says nothing before a failure", () => {
  expect(renderBanner({})).toBeNull();
});
