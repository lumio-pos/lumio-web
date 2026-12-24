import { CaretDownIcon, CheckIcon } from "@phosphor-icons/react";
import {
  type KeyboardEvent,
  useEffect,
  useEffectEvent,
  useId,
  useState,
} from "react";
import {
  Button,
  ComboBox as AriaComboBox,
  Group,
  Input,
  Label,
  ListBox,
  ListBoxItem,
  Popover,
} from "react-aria-components";
import { defineMessages, useIntl } from "react-intl";
import type { CompactProps, FieldProps } from "../../form/field-props.ts";
import { speak } from "../../speak.ts";
import menuStyles from "../menu/menu.module.css";
import { FieldHelp } from "../text-field/field-help.tsx";
import fieldStyles from "../text-field/text-field.module.css";
import styles from "./combo-box.module.css";

const messages = defineMessages({
  loading: { id: "ui.comboBox.loading", defaultMessage: "Memuat" },
});

/** The API takes no more. */
const maxLength = 120;
const typingPause = 300;

export type ComboBoxOption = {
  id: string;
  name: string;
  /** Behind the name in the menu, such as a unit. The search passes it by. */
  secondary?: string;
};

type ComboBoxProps = FieldProps<ComboBoxOption | null> &
  CompactProps & {
    options: ComboBoxOption[];
    /**
     * The server filters, and `options` are its answer to this text. Called
     * when the person stops typing. Enter then takes the only one, such as the
     * item of a barcode. Without it the browser filters by name.
     */
    onSearch?: (text: string) => void;
    /** `options` are not the answer yet. Shows as long as there are none. */
    isLoading?: boolean;
    /** What the menu says when nothing fits, such as "Item tidak ditemukan". */
    emptyText: string;
    /** What the menu says when the options did not come. */
    failure?: string;
    /** What an empty field means, such as "Semua item". */
    placeholder?: string;
  };

/** A select with a search, for lists that are too long to read. */
export function ComboBox({
  label,
  name,
  value,
  onChange,
  description,
  error,
  autoFocus,
  isReadOnly = false,
  size = "medium",
  isLabelHidden = false,
  options,
  onSearch,
  isLoading = false,
  emptyText,
  failure,
  placeholder,
}: ComboBoxProps) {
  const intl = useIntl();
  const helperId = useId();
  const helper = error ? undefined : description;
  // Undefined while nobody searches: the field then shows the chosen option,
  // which the server may leave out of `options`.
  const [typed, setTyped] = useState<{ text: string; isEntered: boolean }>();
  const search = typed?.text.trim() ?? "";
  const [sent, setSent] = useState("");

  const sendSearch = useEffectEvent(() => {
    if (search === sent) return;
    setSent(search);
    onSearch?.(search);
  });
  useEffect(() => {
    const timer = setTimeout(sendSearch, typingPause);
    return () => clearTimeout(timer);
  }, [search]);

  // A scanner types a barcode and Enter, long before the server has answered.
  const isAnswered = search === sent && !isLoading;
  const isEntered = typed?.isEntered && isAnswered;
  const takeOnlyOption = useEffectEvent(() => {
    if (options.length === 1) choose(options[0].id);
  });
  useEffect(() => {
    if (isEntered) takeOnlyOption();
  }, [isEntered]);

  function choose(id: ComboBoxOption["id"] | null) {
    // Also called with the same option, when the person leaves the field or
    // presses Escape in the middle of a search.
    if (id !== (value?.id ?? null)) {
      onChange(options.find((option) => option.id === id) ?? null);
    } else if (typed?.isEntered && !isAnswered) {
      // The answer is still to take the place of the barcode.
      return;
    }
    setTyped(undefined);
  }

  function handleEnter(event: KeyboardEvent<HTMLElement>) {
    const isMarked = (event.target as Element).hasAttribute(
      "aria-activedescendant",
    );
    if (event.key !== "Enter" || !onSearch || !search || isMarked) return;
    // Without a marked option React Aria would drop the text.
    event.preventDefault();
    event.stopPropagation();
    setTyped({ text: search, isEntered: true });
  }

  const message = isLoading
    ? intl.formatMessage(messages.loading)
    : (failure ?? emptyText);

  return (
    <AriaComboBox
      data-field={name}
      value={value?.id ?? null}
      onChange={(id) => choose(id === null ? null : String(id))}
      inputValue={typed?.text ?? value?.name ?? ""}
      onInputChange={(text) => {
        setTyped({ text, isEntered: false });
        if (text === "") onChange(null);
      }}
      // The text also changes when a search ends, and the menu must stay closed
      // then.
      menuTrigger={typed === undefined ? "manual" : "input"}
      {...(onSearch ? { items: options } : { defaultItems: options })}
      allowsEmptyCollection
      autoFocus={autoFocus}
      isReadOnly={isReadOnly}
      isInvalid={Boolean(error)}
      validationBehavior="aria"
      aria-label={isLabelHidden ? label : undefined}
      aria-describedby={helper ? helperId : undefined}
      className={`${fieldStyles.field} ${fieldStyles[size]}`}
      // Pale text is allowed only on a field that says it is disabled.
      render={(rootProps) => (
        <div
          {...rootProps}
          aria-disabled={isReadOnly || undefined}
          onKeyDownCapture={handleEnter}
        />
      )}
    >
      {!isLabelHidden && (
        <Label className={`lumio-text-body-m ${fieldStyles.label}`}>
          {label}
        </Label>
      )}
      {/* The menu gets its width from the group. */}
      <Group role="presentation" className={fieldStyles.box}>
        <Input
          maxLength={maxLength}
          placeholder={placeholder}
          title={value?.name}
          className={`lumio-text-body-l ${fieldStyles.input} ${styles.input}`}
        />
        <Button className={styles.toggle}>
          <CaretDownIcon aria-hidden className={menuStyles.icon} />
        </Button>
        <div className={fieldStyles.border} />
      </Group>
      <Popover
        offset={4}
        maxHeight={320}
        className={`${menuStyles.menu} ${styles.menu}`}
      >
        <ListBox<ComboBoxOption>
          className={menuStyles.list}
          renderEmptyState={() => <Message text={message} />}
        >
          {(option) => <Option {...option} />}
        </ListBox>
      </Popover>
      <FieldHelp helperId={helperId} helper={helper} error={error} />
    </AriaComboBox>
  );
}

/** The focus stays in the field, so nobody hears what the menu says. */
function Message({ text }: { text: string }) {
  useEffect(() => speak(text), [text]);
  return <div className={`lumio-text-body-m ${styles.message}`}>{text}</div>;
}

function Option({ id, name, secondary }: ComboBoxOption) {
  const text = secondary ? `${name} · ${secondary}` : name;
  return (
    <ListBoxItem
      id={id}
      textValue={name}
      className={`lumio-text-body-m ${menuStyles.item}`}
    >
      {({ isSelected }) => (
        <>
          <span className={menuStyles.text}>{text}</span>
          {isSelected && <CheckIcon aria-hidden className={menuStyles.icon} />}
        </>
      )}
    </ListBoxItem>
  );
}
