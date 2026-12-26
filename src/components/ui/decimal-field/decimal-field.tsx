import { useIntl } from "react-intl";
import { formatDecimal, parseDecimal } from "../../../lib/decimal.ts";
import type { CompactProps, FieldProps } from "../../form/field-props.ts";
import { TextField } from "../text-field/text-field.tsx";

type DecimalFieldProps = FieldProps<string> &
  CompactProps & {
    /** Behind the value, such as "ml". */
    suffix?: string;
    /** For quantities: "1.800,5". Without it, as for a percentage, a dot is a comma. */
    hasThousands?: boolean;
    /** For what is added or taken away: "+50", "−30". */
    hasSign?: boolean;
    /** What the column of a small field is about, such as "Jumlah". */
    placeholder?: string;
  };

/**
 * The value is the text as it stands in the field. `parseDecimal`, with the
 * same `hasThousands` and `hasSign`, checks it and gives the decimal for the API.
 */
export function DecimalField({
  hasThousands = false,
  hasSign = false,
  ...fieldProps
}: DecimalFieldProps) {
  const intl = useIntl();
  const { value, onChange, isReadOnly } = fieldProps;

  // Shows how the text is understood. One that is wrong stays for the person
  // to mend, and too many digits are for the form to refuse.
  function showAsRead() {
    const rules = { decimals: Infinity, hasThousands, hasSign };
    const parsed = parseDecimal(value, rules);
    if (isReadOnly || !("value" in parsed)) return;
    const shown = hasThousands
      ? formatDecimal(intl, parsed.value, { hasSign })
      : parsed.value.replace(".", ",");
    if (shown !== value) onChange(shown);
  }

  return (
    <TextField
      {...fieldProps}
      // The number pad of an iPhone has no minus.
      inputMode={hasSign ? undefined : "decimal"}
      onBlur={showAsRead}
    />
  );
}
