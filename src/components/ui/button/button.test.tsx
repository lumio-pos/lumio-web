import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { createRef, type ReactNode, useState } from "react";
import { IntlProvider } from "react-intl";
import { expect, test, vi } from "vitest";
import { Button } from "./button.tsx";

function renderWithIntl(ui: ReactNode) {
  const user = userEvent.setup();
  render(
    <IntlProvider locale="id" defaultLocale="id">
      {ui}
    </IntlProvider>,
  );
  return user;
}

// Pending from the first press or submit on, like a request that never ends.
function PendingAfterPress({ onPress }: { onPress: () => void }) {
  const [isPending, setIsPending] = useState(false);
  return (
    <Button
      isPending={isPending}
      onPress={() => {
        onPress();
        setIsPending(true);
      }}
    >
      Simpan
    </Button>
  );
}

function PendingAfterSubmit({ onSubmit }: { onSubmit: () => void }) {
  const [isPending, setIsPending] = useState(false);
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit();
        setIsPending(true);
      }}
    >
      <input aria-label="Email" />
      <Button type="submit" isPending={isPending}>
        Kirim link
      </Button>
    </form>
  );
}

test("an icon stands beside the label and stays out of the name", () => {
  renderWithIntl(
    <Button
      icon={
        <svg>
          <title>Panah</title>
        </svg>
      }
    >
      Ganti email
    </Button>,
  );

  const button = screen.getByRole("button", { name: "Ganti email" });
  expect(within(button).getByTitle("Panah")).toBeInTheDocument();
});

test("a button with only an icon keeps its label as the spoken name", () => {
  renderWithIntl(
    <Button icon={<svg />} isIconOnly>
      Keluar
    </Button>,
  );

  expect(screen.getByRole("button", { name: "Keluar" })).toBeInTheDocument();
});

test("a button that opens a dialog says so, and whether it is open", () => {
  renderWithIntl(
    <Button aria-haspopup="dialog" aria-expanded={false}>
      Menu
    </Button>,
  );

  const button = screen.getByRole("button", { name: "Menu", expanded: false });
  expect(button).toHaveAttribute("aria-haspopup", "dialog");
});

test("the ref gives the focus to the button", () => {
  const ref = createRef<HTMLButtonElement>();
  renderWithIntl(<Button ref={ref}>Simpan</Button>);

  act(() => ref.current?.focus());

  expect(screen.getByRole("button", { name: "Simpan" })).toHaveFocus();
});

test("a mouse press, Enter and Space each run the action once", async () => {
  const onPress = vi.fn();
  const user = renderWithIntl(<Button onPress={onPress}>Simpan</Button>);

  await user.click(screen.getByRole("button", { name: "Simpan" }));
  expect(onPress).toHaveBeenCalledTimes(1);
  await user.keyboard("{Enter}");
  expect(onPress).toHaveBeenCalledTimes(2);
  await user.keyboard(" ");
  expect(onPress).toHaveBeenCalledTimes(3);
});

test("a pending button keeps the focus, says so and ignores presses", async () => {
  const onPress = vi.fn();
  const user = renderWithIntl(<PendingAfterPress onPress={onPress} />);

  await user.click(screen.getByRole("button", { name: "Simpan" }));

  const button = screen.getByRole("button", { name: /^Memuat/ });
  expect(button).toHaveFocus();
  expect(button).toHaveAttribute("aria-disabled", "true");
  // React Aria speaks through a live region that points at the button.
  await waitFor(() =>
    expect(
      document.querySelector(
        `[aria-live="assertive"] [aria-labelledby="${button.id}"]`,
      ),
    ).toBeInTheDocument(),
  );

  await user.click(button);
  await user.keyboard("{Enter} ");
  expect(onPress).toHaveBeenCalledTimes(1);
});

test("a disabled button ignores presses and takes no focus", async () => {
  const onPress = vi.fn();
  const user = renderWithIntl(
    <Button isDisabled onPress={onPress}>
      Simpan
    </Button>,
  );

  const button = screen.getByRole("button", { name: "Simpan" });
  expect(button).toBeDisabled();
  await user.click(button);
  await user.tab();
  expect(button).not.toHaveFocus();
  expect(onPress).not.toHaveBeenCalled();
});

test("only a button of type submit submits its form", async () => {
  const onSubmit = vi.fn((event: { preventDefault: () => void }) =>
    event.preventDefault(),
  );
  const user = renderWithIntl(
    <form onSubmit={onSubmit}>
      <Button>Batal</Button>
      <Button type="submit">Kirim link</Button>
    </form>,
  );

  await user.click(screen.getByRole("button", { name: "Batal" }));
  expect(onSubmit).not.toHaveBeenCalled();
  await user.click(screen.getByRole("button", { name: "Kirim link" }));
  expect(onSubmit).toHaveBeenCalledTimes(1);
});

test("a submit button that stands beside its form submits it", async () => {
  const onSubmit = vi.fn((event: { preventDefault: () => void }) =>
    event.preventDefault(),
  );
  const user = renderWithIntl(
    <>
      <Button type="submit" form="product">
        Simpan
      </Button>
      <form id="product" onSubmit={onSubmit} />
    </>,
  );

  await user.click(screen.getByRole("button", { name: "Simpan" }));

  expect(onSubmit).toHaveBeenCalledTimes(1);
});

test("a submit from a field is announced while the focus stays in the field", async () => {
  const user = renderWithIntl(<PendingAfterSubmit onSubmit={vi.fn()} />);
  const status = screen.getByRole("status");
  expect(status).toBeEmptyDOMElement();

  await user.type(screen.getByRole("textbox", { name: "Email" }), "{Enter}");

  expect(screen.getByRole("textbox", { name: "Email" })).toHaveFocus();
  expect(status).toHaveTextContent("Memuat");
});

test("a submit from the button is not announced twice", async () => {
  const user = renderWithIntl(<PendingAfterSubmit onSubmit={vi.fn()} />);

  await user.click(screen.getByRole("button", { name: "Kirim link" }));

  // React Aria announces this one, as the test of the pending button shows.
  expect(screen.getByRole("button", { name: /^Memuat/ })).toHaveFocus();
  expect(screen.getByRole("status")).toBeEmptyDOMElement();
});

test("a pending submit button stops a second submit by mouse and by Enter", async () => {
  const onSubmit = vi.fn();
  const user = renderWithIntl(<PendingAfterSubmit onSubmit={onSubmit} />);
  const field = screen.getByRole("textbox", { name: "Email" });

  await user.type(field, "rina{Enter}");
  expect(onSubmit).toHaveBeenCalledTimes(1);
  expect(field).toHaveFocus();

  await user.keyboard("{Enter}");
  await user.click(screen.getByRole("button", { name: /^Memuat/ }));
  expect(onSubmit).toHaveBeenCalledTimes(1);
});

const reason = "Langganan berhenti. Bayar tagihan untuk mengubah data.";

test("a button that cannot be used says why by hover, by keyboard and by a tap", async () => {
  const onPress = vi.fn();
  const user = renderWithIntl(
    <>
      <p id="hint">Outlet baru</p>
      <Button
        unavailableReason={reason}
        aria-describedby="hint"
        onPress={onPress}
      >
        Tambah
      </Button>
      <p>Isi halaman</p>
    </>,
  );
  const button = screen.getByRole("button", { name: "Tambah" });
  expect(button).toHaveAttribute("aria-disabled", "true");
  expect(button).toHaveAccessibleDescription(`Outlet baru ${reason}`);
  expect(screen.queryByRole("tooltip")).not.toBeInTheDocument();

  await user.hover(button);
  expect(await screen.findByRole("tooltip")).toHaveTextContent(reason);
  await user.unhover(button);
  await waitFor(() =>
    expect(screen.queryByRole("tooltip")).not.toBeInTheDocument(),
  );

  await user.tab();
  expect(button).toHaveFocus();
  expect(await screen.findByRole("tooltip")).toHaveTextContent(reason);
  // Not read twice while it is open.
  expect(button).toHaveAccessibleDescription(`Outlet baru ${reason}`);
  await user.keyboard("{Escape}");
  expect(screen.queryByRole("tooltip")).not.toBeInTheDocument();
  await user.keyboard("{Enter}");
  expect(await screen.findByRole("tooltip")).toBeInTheDocument();
  await user.tab();
  expect(screen.queryByRole("tooltip")).not.toBeInTheDocument();

  await user.pointer({ keys: "[TouchA]", target: button });
  expect(await screen.findByRole("tooltip")).toBeInTheDocument();
  await user.pointer({
    keys: "[TouchA]",
    target: screen.getByText("Isi halaman"),
  });
  await waitFor(() =>
    expect(screen.queryByRole("tooltip")).not.toBeInTheDocument(),
  );
  expect(onPress).not.toHaveBeenCalled();
});

test("a submit button that cannot be used sends nothing by press or by Enter", async () => {
  const onSubmit = vi.fn((event: { preventDefault: () => void }) =>
    event.preventDefault(),
  );
  const user = renderWithIntl(
    <form onSubmit={onSubmit}>
      <input aria-label="Nama" />
      <Button type="submit" unavailableReason={reason}>
        Simpan
      </Button>
    </form>,
  );

  await user.type(screen.getByRole("textbox", { name: "Nama" }), "Budi{Enter}");
  await user.click(screen.getByRole("button", { name: "Simpan" }));

  expect(onSubmit).not.toHaveBeenCalled();
});

test("a button keeps the focus when it becomes unavailable", async () => {
  const user = userEvent.setup();
  const save = (unavailableReason?: string) => (
    <IntlProvider locale="id" defaultLocale="id">
      <Button unavailableReason={unavailableReason}>Simpan</Button>
    </IntlProvider>
  );
  const { rerender } = render(save());
  await user.tab();

  rerender(save(reason));

  expect(screen.getByRole("button", { name: "Simpan" })).toHaveFocus();
});

test("the scroll that brings a button into view leaves its reason open", async () => {
  renderWithIntl(<Button unavailableReason={reason}>Tambah</Button>);

  act(() => screen.getByRole("button", { name: "Tambah" }).focus());
  // As late as in Safari.
  await act(() => new Promise((resolve) => requestAnimationFrame(resolve)));
  fireEvent.scroll(document);

  const tooltip = await screen.findByRole("tooltip");
  // Any later one closes it, because it would no longer stand at its button.
  fireEvent.scroll(document);
  expect(tooltip).not.toBeInTheDocument();
});
