import { Link } from "@tanstack/react-router";
import { screen, waitFor } from "@testing-library/react";
import type { UserEvent } from "@testing-library/user-event";
import { useLayoutEffect, useRef, useState } from "react";
import { expect, test } from "vitest";
import { hold } from "../../../testing/hold.ts";
import {
  openLayer,
  type PageProps,
  pressOutside,
} from "../../../testing/open-layer.tsx";
import { Button } from "../button/button.tsx";
import { CloseButton } from "../dialog/close-button.tsx";
import { Dialog } from "../dialog/dialog.tsx";
import { TextField } from "../text-field/text-field.tsx";
import { Drawer } from "./drawer.tsx";

type OutletDrawerProps = PageProps & { answer?: Promise<void> };

/** A form as the pages have it. It closes when the answer is there. */
function OutletDrawer({ answer, onClose, ...page }: OutletDrawerProps) {
  const [name, setName] = useState("");
  const [isBusy, setIsBusy] = useState(false);
  const [isAsked, setIsAsked] = useState(false);
  return (
    <Drawer
      {...page}
      title="Tambah outlet"
      subtitle="Kopi Senja"
      isDirty={name !== ""}
      isBusy={isBusy}
      onClose={onClose}
      onSubmit={() => {
        setIsBusy(true);
        void answer?.then(onClose);
      }}
      footerStart={<Button onPress={() => setIsAsked(true)}>Pilih zona</Button>}
      footer={
        <>
          <CloseButton>Batal</CloseButton>
          <Button type="submit" isPending={isBusy}>
            Simpan
          </Button>
        </>
      }
    >
      <TextField
        label="Nama outlet"
        autoFocus
        value={name}
        onChange={setName}
        isReadOnly={isBusy}
      />
      <Link to="/sign-in">Bantuan</Link>
      {isAsked && (
        <Dialog title="Zona waktu" onClose={() => setIsAsked(false)} />
      )}
    </Drawer>
  );
}

const drawer = () => screen.queryByRole("dialog", { name: "Tambah outlet" });
const question = () =>
  screen.queryByRole("alertdialog", { name: "Buang perubahan?" });
const nameField = () => screen.getByRole("textbox", { name: "Nama outlet" });
const button = (name: string) => screen.getByRole("button", { name });

const waysToClose: [string, (user: UserEvent) => Promise<void>][] = [
  ["Escape", (user) => user.keyboard("{Escape}")],
  ["the X", (user) => user.click(button("Tutup"))],
  ["a close button", (user) => user.click(button("Batal"))],
  ["a press outside", pressOutside],
];

test("takes its name from the title, and a field can take the first focus", async () => {
  await openLayer((page) => <OutletDrawer {...page} />);

  expect(drawer()).toHaveAccessibleDescription("Kopi Senja");
  expect(nameField()).toHaveFocus();
});

test.each(waysToClose)(
  "%s closes it, and the opener has the focus again",
  async (_way, close) => {
    const { user, opener } = await openLayer((page) => (
      <OutletDrawer {...page} />
    ));

    await close(user);

    expect(drawer()).not.toBeInTheDocument();
    await waitFor(() => expect(opener).toHaveFocus());
  },
);

test.each(waysToClose)(
  "%s asks before typed input is lost",
  async (_way, close) => {
    const { user, opener } = await openLayer((page) => (
      <OutletDrawer {...page} />
    ));
    await user.keyboard("Kemang");

    await close(user);
    expect(question()).toBeInTheDocument();
    await user.click(button("Lanjut mengisi"));
    expect(question()).not.toBeInTheDocument();
    expect(nameField()).toHaveValue("Kemang");
    await waitFor(() => expect(document.body).not.toHaveFocus());

    await close(user);
    await user.click(button("Buang"));
    expect(question()).not.toBeInTheDocument();
    await waitFor(() => expect(drawer()).not.toBeInTheDocument());
    await waitFor(() => expect(opener).toHaveFocus());
  },
);

test("a press outside leaves the focus in the field, which gets it back from the question", async () => {
  const { user } = await openLayer((page) => <OutletDrawer {...page} />);
  await user.keyboard("Kemang");

  await pressOutside(user);
  await user.click(button("Lanjut mengisi"));

  await waitFor(() => expect(nameField()).toHaveFocus());
});

test("asks when a link would take it away", async () => {
  const { user, router } = await openLayer((page) => (
    <OutletDrawer {...page} />
  ));
  await user.keyboard("Kemang");

  await user.click(screen.getByRole("link", { name: "Bantuan" }));
  expect(question()).toBeInTheDocument();
  await user.keyboard("{Escape}");

  expect(router.state.location.href).toBe("/");
  expect(nameField()).toHaveValue("Kemang");
});

test("nothing closes it while it is saved, and nothing asks", async () => {
  const answer = hold();
  const { user, router, title } = await openLayer((page) => (
    <OutletDrawer {...page} answer={answer.released} />
  ));
  await user.keyboard("Kemang{Enter}");

  await user.keyboard("{Escape}");
  await pressOutside(user);
  await user.click(screen.getByRole("link", { name: "Bantuan" }));
  expect(button("Tutup")).toBeDisabled();
  expect(button("Batal")).toBeDisabled();
  expect(question()).not.toBeInTheDocument();
  expect(router.state.location.href).toBe("/");
  expect(nameField()).toHaveValue("Kemang");

  answer.release();
  await waitFor(() => expect(title).toHaveFocus());
  expect(drawer()).not.toBeInTheDocument();
  expect(question()).not.toBeInTheDocument();
});

test("only the dialog above it answers to Escape", async () => {
  const { user } = await openLayer((page) => <OutletDrawer {...page} />);
  await user.keyboard("Kemang");
  await user.click(button("Pilih zona"));
  expect(screen.getByRole("dialog", { name: "Zona waktu" })).toHaveFocus();

  await user.keyboard("{Escape}");

  expect(screen.queryByRole("dialog", { name: "Zona waktu" })).toBeNull();
  expect(question()).not.toBeInTheDocument();
  expect(nameField()).toHaveValue("Kemang");
  await waitFor(() => expect(button("Pilih zona")).toHaveFocus());
});

test("a drawer that takes the focus itself gives it on when the question above it is answered", async () => {
  let answer = hold();
  const refusal = hold();
  // React Aria focuses a drawer again half a second after it opened. Here that
  // happens while the question goes.
  function Question(page: PageProps) {
    useLayoutEffect(() => () => queueMicrotask(() => drawer()?.focus()), []);
    return <Dialog {...page} title="Nonaktifkan?" />;
  }
  function Details(page: PageProps) {
    const [isAsked, setIsAsked] = useState(false);
    const [isAllowed, setIsAllowed] = useState(true);
    const statusRef = useRef<HTMLHeadingElement>(null);
    return (
      <Drawer {...page} title="Tambah outlet">
        <h3 ref={statusRef} tabIndex={-1}>
          Status
        </h3>
        {isAllowed && (
          <Button
            onPress={() => {
              setIsAsked(true);
              void answer.released.then(() => setIsAsked(false));
              void refusal.released.then(() => setIsAllowed(false));
            }}
          >
            Nonaktifkan
          </Button>
        )}
        {isAsked && (
          <Question
            onClose={() => setIsAsked(false)}
            returnFocusTo={statusRef}
          />
        )}
      </Drawer>
    );
  }
  const { user } = await openLayer((page) => <Details {...page} />);

  const status = screen.getByRole("heading", { name: "Status" });

  await user.click(button("Nonaktifkan"));
  await user.keyboard("{Escape}");
  await waitFor(() => expect(button("Nonaktifkan")).toHaveFocus());

  await user.click(button("Nonaktifkan"));
  answer.release();
  await waitFor(() => expect(status).toHaveFocus());

  answer = hold();
  await user.click(button("Nonaktifkan"));
  refusal.release();
  await waitFor(() =>
    expect(
      screen.queryByRole("button", { name: "Nonaktifkan", hidden: true }),
    ).not.toBeInTheDocument(),
  );
  await user.keyboard("{Escape}");
  await waitFor(() => expect(status).toHaveFocus());
});
