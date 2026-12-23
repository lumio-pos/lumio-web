import { revalidateLogic, useForm } from "@tanstack/react-form";
import { screen } from "@testing-library/react";
import { useRef } from "react";
import { expect, test, vi } from "vitest";
import * as v from "valibot";
import { ApiError } from "../../lib/api/request.ts";
import { renderPart } from "../../testing/render-part.tsx";
import { Checkbox } from "../ui/checkbox/checkbox.tsx";
import { MoneyField } from "../ui/money-field/money-field.tsx";
import { SelectField } from "../ui/select-field/select-field.tsx";
import { TextField } from "../ui/text-field/text-field.tsx";
import { fieldProps } from "./field-props.ts";
import { focusFirstInvalidField } from "./focus-field.ts";
import { showRefusal } from "./show-refusal.ts";

const schema = v.object({
  name: v.pipe(v.string(), v.nonEmpty("Tulis nama.")),
  categoryId: v.string("Pilih kategori."),
  price: v.number("Tulis harga."),
  isChecked: v.literal(true, "Centang dulu."),
});

type ItemInput = {
  name: string;
  categoryId: string | null;
  price: number | null;
  isChecked: boolean;
};

const empty: ItemInput = {
  name: "",
  categoryId: null,
  price: null,
  isChecked: false,
};
const filled: ItemInput = {
  name: "Es Kopi",
  categoryId: "coffee",
  price: 22_000,
  isChecked: true,
};

function ItemForm({
  defaultValues,
  onSave,
}: {
  defaultValues: ItemInput;
  onSave: (item: v.InferOutput<typeof schema>) => Promise<void>;
}) {
  const formRef = useRef<HTMLFormElement>(null);
  const form = useForm({
    defaultValues,
    validationLogic: revalidateLogic(),
    validators: { onDynamic: schema },
    onSubmitInvalid: ({ formApi }) =>
      focusFirstInvalidField(formRef.current, formApi),
    onSubmit: async ({ value, formApi }) => {
      try {
        await onSave(v.parse(schema, value));
      } catch (error) {
        showRefusal(formRef.current, formApi, error, ({ field }) => ({
          name: field,
          message: "Tidak bisa dipakai.",
        }));
      }
    },
  });
  return (
    <form
      ref={formRef}
      onSubmit={(event) => {
        event.preventDefault();
        void form.handleSubmit();
      }}
    >
      <form.Subscribe selector={(state) => state.isSubmitting}>
        {(isReadOnly) => (
          <>
            <form.Field name="name">
              {(field) => (
                <TextField
                  label="Nama"
                  {...fieldProps(field)}
                  isReadOnly={isReadOnly}
                />
              )}
            </form.Field>
            <form.Field name="categoryId">
              {(field) => (
                <SelectField
                  label="Kategori"
                  {...fieldProps(field)}
                  isReadOnly={isReadOnly}
                  options={[{ id: "coffee", name: "Kopi" }]}
                />
              )}
            </form.Field>
            <form.Field name="price">
              {(field) => (
                <MoneyField
                  label="Harga"
                  {...fieldProps(field)}
                  isReadOnly={isReadOnly}
                />
              )}
            </form.Field>
            <form.Field name="isChecked">
              {(field) => (
                <Checkbox
                  label="Sudah dicek"
                  {...fieldProps(field)}
                  isReadOnly={isReadOnly}
                />
              )}
            </form.Field>
          </>
        )}
      </form.Subscribe>
      <button type="submit">Simpan</button>
    </form>
  );
}

const fields = [
  { name: "name", role: "textbox", label: "Nama", error: "Tulis nama." },
  {
    name: "categoryId",
    role: "button",
    label: /Kategori$/,
    error: "Pilih kategori.",
  },
  { name: "price", role: "textbox", label: "Harga", error: "Tulis harga." },
  {
    name: "isChecked",
    role: "checkbox",
    label: "Sudah dicek",
    error: "Centang dulu.",
  },
] as const;

test.each(fields)("the form finds $name when it is wrong", async (wrong) => {
  const onSave = vi.fn(() => Promise.resolve());
  const { user } = renderPart(
    <ItemForm
      defaultValues={{ ...filled, [wrong.name]: empty[wrong.name] }}
      onSave={onSave}
    />,
  );

  await user.click(screen.getByRole("button", { name: "Simpan" }));

  const field = screen.getByRole(wrong.role, { name: wrong.label });
  expect(field).toHaveFocus();
  expect(field).toHaveAccessibleDescription(wrong.error);
  expect(onSave).not.toHaveBeenCalled();
});

test.each(fields)(
  "a refusal of $name gets the focus while the form still sends",
  async (refused) => {
    const { user } = renderPart(
      <ItemForm
        defaultValues={filled}
        onSave={() =>
          Promise.reject(
            new ApiError(400, [
              { code: "E-100005", field: refused.name, message: "" },
            ]),
          )
        }
      />,
    );

    await user.click(screen.getByRole("button", { name: "Simpan" }));

    const field = screen.getByRole(refused.role, { name: refused.label });
    expect(field).toHaveFocus();
    expect(field).toHaveAccessibleDescription("Tidak bisa dipakai.");
  },
);

test("the form gets a value of the right kind from every field", async () => {
  const onSave = vi.fn(() => Promise.resolve());
  const { user } = renderPart(
    <ItemForm defaultValues={empty} onSave={onSave} />,
  );

  await user.type(screen.getByRole("textbox", { name: "Nama" }), "Es Kopi");
  await user.click(screen.getByRole("button", { name: /Kategori$/ }));
  await user.click(screen.getByRole("option", { name: "Kopi" }));
  await user.type(screen.getByRole("textbox", { name: "Harga" }), "22000");
  await user.click(screen.getByRole("checkbox", { name: "Sudah dicek" }));
  await user.click(screen.getByRole("button", { name: "Simpan" }));

  expect(onSave).toHaveBeenCalledExactlyOnceWith(filled);
});
