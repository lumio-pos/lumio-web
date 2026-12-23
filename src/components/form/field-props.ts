type FormField = {
  name: string;
  state: {
    value: string;
    meta: { errors: ({ message: string } | undefined)[] };
  };
  handleChange: (value: string) => void;
};

/** Connects a TextField or PasswordField to its field of TanStack Form. */
export function fieldProps(field: FormField) {
  return {
    name: field.name,
    value: field.state.value,
    onChange: field.handleChange,
    error: field.state.meta.errors[0]?.message,
  };
}
