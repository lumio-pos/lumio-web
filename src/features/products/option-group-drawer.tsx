import { PlusIcon, WarningCircleIcon, XIcon } from "@phosphor-icons/react";
import { revalidateLogic, useForm, useStore } from "@tanstack/react-form";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useId, useRef, useState } from "react";
import {
  defineMessage,
  defineMessages,
  FormattedMessage,
  useIntl,
} from "react-intl";
import * as v from "valibot";
import { fieldProps } from "../../components/form/field-props.ts";
import { focusFirstInvalidField } from "../../components/form/focus-field.ts";
import {
  refusedTextMessage,
  showRefusal,
} from "../../components/form/show-refusal.ts";
import { LoadFailed } from "../../components/layout/load-failed.tsx";
import { SaveFailed } from "../../components/save-failed.tsx";
import { Button } from "../../components/ui/button/button.tsx";
import { CloseButton } from "../../components/ui/dialog/close-button.tsx";
import type { LayerProps } from "../../components/ui/dialog/layer.tsx";
import { Drawer } from "../../components/ui/drawer/drawer.tsx";
import { MoneyField } from "../../components/ui/money-field/money-field.tsx";
import { ReorderButtons } from "../../components/ui/reorder-buttons/reorder-buttons.tsx";
import { StatusBanner } from "../../components/ui/status-banner/status-banner.tsx";
import { TextField } from "../../components/ui/text-field/text-field.tsx";
import { useToast } from "../../components/ui/toast/toast.tsx";
import type {
  ErrorDetail,
  ModifierGroup,
  Session,
} from "../../lib/api/generated/model/index.valibot.ts";
import { hasFailed, useRetry } from "../../lib/query-state.ts";
import { sharedReason } from "./catalogue-access.ts";
import { IngredientLineFields } from "./ingredient-line-fields.tsx";
import { newLine, toRefusedLine } from "./ingredient-lines.ts";
import { changedFields } from "./inputs.ts";
import { OptionEffects } from "./option-effects.tsx";
import styles from "./option-group-drawer.module.css";
import {
  effectsOf,
  newOption,
  type OptionGroupFields,
  optionGroupSchema,
  toFormValues,
  toOptionGroupFields,
  withStoredEffects,
} from "./option-group-fields.ts";
import {
  OptionsChangedError,
  useChangeOptionGroup,
  useCreateOptionGroup,
} from "./option-group-writes.ts";
import { ingredientsQuery } from "./queries.ts";

const messages = defineMessages({
  add: {
    id: "products.optionGroupForm.add",
    defaultMessage: "Buat grup pilihan",
  },
  edit: {
    id: "products.optionGroupForm.edit",
    defaultMessage: "Ubah grup pilihan",
  },
  name: { id: "products.optionGroupForm.name", defaultMessage: "Nama grup" },
  nameHelper: {
    id: "products.optionGroupForm.nameHelper",
    defaultMessage: "Tampil ke kasir, misalnya Ukuran atau Level gula.",
  },
  min: {
    id: "products.optionGroupForm.min",
    defaultMessage: "Minimal dipilih",
  },
  max: {
    id: "products.optionGroupForm.max",
    defaultMessage: "Maksimal dipilih",
  },
  ruleNote: {
    id: "products.optionGroupForm.ruleNote",
    defaultMessage:
      "Isi minimal 0 kalau kasir boleh melewati grup ini. Maksimal 1 berarti pilih satu.",
  },
  options: {
    id: "products.optionGroupForm.options",
    defaultMessage: "Pilihan",
  },
  optionPlaceholder: {
    id: "products.optionGroupForm.optionPlaceholder",
    defaultMessage: "Nama pilihan",
  },
  pricePlaceholder: {
    id: "products.optionGroupForm.pricePlaceholder",
    defaultMessage: "+Rp 0",
  },
  unnamed: {
    id: "products.optionGroupForm.unnamed",
    defaultMessage: "pilihan tanpa nama",
  },
  addOption: {
    id: "products.optionGroupForm.addOption",
    defaultMessage: "Tambah pilihan",
  },
  full: {
    id: "products.optionGroupForm.full",
    defaultMessage: "Satu grup paling banyak 50 pilihan.",
  },
  optionsNote: {
    id: "products.optionGroupForm.optionsNote",
    defaultMessage:
      "Harga tambahan boleh Rp 0. Pilihan yang dihapus tetap ada di riwayat penjualan.",
  },
  effectsNote: {
    id: "products.optionGroupForm.effectsNote",
    defaultMessage:
      "Efek stok ditambahkan ke resep produk. Angka minus mengurangi bahan, misalnya Tanpa gula −30 ml Gula aren cair.",
  },
  effectsFailed: {
    id: "products.optionGroupForm.effectsFailed",
    defaultMessage: "Efek stok belum bisa dibuka",
  },
  cancel: { id: "products.optionGroupForm.cancel", defaultMessage: "Batal" },
  saveNew: {
    id: "products.optionGroupForm.saveNew",
    defaultMessage: "Simpan grup",
  },
  saveChange: {
    id: "products.optionGroupForm.saveChange",
    defaultMessage: "Simpan perubahan",
  },
  added: {
    id: "products.optionGroupForm.added",
    defaultMessage: "Grup pilihan disimpan",
  },
  changed: {
    id: "products.optionGroupForm.changed",
    defaultMessage: "Perubahan disimpan",
  },
  notSaved: {
    id: "products.optionGroupForm.notSaved",
    defaultMessage: "Grup pilihan belum tersimpan",
  },
  changedElsewhere: {
    id: "products.optionGroupForm.changedElsewhere",
    defaultMessage:
      "Grup ini sudah berubah sejak kamu membukanya. Tutup, lalu ubah lagi dari daftar.",
  },
});
const optionNameMessage = defineMessage<{ position: number }>({
  id: "products.optionGroupForm.optionName",
  defaultMessage: "Nama pilihan {position, number}",
});
const optionPriceMessage = defineMessage<{ position: number }>({
  id: "products.optionGroupForm.optionPrice",
  defaultMessage: "Harga tambahan pilihan {position, number}",
});
const removeMessage = defineMessage<{ name: string }>({
  id: "products.optionGroupForm.remove",
  defaultMessage: "Hapus {name}",
});

/** As many as the API takes. */
const maxOptions = 50;

type OptionGroupDrawerProps = Pick<LayerProps, "onClose" | "returnFocusTo"> & {
  session: Session;
  /** Undefined for a new one. */
  group: ModifierGroup | undefined;
  onAdded: () => void;
};

export function OptionGroupDrawer({
  session,
  group,
  onAdded,
  onClose,
  returnFocusTo,
}: OptionGroupDrawerProps) {
  const intl = useIntl();
  const showToast = useToast();
  const ruleNoteId = useId();
  const optionsTitleId = useId();
  const optionsErrorId = useId();
  const formRef = useRef<HTMLFormElement>(null);
  const addOptionRef = useRef<HTMLButtonElement>(null);
  const removeButtons = useRef(new Map<string, HTMLButtonElement>());
  const create = useCreateOptionGroup();
  const change = useChangeOptionGroup();
  const isPending = create.isPending || change.isPending;
  const [failure, setFailure] = useState<Error | null>(null);
  /** The key of the option that takes the focus as it appears. */
  const [added, setAdded] = useState<string>();
  // The same for every try. The API knows a repeat by it, so an answer that got
  // lost never makes a second group.
  const [id] = useState(() => crypto.randomUUID());
  const [stored] = useState(() => group && toOptionGroupFields(group));
  const [defaultValues] = useState(() => toFormValues(intl, stored));
  const ingredients = useQuery(ingredientsQuery);
  const { titleRef: optionsTitleRef, retry } = useRetry([ingredients]);
  // A shop without ingredients has nothing to do here.
  const hasIngredients = ingredients.data && ingredients.data.length > 0;

  const schema = optionGroupSchema(intl);
  const form = useForm({
    defaultValues,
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
  const isDirty = useStore(form.store, (state) => !state.isDefaultValue);
  const order = useStore(form.store, ({ values }) =>
    values.options.map(({ key }) => key).join(),
  );
  const hasEffects = useStore(form.store, ({ values }) =>
    values.options.some(({ ingredientDeltas }) => ingredientDeltas.length > 0),
  );

  useEffect(() => {
    // TanStack Form forgets the error of a field that gets another place.
    void form.validateField("options", "change");
  }, [form, order]);

  async function save(typed: OptionGroupFields) {
    if (!group || !stored) {
      await create.mutateAsync({ id, ...typed });
      showToast(intl.formatMessage(messages.added));
      onAdded();
      return;
    }
    const input = withStoredEffects(stored, typed);
    // A try that was refused here has sent nothing.
    const failedTry =
      change.isError && !(change.error instanceof OptionsChangedError)
        ? change.variables
        : undefined;
    const changes = changedFields(stored, input, failedTry?.changes);
    if (Object.keys(changes).length === 0) return;
    await change.mutateAsync({
      id: group.id,
      changes,
      knownOptions: [
        input.options,
        ...(failedTry?.knownOptions ?? [stored.options]),
      ],
    });
    showToast(intl.formatMessage(messages.changed));
  }

  function toRefusedField(detail: ErrorDetail) {
    const { code, field } = detail;
    if (code !== "E-100005") return toRefusedLine(intl, detail);
    return {
      // The form writes "options.0.name" in its own way.
      name: field.replaceAll(/\.(\d+)/g, "[$1]"),
      message: intl.formatMessage(refusedTextMessage),
    };
  }

  return (
    <Drawer
      title={intl.formatMessage(group ? messages.edit : messages.add)}
      formRef={formRef}
      isDirty={isDirty}
      isBusy={isPending}
      onClose={onClose}
      returnFocusTo={returnFocusTo}
      banner={
        failure instanceof OptionsChangedError ? (
          <StatusBanner
            tone="error"
            title={intl.formatMessage(messages.notSaved)}
          >
            <FormattedMessage {...messages.changedElsewhere} />
          </StatusBanner>
        ) : (
          <SaveFailed
            error={failure}
            session={session}
            title={intl.formatMessage(messages.notSaved)}
            messages={{
              "E-180002": sharedReason(intl, "optionGroups"),
              // The rule was right for what stands here, so what the API has by
              // now is something else.
              "E-210012": intl.formatMessage(messages.changedElsewhere),
              "E-210013": intl.formatMessage(messages.changedElsewhere),
            }}
          />
        )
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
              {...(group ? messages.saveChange : messages.saveNew)}
            />
          </Button>
        </>
      }
    >
      <form.Field name="name">
        {(field) => (
          <TextField
            label={intl.formatMessage(messages.name)}
            description={intl.formatMessage(messages.nameHelper)}
            autoComplete="off"
            autoFocus
            {...fieldProps(field)}
            isReadOnly={isPending}
          />
        )}
      </form.Field>
      <div className={styles.rule}>
        <div className={styles.counts}>
          <form.Field name="minChoices">
            {(field) => (
              <TextField
                label={intl.formatMessage(messages.min)}
                inputMode="numeric"
                autoComplete="off"
                aria-describedby={ruleNoteId}
                {...fieldProps(field)}
                onChange={(text) => field.handleChange(toDigits(text))}
                isReadOnly={isPending}
              />
            )}
          </form.Field>
          <form.Field name="maxChoices">
            {(field) => (
              <TextField
                label={intl.formatMessage(messages.max)}
                inputMode="numeric"
                autoComplete="off"
                aria-describedby={ruleNoteId}
                {...fieldProps(field)}
                onChange={(text) => field.handleChange(toDigits(text))}
                isReadOnly={isPending}
              />
            )}
          </form.Field>
        </div>
        <p id={ruleNoteId} className={`lumio-text-caption ${styles.note}`}>
          <FormattedMessage {...messages.ruleNote} />
        </p>
      </div>
      <form.Field name="options" mode="array">
        {(list) => {
          const { value: options, meta } = list.state;
          const error = meta.errors[0]?.message;
          return (
            <section
              aria-labelledby={optionsTitleId}
              className={styles.options}
            >
              <h3
                ref={optionsTitleRef}
                id={optionsTitleId}
                tabIndex={-1}
                className={`lumio-text-label ${styles.title}`}
              >
                <FormattedMessage {...messages.options} />
              </h3>
              {options.length > 0 && (
                <ol className={styles.rows}>
                  {options.map((option, index) => (
                    <li key={option.key} className={styles.row}>
                      {renderOption(option.key, index, options.length)}
                    </li>
                  ))}
                </ol>
              )}
              <div data-field={list.name}>
                <Button
                  ref={addOptionRef}
                  variant="ghost"
                  size="small"
                  icon={<PlusIcon />}
                  isDisabled={isPending}
                  unavailableReason={
                    options.length < maxOptions
                      ? undefined
                      : intl.formatMessage(messages.full)
                  }
                  aria-describedby={error && optionsErrorId}
                  onPress={() => {
                    const option = newOption();
                    setAdded(option.key);
                    list.pushValue(option);
                  }}
                >
                  <FormattedMessage {...messages.addOption} />
                </Button>
              </div>
              {error && (
                <p
                  id={optionsErrorId}
                  className={`lumio-text-body-m ${styles.error}`}
                >
                  <WarningCircleIcon aria-hidden className={styles.errorIcon} />
                  {error}
                </p>
              )}
              <p className={`lumio-text-caption ${styles.note}`}>
                <FormattedMessage
                  {...(hasIngredients && hasEffects
                    ? messages.effectsNote
                    : messages.optionsNote)}
                />
              </p>
              {hasFailed(ingredients) && (
                <LoadFailed
                  title={intl.formatMessage(messages.effectsFailed)}
                  isRetrying={ingredients.isFetching}
                  onRetry={() => void retry()}
                />
              )}
            </section>
          );
        }}
      </form.Field>
    </Drawer>
  );

  function renderOption(key: string, index: number, total: number) {
    const position = index + 1;
    return (
      <form.Field name={`options[${index}].name`}>
        {(nameField) => {
          const name =
            nameField.state.value.trim() ||
            intl.formatMessage(messages.unnamed);
          return (
            <>
              <div className={styles.move}>
                <ReorderButtons
                  name={name}
                  position={position}
                  total={total}
                  isDisabled={isPending}
                  onMove={(step) =>
                    form.moveFieldValues("options", index, index + step)
                  }
                />
              </div>
              <div className={styles.name}>
                <TextField
                  label={intl.formatMessage(optionNameMessage, { position })}
                  isLabelHidden
                  size="small"
                  placeholder={intl.formatMessage(messages.optionPlaceholder)}
                  autoComplete="off"
                  autoFocus={key === added}
                  {...fieldProps(nameField)}
                  isReadOnly={isPending}
                />
              </div>
              <div className={styles.price}>
                <form.Field name={`options[${index}].priceDelta`}>
                  {(field) => (
                    <MoneyField
                      label={intl.formatMessage(optionPriceMessage, {
                        position,
                      })}
                      isLabelHidden
                      size="small"
                      hasSign
                      placeholder={intl.formatMessage(
                        messages.pricePlaceholder,
                      )}
                      {...fieldProps(field)}
                      isReadOnly={isPending}
                    />
                  )}
                </form.Field>
              </div>
              <div className={styles.remove}>
                <Button
                  ref={(button) => {
                    if (button) removeButtons.current.set(key, button);
                    return () => {
                      removeButtons.current.delete(key);
                    };
                  }}
                  variant="ghost"
                  size="small"
                  icon={<XIcon />}
                  isIconOnly
                  isDisabled={isPending}
                  onPress={() => removeOption(index)}
                >
                  {intl.formatMessage(removeMessage, { name })}
                </Button>
              </div>
              {hasIngredients && (
                <div className={styles.effects}>
                  {renderEffects(key, index, name)}
                </div>
              )}
            </>
          );
        }}
      </form.Field>
    );
  }

  function renderEffects(key: string, option: number, optionName: string) {
    const name = `options[${option}].ingredientDeltas` as const;
    return (
      <form.Field name={name}>
        {(list) => (
          <OptionEffects
            optionName={optionName}
            stored={effectsOf(stored?.options.find(({ id }) => id === key))}
            ingredients={ingredients.data ?? []}
            count={list.state.value.length}
            isDisabled={isPending}
            onAdd={() => list.pushValue(newLine)}
            onRemove={(index) => void list.removeValue(index)}
          >
            {(index, onRemove) => (
              <form.Field name={`${name}[${index}].ingredientId`}>
                {(ingredient) => (
                  <form.Field name={`${name}[${index}].quantity`}>
                    {(quantity) => (
                      <IngredientLineFields
                        ingredient={fieldProps(ingredient)}
                        quantity={fieldProps(quantity)}
                        ingredients={ingredients.data ?? []}
                        taken={list.state.value.map(
                          (line) => line.ingredientId,
                        )}
                        isEffect
                        isReadOnly={isPending}
                        onRemove={onRemove}
                      />
                    )}
                  </form.Field>
                )}
              </form.Field>
            )}
          </OptionEffects>
        )}
      </form.Field>
    );
  }

  function removeOption(index: number) {
    const { options } = form.state.values;
    // The pressed button goes away with its row.
    const next = options[index + 1] ?? options[index - 1];
    const button = next
      ? removeButtons.current.get(next.key)
      : addOptionRef.current;
    button?.focus();
    void form.removeFieldValue("options", index);
  }
}

/** At most three, which is more than any group has. */
function toDigits(text: string) {
  return text.replaceAll(/\D/g, "").slice(0, 3);
}
