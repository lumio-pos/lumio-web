import { screen, waitFor, within } from "@testing-library/react";
import type { UserEvent } from "@testing-library/user-event";
import { http } from "msw";
import { expect, test } from "vitest";
import type { Outlet } from "../../lib/api/generated/model/index.valibot.ts";
import { apiServer, fail, ok } from "../../testing/api-server.ts";
import { outletBillSettings } from "../../testing/bill-settings.ts";
import { hold } from "../../testing/hold.ts";
import {
  bintaro,
  denpasar,
  kemang,
  outlet,
  sudirman,
} from "../../testing/outlets.ts";
import { without } from "../../testing/permissions.ts";
import { openTax } from "../../testing/settings.ts";

const region = { name: "Tarif per outlet" };
const card = () => within(screen.getByRole("region", region));
const findCard = async () => within(await screen.findByRole("region", region));
/** The name and the rate in each row. */
const rows = () =>
  card()
    .getAllByRole("rowheader")
    .map(({ textContent }) => textContent);
const dialog = () => within(screen.getByRole("dialog"));
const follows = () =>
  dialog().getByRole("checkbox", { name: /^Ikut tarif usaha/ });
const rate = () =>
  dialog().getByRole("textbox", { name: "Tarif outlet ini (%)" });
const save = () => dialog().getByRole("button", { name: "Simpan" });
const oneOutlet = "/api/outlets/:outletId/bill-settings";

async function openMenu(user: UserEvent, { name }: Outlet) {
  const found = await findCard();
  await user.click(
    await found.findByRole("button", { name: `Aksi untuk ${name}` }),
  );
  return screen.getByRole("menuitem", { name: "Ubah tarif" });
}
async function openRate(user: UserEvent, of: Outlet) {
  await user.click(await openMenu(user, of));
  await screen.findByRole("dialog", { name: `Tarif PBJT ${of.name}` });
}

test("shows the rate of each outlet, by name", async () => {
  openTax({
    business: { pbjtRate: "8.5" },
    rates: [
      [sudirman, null],
      [denpasar, "5"],
      [kemang, "0"],
    ],
  });

  expect(
    await screen.findByText("8,5% · ikut tarif usaha"),
  ).toBeInTheDocument();
  await waitFor(() =>
    expect(rows()).toEqual([
      "Kopi Senja · Denpasar5% · tarif sendiri",
      "Kopi Senja · Kemang0% · tarif sendiri",
      "Kopi Senja · Sudirman8,5% · ikut tarif usaha",
    ]),
  );
  expect(
    screen.getByText("Outlet di daerah lain bisa punya tarif sendiri."),
  ).toBeInTheDocument();
});

test.each([
  ["8.5", "8.5", "8,5% · tarif sendiri"],
  // Not the same as following a business that takes no tax.
  ["0", "0", "0% · tarif sendiri"],
])("an outlet gets %s as a rate of its own", async (typed, sent, shown) => {
  const { user, sentRates } = openTax({ rates: [[kemang, null]] });

  await openRate(user, kemang);
  expect(
    screen.getByText("Pakai kalau daerah outlet ini punya tarif berbeda."),
  ).toBeInTheDocument();
  expect(
    dialog().getByRole("checkbox", { name: "Ikut tarif usaha (10%)" }),
  ).toBeChecked();
  expect(follows()).toHaveFocus();
  expect(rate()).toHaveValue("10");
  expect(rate()).toHaveAttribute("readonly");
  expect(rate()).toHaveAccessibleDescription(
    "Berlaku untuk penjualan setelah tablet di outlet ini sinkron.",
  );

  await user.click(follows());
  await user.clear(rate());
  await user.type(rate(), typed);
  await user.click(save());

  expect(
    await screen.findByText("Tarif Kopi Senja · Kemang tersimpan"),
  ).toBeInTheDocument();
  expect(sentRates).toEqual([[kemang.id, { pbjtRate: sent }]]);
  expect(rows()).toEqual([`Kopi Senja · Kemang${shown}`]);
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  await waitFor(() =>
    expect(
      screen.getByRole("heading", { name: "Tarif per outlet" }),
    ).toHaveFocus(),
  );
});

test("an outlet goes back to the rate of the business", async () => {
  const { user, sentRates } = openTax({ rates: [[denpasar, "5"]] });

  await openRate(user, denpasar);
  expect(follows()).not.toBeChecked();
  expect(rate()).toHaveValue("5");
  expect(rate()).toHaveFocus();

  await user.click(follows());
  expect(rate()).toHaveValue("10");
  expect(rate()).toHaveAttribute("readonly");
  await user.click(save());

  expect(await screen.findByText("10% · ikut tarif usaha")).toBeInTheDocument();
  expect(sentRates).toEqual([[denpasar.id, { pbjtRate: null }]]);
});

test("refuses more than 10 percent, until the outlet follows the business", async () => {
  const { user, sentRates } = openTax({ rates: [[denpasar, "5"]] });
  await openRate(user, denpasar);

  await user.type(rate(), "0{Enter}");
  expect(rate()).toHaveAccessibleDescription("Tarif paling tinggi 10%.");
  expect(rate()).toHaveFocus();
  expect(sentRates).toEqual([]);

  await user.click(follows());
  expect(rate()).toBeValid();
  await user.click(follows());
  expect(rate()).toHaveValue("50");
  await user.click(follows());
  await user.click(save());
  await waitFor(() =>
    expect(sentRates).toEqual([[denpasar.id, { pbjtRate: null }]]),
  );
});

test("sends nothing when nothing changed", async () => {
  const { user, sentRates } = openTax({ rates: [[denpasar, "5"]] });
  await openRate(user, denpasar);

  await user.type(rate(), ",0");
  await user.click(save());

  await waitFor(() =>
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
  );
  expect(sentRates).toEqual([]);
});

test("the outlets follow a new rate of the business without a request", async () => {
  const { user, asked } = openTax({
    rates: [
      [denpasar, "5"],
      [kemang, null],
    ],
  });
  await screen.findByText("10% · ikut tarif usaha");
  asked.length = 0;
  const field = screen.getByRole("textbox", { name: "Tarif PBJT (%)" });

  await user.clear(field);
  await user.type(field, "7{Enter}");

  expect(await screen.findByText("7% · ikut tarif usaha")).toBeInTheDocument();
  expect(screen.getByText("5% · tarif sendiri")).toBeInTheDocument();
  expect(asked).toEqual(["/api/bill-settings"]);
});

test("a person of some outlets sets the rate of the own ones", async () => {
  const { user, sentRates } = openTax({
    hasAllOutlets: false,
    rates: [[kemang, null]],
  });

  await openRate(user, kemang);
  await user.click(follows());
  await user.clear(rate());
  await user.type(rate(), "7{Enter}");

  await waitFor(() =>
    expect(sentRates).toEqual([[kemang.id, { pbjtRate: "7" }]]),
  );
});

test("asks for six rates at a time, and shows every name at once", async () => {
  const outlets = Array.from({ length: 14 }, (_, index) =>
    outlet(`o-${String(index).padStart(2, "0")}`),
  );
  openTax({ rates: outlets.map((each) => [each, null]) });
  const { released, release } = hold();
  let running = 0;
  let mostAtOnce = 0;
  apiServer.use(
    http.get<{ outletId: string }>(oneOutlet, async ({ params }) => {
      running += 1;
      mostAtOnce = Math.max(mostAtOnce, running);
      await released;
      // The next ones start while the first are still on their way back.
      await new Promise((done) => setTimeout(done, 5));
      running -= 1;
      return ok(outletBillSettings(params.outletId, "5"));
    }),
  );

  await waitFor(() => expect(running).toBe(6));
  expect(rows()).toHaveLength(14);
  expect(card().queryByRole("button")).not.toBeInTheDocument();

  release();
  await waitFor(() =>
    expect(screen.getAllByText("5% · tarif sendiri")).toHaveLength(14),
  );
  expect(mostAtOnce).toBe(6);
});

test("a rate that could not be read says so, and Coba lagi asks for it alone", async () => {
  const { user, asked } = openTax({
    rates: [
      [denpasar, "5"],
      [kemang, null],
    ],
  });
  let isBroken = true;
  apiServer.use(
    http.get<{ outletId: string }>(oneOutlet, ({ params }) => {
      if (isBroken && params.outletId === kemang.id) {
        return fail(400, "E-100008");
      }
      return ok(outletBillSettings(params.outletId, "5"));
    }),
  );

  await waitFor(() =>
    expect(rows()).toEqual([
      "Kopi Senja · Denpasar5% · tarif sendiri",
      "Kopi Senja · KemangTarif belum bisa dimuat",
    ]),
  );
  const change = await openMenu(user, kemang);
  expect(change).toHaveAttribute("aria-disabled", "true");
  expect(change).toHaveAccessibleDescription("Tarif belum bisa dimuat");
  await user.keyboard("{Escape}");

  isBroken = false;
  asked.length = 0;
  await user.click(card().getByRole("button", { name: "Coba lagi" }));

  await waitFor(() =>
    expect(rows()[1]).toBe("Kopi Senja · Kemang5% · tarif sendiri"),
  );
  expect(asked).toEqual([`/api/outlets/${kemang.id}/bill-settings`]);
  expect(
    card().queryByRole("button", { name: "Coba lagi" }),
  ).not.toBeInTheDocument();
  await waitFor(() =>
    expect(
      screen.getByRole("heading", { name: "Tarif per outlet" }),
    ).toHaveFocus(),
  );
});

test("without the rate of the business no outlet can be changed", async () => {
  const { user } = openTax({ rates: [[denpasar, "5"]] });
  apiServer.use(
    http.get("/api/bill-settings", () => fail(400, "E-100005"), { once: true }),
  );

  const change = await openMenu(user, denpasar);
  expect(change).toHaveAttribute("aria-disabled", "true");
  await user.keyboard("{Escape}");
  await user.click(card().getByRole("button", { name: "Coba lagi" }));

  // Both cards stand on the same answer.
  expect(await screen.findByText("5% · tarif sendiri")).toBeInTheDocument();
  expect(
    screen.getByRole("textbox", { name: "Tarif PBJT (%)" }),
  ).toBeInTheDocument();
});

test("keeps the input after a lost answer, and the button sends it again", async () => {
  const { user, sentRates } = openTax({ rates: [[denpasar, "5"]] });
  apiServer.use(http.patch(oneOutlet, () => Response.error(), { once: true }));
  await openRate(user, denpasar);
  await user.clear(rate());
  await user.type(rate(), "7{Enter}");

  expect(await dialog().findByRole("alert")).toHaveTextContent(
    "Tidak bisa terhubung ke Lumio.",
  );
  expect(rate()).toHaveValue("7");
  await user.click(save());

  expect(await screen.findByText("7% · tarif sendiri")).toBeInTheDocument();
  expect(sentRates).toEqual([[denpasar.id, { pbjtRate: "7" }]]);
});

test("the old rate goes out again after a lost answer", async () => {
  const { user, sentRates } = openTax({ rates: [[denpasar, "5"]] });
  apiServer.use(http.patch(oneOutlet, () => Response.error(), { once: true }));
  await openRate(user, denpasar);
  await user.clear(rate());
  await user.type(rate(), "7{Enter}");
  await dialog().findByRole("alert");

  await user.clear(rate());
  await user.type(rate(), "5{Enter}");

  expect(
    await screen.findByText("Tarif Kopi Senja · Denpasar tersimpan"),
  ).toBeInTheDocument();
  expect(sentRates).toEqual([[denpasar.id, { pbjtRate: "5" }]]);
});

test("says that the outlet was archived meanwhile", async () => {
  const { user } = openTax({ rates: [[denpasar, "5"]] });
  apiServer.use(http.patch(oneOutlet, () => fail(409, "E-180004")));
  await openRate(user, denpasar);
  await user.clear(rate());
  await user.type(rate(), "7{Enter}");

  const alert = await dialog().findByRole("alert");
  expect(alert).toHaveTextContent("Tarif belum tersimpan");
  expect(alert).toHaveTextContent(
    "Outlet ini sudah diarsipkan, jadi pengaturannya tidak bisa diubah.",
  );
});

test("the most the law allows is named at the field when the API refuses it", async () => {
  const { user } = openTax({ rates: [[denpasar, "5"]] });
  apiServer.use(
    http.patch(oneOutlet, () => fail(400, "E-140006", { field: "pbjtRate" })),
  );
  await openRate(user, denpasar);
  await user.clear(rate());
  await user.type(rate(), "9{Enter}");

  await waitFor(() =>
    expect(rate()).toHaveAccessibleDescription("Tarif paling tinggi 10%."),
  );
  expect(dialog().queryByRole("alert")).not.toBeInTheDocument();
});

test("an archived outlet is not in the table", async () => {
  openTax({
    rates: [
      [{ ...bintaro, isActive: false }, null],
      [kemang, null],
    ],
  });

  await screen.findByText("10% · ikut tarif usaha");
  expect(rows()).toEqual(["Kopi Senja · Kemang10% · ikut tarif usaha"]);
});

test("a role that may only look sees the rates and no menu", async () => {
  openTax({
    rates: [[denpasar, "5"]],
    permissions: without("bill-settings.manage"),
  });

  await screen.findByText("5% · tarif sendiri");
  expect(card().queryByRole("button")).not.toBeInTheDocument();
  expect(card().getAllByRole("columnheader")).toHaveLength(1);
});

test("in a business that no longer pays the menu says why", async () => {
  const { user } = openTax({
    rates: [[denpasar, "5"]],
    subscriptionStatus: {
      state: "read_only",
      sellingAllowed: false,
      stateEndsAt: null,
      changedAt: "2026-12-19T09:00:00.000Z",
      suspendedAt: null,
    },
  });

  expect(await openMenu(user, denpasar)).toHaveAccessibleDescription(
    "Langganan berhenti. Bayar tagihan untuk mengubah data.",
  );
});

test("a role that does not see outlets has only the rate of the business", async () => {
  const { asked, untilIdle } = openTax({
    permissions: without("outlets.view"),
  });

  await screen.findByRole("textbox", { name: "Tarif PBJT (%)" });
  await untilIdle();
  expect(
    screen.queryByRole("region", { name: "Tarif per outlet" }),
  ).not.toBeInTheDocument();
  expect(asked.filter((url) => url.startsWith("/api/outlets"))).toEqual([]);
});

test("says that there is no outlet yet", async () => {
  openTax({ rates: [] });

  expect(await screen.findByText("Belum ada outlet")).toBeInTheDocument();
  expect(
    screen.getByText(
      "Bagian ini diatur per outlet, jadi baru bisa setelah ada outlet.",
    ),
  ).toBeInTheDocument();
});

test("the outlets that could not be read can be asked again", async () => {
  const { user } = openTax({ rates: [[denpasar, "5"]] });
  apiServer.use(
    http.get("/api/outlets", () => fail(400, "E-100008"), { once: true }),
  );

  expect(
    await screen.findByText("Daftar outlet belum bisa dibuka"),
  ).toBeInTheDocument();
  await user.click(card().getByRole("button", { name: "Coba lagi" }));

  expect(await screen.findByText("5% · tarif sendiri")).toBeInTheDocument();
});

test("the dialog writes the rate of the business with a comma, and stays while it is sent", async () => {
  const { user } = openTax({
    business: { pbjtRate: "8.5" },
    rates: [[denpasar, "5"]],
  });
  const { released, release } = hold();
  apiServer.use(
    http.patch(oneOutlet, async () => void (await released), { once: true }),
  );
  await openRate(user, denpasar);
  await user.click(
    dialog().getByRole("checkbox", { name: "Ikut tarif usaha (8,5%)" }),
  );
  await user.click(save());

  await user.keyboard("{Escape}");
  expect(screen.getByRole("dialog")).toBeInTheDocument();
  release();
  expect(
    await screen.findByText("8,5% · ikut tarif usaha"),
  ).toBeInTheDocument();
});
