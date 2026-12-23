import { CheckIcon } from "@phosphor-icons/react";
import { useId } from "react";
import {
  Label,
  RadioButton,
  RadioField,
  RadioGroup,
} from "react-aria-components";
import type { FieldProps } from "../../form/field-props.ts";
import { Badge } from "../badge/badge.tsx";
import { FieldHelp } from "../text-field/field-help.tsx";
import fieldStyles from "../text-field/text-field.module.css";
import styles from "./option-cards.module.css";

type Option = {
  id: string;
  title: string;
  /** Large, such as a price or a size. */
  figure?: string;
  description?: string;
  badge?: string;
};

type OptionCardsProps = FieldProps<string | null> & { options: Option[] };

/** One choice out of a few, all of them in view. Two stand beside each other. */
export function OptionCards({
  label,
  name,
  value,
  onChange,
  description,
  error,
  autoFocus,
  isReadOnly = false,
  options,
}: OptionCardsProps) {
  const helperId = useId();
  const helper = error ? undefined : description;
  return (
    <RadioGroup
      data-field={name}
      value={value}
      onChange={onChange}
      isReadOnly={isReadOnly}
      isInvalid={Boolean(error)}
      validationBehavior="aria"
      aria-describedby={helper ? helperId : undefined}
      className={fieldStyles.field}
      // Pale text is allowed only on a field that says it is disabled.
      render={(groupProps) => (
        <div {...groupProps} aria-disabled={isReadOnly || undefined} />
      )}
    >
      <Label className={`lumio-text-label ${fieldStyles.label}`}>{label}</Label>
      <div className={styles.cards}>
        {options.map((option, index) => (
          <OptionCard
            key={option.id}
            {...option}
            autoFocus={
              autoFocus && (value === null ? index === 0 : option.id === value)
            }
          />
        ))}
      </div>
      <FieldHelp helperId={helperId} helper={helper} error={error} />
    </RadioGroup>
  );
}

function OptionCard({
  id,
  title,
  figure,
  description,
  badge,
  autoFocus,
}: Option & { autoFocus?: boolean }) {
  const titleId = useId();
  const badgeId = useId();
  const figureId = useId();
  const descriptionId = useId();
  return (
    <RadioField
      value={id}
      autoFocus={autoFocus}
      // The whole card is the label, and would be read as one long name.
      aria-labelledby={titleId}
      aria-describedby={
        [figure && figureId, description && descriptionId, badge && badgeId]
          .filter(Boolean)
          .join(" ") || undefined
      }
      className={styles.field}
    >
      <RadioButton className={styles.card}>
        {({ isSelected }) => (
          <>
            <span className={styles.top}>
              <span id={titleId} className={`lumio-text-label ${styles.title}`}>
                {title}
              </span>
              {badge && (
                <span id={badgeId}>
                  <Badge tone="success">{badge}</Badge>
                </span>
              )}
              {isSelected && <CheckIcon aria-hidden className={styles.check} />}
            </span>
            {figure && (
              <span id={figureId} className="lumio-text-title-m">
                {figure}
              </span>
            )}
            {description && (
              <span
                id={descriptionId}
                className={`lumio-text-caption ${styles.description}`}
              >
                {description}
              </span>
            )}
          </>
        )}
      </RadioButton>
    </RadioField>
  );
}
