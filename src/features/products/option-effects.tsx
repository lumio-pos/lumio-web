import { PlusIcon } from "@phosphor-icons/react";
import { type ReactNode, useId, useRef, useState } from "react";
import {
  defineMessage,
  defineMessages,
  FormattedMessage,
  useIntl,
} from "react-intl";
import { Button } from "../../components/ui/button/button.tsx";
import type {
  IngredientQuantity,
  Item,
} from "../../lib/api/generated/model/index.valibot.ts";
import { describeLine } from "./ingredient-lines.ts";
import styles from "./option-effects.module.css";

const messages = defineMessages({
  none: {
    id: "products.optionEffects.none",
    defaultMessage: "Tidak mengubah resep",
  },
  open: {
    id: "products.optionEffects.open",
    defaultMessage: "Atur efek stok",
  },
  add: { id: "products.optionEffects.add", defaultMessage: "Tambah bahan" },
});
const titleMessage = defineMessage<{ name: string }>({
  id: "products.optionEffects.title",
  defaultMessage: "Efek ke stok kalau {name} dipilih",
});

/** The API takes no more. */
const maxLines = 20;

type OptionEffectsProps = {
  /** As it stands in the form by now. */
  optionName: string;
  stored: IngredientQuantity[];
  /** By name, the archived ones included. */
  ingredients: Item[];
  /** How many lines the form has. */
  count: number;
  isDisabled: boolean;
  onAdd: () => void;
  onRemove: (index: number) => void;
  children: (index: number, onRemove: () => void) => ReactNode;
};

/**
 * For what takes the place of a pressed button. A new line has the focus after
 * it, because its field asks for it later.
 */
const takeFocus = (element: HTMLElement | null) => element?.focus();

/**
 * What an option adds to the recipe and takes away from it: in words, and after
 * a press as the lines that change it.
 */
export function OptionEffects({
  optionName,
  stored,
  ingredients,
  count,
  isDisabled,
  onAdd,
  onRemove,
  children: renderLine,
}: OptionEffectsProps) {
  const intl = useIntl();
  const titleId = useId();
  const addRef = useRef<HTMLButtonElement>(null);
  const [isOpened, setIsOpened] = useState(false);
  const title = intl.formatMessage(titleMessage, { name: optionName });

  // The box goes away with its last line.
  if (!isOpened || count === 0) {
    const effects = isOpened ? [] : stored;
    return (
      <div className={styles.closed}>
        <p className={`lumio-text-caption ${styles.summary}`}>
          {effects
            .map((line) =>
              describeLine(intl, line, ingredients, { hasSign: true }),
            )
            // No line starts with the dot.
            .join("\u00a0· ") || intl.formatMessage(messages.none)}
        </p>
        <span id={titleId} hidden>
          {title}
        </span>
        <Button
          ref={isOpened ? takeFocus : undefined}
          variant="ghost"
          size="small"
          isDisabled={isDisabled}
          aria-describedby={titleId}
          onPress={() => {
            setIsOpened(true);
            if (count === 0) onAdd();
          }}
        >
          <FormattedMessage {...messages.open} />
        </Button>
      </div>
    );
  }
  return (
    <div role="group" aria-labelledby={titleId} className={styles.box}>
      <h4
        ref={takeFocus}
        id={titleId}
        tabIndex={-1}
        className={`lumio-text-label ${styles.title}`}
      >
        {title}
      </h4>
      <ul className={styles.lines}>
        {Array.from({ length: count }, (_, index) => (
          // The lines have no id, and the fields of the form go by place.
          <li key={index}>{renderLine(index, () => remove(index))}</li>
        ))}
      </ul>
      <Button
        ref={addRef}
        variant="ghost"
        size="small"
        icon={<PlusIcon />}
        isDisabled={isDisabled || count >= maxLines}
        onPress={onAdd}
      >
        <FormattedMessage {...messages.add} />
      </Button>
    </div>
  );

  function remove(index: number) {
    onRemove(index);
    // The button of the last line goes away. The others move up to the next.
    if (index === count - 1) addRef.current?.focus();
  }
}
