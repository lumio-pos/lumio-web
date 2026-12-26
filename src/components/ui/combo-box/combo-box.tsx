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

/** The choice that takes the chosen option back. */
const allId = "all";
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
     * What is typed and not chosen, for a form that has to know it. The field
     * then keeps it when the person leaves. Without it the text goes.
     */
    text?: string;
    onTextChange?: (text: string) => void;
    /**
     * The server filters, and `options` are its answer to this text. Called
     * when the person stops typing. Enter then takes the only one, such as the
     * item of a barcode. Without it the browser filters by name.
     */
    onSearch?: (text: string) => void;
    /**
     * The text also fits something that `options` leave out. Enter then takes
     * nothing, because the only one shown may not be the one that was meant.
     */
    hasHiddenMatch?: boolean;
    /** `options` are not the answer yet. Shows as long as there are none. */
    isLoading?: boolean;
    /** What the menu says when nothing fits, such as "Item tidak ditemukan". */
    emptyText: string;
    /** What the menu says when the options did not come. */
    failure?: string;
    placeholder?: string;
    /**
     * What an empty field means, for a filter, such as "Semua item". It is the
     * first choice of the menu too.
     */
    allLabel?: string;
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
  text: keptText = "",
  onTextChange,
  onSearch,
  hasHiddenMatch = false,
  isLoading = false,
  emptyText,
  failure,
  placeholder,
  allLabel,
}: ComboBoxProps) {
  const intl = useIntl();
  const helperId = useId();
  const helper = error ? undefined : description;
  // Undefined while nobody searches: the field then shows the chosen option,
  // which the server may leave out of `options`.
  const [typed, setTyped] = useState<{ text: string; isEntered: boolean }>();
  const search = (typed?.text ?? keptText).trim();
  const [sent, setSent] = useState("");
  // React Aria closes the menu only when the value changes to something, and
  // some fields never keep the choice. So it is the value for one moment.
  const [justChosen, setJustChosen] = useState<ComboBoxOption | null>(null);
  useEffect(() => {
    if (justChosen) setJustChosen(null);
  }, [justChosen]);
  const shown = justChosen ?? value;
  // Not in place of the message that they are still to come or did not come.
  const choices =
    allLabel !== undefined && !search && options.length > 0
      ? [{ id: allId, name: allLabel }, ...options]
      : options;
  // React Aria closes the menu only after the choice of something.
  const chosenId = shown?.id ?? (allLabel === undefined ? null : allId);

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
    if (options.length === 1 && !hasHiddenMatch) choose(options[0].id);
  });
  useEffect(() => {
    if (isEntered) takeOnlyOption();
  }, [isEntered]);

  function choose(id: ComboBoxOption["id"] | null) {
    // Also called with the same option, when the person leaves the field or
    // presses Escape in the middle of a search.
    if (id !== chosenId) {
      const option = options.find((choice) => choice.id === id) ?? null;
      setJustChosen(option);
      onChange(option);
      onTextChange?.("");
    } else if (typed?.isEntered && !isAnswered) {
      // The answer is still to take the place of the barcode.
      return;
    } else if (value) {
      onTextChange?.("");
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
      value={chosenId}
      onChange={(id) => choose(id === null ? null : String(id))}
      inputValue={typed?.text ?? shown?.name ?? keptText}
      onInputChange={(text) => {
        // React Aria writes the choice into the field, which stays empty here.
        setTyped(text === allLabel ? undefined : { text, isEntered: false });
        if (text === "") onChange(null);
        onTextChange?.(text);
      }}
      // The text also changes when a search ends, and the menu must stay closed
      // then.
      menuTrigger={typed === undefined ? "manual" : "input"}
      {...(onSearch ? { items: choices } : { defaultItems: choices })}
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
          // Not while the name of the chosen option is still to come.
          placeholder={value ? undefined : (allLabel ?? placeholder)}
          title={value?.name}
          className={`lumio-text-body-l ${fieldStyles.input} ${styles.input} ${allLabel ? styles.filter : ""}`}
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
