import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { defineMessage, defineMessages, useIntl } from "react-intl";
import type { FieldProps } from "../../components/form/field-props.ts";
import { TextField } from "../../components/ui/text-field/text-field.tsx";
import type { Session } from "../../lib/api/generated/model/index.valibot.ts";
import { allStaffQuery } from "../../lib/staff.ts";

const messages = defineMessages({
  label: { id: "staff.nameField.label", defaultMessage: "Nama" },
  placeholder: {
    id: "staff.nameField.placeholder",
    defaultMessage: "Nama yang muncul di kasir",
  },
});
const takenMessage = defineMessage<{ name: string }>({
  id: "staff.nameField.taken",
  defaultMessage:
    "Sudah ada staf bernama {name}. Nama yang sama tetap boleh dipakai.",
});

type NameFieldProps = Omit<
  FieldProps<string>,
  "label" | "description" | "autoFocus"
> & {
  session: Session;
  /** Whose name it is. Undefined for a new person. */
  staffId: string | undefined;
};

/** Two people may have the same name, but nobody should do it by mistake. */
export function NameField({ session, staffId, ...field }: NameFieldProps) {
  const intl = useIntl();
  const everybody = useQuery(allStaffQuery(session)).data?.rows ?? [];
  // On the way to a longer name, a shorter one can be that of somebody else.
  const typed = useSettledText(field.value);
  const namesake = everybody.find(
    ({ id, name }) =>
      id !== staffId && toComparable(name) === toComparable(typed),
  );
  return (
    <TextField
      {...field}
      label={intl.formatMessage(messages.label)}
      placeholder={intl.formatMessage(messages.placeholder)}
      description={
        namesake && intl.formatMessage(takenMessage, { name: namesake.name })
      }
      autoFocus
    />
  );
}

function toComparable(name: string) {
  return name.trim().toLowerCase();
}

/** The text once the person has stopped typing for a moment. */
function useSettledText(text: string): string {
  const [settled, setSettled] = useState(text);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(text), 300);
    return () => clearTimeout(timer);
  }, [text]);
  return settled;
}
