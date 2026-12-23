import { screen, waitFor } from "@testing-library/react";
import { useState } from "react";
import { expect, test, vi } from "vitest";
import { hold } from "../../../testing/hold.ts";
import {
  openLayer,
  type PageProps,
  pressOutside,
} from "../../../testing/open-layer.tsx";
import { Button } from "../button/button.tsx";
import { TextField } from "../text-field/text-field.tsx";
import { CloseButton } from "./close-button.tsx";
import { Dialog } from "./dialog.tsx";
import type { LayerProps } from "./layer.tsx";

type NameDialogProps = Pick<
  LayerProps,
  "subtitle" | "onSubmit" | "isBusy" | "onClose" | "returnFocusTo"
>;

function NameDialog(props: NameDialogProps) {
  const [name, setName] = useState("");
  return (
    <Dialog
      {...props}
      title="Ganti nama"
      footer={
        <>
          <CloseButton>Batal</CloseButton>
          <Button type="submit">Simpan</Button>
        </>
      }
    >
      <TextField label="Nama" autoFocus value={name} onChange={setName} />
    </Dialog>
  );
}

const nameField = () => screen.getByRole("textbox", { name: "Nama" });

test("takes its name from the title, and a field can take the first focus", async () => {
  await openLayer((page) => <NameDialog {...page} subtitle="Untuk struk." />);

  const dialog = screen.getByRole("dialog", { name: "Ganti nama" });
  expect(dialog).toHaveAccessibleDescription("Untuk struk.");
  expect(nameField()).toHaveFocus();
});

test("takes the focus itself when no field does", async () => {
  await openLayer((page) => (
    <Dialog {...page} title="Kemang masih punya 1 tablet">
      Kasir depan
    </Dialog>
  ));

  expect(screen.getByRole("dialog")).toHaveFocus();
});

test("Escape and the close button close it, and the opener has the focus again", async () => {
  const { user, opener } = await openLayer((page) => <NameDialog {...page} />);

  await user.keyboard("{Escape}");
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  await waitFor(() => expect(opener).toHaveFocus());

  await user.click(opener);
  await user.click(screen.getByRole("button", { name: "Batal" }));
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  await waitFor(() => expect(opener).toHaveFocus());
});

test("a press outside does not close it", async () => {
  const { user } = await openLayer((page) => <NameDialog {...page} />);

  await user.keyboard("Rina");
  await pressOutside(user);

  expect(nameField()).toHaveValue("Rina");
});

test("nothing closes it while a request runs", async () => {
  const { user } = await openLayer((page) => <NameDialog {...page} isBusy />);

  await user.keyboard("{Escape}");

  expect(screen.getByRole("dialog")).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Batal" })).toBeDisabled();
});

test("Enter and the button submit it, and after the save the title of the page has the focus", async () => {
  const answer = hold();
  const { user, title, opener } = await openLayer(({ onClose, ...page }) => (
    <NameDialog
      {...page}
      onClose={onClose}
      onSubmit={() => void answer.released.then(onClose)}
    />
  ));

  await user.keyboard("Rina{Enter}");
  expect(nameField()).toHaveFocus();
  answer.release();
  await waitFor(() => expect(title).toHaveFocus());
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

  await user.click(opener);
  await user.click(screen.getByRole("button", { name: "Simpan" }));
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  await waitFor(() => expect(title).toHaveFocus());
});

test("a dialog above another one leaves the lower one as it was", async () => {
  const onSubmit = vi.fn();
  function TwoDialogs(page: PageProps) {
    const [isAsked, setIsAsked] = useState(false);
    return (
      <Dialog
        {...page}
        title="Rina Wijaya"
        onSubmit={onSubmit}
        footer={<Button onPress={() => setIsAsked(true)}>Ganti nama</Button>}
      >
        {isAsked && (
          <NameDialog
            onClose={() => setIsAsked(false)}
            onSubmit={() => setIsAsked(false)}
          />
        )}
      </Dialog>
    );
  }
  const { user } = await openLayer((page) => <TwoDialogs {...page} />);
  const button = screen.getByRole("button", { name: "Ganti nama" });

  await user.click(button);
  expect(nameField()).toHaveFocus();
  await user.keyboard("{Escape}");
  expect(screen.getByRole("dialog", { name: "Rina Wijaya" })).toBeVisible();
  await waitFor(() => expect(button).toHaveFocus());

  await user.click(button);
  await user.keyboard("{Enter}");
  expect(screen.getByRole("dialog", { name: "Rina Wijaya" })).toBeVisible();
  expect(onSubmit).not.toHaveBeenCalled();
});
