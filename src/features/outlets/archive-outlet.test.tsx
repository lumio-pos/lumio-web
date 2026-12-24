import { screen, waitFor, within } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { expect, test, vi } from "vitest";
import type { Outlet } from "../../lib/api/generated/model/index.valibot.ts";
import { apiServer, fail, ok } from "../../testing/api-server.ts";
import { subscription } from "../../testing/billing.ts";
import { device } from "../../testing/devices.ts";
import { hold } from "../../testing/hold.ts";
import { openOutlets } from "../../testing/open-outlets.ts";
import { denpasar, kemang } from "../../testing/outlets.ts";
import { without } from "../../testing/permissions.ts";

const ARCHIVE = "/api/outlets/:outletId/archive";

const button = (name: string) => screen.getByRole("button", { name });
const question = () =>
  screen.queryByRole("alertdialog", { name: `Arsipkan ${kemang.name}?` });
const title = () => screen.getByRole("heading", { level: 1 });
const menu = () => button(`Aksi untuk ${kemang.name}`);

/** Asks to archive Kemang from its row, or from its form. */
async function openQuestion(
  options: Parameters<typeof openOutlets>[0] = {},
  { isFromForm = false } = {},
) {
  const page = openOutlets({ outlets: [denpasar, kemang], ...options });
  await screen.findByRole("rowheader", { name: /Kemang/ });
  await page.user.click(menu());
  await page.user.click(
    screen.getByRole("menuitem", { name: isFromForm ? "Ubah" : "Arsipkan" }),
  );
  if (isFromForm) {
    await page.user.type(
      screen.getByRole("textbox", { name: "Nama outlet" }),
      " 2",
    );
    await page.user.click(button("Arsipkan outlet"));
  }
  await waitFor(() => expect(button("Batal")).toHaveFocus());
  return page;
}

/** Archives the way the API does, so that the list reads it. */
function archiveIn(outlets: Outlet[]) {
  const answer = vi.fn(({ params }: { params: { outletId?: unknown } }) => {
    const index = outlets.findIndex(({ id }) => id === params.outletId);
    outlets[index] = { ...outlets[index], isActive: false };
    return ok(outlets[index]);
  });
  apiServer.use(http.post(ARCHIVE, answer));
  return answer;
}

const refuseForTablets = () =>
  apiServer.use(http.post(ARCHIVE, () => fail(409, "E-180003")));

test("asks before it archives, and the row then has no menu", async () => {
  const outlets = [denpasar, kemang];
  const { user } = await openQuestion({
    outlets,
    user: { subscriptionStatus: subscription().status },
  });
  const answer = archiveIn(outlets);
  expect(question()).toHaveAccessibleDescription(
    "Outlet ini tidak bisa dipakai jualan dan tidak bisa dibuka lagi. Penjualan dan laporannya tetap ada. Tagihannya berjalan sampai akhir periode ini.",
  );

  await user.click(button("Batal"));
  await waitFor(() => expect(menu()).toHaveFocus());
  expect(answer).not.toHaveBeenCalled();

  await user.click(menu());
  await user.click(screen.getByRole("menuitem", { name: "Arsipkan" }));
  await user.click(button("Arsipkan"));

  expect(await screen.findByText("Outlet diarsipkan")).toBeInTheDocument();
  const row = screen.getByRole("row", { name: /Kemang/ });
  await waitFor(() => expect(row).toHaveTextContent("Diarsipkan"));
  expect(within(row).queryByRole("button")).not.toBeInTheDocument();
  await waitFor(() => expect(title()).toHaveFocus());
  expect(answer).toHaveBeenCalledOnce();
});

test("in a trial it says nothing about a bill", async () => {
  await openQuestion();

  expect(question()).toHaveAccessibleDescription(
    /Penjualan dan laporannya tetap ada\.$/,
  );
});

test("from the form it asks above it, and the input stays", async () => {
  const outlets = [denpasar, kemang];
  const { user } = await openQuestion({ outlets }, { isFromForm: true });
  archiveIn(outlets);

  await user.keyboard("{Escape}");

  expect(question()).not.toBeInTheDocument();
  expect(screen.getByRole("textbox", { name: "Nama outlet" })).toHaveValue(
    `${kemang.name} 2`,
  );
  await waitFor(() => expect(button("Arsipkan outlet")).toHaveFocus());

  await user.click(button("Arsipkan outlet"));
  await user.click(button("Arsipkan"));

  expect(await screen.findByText("Outlet diarsipkan")).toBeInTheDocument();
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  await waitFor(() => expect(title()).toHaveFocus());
});

test("lists the tablets that have to go first", async () => {
  const { user, asked } = await openQuestion();
  refuseForTablets();
  apiServer.use(
    http.get("/api/devices", () =>
      ok(
        [
          device(kemang, { name: "Kasir A" }),
          device(kemang, {
            name: "Kasir B",
            deviceLetter: "B",
            state: "locked",
          }),
          device(kemang, {
            name: "Kasir lama",
            deviceLetter: "C",
            state: "revoked",
          }),
        ],
        { total: 3 },
      ),
    ),
  );

  await user.click(button("Arsipkan"));

  const refusal = await screen.findByRole("dialog", {
    name: `${kemang.name} masih punya 2 tablet`,
  });
  expect(refusal).toHaveAccessibleDescription(
    "Cabut akses tablet ini di Perangkat dulu, lalu arsipkan outletnya. Penjualan yang belum terkirim tetap masuk.",
  );
  expect(
    within(refusal)
      .getAllByRole("row")
      .map(({ textContent }) => textContent),
  ).toEqual(["Kasir AHuruf nota AAktif", "Kasir BHuruf nota BTerkunci"]);
  expect(question()).not.toBeInTheDocument();
  expect(asked.filter((address) => address.includes("/devices"))).toEqual([
    `/api/devices?page=1&pageSize=200&outletId=${kemang.id}`,
  ]);
  expect(
    within(refusal).getByRole("link", { name: "Buka Perangkat" }),
  ).toHaveAttribute("href", `/devices?outletId=${kemang.id}`);

  await user.click(button("Tutup"));

  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  await waitFor(() => expect(menu()).toHaveFocus());
});

test("until it knows the tablets the question stays and can not be pressed", async () => {
  const { released, release } = hold();
  const { user } = await openQuestion();
  refuseForTablets();
  apiServer.use(
    http.get("/api/devices", async () => {
      await released;
      return ok([device(kemang)], { total: 1 });
    }),
  );

  await user.click(button("Arsipkan"));
  await waitFor(() => expect(button("Batal")).toBeDisabled());
  expect(question()).toBeInTheDocument();
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();

  release();
  expect(
    await screen.findByRole("dialog", { name: /masih punya 1 tablet$/ }),
  ).toBeInTheDocument();
});

test("a tablet that was revoked since is gone at the next try", async () => {
  const { user } = await openQuestion();
  refuseForTablets();
  const tablets = [
    device(kemang, { name: "Kasir A" }),
    device(kemang, { name: "Kasir B", deviceLetter: "B" }),
  ];
  apiServer.use(
    http.get("/api/devices", () => ok(tablets, { total: tablets.length })),
  );
  await user.click(button("Arsipkan"));
  await screen.findByRole("dialog", { name: /masih punya 2 tablet$/ });
  await user.click(button("Tutup"));
  await waitFor(() => expect(menu()).toHaveFocus());

  tablets.pop();
  await user.click(menu());
  await user.click(screen.getByRole("menuitem", { name: "Arsipkan" }));
  await user.click(button("Arsipkan"));

  expect(
    await screen.findByRole("dialog", { name: /masih punya 1 tablet$/ }),
  ).toBeInTheDocument();
});

test("without devices.view it asks for no tablet", async () => {
  const { user, asked } = await openQuestion({
    user: { permissions: without("devices.view") },
  });
  refuseForTablets();

  await user.click(button("Arsipkan"));

  const refusal = await screen.findByRole("dialog", {
    name: `${kemang.name} masih punya tablet`,
  });
  expect(within(refusal).queryByRole("table")).not.toBeInTheDocument();
  expect(within(refusal).queryByRole("link")).not.toBeInTheDocument();
  expect(asked.filter((address) => address.includes("/devices"))).toEqual([]);
});

test("tablets that do not load are not needed for the reason", async () => {
  const { user } = await openQuestion();
  refuseForTablets();
  apiServer.use(http.get("/api/devices", () => fail(403, "E-110011")));

  await user.click(button("Arsipkan"));

  const refusal = await screen.findByRole("dialog", {
    name: `${kemang.name} masih punya tablet`,
  });
  expect(
    within(refusal).getByRole("link", { name: "Buka Perangkat" }),
  ).toBeInTheDocument();
});

test("after a lost answer it can be pressed again", async () => {
  const outlets = [denpasar, kemang];
  const { user } = await openQuestion({ outlets });
  apiServer.use(http.post(ARCHIVE, () => HttpResponse.error()));
  await user.click(button("Arsipkan"));
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Tidak bisa terhubung ke Lumio. Cek internetmu, lalu coba lagi.",
  );

  archiveIn(outlets);
  await user.click(button("Arsipkan"));

  expect(await screen.findByText("Outlet diarsipkan")).toBeInTheDocument();
});

test("says why it was refused", async () => {
  const { user } = await openQuestion();
  apiServer.use(http.post(ARCHIVE, () => fail(403, "E-110011")));

  await user.click(button("Arsipkan"));

  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Outlet belum diarsipkanPeranmu tidak lagi bisa melakukan ini. Minta pemilik usaha mengubah peranmu, lalu coba lagi.",
  );
});
