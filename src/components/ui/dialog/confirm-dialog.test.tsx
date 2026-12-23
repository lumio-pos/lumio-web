import { act, screen, waitFor } from "@testing-library/react";
import { useState } from "react";
import { expect, test, vi } from "vitest";
import { hold } from "../../../testing/hold.ts";
import { openLayer, type PageProps } from "../../../testing/open-layer.tsx";
import { StatusBanner } from "../status-banner/status-banner.tsx";
import { CloseButton } from "./close-button.tsx";
import { ConfirmDialog } from "./confirm-dialog.tsx";

const texts = {
  title: "Arsipkan Kemang?",
  confirmLabel: "Arsipkan",
  children: "Penjualannya tetap ada di laporan.",
  tone: "danger",
} as const;

const batal = () => screen.getByRole("button", { name: "Batal" });
const confirm = () => screen.getByRole("button", { name: "Arsipkan" });

test("reads out the question with its text, and Enter does no harm", async () => {
  const onConfirm = vi.fn();
  const { user, opener } = await openLayer((page) => (
    <ConfirmDialog {...page} {...texts} onConfirm={onConfirm} />
  ));

  expect(
    screen.getByRole("alertdialog", { name: "Arsipkan Kemang?" }),
  ).toHaveAccessibleDescription("Penjualannya tetap ada di laporan.");
  expect(batal()).toHaveFocus();
  await user.keyboard("{Enter}");

  expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
  expect(onConfirm).not.toHaveBeenCalled();
  await waitFor(() => expect(opener).toHaveFocus());
});

test("the page can name the way out", async () => {
  await openLayer((page) => (
    <ConfirmDialog
      {...page}
      {...texts}
      cancelLabel="Tetap di sini"
      onConfirm={vi.fn()}
    />
  ));

  expect(screen.getByRole("button", { name: "Tetap di sini" })).toHaveFocus();
});

test("confirms once, waits for the answer and leaves the focus on the title of the page", async () => {
  const answer = hold();
  const onConfirm = vi.fn();
  function Archive({ onClose, ...page }: PageProps) {
    const [isPending, setIsPending] = useState(false);
    return (
      <ConfirmDialog
        {...page}
        {...texts}
        onClose={onClose}
        isPending={isPending}
        onConfirm={() => {
          onConfirm();
          setIsPending(true);
          void answer.released.then(onClose);
        }}
      />
    );
  }
  const { user, title } = await openLayer((page) => <Archive {...page} />);

  await user.click(confirm());
  await user.keyboard("{Enter}{Escape}");
  expect(onConfirm).toHaveBeenCalledOnce();
  expect(batal()).toBeDisabled();

  answer.release();
  await waitFor(() => expect(title).toHaveFocus());
  expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
});

test("turns into what has to go first, and leaves the focus where it came from", async () => {
  function Archive(page: PageProps) {
    const [isRefused, setIsRefused] = useState(false);
    const refusal = {
      title: "Kemang masih punya tablet",
      footer: <CloseButton>Tutup</CloseButton>,
    };
    return (
      <ConfirmDialog
        {...page}
        {...texts}
        refusal={isRefused ? refusal : undefined}
        onConfirm={() => setIsRefused(true)}
      />
    );
  }
  const { user, opener } = await openLayer((page) => <Archive {...page} />);

  await user.click(confirm());
  expect(
    screen.getByRole("dialog", { name: "Kemang masih punya tablet" }),
  ).toHaveFocus();
  expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();

  await user.click(screen.getByRole("button", { name: "Tutup" }));
  await waitFor(() => expect(opener).toHaveFocus());
});

test("says why it failed and can be tried again", async () => {
  const onConfirm = vi.fn();
  const { user } = await openLayer((page) => (
    <ConfirmDialog
      {...page}
      {...texts}
      failure={<StatusBanner tone="error">Server sedang sibuk.</StatusBanner>}
      onConfirm={onConfirm}
    />
  ));

  expect(screen.getByRole("alert")).toHaveTextContent("Server sedang sibuk.");
  await user.click(confirm());
  expect(onConfirm).toHaveBeenCalledOnce();
});

test("two presses before the page has answered the first confirm once", async () => {
  const onConfirm = vi.fn();
  await openLayer((page) => (
    <ConfirmDialog {...page} {...texts} onConfirm={onConfirm} />
  ));

  act(() => {
    confirm().click();
    confirm().click();
  });

  expect(onConfirm).toHaveBeenCalledOnce();
});
