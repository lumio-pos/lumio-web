import { screen, waitFor, within } from "@testing-library/react";
import { http } from "msw";
import { expect, onTestFinished, test, vi } from "vitest";
import { apiServer, fail, ok } from "../../testing/api-server.ts";
import { hold } from "../../testing/hold.ts";
import { now } from "../../testing/now.ts";
import { kemang, sudirman } from "../../testing/outlets.ts";
import { allPermissions, without } from "../../testing/permissions.ts";
import { session } from "../../testing/session.ts";
import { openPayments } from "../../testing/settings.ts";
import {
  bcaCard,
  bcaQris,
  bcaTransfer,
  cash,
  shopQris,
  tender,
} from "../../testing/tenders.ts";

const button = (name: string) => screen.getByRole("button", { name });
const checkbox = (name: string) => screen.getByRole("checkbox", { name });
const outletField = () => screen.queryByRole("button", { name: /Outlet$/ });
const title = () => screen.getByRole("heading", { name: "Di outlet" });
const namesIn = (part: HTMLElement) =>
  within(part)
    .getAllByRole("checkbox")
    .map((box) => box.closest("label")?.textContent);
const order = () =>
  namesIn(screen.getByRole("list", { name: "Urutan di kasir" }));
const others = () =>
  namesIn(screen.getByRole("group", { name: "Belum dipakai di outlet ini" }));
const findOrder = async () => {
  await screen.findByRole("list", { name: "Urutan di kasir" });
  return order();
};

const listPath = "/api/outlets/:outletId/tenders";
/**
 * The next save is stored, its answer gets lost, and from then on the list
 * cannot be read until `comeBack`.
 */
function loseAnswer(store: () => void) {
  let isOffline = false;
  apiServer.use(
    http.get(listPath, () => (isOffline ? fail(400, "E-100008") : undefined)),
    http.put(
      listPath,
      () => {
        isOffline = true;
        store();
        return Response.error();
      },
      { once: true },
    ),
  );
  return {
    comeBack: () => {
      isOffline = false;
    },
  };
}

const atSudirman = [bcaQris, cash, bcaCard];

function openOne(changes: Parameters<typeof openPayments>[0] = {}) {
  return openPayments({ accepted: [[sudirman, atSudirman]], ...changes });
}
function openTwo(changes: Parameters<typeof openPayments>[0] = {}) {
  return openPayments({
    accepted: [
      [sudirman, atSudirman],
      [kemang, [cash]],
    ],
    ...changes,
  });
}

test("shows the methods of the outlet in the order of the till, the others below", async () => {
  openOne();

  expect(await findOrder()).toEqual(["QRIS BCA", "Tunai", "BCA EDC"]);
  expect(others()).toEqual(["QRIS statis toko", "Transfer BCA"]);
  expect(checkbox("QRIS BCA")).toBeChecked();
  expect(checkbox("Transfer BCA")).not.toBeChecked();
  expect(
    screen.queryByRole("button", { name: "Batal" }),
  ).not.toBeInTheDocument();
});

test("saves the order as it stands", async () => {
  const { user, replaced } = openOne();
  await findOrder();

  await user.click(button("Turunkan QRIS BCA"));
  await user.click(button("Naikkan BCA EDC"));
  expect(order()).toEqual(["Tunai", "BCA EDC", "QRIS BCA"]);
  expect(
    screen.getByText("Urutan berubah dan belum disimpan."),
  ).toBeInTheDocument();
  await user.click(button("Simpan"));

  expect(
    await screen.findByText("Metode bayar Kopi Senja · Sudirman tersimpan"),
  ).toBeInTheDocument();
  expect(replaced).toEqual([[cash.id, bcaCard.id, bcaQris.id]]);
  expect(order()).toEqual(["Tunai", "BCA EDC", "QRIS BCA"]);
  expect(
    screen.queryByText("Urutan berubah dan belum disimpan."),
  ).not.toBeInTheDocument();
});

test("a tick puts a method last, taking it away puts it below", async () => {
  const { user, replaced } = openOne();
  await findOrder();

  await user.click(checkbox("Transfer BCA"));
  expect(order()).toEqual(["QRIS BCA", "Tunai", "BCA EDC", "Transfer BCA"]);
  expect(checkbox("Transfer BCA")).toHaveFocus();
  expect(
    screen.getByText("Pilihan berubah dan belum disimpan."),
  ).toBeInTheDocument();

  await user.keyboard(" ");
  expect(others()).toEqual(["QRIS statis toko", "Transfer BCA"]);
  expect(checkbox("Transfer BCA")).toHaveFocus();
  expect(
    screen.queryByText("Pilihan berubah dan belum disimpan."),
  ).not.toBeInTheDocument();

  await user.click(checkbox("QRIS BCA"));
  await user.click(button("Simpan"));
  await waitFor(() => expect(replaced).toEqual([[cash.id, bcaCard.id]]));
});

test("cash cannot go, but it can stand anywhere", async () => {
  const { user } = openOne();
  await findOrder();

  await user.click(checkbox("Tunai"));
  expect(checkbox("Tunai")).toBeChecked();

  await user.click(button("Naikkan Tunai"));
  expect(order()).toEqual(["Tunai", "QRIS BCA", "BCA EDC"]);
});

test("Batal brings the saved list back and leaves the focus in the card", async () => {
  const { user, replaced } = openOne();
  await findOrder();
  await user.click(button("Naikkan Tunai"));
  await user.click(checkbox("Transfer BCA"));

  await user.click(button("Batal"));

  expect(order()).toEqual(["QRIS BCA", "Tunai", "BCA EDC"]);
  expect(title()).toHaveFocus();
  await user.click(button("Simpan"));
  expect(
    await screen.findByText("Metode bayar Kopi Senja · Sudirman tersimpan"),
  ).toBeInTheDocument();
  expect(replaced).toEqual([[bcaQris.id, cash.id, bcaCard.id]]);
});

test("a method that was turned off meanwhile drops out by name, and the rest stays", async () => {
  const { user, replaced, meanwhile } = openOne();
  await findOrder();
  await user.click(checkbox("Transfer BCA"));
  await user.click(button("Naikkan Transfer BCA"));
  meanwhile.turnOff(bcaCard);

  await user.click(button("Simpan"));

  const alert = await screen.findByRole("alert");
  expect(alert).toHaveTextContent("Urutan belum tersimpan");
  expect(alert).toHaveTextContent(
    "BCA EDC baru saja dinonaktifkan di semua outlet, jadi dikeluarkan dari daftar ini. Periksa urutannya, lalu simpan lagi.",
  );
  expect(order()).toEqual(["QRIS BCA", "Tunai", "Transfer BCA"]);
  expect(others()).toEqual(["QRIS statis toko"]);

  // The banner does not move the rows away under the pointer.
  await user.click(button("Naikkan Tunai"));
  expect(screen.getByRole("alert")).toBeInTheDocument();
  await user.click(button("Simpan"));
  await waitFor(() =>
    expect(replaced.at(-1)).toEqual([cash.id, bcaQris.id, bcaTransfer.id]),
  );
  await waitFor(() =>
    expect(screen.queryByRole("alert")).not.toBeInTheDocument(),
  );
});

test("names every method that was turned off in the table of the business", async () => {
  const { user, meanwhile } = openOne();
  await findOrder();
  await user.click(button("Naikkan Tunai"));
  meanwhile.turnOff(bcaQris);

  await user.click(button("Aksi untuk BCA EDC"));
  await user.click(screen.getByRole("menuitem", { name: "Nonaktifkan" }));
  await user.click(button("Nonaktifkan"));

  expect(await screen.findByRole("alert")).toHaveTextContent(
    "QRIS BCA dan BCA EDC baru saja dinonaktifkan di semua outlet",
  );
  expect(order()).toEqual(["Tunai"]);
});

test("says that the methods changed when none of them can be named", async () => {
  const { user } = openOne();
  await findOrder();
  await user.click(button("Naikkan Tunai"));
  apiServer.use(
    http.put(listPath, () => fail(400, "E-140005", { field: "tenderIds" })),
  );

  await user.click(button("Simpan"));

  const alert = await screen.findByRole("alert");
  expect(alert).toHaveTextContent("Urutan belum tersimpan");
  expect(alert).toHaveTextContent(
    "Metode bayar usaha baru saja berubah. Periksa daftarnya, lalu simpan lagi.",
  );
  expect(order()).toEqual(["Tunai", "QRIS BCA", "BCA EDC"]);
});

test("a method that is on again is ticked in no outlet", async () => {
  const { user } = openOne();
  await findOrder();
  const choose = async (action: string) => {
    await user.click(button("Aksi untuk BCA EDC"));
    await user.click(screen.getByRole("menuitem", { name: action }));
  };
  await choose("Nonaktifkan");
  await user.click(button("Nonaktifkan"));
  await screen.findByText("BCA EDC dinonaktifkan");
  await waitFor(() => expect(order()).toEqual(["QRIS BCA", "Tunai"]));
  expect(others()).toEqual(["QRIS statis toko", "Transfer BCA"]);

  await choose("Aktifkan");

  await waitFor(() => expect(others()).toContain("BCA EDC"));
  expect(order()).toEqual(["QRIS BCA", "Tunai"]);
});

test("a method that somebody else added meanwhile is not lost", async () => {
  const { user, replaced, meanwhile } = openOne();
  await findOrder();
  await user.click(button("Naikkan Tunai"));
  meanwhile.accept(sudirman, shopQris);

  await user.click(button("Simpan"));

  await waitFor(() =>
    expect(replaced).toEqual([[cash.id, bcaQris.id, bcaCard.id, shopQris.id]]),
  );
  await waitFor(() =>
    expect(order()).toEqual([
      "Tunai",
      "QRIS BCA",
      "BCA EDC",
      "QRIS statis toko",
    ]),
  );
});

test("a person of some outlets sets the own ones", async () => {
  const { user, replaced } = openOne({ hasAllOutlets: false });
  await findOrder();
  await waitFor(() =>
    expect(
      screen.queryByRole("button", { name: "Tambah metode bayar" }),
    ).not.toBeInTheDocument(),
  );

  await user.click(checkbox("Transfer BCA"));
  await user.click(button("Simpan"));

  await waitFor(() =>
    expect(replaced).toEqual([
      [bcaQris.id, cash.id, bcaCard.id, bcaTransfer.id],
    ]),
  );
});

test("nothing can be changed, left or sent twice while it is saved", async () => {
  const { user, router } = openOne();
  await findOrder();
  await user.click(button("Naikkan Tunai"));
  const { released, release } = hold();
  let sent = 0;
  apiServer.use(
    http.put("/api/outlets/:outletId/tenders", async () => {
      sent += 1;
      await released;
      return ok([cash, bcaQris, bcaCard]);
    }),
  );

  await user.click(button("Simpan"));
  await waitFor(() => expect(sent).toBe(1));
  await user.click(screen.getByRole("button", { name: /Simpan/ }));
  await user.click(checkbox("Transfer BCA"));
  expect(button("Turunkan Tunai")).toBeDisabled();
  expect(button("Batal")).toBeDisabled();
  expect(checkbox("Transfer BCA")).not.toBeChecked();
  await user.click(screen.getByRole("link", { name: "Usaha" }));
  expect(router.state.location.pathname).toBe("/settings/payments");
  release();

  expect(
    await screen.findByText("Metode bayar Kopi Senja · Sudirman tersimpan"),
  ).toBeInTheDocument();
  expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
  expect(sent).toBe(1);
});

test("everything that was changed stays after a failure", async () => {
  const { user, replaced } = openOne();
  await findOrder();
  await user.click(button("Naikkan Tunai"));
  apiServer.use(
    http.put("/api/outlets/:outletId/tenders", () => Response.error(), {
      once: true,
    }),
  );

  await user.click(button("Simpan"));

  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Tidak bisa terhubung ke Lumio.",
  );
  expect(order()).toEqual(["Tunai", "QRIS BCA", "BCA EDC"]);
  await user.click(button("Simpan"));
  await waitFor(() =>
    expect(replaced).toEqual([[cash.id, bcaQris.id, bcaCard.id]]),
  );
  await waitFor(() =>
    expect(screen.queryByRole("alert")).not.toBeInTheDocument(),
  );
});

test("a list that was saved without an answer is no change any more", async () => {
  const { user } = openOne();
  await findOrder();
  await user.click(button("Naikkan Tunai"));
  apiServer.use(
    http.put("/api/outlets/:outletId/tenders", () => {
      apiServer.use(
        http.get("/api/outlets/:outletId/tenders", () =>
          ok([cash, bcaQris, bcaCard], { total: 3 }),
        ),
      );
      return Response.error();
    }),
  );

  await user.click(button("Simpan"));

  expect(await screen.findByRole("alert")).toBeInTheDocument();
  await waitFor(() =>
    expect(
      screen.queryByText("Urutan berubah dan belum disimpan."),
    ).not.toBeInTheDocument(),
  );
  expect(order()).toEqual(["Tunai", "QRIS BCA", "BCA EDC"]);
});

test.each([
  ["the list is read again", true],
  ["no read follows", false],
])(
  "what a lost answer has stored can be taken out when %s",
  async (_when, isBack) => {
    const { user, replaced, meanwhile, untilIdle } = openOne();
    await findOrder();
    const { comeBack } = loseAnswer(() => {
      meanwhile.accept(sudirman, bcaTransfer);
      if (isBack) comeBack();
    });
    await user.click(checkbox("Transfer BCA"));
    await user.click(button("Simpan"));
    await screen.findByRole("alert");
    await untilIdle();
    comeBack();

    await user.click(checkbox("Transfer BCA"));
    await user.click(checkbox("QRIS statis toko"));
    await user.click(button("Simpan"));

    await screen.findByText("Metode bayar Kopi Senja · Sudirman tersimpan");
    expect(replaced).toEqual([[bcaQris.id, cash.id, bcaCard.id, shopQris.id]]);
    expect(others()).toEqual(["Transfer BCA"]);
  },
);

test("the list that Batal brought back goes out again after a lost answer", async () => {
  const { user, replaced, meanwhile, untilIdle } = openOne();
  await findOrder();
  const { comeBack } = loseAnswer(() =>
    meanwhile.accept(sudirman, bcaTransfer),
  );
  await user.click(checkbox("Transfer BCA"));
  await user.click(button("Simpan"));
  await screen.findByRole("alert");
  await untilIdle();
  comeBack();

  await user.click(button("Batal"));
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  await user.click(button("Simpan"));

  await screen.findByText("Metode bayar Kopi Senja · Sudirman tersimpan");
  expect(replaced).toEqual([[bcaQris.id, cash.id, bcaCard.id]]);
  expect(order()).toEqual(["QRIS BCA", "Tunai", "BCA EDC"]);
});

test("a role that lost the right keeps its list and can try again", async () => {
  const { user, untilIdle } = openOne();
  await findOrder();
  await user.click(checkbox("Transfer BCA"));
  apiServer.use(
    http.put(listPath, () => fail(403, "E-110011")),
    http.get("/api/auth/get-session", () =>
      ok(
        session({
          permissions: without("tenders.manage"),
          outletIds: [sudirman.id],
        }),
      ),
    ),
  );

  await user.click(button("Simpan"));

  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Isianmu tetap ada di sini.",
  );
  await untilIdle();
  expect(
    screen.queryByRole("button", { name: "Tambah metode bayar" }),
  ).not.toBeInTheDocument();
  expect(checkbox("Transfer BCA")).toBeChecked();
  expect(button("Simpan")).toBeInTheDocument();
});

test("Batal takes the refusal away with the changes", async () => {
  const { user } = openOne();
  await findOrder();
  await user.click(checkbox("Transfer BCA"));
  apiServer.use(http.put(listPath, () => fail(409, "E-180004")));
  await user.click(button("Simpan"));
  await screen.findByRole("alert");

  await user.click(button("Batal"));

  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  expect(order()).toEqual(["QRIS BCA", "Tunai", "BCA EDC"]);
});

test("an outlet that was archived meanwhile stays until its changes are dropped", async () => {
  const { user, untilIdle } = openTwo();
  await findOrder();
  await user.click(checkbox("Transfer BCA"));
  apiServer.use(
    http.put(listPath, () => fail(409, "E-180004")),
    http.get("/api/outlets", () =>
      ok([{ ...kemang, isActive: false }, sudirman], { total: 2 }),
    ),
  );

  await user.click(button("Simpan"));

  const alert = await screen.findByRole("alert");
  expect(alert).toHaveTextContent("Urutan belum tersimpan");
  expect(alert).toHaveTextContent(
    "Outlet ini sudah diarsipkan, jadi pengaturannya tidak bisa diubah.",
  );
  await untilIdle();
  expect(outletField()).toHaveTextContent("Kopi Senja · Kemang");
  expect(order()).toEqual(["Tunai", "Transfer BCA"]);

  await user.click(button("Batal"));

  await waitFor(() =>
    expect(order()).toEqual(["QRIS BCA", "Tunai", "BCA EDC"]),
  );
  expect(outletField()).not.toBeInTheDocument();
});

test("starts with the first outlet by name, and keeps the chosen one in the address", async () => {
  const { user, router } = openTwo();

  expect(await findOrder()).toEqual(["Tunai"]);
  expect(outletField()).toHaveTextContent("Kopi Senja · Kemang");
  expect(router.state.location.searchStr).toBe("");

  await user.click(outletField()!);
  await user.click(screen.getByRole("option", { name: /Sudirman/ }));

  await waitFor(() =>
    expect(order()).toEqual(["QRIS BCA", "Tunai", "BCA EDC"]),
  );
  expect(router.state.location.search).toEqual({ outletId: sudirman.id });
});

test("asks before another outlet takes the place of unsaved changes", async () => {
  const { user, replaced } = openTwo();
  await findOrder();
  const choose = async (name: RegExp) => {
    await user.click(outletField()!);
    await user.click(screen.getByRole("option", { name }));
  };
  await user.click(checkbox("Transfer BCA"));

  await choose(/Sudirman/);
  await user.click(
    await screen.findByRole("button", { name: "Lanjut mengisi" }),
  );
  expect(outletField()).toHaveTextContent("Kopi Senja · Kemang");
  expect(order()).toEqual(["Tunai", "Transfer BCA"]);

  await choose(/Sudirman/);
  await user.click(await screen.findByRole("button", { name: "Buang" }));
  await waitFor(() =>
    expect(order()).toEqual(["QRIS BCA", "Tunai", "BCA EDC"]),
  );
  await choose(/Kemang/);
  await waitFor(() => expect(order()).toEqual(["Tunai"]));
  expect(replaced).toEqual([]);
});

test("an outlet that comes first later does not take the place of unsaved changes", async () => {
  vi.useFakeTimers({ toFake: ["Date"], now });
  onTestFinished(() => void vi.useRealTimers());
  const { user, comeBackAt } = openOne();
  await findOrder();
  await user.click(checkbox("Transfer BCA"));
  apiServer.use(
    http.get("/api/outlets", () => ok([kemang, sudirman], { total: 2 })),
  );

  await comeBackAt("2026-12-20T07:40:00.000Z");

  await waitFor(() =>
    expect(outletField()).toHaveTextContent("Kopi Senja · Sudirman"),
  );
  expect(order()).toEqual(["QRIS BCA", "Tunai", "BCA EDC", "Transfer BCA"]);
  await user.click(screen.getByRole("link", { name: "Usaha" }));
  expect(
    screen.getByRole("alertdialog", { name: "Buang perubahan?" }),
  ).toBeInTheDocument();
});

test("names the outlet that the person has lost meanwhile", async () => {
  const { user } = openTwo();
  await findOrder();
  await user.click(checkbox("Transfer BCA"));
  apiServer.use(
    http.put(listPath, () => fail(403, "E-180002")),
    http.get("/api/auth/get-session", () =>
      ok(session({ permissions: allPermissions, outletIds: [sudirman.id] })),
    ),
    http.get("/api/outlets", () => ok([sudirman], { total: 1 })),
  );

  await user.click(button("Simpan"));

  await screen.findByText("Kamu tidak lagi bekerja di Kopi Senja · Kemang.");
  expect(screen.getByRole("alert")).toHaveTextContent("Urutan belum tersimpan");
  // The one that is left, with nothing of what was changed in the other.
  expect(await findOrder()).toEqual(["QRIS BCA", "Tunai", "BCA EDC"]);
  await user.click(button("Naikkan Tunai"));
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
});

test("an own outlet that is archived is no choice", async () => {
  openPayments({
    url: `/settings/payments?outletId=${kemang.id}`,
    accepted: [
      [sudirman, atSudirman],
      [{ ...kemang, isActive: false }, [cash]],
    ],
  });

  expect(await findOrder()).toEqual(["QRIS BCA", "Tunai", "BCA EDC"]);
  expect(outletField()).not.toBeInTheDocument();
});

test("sends nothing for an outlet of others", async () => {
  const { asked } = openOne({
    url: `/settings/payments?outletId=${kemang.id}`,
  });

  expect(
    await screen.findByText("Kamu tidak punya akses ke outlet ini"),
  ).toBeInTheDocument();
  expect(asked.filter((url) => url.includes("tenders"))).toEqual([]);
});

test("a role that does not see outlets has only the methods of the business", async () => {
  const { asked, untilIdle } = openOne({
    permissions: without("outlets.view"),
  });

  await screen.findByRole("table", { name: "Metode bayar" });
  await untilIdle();
  expect(
    screen.queryByRole("heading", { name: "Di outlet" }),
  ).not.toBeInTheDocument();
  expect(asked.filter((url) => url.startsWith("/api/outlets"))).toEqual([]);
});

test("a role that may only look sees the order and no buttons", async () => {
  const { user } = openOne({ permissions: without("tenders.manage") });

  expect(await findOrder()).toEqual(["QRIS BCA", "Tunai", "BCA EDC"]);
  await user.click(checkbox("Transfer BCA"));
  expect(checkbox("Transfer BCA")).not.toBeChecked();
  for (const name of [/^Naikkan/, /^Turunkan/, "Simpan"]) {
    expect(screen.queryByRole("button", { name })).not.toBeInTheDocument();
  }
});

test("in a business that no longer pays only another outlet can be chosen", async () => {
  const { user } = openTwo({
    subscriptionStatus: {
      state: "read_only",
      sellingAllowed: false,
      stateEndsAt: null,
      changedAt: "2026-12-19T09:00:00.000Z",
      suspendedAt: null,
    },
  });
  await findOrder();
  await user.click(outletField()!);
  await user.click(screen.getByRole("option", { name: /Sudirman/ }));
  await waitFor(() => expect(order()).toHaveLength(3));

  await user.click(checkbox("Transfer BCA"));

  expect(checkbox("Transfer BCA")).not.toBeChecked();
  expect(button("Naikkan Tunai")).toBeDisabled();
  expect(button("Simpan")).toHaveAccessibleDescription(
    "Langganan berhenti. Bayar tagihan untuk mengubah data.",
  );
});

test("says that there is no outlet yet", async () => {
  openPayments({ accepted: [] });

  expect(await screen.findByText("Belum ada outlet")).toBeInTheDocument();
  expect(
    screen.queryByRole("button", { name: "Simpan" }),
  ).not.toBeInTheDocument();
});

test("a list that could not be read shows no choice and can be asked again", async () => {
  const { user } = openOne();
  apiServer.use(
    http.get("/api/outlets/:outletId/tenders", () => fail(400, "E-100008"), {
      once: true,
    }),
  );

  expect(
    await screen.findByText("Metode bayar outlet ini belum bisa dibuka"),
  ).toBeInTheDocument();
  expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();
  expect(
    screen.queryByRole("button", { name: "Simpan" }),
  ).not.toBeInTheDocument();

  await user.click(button("Coba lagi"));
  expect(await findOrder()).toEqual(["QRIS BCA", "Tunai", "BCA EDC"]);
  await waitFor(() => expect(title()).toHaveFocus());
});

test("the outlets that could not be read are told in the card alone", async () => {
  const { user } = openOne();
  apiServer.use(
    http.get("/api/outlets", () => fail(400, "E-100008"), { once: true }),
  );

  expect(
    await screen.findByText("Daftar outlet belum bisa dibuka"),
  ).toBeInTheDocument();
  expect(
    await screen.findByRole("rowheader", { name: /BCA EDC/ }),
  ).toBeInTheDocument();
  await user.click(button("Coba lagi"));
  expect(await findOrder()).toEqual(["QRIS BCA", "Tunai", "BCA EDC"]);
});

test("an outlet takes 20 methods at most", async () => {
  const many = Array.from({ length: 21 }, (_, index) =>
    tender(`0196a3f0-7b3c-7d2e-9c1a-5e4f6a7b90${String(index + 10)}`, {
      name: `QRIS ${index + 1}`,
      sortOrder: index + 1,
    }),
  );
  const { user } = openPayments({
    rows: [cash, ...many],
    accepted: [[sudirman, [cash, ...many.slice(0, 18)]]],
  });
  await findOrder();
  const limit = "Paling banyak 20 metode di satu outlet.";
  expect(screen.queryByText(limit)).not.toBeInTheDocument();

  await user.click(checkbox("QRIS 19"));
  expect(screen.getByText(limit)).toBeInTheDocument();
  await user.click(checkbox("QRIS 20"));

  expect(order()).toHaveLength(20);
  expect(others()).toEqual(["QRIS 20", "QRIS 21"]);
});
