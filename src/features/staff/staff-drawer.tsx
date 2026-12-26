import { revalidateLogic, useForm, useStore } from "@tanstack/react-form";
import { type ReactNode, useRef, useState } from "react";
import { defineMessages, FormattedMessage, useIntl } from "react-intl";
import * as v from "valibot";
import { fieldProps } from "../../components/form/field-props.ts";
import { focusFirstInvalidField } from "../../components/form/focus-field.ts";
import {
  refusedTextMessage,
  showRefusal,
} from "../../components/form/show-refusal.ts";
import { Button } from "../../components/ui/button/button.tsx";
import { CloseButton } from "../../components/ui/dialog/close-button.tsx";
import type { LayerProps } from "../../components/ui/dialog/layer.tsx";
import { Drawer } from "../../components/ui/drawer/drawer.tsx";
import { SelectField } from "../../components/ui/select-field/select-field.tsx";
import type {
  ErrorDetail,
  Session,
} from "../../lib/api/generated/model/index.valibot.ts";
import { ApiError, type ErrorCode } from "../../lib/api/request.ts";
import { NameField } from "./name-field.tsx";
import { OutletChoice } from "./outlet-choice.tsx";
import styles from "./staff-drawer.module.css";
import {
  offeredOutlets,
  type StaffChoices,
  type StaffInput,
  staffSchema,
  type StaffValues,
} from "./staff-input.ts";
import { StaffSaveFailed } from "./staff-save-failed.tsx";

const messages = defineMessages({
  role: { id: "staff.drawer.role", defaultMessage: "Peran" },
  chooseRole: { id: "staff.drawer.chooseRole", defaultMessage: "Pilih peran" },
  outlets: { id: "staff.drawer.outlets", defaultMessage: "Outlet" },
  cancel: { id: "staff.drawer.cancel", defaultMessage: "Batal" },
  save: { id: "staff.drawer.save", defaultMessage: "Simpan" },
  notSaved: {
    id: "staff.drawer.notSaved",
    defaultMessage: "Profil belum tersimpan",
  },
  notAdded: {
    id: "staff.drawer.notAdded",
    defaultMessage: "Staf belum tersimpan",
  },
  roleGone: {
    id: "staff.drawer.roleGone",
    defaultMessage: "Peran ini sudah dihapus. Pilih peran lain.",
  },
  foreignOutlet: {
    id: "staff.drawer.foreignOutlet",
    defaultMessage: "Kamu tidak mengelola salah satu outlet ini. Pilih lagi.",
  },
  archivedOutlet: {
    id: "staff.drawer.archivedOutlet",
    defaultMessage: "Salah satu outlet sudah diarsipkan. Pilih lagi.",
  },
});

type StaffDrawerProps = Pick<
  LayerProps,
  "title" | "subtitle" | "onClose" | "returnFocusTo"
> & {
  session: Session;
  /** Whom it is about. Undefined for a new person. */
  staffId?: string;
  defaultValues: StaffInput;
  choices: StaffChoices;
  /** Nobody can change the role and the outlets now. The name stays free. */
  areRightsFixed?: boolean;
  /** What to know about the role that is chosen, below it. */
  roleNotice?: (roleId: string | null) => ReactNode;
  /** What happens after saving, below the fields. */
  note: string;
  isSaving: boolean;
  /** Rejects with the error of the API, and the form shows it. */
  onSave: (values: StaffValues) => Promise<void>;
  /** The text under the role, when a refusal for the outlets is about it. */
  roleRefusal?: (values: StaffValues) => string | undefined;
  /** The text for a code that says something else here. */
  failureMessages: Partial<Record<ErrorCode, string>>;
};

export function StaffDrawer({
  session,
  staffId,
  defaultValues,
  choices,
  areRightsFixed = false,
  roleNotice,
  note,
  isSaving,
  onSave,
  roleRefusal,
  failureMessages,
  ...layerProps
}: StaffDrawerProps) {
  const intl = useIntl();
  const formRef = useRef<HTMLFormElement>(null);
  const [failure, setFailure] = useState<Error | null>(null);
  const schema = staffSchema(intl, choices);
  const form = useForm({
    defaultValues,
    validationLogic: revalidateLogic(),
    validators: { onDynamic: schema },
    onSubmitInvalid: ({ formApi }) =>
      focusFirstInvalidField(formRef.current, formApi),
    onSubmit: async ({ value, formApi }) => {
      const values = v.parse(schema, value);
      try {
        await onSave(values);
      } catch (error) {
        const toField = (detail: ErrorDetail) => toRefusedField(detail, values);
        if (showRefusal(formRef.current, formApi, error, toField)) return;
        if (error instanceof ApiError && error.hasCode("E-130007")) {
          // From now on the fields are locked, and nobody could change them back.
          formApi.setFieldValue("roleId", defaultValues.roleId);
          formApi.setFieldValue("outlets", defaultValues.outlets);
        }
        setFailure(error as Error);
      }
    },
  });
  const isDirty = useStore(form.store, (state) => !state.isDefaultValue);

  function toRefusedField({ code, field }: ErrorDetail, values: StaffValues) {
    const isRefused = (name: string) =>
      code === "E-100005" && field.startsWith(name);
    if (isRefused("name")) return refusal("name", refusedTextMessage);
    if (code === "E-130003" || isRefused("roleId")) {
      return refusal("roleId", messages.roleGone);
    }
    const roleText = code === "E-180002" ? roleRefusal?.(values) : undefined;
    if (roleText) return { name: "roleId", message: roleText };
    if (code === "E-180002" || isRefused("outletIds")) {
      return refusal("outlets", messages.foreignOutlet);
    }
    if (code === "E-180004") return refusal("outlets", messages.archivedOutlet);
    return undefined;
  }

  function refusal(name: keyof StaffInput, message: { id: string }) {
    return { name, message: intl.formatMessage(message) };
  }

  return (
    <Drawer
      {...layerProps}
      formRef={formRef}
      isDirty={isDirty}
      isBusy={isSaving}
      banner={
        <StaffSaveFailed
          error={failure}
          session={session}
          title={intl.formatMessage(
            staffId === undefined ? messages.notAdded : messages.notSaved,
          )}
          messages={failureMessages}
        />
      }
      onSubmit={() => {
        if (form.state.isSubmitting) return;
        setFailure(null);
        void form.handleSubmit();
      }}
      footer={
        <>
          <CloseButton>
            <FormattedMessage {...messages.cancel} />
          </CloseButton>
          <Button type="submit" isPending={isSaving}>
            <FormattedMessage {...messages.save} />
          </Button>
        </>
      }
    >
      <div className={styles.fields}>
        <form.Field name="name">
          {(field) => (
            <NameField
              {...fieldProps(field)}
              session={session}
              staffId={staffId}
              isReadOnly={isSaving}
            />
          )}
        </form.Field>
        <form.Field name="roleId">
          {(field) => {
            const { value, ...props } = fieldProps(field);
            const isOffered = choices.roles.some(({ id }) => id === value);
            return (
              <SelectField
                {...props}
                label={intl.formatMessage(messages.role)}
                placeholder={intl.formatMessage(messages.chooseRole)}
                // One that is gone by now has no name to show.
                value={isOffered ? value : null}
                options={choices.roles}
                isReadOnly={isSaving || areRightsFixed}
              />
            );
          }}
        </form.Field>
        <form.Subscribe selector={({ values }) => values.roleId}>
          {(roleId) => roleNotice?.(roleId)}
        </form.Subscribe>
        <form.Field name="outlets">
          {(field) => {
            const { value, ...props } = fieldProps(field);
            return (
              <OutletChoice
                {...props}
                label={intl.formatMessage(messages.outlets)}
                value={offeredOutlets(value, choices)}
                outlets={choices.outlets}
                canGiveAll={choices.canGiveAll}
                isReadOnly={isSaving || areRightsFixed}
              />
            );
          }}
        </form.Field>
        <p className={`lumio-text-caption ${styles.note}`}>{note}</p>
      </div>
    </Drawer>
  );
}
