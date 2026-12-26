import type { ReactNode } from "react";

/** What every field part takes, so that a form binds them all the same way. */
export type FieldProps<Value> = {
  label: string;
  /** The name of the form field. */
  name?: string;
  value: Value;
  onChange: (value: Value) => void;
  /** The error takes its place. */
  description?: ReactNode;
  error?: string;
  autoFocus?: boolean;
  /**
   * Looks disabled and keeps the focus: while a form is sent, and when the
   * person may not change it.
   */
  isReadOnly?: boolean;
};

/** For a field in a table or a toolbar. */
export type CompactProps = {
  size?: "medium" | "small";
  /** For a column that names the field. Screen readers read the label. */
  isLabelHidden?: boolean;
};

type FormField<Value> = {
  name: string;
  state: {
    value: Value;
    meta: { errors: ({ message: string } | undefined)[] };
  };
  handleChange: (value: Value) => void;
};

/** Connects a field part to its field of TanStack Form. */
export function fieldProps<Value>(field: FormField<Value>) {
  return {
    name: field.name,
    value: field.state.value,
    onChange: field.handleChange,
    error: field.state.meta.errors[0]?.message,
  };
}
