import { revalidateLogic, useForm, useStore } from "@tanstack/react-form";
import { useRef, useState } from "react";
import { defineMessages, FormattedMessage, useIntl } from "react-intl";
import * as v from "valibot";
import { fieldProps } from "../../components/form/field-props.ts";
import { focusFirstInvalidField } from "../../components/form/focus-field.ts";
import {
  refusedTextMessage,
  showRefusal,
} from "../../components/form/show-refusal.ts";
import { SaveFailed } from "../../components/save-failed.tsx";
import { Button } from "../../components/ui/button/button.tsx";
import { Checkbox } from "../../components/ui/checkbox/checkbox.tsx";
import { CloseButton } from "../../components/ui/dialog/close-button.tsx";
import { Dialog } from "../../components/ui/dialog/dialog.tsx";
import type { LayerProps } from "../../components/ui/dialog/layer.tsx";
import { TextField } from "../../components/ui/text-field/text-field.tsx";
import { useToast } from "../../components/ui/toast/toast.tsx";
import type {
  ErrorDetail,
  Item,
  Session,
} from "../../lib/api/generated/model/index.valibot.ts";
import { sharedReason } from "./catalogue-access.ts";
import { changedFields } from "./inputs.ts";
import { longest, productSchema } from "./product-fields.ts";
import { useChangeProduct, useCreateProduct } from "./product-writes.ts";

const messages = defineMessages({
  add: { id: "products.ingredient.add", defaultMessage: "Tambah bahan baku" },
  edit: { id: "products.ingredient.edit", defaultMessage: "Ubah bahan baku" },
  name: { id: "products.ingredient.name", defaultMessage: "Nama bahan baku" },
  nameEmpty: {
    id: "products.ingredient.nameEmpty",
    defaultMessage: "Tulis nama bahan baku.",
  },
  nameTooLong: {
    id: "products.ingredient.nameTooLong",
    defaultMessage: "Nama terlalu panjang. Pakai maksimal 120 karakter.",
  },
  unit: { id: "products.ingredient.unit", defaultMessage: "Satuan" },
  unitHelper: {
    id: "products.ingredient.unitHelper",
    defaultMessage:
      "Satuan terkecil yang dipakai di resep dan barang masuk, misalnya g, ml, atau pcs.",
  },
  unitChanged: {
    id: "products.ingredient.unitChanged",
    defaultMessage: "Angka di resep dan stok tidak ikut diubah.",
  },
  isStocked: {
    id: "products.ingredient.isStocked",
    defaultMessage: "Lacak stok bahan ini",
  },
  cancel: { id: "products.ingredient.cancel", defaultMessage: "Batal" },
  saveNew: {
    id: "products.ingredient.saveNew",
    defaultMessage: "Simpan bahan baku",
  },
  saveChange: {
    id: "products.ingredient.saveChange",
    defaultMessage: "Simpan perubahan",
  },
  added: {
    id: "products.ingredient.added",
    defaultMessage: "Bahan baku disimpan",
  },
  changed: {
    id: "products.ingredient.changed",
    defaultMessage: "Perubahan disimpan",
  },
  notSaved: {
    id: "products.ingredient.notSaved",
    defaultMessage: "Bahan baku belum tersimpan",
  },
  savedBefore: {
    id: "products.ingredient.savedBefore",
    defaultMessage:
      "Bahan baku ini sudah tersimpan dengan isian sebelumnya. Tutup, lalu ubah dari daftar.",
  },
});

type IngredientFields = Pick<Item, "name" | "unit" | "isStocked">;

const newIngredient: IngredientFields = { name: "", unit: "", isStocked: true };

type IngredientDialogProps = Pick<LayerProps, "onClose" | "returnFocusTo"> & {
  session: Session;
  /** Undefined for a new one. */
  ingredient: Item | undefined;
  onAdded: () => void;
};

export function IngredientDialog({
  session,
  ingredient,
  onAdded,
  onClose,
  returnFocusTo,
}: IngredientDialogProps) {
  const intl = useIntl();
  const showToast = useToast();
  const formRef = useRef<HTMLFormElement>(null);
  const create = useCreateProduct();
  const change = useChangeProduct();
  const isPending = create.isPending || change.isPending;
  const [failure, setFailure] = useState<Error | null>(null);
  // The same for every try. The API knows a repeat by it, so an answer that got
  // lost never makes a second ingredient.
  const [id] = useState(() => crypto.randomUUID());
  const { name, unit, isStocked } = ingredient ?? newIngredient;

  const schema = v.object({
    name: v.pipe(
      v.string(),
      v.trim(),
      v.nonEmpty(intl.formatMessage(messages.nameEmpty)),
      v.maxCodePoints(longest.name, intl.formatMessage(messages.nameTooLong)),
    ),
    unit: productSchema(intl).entries.unit,
    isStocked: v.boolean(),
  });
  const form = useForm({
    defaultValues: { name, unit, isStocked },
    validationLogic: revalidateLogic(),
    validators: { onDynamic: schema },
    onSubmitInvalid: ({ formApi }) =>
      focusFirstInvalidField(formRef.current, formApi),
    onSubmit: async ({ value, formApi }) => {
      try {
        await save(v.parse(schema, value));
      } catch (error) {
        if (!showRefusal(formRef.current, formApi, error, toRefusedField)) {
          setFailure(error as Error);
        }
        return;
      }
      onClose();
    },
  });
  const typedUnit = useStore(form.store, (state) => state.values.unit);
  const isUnitChanged = ingredient && typedUnit.trim() !== unit;

  async function save(input: IngredientFields) {
    if (!ingredient) {
      await create.mutateAsync({
        id,
        ...input,
        isIngredient: true,
        isActive: true,
        unavailableOutletIds: [],
      });
      showToast(intl.formatMessage(messages.added));
      // Left with the Back button meanwhile. A late answer must not move the
      // person.
      if (formRef.current) onAdded();
      return;
    }
    const changes = changedFields(
      { name, unit, isStocked },
      input,
      change.variables?.changes,
    );
    if (Object.keys(changes).length === 0) return;
    await change.mutateAsync({ id: ingredient.id, changes });
    showToast(intl.formatMessage(messages.changed));
  }

  function toRefusedField({ code, field }: ErrorDetail) {
    if (code !== "E-100005") return undefined;
    if (field !== "name" && field !== "unit") return undefined;
    return { name: field, message: intl.formatMessage(refusedTextMessage) };
  }

  return (
    <Dialog
      title={intl.formatMessage(ingredient ? messages.edit : messages.add)}
      formRef={formRef}
      isBusy={isPending}
      onClose={onClose}
      returnFocusTo={returnFocusTo}
      banner={
        <SaveFailed
          error={failure}
          session={session}
          title={intl.formatMessage(messages.notSaved)}
          messages={{
            "E-100009": intl.formatMessage(messages.savedBefore),
            "E-180002": sharedReason(intl, "ingredients"),
          }}
        />
      }
      onSubmit={() => {
        if (form.state.isSubmitting) return;
        setFailure(null);
        void form.handleSubmit();
      }}
      footer={
        <>
          <CloseButton>
            <FormattedMessage {...messages.cancel} />
          </CloseButton>
          <Button type="submit" isPending={isPending}>
            <FormattedMessage
              {...(ingredient ? messages.saveChange : messages.saveNew)}
            />
          </Button>
        </>
      }
    >
      <form.Field name="name">
        {(field) => (
          <TextField
            label={intl.formatMessage(messages.name)}
            autoComplete="off"
            autoFocus
            {...fieldProps(field)}
            isReadOnly={isPending}
          />
        )}
      </form.Field>
      <form.Field name="unit">
        {(field) => (
          <TextField
            label={intl.formatMessage(messages.unit)}
            description={intl.formatMessage(
              isUnitChanged ? messages.unitChanged : messages.unitHelper,
            )}
            autoComplete="off"
            {...fieldProps(field)}
            isReadOnly={isPending}
          />
        )}
      </form.Field>
      <form.Field name="isStocked">
        {(field) => (
          <Checkbox
            label={intl.formatMessage(messages.isStocked)}
            {...fieldProps(field)}
            isReadOnly={isPending}
          />
        )}
      </form.Field>
    </Dialog>
  );
}
