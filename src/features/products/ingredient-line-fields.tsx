import { XIcon } from "@phosphor-icons/react";
import type { ReactNode } from "react";
import { defineMessage, defineMessages, useIntl } from "react-intl";
import type { FieldProps } from "../../components/form/field-props.ts";
import { Button } from "../../components/ui/button/button.tsx";
import { ComboBox } from "../../components/ui/combo-box/combo-box.tsx";
import { DecimalField } from "../../components/ui/decimal-field/decimal-field.tsx";
import type { Item } from "../../lib/api/generated/model/index.valibot.ts";
import styles from "./ingredient-line-fields.module.css";
import { nameOf } from "./ingredient-lines.ts";

const messages = defineMessages({
  ingredient: {
    id: "products.line.ingredient",
    defaultMessage: "Bahan baku",
  },
  newIngredient: {
    id: "products.line.newIngredient",
    defaultMessage: "bahan baru",
  },
  notFound: {
    id: "products.line.notFound",
    defaultMessage: "Bahan tidak ditemukan",
  },
  noIngredients: {
    id: "products.line.noIngredients",
    defaultMessage: "Belum ada bahan baku. Tambahkan dulu di tab Bahan baku.",
  },
});
const quantityMessage = defineMessage<{ name: string }>({
  id: "products.line.quantity",
  defaultMessage: "Jumlah {name}",
});
const removeMessage = defineMessage<{ name: string }>({
  id: "products.line.remove",
  defaultMessage: "Hapus {name}",
});

type BoundField<Value> = Omit<FieldProps<Value>, "label">;

type IngredientLineFieldsProps = {
  ingredient: BoundField<string | null>;
  quantity: BoundField<string>;
  /** By name, the archived ones included. */
  ingredients: Item[];
  /** What all lines hold. None can hold the ingredient of another. */
  taken: (string | null)[];
  /** Beside the amount, where somebody can see it. */
  cost?: ReactNode;
  /** An option adds the amount or takes it away, and there is less room. */
  isEffect?: boolean;
  isReadOnly: boolean;
  /** Undefined for a person who may not change it. */
  onRemove: (() => void) | undefined;
};

/** An ingredient, how much of it, and the button that takes it away. */
export function IngredientLineFields({
  ingredient,
  quantity,
  ingredients,
  taken,
  cost,
  isEffect = false,
  isReadOnly,
  onRemove,
}: IngredientLineFieldsProps) {
  const intl = useIntl();
  const { value: id } = ingredient;
  const chosen = ingredients.find((each) => each.id === id);
  const name =
    id === null
      ? intl.formatMessage(messages.newIngredient)
      : nameOf(intl, chosen);
  return (
    <div
      className={`${styles.line} ${cost === undefined ? styles.withoutCost : ""} ${isEffect ? styles.effect : ""}`}
    >
      <div className={styles.ingredient}>
        <ComboBox
          {...ingredient}
          label={intl.formatMessage(messages.ingredient)}
          isLabelHidden
          size="small"
          value={id === null ? null : { id, name }}
          onChange={(option) => ingredient.onChange(option?.id ?? null)}
          options={ingredients
            .filter(
              (each) =>
                each.id === id || (each.isActive && !taken.includes(each.id)),
            )
            .map((each) => ({ ...each, secondary: each.unit }))}
          emptyText={intl.formatMessage(
            ingredients.length > 0 ? messages.notFound : messages.noIngredients,
          )}
          // A line that the person has just added.
          autoFocus={id === null}
          isReadOnly={isReadOnly}
        />
      </div>
      <div className={styles.quantity}>
        <DecimalField
          {...quantity}
          label={intl.formatMessage(quantityMessage, { name })}
          isLabelHidden
          size="small"
          hasThousands
          hasSign={isEffect}
          suffix={chosen?.unit}
          isReadOnly={isReadOnly}
        />
      </div>
      {cost !== undefined && (
        <div className={`lumio-text-body-m ${styles.cost}`}>{cost}</div>
      )}
      {onRemove && (
        <div className={styles.remove}>
          <Button
            variant="ghost"
            size="small"
            icon={<XIcon />}
            isIconOnly
            isDisabled={isReadOnly}
            onPress={onRemove}
          >
            {intl.formatMessage(removeMessage, { name })}
          </Button>
        </div>
      )}
    </div>
  );
}
