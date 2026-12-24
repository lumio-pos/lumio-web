import { revalidateLogic, useForm, useStore } from "@tanstack/react-form";
import { render, screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { useRef, useState } from "react";
import { expect, test } from "vitest";
import * as v from "valibot";
import type { ErrorDetail } from "../../lib/api/generated/model/index.valibot.ts";
import { ApiError } from "../../lib/api/request.ts";
import { TextField } from "../ui/text-field/text-field.tsx";
import { fieldProps } from "./field-props.ts";
import { showRefusal } from "./show-refusal.ts";

const refusal = (...errors: Omit<ErrorDetail, "message">[]) =>
  new ApiError(
    400,
    errors.map((error) => ({ ...error, message: "Not for people." })),
  );

const texts: Partial<Record<ErrorDetail["code"], string>> = {
  "E-100005": "Tulis ulang.",
  "E-210006": "Barcode ini sudah dipakai.",
};

function ItemForm({ answers }: { answers: (Error | undefined)[] }) {
  const formRef = useRef<HTMLFormElement>(null);
  const [banner, setBanner] = useState("");
  const form = useForm({
    defaultValues: { name: "", barcode: "", note: "" },
    validationLogic: revalidateLogic(),
    validators: {
      onDynamic: v.object({
        name: v.string(),
        barcode: v.string(),
        note: v.string(),
      }),
    },
    onSubmit: async ({ formApi }) => {
      const error = await Promise.resolve(answers.shift());
      if (!error) {
        setBanner("Tersimpan");
        return;
      }
      const isOnField = showRefusal(
        formRef.current,
        formApi,
        error,
        ({ code, field }) => {
          const message = texts[code];
          return message === undefined ? undefined : { name: field, message };
        },
      );
      if (!isOnField) setBanner("Belum tersimpan");
    },
  });
  const note = useStore(form.store, ({ values }) => values.note);
  const noteMeta = useStore(form.store, ({ fieldMeta }) => fieldMeta.note);
  const [noteError] = (noteMeta?.errors ?? []) as Error[];
  return (
    <form
      ref={formRef}
      onSubmit={(event) => {
        event.preventDefault();
        void form.handleSubmit();
      }}
    >
      <p>{banner}</p>
      <form.Field name="name">
        {(field) => <TextField label="Nama produk" {...fieldProps(field)} />}
      </form.Field>
      <form.Field name="barcode">
        {(field) => <TextField label="Barcode" {...fieldProps(field)} />}
      </form.Field>
      {/* As the rows of a long list, which are too many for a form.Field each. */}
      <TextField
        label="Catatan"
        name="note"
        value={note}
        onChange={(text) => form.setFieldValue("note", text)}
        error={noteError?.message}
      />
      <button type="submit">Simpan</button>
    </form>
  );
}

async function send(...answers: (Error | undefined)[]) {
  const user = userEvent.setup();
  render(<ItemForm answers={answers} />);
  await user.click(screen.getByRole("button", { name: "Simpan" }));
  return {
    user,
    name: screen.getByRole("textbox", { name: "Nama produk" }),
    barcode: screen.getByRole("textbox", { name: "Barcode" }),
  };
}

test("each refused field gets its text, and the first on the page the focus", async () => {
  const { name, barcode } = await send(
    refusal(
      { code: "E-210006", field: "barcode" },
      { code: "E-100005", field: "name" },
    ),
  );

  expect(name).toHaveFocus();
  expect(name).toHaveAccessibleDescription("Tulis ulang.");
  expect(barcode).toHaveAccessibleDescription("Barcode ini sudah dipakai.");
  expect(screen.queryByText("Belum tersimpan")).not.toBeInTheDocument();
});

test("the refusal of a field goes with the next change", async () => {
  const { user, name } = await send(
    refusal({ code: "E-100005", field: "name" }),
  );
  expect(name).toBeInvalid();

  await user.keyboard("Es Kopi");

  expect(name).toBeValid();
});

test("a field without form.Field gets its text too, until the next press", async () => {
  const { user } = await send(
    refusal({ code: "E-100005", field: "note" }),
    undefined,
  );
  const note = screen.getByRole("textbox", { name: "Catatan" });
  expect(note).toHaveFocus();
  expect(note).toHaveAccessibleDescription("Tulis ulang.");

  await user.click(screen.getByRole("button", { name: "Simpan" }));

  expect(await screen.findByText("Tersimpan")).toBeInTheDocument();
  expect(note).toBeValid();
});

test("a second press sends again what was refused", async () => {
  const { user } = await send(
    refusal({ code: "E-100005", field: "name" }),
    undefined,
  );

  await user.click(screen.getByRole("button", { name: "Simpan" }));

  expect(await screen.findByText("Tersimpan")).toBeInTheDocument();
});

test.each<[string, Error]>([
  ["no answer", new ApiError(null)],
  ["a bug of the app", new TypeError("x is undefined")],
  ["a code without a field", refusal({ code: "E-110011", field: "_root" })],
  [
    "a field that is not in the form",
    refusal({ code: "E-100005", field: "photo" }),
  ],
])("%s is left to the banner", async (_failure, error) => {
  const { name, barcode } = await send(error);

  expect(await screen.findByText("Belum tersimpan")).toBeInTheDocument();
  expect(name).toBeValid();
  expect(barcode).toBeValid();
});
