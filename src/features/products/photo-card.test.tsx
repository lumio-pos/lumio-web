import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import type { UserEvent } from "@testing-library/user-event";
import { delay, http, HttpResponse } from "msw";
import { expect, onTestFinished, test, vi } from "vitest";
import type { ItemPhoto } from "../../lib/api/generated/model/index.valibot.ts";
import type { ErrorCode } from "../../lib/api/request.ts";
import { apiServer, fail } from "../../testing/api-server.ts";
import { hold } from "../../testing/hold.ts";
import {
  openProducts,
  photoFile,
  pickPhoto,
} from "../../testing/open-products.ts";
import { without } from "../../testing/permissions.ts";
import { milkCoffee, newPhoto, readyPhoto } from "../../testing/products.ts";

const url = `/products/${milkCoffee.id}`;
const photoUrl = "/api/items/:itemId/photo";

const card = () => screen.getByRole("region", { name: "Foto" });
const button = (name: string) => screen.getByRole("button", { name });
const field = (name: string) => screen.getByRole("textbox", { name });
const picture = () =>
  within(card()).getByRole("img", { name: milkCoffee.name });

/** Opens the page of a product with this photo. */
async function openPhoto(
  photo: ItemPhoto | null,
  options: Parameters<typeof openProducts>[1] = {},
) {
  const stored = { ...milkCoffee, photo };
  const page = openProducts(url, { products: [stored], ...options });
  // The card is there before the product is.
  await screen.findByRole("textbox", { name: "Nama produk" });
  return { ...page, stored };
}

/** Goes to the list with the link above the title. */
const leave = (user: UserEvent) =>
  user.click(screen.getByRole("link", { name: "Produk", current: false }));

/** Drops a file, which no list of accepted types holds back. */
function dropPhoto(file: File) {
  const dataTransfer = { types: ["Files"], files: [file] };
  const target = screen.getByText(/Seret foto ke sini|Foto sedang/);
  fireEvent.dragOver(target, { dataTransfer });
  fireEvent.drop(target, { dataTransfer });
}

test("shows the largest picture that the API has made", async () => {
  await openPhoto(readyPhoto);

  expect(picture()).toHaveAttribute(
    "src",
    "https://photos.example/es-kopi-320.jpg",
  );
  expect(button("Ganti foto")).toBeEnabled();
  expect(button("Hapus foto")).toBeEnabled();
});

test("a photo that is being made appears by itself", async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true, now: Date.now() });
  onTestFinished(() => {
    vi.useRealTimers();
  });
  const { stored, changeElsewhere } = await openPhoto(newPhoto);
  expect(card()).toHaveTextContent(
    "Foto sedang diprosesKasir menerima foto ini setelah selesai.",
  );

  changeElsewhere({ ...stored, photo: readyPhoto });
  await vi.advanceTimersByTimeAsync(20_000);

  await waitFor(() => expect(picture()).toBeInTheDocument());
});

test("the wait for a photo ends after five minutes", async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true, now: Date.now() });
  onTestFinished(() => {
    vi.useRealTimers();
  });
  const { asked, untilIdle } = await openPhoto(newPhoto);
  await untilIdle();
  asked.length = 0;

  await vi.advanceTimersByTimeAsync(30 * 60 * 1000);

  const reads = asked.filter((address) => address.endsWith(milkCoffee.id));
  expect(reads).toHaveLength(15);
});

test("a tab that nobody sees does not ask for the photo", async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true, now: Date.now() });
  const visibility = vi.spyOn(document, "visibilityState", "get");
  onTestFinished(() => {
    visibility.mockRestore();
    vi.useRealTimers();
  });
  const { asked, untilIdle } = await openPhoto(newPhoto);
  await untilIdle();
  asked.length = 0;

  visibility.mockReturnValue("hidden");
  await vi.advanceTimersByTimeAsync(60_000);

  expect(asked).toEqual([]);
});

test("a photo that cannot be used says so and can be replaced", async () => {
  const { user, sentPhotos } = await openPhoto({
    ...readyPhoto,
    status: "failed",
    thumbnails: [],
  });
  expect(card()).toHaveTextContent("Foto tidak bisa diprosesPilih foto lain.");

  await pickPhoto(user, photoFile());

  expect(await screen.findByText("Foto sedang diproses")).toBeInTheDocument();
  expect(sentPhotos).toEqual(["image/jpeg"]);
});

test("a photo is stored at once, and what is typed waits for its button", async () => {
  const { user, sent, sentPhotos } = await openPhoto(null);
  expect(card()).toHaveTextContent(
    "Seret foto ke siniJPG, PNG, atau WebP. Maks. 5 MB.",
  );
  await user.clear(field("Harga"));
  await user.type(field("Harga"), "24000");

  await pickPhoto(user, photoFile({ type: "image/png" }));

  expect(await screen.findByText("Foto disimpan")).toBeInTheDocument();
  expect(sentPhotos).toEqual(["image/png"]);
  expect(card()).toHaveTextContent("Foto sedang diproses");
  expect(button("Ganti foto")).toBeInTheDocument();
  expect(field("Harga")).toHaveValue("Rp\u00a024.000");
  expect(sent).toEqual([]);
});

test("the photo can be taken away", async () => {
  const { user, sentPhotos } = await openPhoto(readyPhoto);

  await user.click(button("Hapus foto"));

  expect(await screen.findByText("Foto dihapus")).toBeInTheDocument();
  expect(button("Pilih file")).toHaveFocus();
  expect(sentPhotos).toEqual([null]);
});

test("a new photo waits until the old one is gone", async () => {
  const { user, sentPhotos } = await openPhoto(readyPhoto);
  apiServer.use(
    // Slower than the upload. After that the API of the test answers.
    http.delete(photoUrl, async () => {
      await delay(100);
    }),
  );

  await user.click(button("Hapus foto"));
  await pickPhoto(user, photoFile());

  await waitFor(() => expect(sentPhotos).toEqual([null, "image/jpeg"]));
  expect(await screen.findByText("Foto sedang diproses")).toBeInTheDocument();
});

test("a second photo cannot be dropped while one is being sent", async () => {
  const { sentPhotos } = await openPhoto(null);
  const { released, release } = hold();
  // After that the API of the test answers.
  apiServer.use(http.put(photoUrl, () => released, { once: true }));
  dropPhoto(photoFile());
  await screen.findByText("Foto sedang dikirim");

  dropPhoto(photoFile({ type: "image/png" }));
  release();

  expect(await screen.findByText("Foto disimpan")).toBeInTheDocument();
  expect(sentPhotos).toEqual(["image/jpeg"]);
});

test("a photo is still stored when the person goes on meanwhile", async () => {
  const { user, router, sentPhotos } = await openPhoto(null);
  const { released, release } = hold();
  // After that the API of the test answers.
  apiServer.use(http.put(photoUrl, () => released, { once: true }));
  dropPhoto(photoFile());
  await screen.findByText("Foto sedang dikirim");
  expect(button("Hapus foto")).toBeDisabled();

  await leave(user);
  await waitFor(() => expect(router.state.location.href).toBe("/products"));
  release();

  await waitFor(() => expect(sentPhotos).toEqual(["image/jpeg"]));
});

test("why a photo failed is forgotten when the person leaves", async () => {
  const { user } = await openPhoto(null);
  apiServer.use(http.put(photoUrl, () => fail(503, "E-210019")));
  dropPhoto(photoFile());
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Foto belum tersimpan",
  );

  await leave(user);
  await user.click(await screen.findByRole("link", { name: milkCoffee.name }));

  expect(await screen.findByText("Seret foto ke sini")).toBeInTheDocument();
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
});

test("a photo that fails after the person left says so when they come back", async () => {
  const { user } = await openPhoto(null);
  const { released, release } = hold();
  apiServer.use(
    http.put(photoUrl, async () => {
      await released;
      return fail(503, "E-210019");
    }),
  );
  dropPhoto(photoFile());
  await screen.findByText("Foto sedang dikirim");

  await leave(user);
  release();
  await user.click(await screen.findByRole("link", { name: milkCoffee.name }));

  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Foto belum tersimpan",
  );
});

test.each<[string, Parameters<typeof photoFile>[0], string]>([
  ["another type", { type: "image/heic" }, "Pakai foto JPG, PNG, atau WebP."],
  [
    "a byte over 5 MB",
    { bytes: 5 * 1024 * 1024 + 1 },
    "Foto terlalu besar. Pakai file maksimal 5 MB.",
  ],
  [
    "more than 16 megapixels",
    { size: { width: 4097, height: 4096 } },
    "Ukuran foto terlalu besar. Pakai foto maksimal 16 megapiksel dan 8.000 piksel per sisi.",
  ],
  [
    "a side over 8,000 pixels",
    { size: { width: 100, height: 8001 } },
    "Ukuran foto terlalu besar. Pakai foto maksimal 16 megapiksel dan 8.000 piksel per sisi.",
  ],
  [
    "no picture in it",
    { size: null },
    "File ini bukan foto yang bisa dibaca. Pilih foto lain.",
  ],
])("a file with %s is refused before it is sent", async (_, file, reason) => {
  const { user, sentPhotos } = await openPhoto(null);

  dropPhoto(photoFile(file));

  expect(await screen.findByRole("alert")).toHaveTextContent(
    `Foto belum tersimpan${reason}`,
  );
  expect(sentPhotos).toEqual([]);

  // The largest that the API takes.
  const size = { width: 4096, height: 4096 };
  await pickPhoto(user, photoFile({ bytes: 5 * 1024 * 1024, size }));
  await waitFor(() => expect(sentPhotos).toHaveLength(1));
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
});

test.each<[number, ErrorCode, string]>([
  [415, "E-210010", "Pakai foto JPG, PNG, atau WebP."],
  [413, "E-100006", "Foto terlalu besar. Pakai file maksimal 5 MB."],
  [400, "E-210011", "File ini bukan foto yang bisa dibaca. Pilih foto lain."],
  [
    400,
    "E-210018",
    "Ukuran foto terlalu besar. Pakai foto maksimal 16 megapiksel dan 8.000 piksel per sisi.",
  ],
  [503, "E-210019", "Foto belum bisa disimpan sekarang. Coba lagi nanti."],
  [
    403,
    "E-180002",
    "Produk berlaku di semua outlet, jadi hanya bisa diubah oleh orang yang mengelola semua outlet.",
  ],
])(
  "a %i with %s says why and keeps the photo",
  async (status, code, reason) => {
    const { user } = await openPhoto(readyPhoto);
    apiServer.use(http.put(photoUrl, () => fail(status, code)));

    await pickPhoto(user, photoFile());

    expect(await screen.findByRole("alert")).toHaveTextContent(
      `Foto belum tersimpan${reason}`,
    );
    expect(picture()).toBeInTheDocument();
  },
);

test("a photo over the limit of uploads at once can be sent again soon", async () => {
  const { user, sentPhotos } = await openPhoto(null);
  apiServer.use(
    http.put(photoUrl, () => fail(503, "E-210019", { retryAfterSeconds: 30 }), {
      once: true,
    }),
  );
  await pickPhoto(user, photoFile());
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Foto belum tersimpanFoto lain masih dikirim. Coba lagi sebentar lagi.",
  );

  await pickPhoto(user, photoFile());

  expect(await screen.findByText("Foto disimpan")).toBeInTheDocument();
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  expect(sentPhotos).toHaveLength(1);
});

test("after a lost answer the photo can be sent again", async () => {
  const { user, sentPhotos } = await openPhoto(null);
  apiServer.use(http.put(photoUrl, () => HttpResponse.error(), { once: true }));
  await pickPhoto(user, photoFile());
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Tidak bisa terhubung ke Lumio. Cek internetmu, lalu coba lagi.",
  );

  await pickPhoto(user, photoFile());

  expect(await screen.findByText("Foto disimpan")).toBeInTheDocument();
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  expect(sentPhotos).toHaveLength(1);
});

test("a removal that fails says so and keeps the photo", async () => {
  const { user } = await openPhoto(readyPhoto);
  apiServer.use(http.delete(photoUrl, () => fail(403, "E-110011")));

  await user.click(button("Hapus foto"));

  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Foto belum dihapus",
  );
  expect(picture()).toBeInTheDocument();
});

test("a role that may not change products sees the photo only", async () => {
  const user = { permissions: without("catalogue.manage") };
  await openPhoto(readyPhoto, { user });

  expect(picture()).toBeInTheDocument();
  expect(within(card()).queryByRole("button")).not.toBeInTheDocument();
});

test("without a photo that role sees that there is none", async () => {
  const user = { permissions: without("catalogue.manage") };
  await openPhoto(null, { user });

  expect(card()).toHaveTextContent("Belum ada foto.");
  expect(within(card()).queryByRole("button")).not.toBeInTheDocument();
});

test("in a business that may only read no photo can be chosen", async () => {
  const { sentPhotos } = await openPhoto(null, { isReadOnly: true });
  expect(button("Pilih file")).toBeDisabled();

  dropPhoto(photoFile());

  expect(sentPhotos).toEqual([]);
  expect(card()).toHaveTextContent("Seret foto ke sini");
});
