import { revalidateLogic, useForm, useStore } from "@tanstack/react-form";
import {
  type KeyboardEvent,
  type ReactNode,
  useEffect,
  useRef,
  useState,
} from "react";
import { defineMessages, FormattedMessage, useIntl } from "react-intl";
import * as v from "valibot";
import { DiscardGuard } from "../../components/discard-guard.tsx";
import { fieldProps } from "../../components/form/field-props.ts";
import { focusFirstInvalidField } from "../../components/form/focus-field.ts";
import {
  refusedTextMessage,
  showRefusal,
} from "../../components/form/show-refusal.ts";
import { SaveFailed } from "../../components/save-failed.tsx";
import { Card } from "../../components/ui/card/card.tsx";
import { Checkbox } from "../../components/ui/checkbox/checkbox.tsx";
import { MoneyField } from "../../components/ui/money-field/money-field.tsx";
import { SelectField } from "../../components/ui/select-field/select-field.tsx";
import { SkeletonBar } from "../../components/ui/skeleton-bar/skeleton-bar.tsx";
import { StatusBanner } from "../../components/ui/status-banner/status-banner.tsx";
import { TextField } from "../../components/ui/text-field/text-field.tsx";
import { useGetBillSettings } from "../../lib/api/generated/endpoints.ts";
import type {
  Category,
  ErrorDetail,
  Session,
} from "../../lib/api/generated/model/index.valibot.ts";
import type { ErrorCode } from "../../lib/api/request.ts";
import { noCategoryMessage, toCategoryOptions } from "./category-names.ts";
import { OptionGroupsCard } from "./option-groups-card.tsx";
import { photoTitle } from "./photo-card.tsx";
import {
  type ProductFields,
  type ProductInput,
  productSchema,
  toFormValues,
} from "./product-fields.ts";
import styles from "./product-form.module.css";
import { describeRefusals, GroupsChangedError } from "./product-writes.ts";
import { RecipeCard } from "./recipe-card.tsx";
import { SoldAtCard } from "./sold-at-card.tsx";
import type { RecipeForm } from "./use-recipe-form.ts";

const messages = defineMessages({
  info: { id: "products.form.info", defaultMessage: "Info produk" },
  name: { id: "products.form.name", defaultMessage: "Nama produk" },
  category: { id: "products.form.category", defaultMessage: "Kategori" },
  categoryHelper: {
    id: "products.form.categoryHelper",
    defaultMessage: "Jadi tab di kasir.",
  },
  unit: { id: "products.form.unit", defaultMessage: "Satuan" },
  unitHelper: {
    id: "products.form.unitHelper",
    defaultMessage: "Contoh: pcs, gelas, porsi.",
  },
  price: { id: "products.form.price", defaultMessage: "Harga" },
  taxInPrice: {
    id: "products.form.taxInPrice",
    defaultMessage: "Sudah termasuk PBJT, sesuai Pengaturan › Pajak.",
  },
  taxOnTop: {
    id: "products.form.taxOnTop",
    defaultMessage: "Belum termasuk PBJT, sesuai Pengaturan › Pajak.",
  },
  priceChanged: {
    id: "products.form.priceChanged",
    defaultMessage: "Kasir pakai harga lama sampai sinkron.",
  },
  barcode: {
    id: "products.form.barcode",
    defaultMessage: "Barcode (opsional)",
  },
  barcodePlaceholder: {
    id: "products.form.barcodePlaceholder",
    defaultMessage: "Scan atau ketik barcode",
  },
  barcodeHelper: {
    id: "products.form.barcodeHelper",
    defaultMessage: "Untuk barang kemasan.",
  },
  atTill: { id: "products.form.atTill", defaultMessage: "Di kasir" },
  isTaxed: { id: "products.form.isTaxed", defaultMessage: "Kena PBJT" },
  isTaxedHelper: {
    id: "products.form.isTaxedHelper",
    defaultMessage: "Matikan untuk barang yang tidak kena PBJT.",
  },
  isStocked: { id: "products.form.isStocked", defaultMessage: "Lacak stok" },
  isStockedHelper: {
    id: "products.form.isStockedHelper",
    defaultMessage:
      "Stok berkurang tiap produk ini terjual. Jumlahnya diatur di halaman Stok.",
  },
  hasRecipe: {
    id: "products.form.hasRecipe",
    defaultMessage:
      "Produk ini memakai resep, jadi stok bahan bakunya yang berkurang saat terjual.",
  },
  notSaved: {
    id: "products.form.notSaved",
    defaultMessage: "Produk belum tersimpan",
  },
  groupsChanged: {
    id: "products.form.groupsChanged",
    defaultMessage:
      "Grup pilihan produk ini sudah berubah sejak kamu membukanya. Muat ulang halaman ini, lalu ubah lagi.",
  },
});

const noCategory = "none";

type ProductFormProps = {
  /** For the save button, which stands in the header of the page. */
  id: string;
  session: Session;
  categories: Category[];
  /** As the product is stored, or what a new one starts with. */
  stored: ProductFields;
  hasRecipe?: boolean;
  /** Is saved after the product. Undefined for a new one. */
  recipe?: RecipeForm;
  canManage: boolean;
  /** While a save runs, and when nothing can be saved. */
  isReadOnly: boolean;
  /** The person came to change the price. */
  isPriceFirst?: boolean;
  /** The photo is saved apart from the form. */
  photoCard: ReactNode;
  /** A photo would be lost with the page. */
  hasUnsavedPhoto?: boolean;
  /**
   * Gets what the form holds and what it started from, and gives back what is
   * stored then. Rejects with the error of the API, and the form shows it.
   */
  onSave: (input: ProductInput, base: ProductFields) => Promise<ProductFields>;
  /** Only while the person is still on the page. */
  onSaved?: () => void;
  failureMessages: Partial<Record<ErrorCode, string>>;
};

export function ProductForm({
  id,
  session,
  categories,
  stored,
  hasRecipe = false,
  recipe,
  canManage,
  isReadOnly,
  isPriceFirst = false,
  photoCard,
  hasUnsavedPhoto = false,
  onSave,
  onSaved,
  failureMessages,
}: ProductFormProps) {
  const intl = useIntl();
  const formRef = useRef<HTMLFormElement>(null);
  const [failure, setFailure] = useState<Error | null>(null);
  const [base, setBase] = useState(stored);
  const schema = productSchema(intl);
  const form = useForm({
    defaultValues: toFormValues(base),
    validationLogic: revalidateLogic(),
    validators: { onDynamic: schema },
    onSubmitInvalid: ({ formApi }) =>
      focusFirstInvalidField(formRef.current, formApi),
    onSubmit: async ({ value, formApi }) => {
      if (recipe && !recipe.form.state.isValid) return;
      try {
        const saved = await onSave(v.parse(schema, value), base);
        // Left while the request was open.
        if (!formRef.current) return;
        setBase(saved);
        formApi.reset(toFormValues(saved));
        onSaved?.();
      } catch (error) {
        if (
          !showRefusal(formRef.current, formApi, error, (detail) =>
            toRefusedField(error, detail),
          )
        ) {
          setFailure(error as Error);
        }
      }
    },
  });
  const isDirty = useStore(form.store, (state) => !state.isDefaultValue);
  const isSaving = useStore(form.store, (state) => state.isSubmitting);
  const price = useStore(form.store, (state) => state.values.price);
  const isTaxed = useStore(form.store, (state) => state.values.isTaxed);
  const unit = useStore(form.store, (state) => state.values.unit);
  const taxHint = useTaxHint(session);

  useEffect(() => {
    // A newer answer never takes the place of what somebody has typed.
    if (!form.state.isDefaultValue) return;
    setBase(stored);
    form.reset(toFormValues(stored));
  }, [form, stored]);

  function toRefusedField(error: unknown, { code, field }: ErrorDetail) {
    const isText = field === "name" || field === "unit";
    const message =
      code === "E-100005" && isText
        ? intl.formatMessage(refusedTextMessage)
        : describeRefusals(intl, error)[code];
    return message === undefined ? undefined : { name: field, message };
  }

  async function submit() {
    setFailure(null);
    // Before the fields, so that a wrong one above the recipe gets the focus.
    await recipe?.check();
    await form.handleSubmit();
  }

  const isPriceChanged = base.price !== null && price !== base.price;
  return (
    <>
      <DiscardGuard
        isDirty={isDirty || hasUnsavedPhoto || recipe?.isDirty === true}
        isBusy={isSaving}
      />
      <form
        id={id}
        ref={formRef}
        noValidate
        className={styles.form}
        onSubmit={(event) => {
          event.preventDefault();
          if (!form.state.isSubmitting) void submit();
        }}
      >
        {failure instanceof GroupsChangedError ? (
          <StatusBanner
            tone="error"
            title={intl.formatMessage(messages.notSaved)}
          >
            <FormattedMessage {...messages.groupsChanged} />
          </StatusBanner>
        ) : (
          <SaveFailed
            error={failure}
            session={session}
            title={intl.formatMessage(messages.notSaved)}
            messages={failureMessages}
          />
        )}
        <div className={styles.columns}>
          <div className={styles.column}>
            <Card title={intl.formatMessage(messages.info)}>
              <form.Field name="name">
                {(field) => (
                  <TextField
                    label={intl.formatMessage(messages.name)}
                    // Not the name of the person at the keyboard.
                    autoComplete="off"
                    {...fieldProps(field)}
                    isReadOnly={isReadOnly}
                  />
                )}
              </form.Field>
              <div className={styles.pair}>
                <form.Field name="categoryId">
                  {(field) => (
                    <SelectField
                      label={intl.formatMessage(messages.category)}
                      description={intl.formatMessage(messages.categoryHelper)}
                      {...fieldProps(field)}
                      value={field.state.value ?? noCategory}
                      onChange={(chosen) =>
                        field.handleChange(
                          chosen === noCategory ? null : chosen,
                        )
                      }
                      options={[
                        {
                          id: noCategory,
                          name: intl.formatMessage(noCategoryMessage),
                        },
                        ...toCategoryOptions(
                          intl,
                          categories.filter(
                            (category) =>
                              category.isActive ||
                              category.id === base.categoryId,
                          ),
                        ),
                      ]}
                      isReadOnly={isReadOnly}
                    />
                  )}
                </form.Field>
                <form.Field name="unit">
                  {(field) => (
                    <TextField
                      label={intl.formatMessage(messages.unit)}
                      description={intl.formatMessage(messages.unitHelper)}
                      autoComplete="off"
                      {...fieldProps(field)}
                      isReadOnly={isReadOnly}
                    />
                  )}
                </form.Field>
              </div>
              <div className={styles.pair}>
                <form.Field name="price">
                  {(field) => (
                    <MoneyField
                      label={intl.formatMessage(messages.price)}
                      description={
                        isPriceChanged
                          ? intl.formatMessage(messages.priceChanged)
                          : isTaxed && taxHint
                      }
                      autoFocus={isPriceFirst}
                      {...fieldProps(field)}
                      isReadOnly={isReadOnly}
                    />
                  )}
                </form.Field>
                <form.Field name="barcode">
                  {(field) => (
                    <TextField
                      label={intl.formatMessage(messages.barcode)}
                      placeholder={intl.formatMessage(
                        messages.barcodePlaceholder,
                      )}
                      description={intl.formatMessage(messages.barcodeHelper)}
                      autoComplete="off"
                      onKeyDown={handleScannerEnter}
                      {...fieldProps(field)}
                      isReadOnly={isReadOnly}
                    />
                  )}
                </form.Field>
              </div>
            </Card>
            <form.Field name="modifierGroupIds">
              {(field) => (
                <OptionGroupsCard
                  value={field.state.value}
                  onChange={field.handleChange}
                  canManage={canManage}
                  isReadOnly={isReadOnly}
                />
              )}
            </form.Field>
            {recipe && (
              <RecipeCard
                session={session}
                recipe={recipe}
                name={base.name}
                unit={unit.trim() || base.unit}
                price={price}
                isSaving={isSaving}
              />
            )}
          </div>
          <div className={styles.column}>
            {photoCard}
            <Card title={intl.formatMessage(messages.atTill)}>
              <form.Field name="isTaxed">
                {(field) => (
                  <Checkbox
                    label={intl.formatMessage(messages.isTaxed)}
                    description={intl.formatMessage(messages.isTaxedHelper)}
                    {...fieldProps(field)}
                    isReadOnly={isReadOnly}
                  />
                )}
              </form.Field>
              <form.Field name="isStocked">
                {(field) => (
                  <Checkbox
                    label={intl.formatMessage(messages.isStocked)}
                    description={intl.formatMessage(
                      hasRecipe ? messages.hasRecipe : messages.isStockedHelper,
                    )}
                    {...fieldProps(field)}
                    // The stored value stays, and counts again without a recipe.
                    value={!hasRecipe && field.state.value}
                    isReadOnly={isReadOnly || hasRecipe}
                  />
                )}
              </form.Field>
            </Card>
            {session.permissions.includes("outlets.view") && (
              <form.Field name="unavailableOutletIds">
                {(field) => (
                  <SoldAtCard
                    session={session}
                    value={field.state.value}
                    onChange={field.handleChange}
                    isReadOnly={isReadOnly}
                  />
                )}
              </form.Field>
            )}
          </div>
        </div>
      </form>
    </>
  );
}

/**
 * A scanner types the barcode and Enter. That must not save the form, and a
 * second scan takes the place of the first.
 */
function handleScannerEnter(event: KeyboardEvent<HTMLInputElement>) {
  if (event.key !== "Enter") return;
  event.preventDefault();
  event.currentTarget.select();
}

/** Whether prices contain the tax. Nothing for a role that may not see it. */
function useTaxHint(session: Session): string | undefined {
  const intl = useIntl();
  const { data } = useGetBillSettings({
    query: {
      staleTime: 5 * 60 * 1000,
      enabled: session.permissions.includes("selling-settings.view"),
    },
  });
  if (!data) return undefined;
  return intl.formatMessage(
    data.result.isTaxInclusive ? messages.taxInPrice : messages.taxOnTop,
  );
}

/** Holds the place of the form while the product loads. */
export function ProductSkeleton() {
  const intl = useIntl();
  return (
    <div aria-busy className={styles.columns}>
      <Card title={intl.formatMessage(messages.info)}>
        <SkeletonBar width={240} />
        <SkeletonBar width={160} />
        <SkeletonBar width={160} />
      </Card>
      <Card title={intl.formatMessage(photoTitle)}>
        <SkeletonBar width={120} />
        <SkeletonBar width={120} />
      </Card>
    </div>
  );
}
