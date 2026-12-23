import {
  createRootRoute,
  createRouter,
  RouterContextProvider,
} from "@tanstack/react-router";
import { render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { expect, test } from "vitest";
import statusError from "../../assets/status-error.svg";
import { StateCard } from "./state-card.tsx";

function renderCard(card: ReactNode) {
  const router = createRouter({ routeTree: createRootRoute() });
  render(<RouterContextProvider router={router}>{card}</RouterContextProvider>);
}

test("shows the title as the heading of the page, the text and the action", () => {
  renderCard(
    <StateCard
      illustration={statusError}
      title="Daftar staf belum bisa dibuka"
      action={<button type="button">Coba lagi</button>}
    >
      Data belum sampai ke sini. Coba lagi sebentar lagi.
    </StateCard>,
  );

  expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(
    /^Daftar staf belum bisa dibuka$/,
  );
  expect(screen.getByRole("paragraph")).toHaveTextContent(
    /^Data belum sampai ke sini\. Coba lagi sebentar lagi\.$/,
  );
  expect(screen.getByRole("button", { name: "Coba lagi" })).toBeInTheDocument();
});

test("keeps the illustration out of the reading order", () => {
  renderCard(
    <StateCard illustration={statusError} title="Halaman tidak ditemukan">
      Tidak ada halaman di alamat ini.
    </StateCard>,
  );

  expect(screen.getByRole("presentation")).toHaveAttribute("src", statusError);
  expect(screen.queryByRole("img")).not.toBeInTheDocument();
});

test("has nothing to press without an action", () => {
  renderCard(
    <StateCard
      illustration={statusError}
      title="Kamu tidak punya akses ke Beranda"
    >
      Peranmu tidak bisa membuka halaman ini.
    </StateCard>,
  );

  expect(screen.queryByRole("button")).not.toBeInTheDocument();
  expect(screen.queryByRole("link")).not.toBeInTheDocument();
});
