import { revalidateLogic, useForm } from "@tanstack/react-form";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useRef, useState } from "react";
import { defineMessages, FormattedMessage, useIntl } from "react-intl";
import * as v from "valibot";
import { fieldProps } from "../../components/form/field-props.ts";
import { focusFirstInvalidField } from "../../components/form/focus-field.ts";
import { showRefusal } from "../../components/form/show-refusal.ts";
import { SaveFailed } from "../../components/save-failed.tsx";
import { Button } from "../../components/ui/button/button.tsx";
import { CloseButton } from "../../components/ui/dialog/close-button.tsx";
import { Dialog } from "../../components/ui/dialog/dialog.tsx";
import type { LayerProps } from "../../components/ui/dialog/layer.tsx";
import { SelectField } from "../../components/ui/select-field/select-field.tsx";
import { TextField } from "../../components/ui/text-field/text-field.tsx";
import { useCreateRole } from "../../lib/api/generated/endpoints.ts";
import type {
  ErrorDetail,
  Role,
  Session,
} from "../../lib/api/generated/model/index.valibot.ts";
import { invalidateReads } from "../../lib/api/invalidate.ts";
import { describeRefusedName, roleNameField } from "./role-input.ts";
import { roleQuery, rolesQuery } from "./role-query.ts";

const messages = defineMessages({
  title: { id: "roles.create.title", defaultMessage: "Buat peran" },
  subtitle: {
    id: "roles.create.subtitle",
    defaultMessage:
      "Peran baru dimulai dari salinan. Setelah dibuat, kamu langsung bisa mengatur izinnya.",
  },
  name: { id: "roles.create.name", defaultMessage: "Nama peran" },
  nameHelper: {
    id: "roles.create.nameHelper",
    defaultMessage: "Contoh: Kepala toko atau Kasir senior.",
  },
  source: { id: "roles.create.source", defaultMessage: "Salin izin dari" },
  sourcePlaceholder: {
    id: "roles.create.sourcePlaceholder",
    defaultMessage: "Pilih peran",
  },
  sourceEmpty: {
    id: "roles.create.sourceEmpty",
    defaultMessage: "Pilih peran yang mau disalin.",
  },
  sourceGone: {
    id: "roles.create.sourceGone",
    defaultMessage: "Peran ini sudah dihapus. Pilih peran lain.",
  },
  cancel: { id: "roles.create.cancel", defaultMessage: "Batal" },
  notCreated: {
    id: "roles.create.notCreated",
    defaultMessage: "Peran belum tersimpan",
  },
  missingRight: {
    id: "roles.create.missingRight",
    defaultMessage:
      "Peran yang disalin punya izin yang tidak kamu punya. Pilih peran lain.",
  },
});
const copiedMessages = defineMessages<{ copied: { count: number } }>({
  copied: {
    id: "roles.create.copied",
    defaultMessage: "{count, number} izin ikut tersalin. Stafnya tidak ikut.",
  },
});

type CreateRoleProps = Pick<LayerProps, "onClose" | "returnFocusTo"> & {
  session: Session;
  /** The role to copy. Without it the person picks one. */
  source?: Role;
};

/** Every role starts as a copy. The page of the new one opens next. */
export function CreateRole({
  session,
  source,
  ...layerProps
}: CreateRoleProps) {
  const intl = useIntl();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const formRef = useRef<HTMLFormElement>(null);
  const [failure, setFailure] = useState<Error | null>(null);
  // The same for every try. The API knows a repeat by it, so an answer that got
  // lost never makes a second role.
  const [id] = useState(() => crypto.randomUUID());
  // The page of a role can be open without the list.
  const { data: roles = source ? [source] : [] } = useQuery(rolesQuery);
  const create = useCreateRole({
    mutation: {
      onSuccess: async ({ result }) => {
        queryClient.setQueryData(roleQuery(queryClient, id).queryKey, result);
        // Left with the Back button meanwhile. A late answer must not move the
        // person.
        if (!formRef.current) return;
        await navigate({ to: "/roles/$roleId", params: { roleId: id } });
      },
      // After a failure too: the name or the role to copy is not what the list
      // says, or the answer got lost.
      onSettled: () => void invalidateReads(queryClient, "/api/roles"),
    },
  });
  const schema = v.object({
    name: roleNameField(intl),
    sourceRoleId: v.string(intl.formatMessage(messages.sourceEmpty)),
  });
  const form = useForm({
    defaultValues: { name: "", sourceRoleId: source?.id ?? null },
    validationLogic: revalidateLogic(),
    validators: { onDynamic: schema },
    onSubmitInvalid: ({ formApi }) =>
      focusFirstInvalidField(formRef.current, formApi),
    onSubmit: async ({ value, formApi }) => {
      try {
        await create.mutateAsync({ data: { id, ...v.parse(schema, value) } });
      } catch (error) {
        if (!showRefusal(formRef.current, formApi, error, toRefusedField)) {
          setFailure(error as Error);
        }
      }
    },
  });

  function toRefusedField(detail: ErrorDetail) {
    if (detail.code === "E-130003") {
      return {
        name: "sourceRoleId",
        message: intl.formatMessage(messages.sourceGone),
      };
    }
    const { name } = form.state.values;
    const message = describeRefusedName(intl, queryClient, name, detail);
    return message === undefined ? undefined : { name: "name", message };
  }

  return (
    <Dialog
      {...layerProps}
      title={intl.formatMessage(messages.title)}
      subtitle={<FormattedMessage {...messages.subtitle} />}
      formRef={formRef}
      isBusy={create.isPending}
      banner={
        <SaveFailed
          error={failure}
          session={session}
          title={intl.formatMessage(messages.notCreated)}
          messages={{ "E-130005": intl.formatMessage(messages.missingRight) }}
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
          <Button type="submit" isPending={create.isPending}>
            <FormattedMessage {...messages.title} />
          </Button>
        </>
      }
    >
      <form.Field name="name">
        {(field) => (
          <TextField
            label={intl.formatMessage(messages.name)}
            description={intl.formatMessage(messages.nameHelper)}
            // Not the name of the person at the keyboard.
            autoComplete="off"
            autoFocus
            {...fieldProps(field)}
            isReadOnly={create.isPending}
          />
        )}
      </form.Field>
      <form.Field name="sourceRoleId">
        {(field) => {
          // Somebody else can have deleted the chosen one.
          const chosen = roles.find(
            ({ id: each }) => each === field.state.value,
          );
          return (
            <SelectField
              label={intl.formatMessage(messages.source)}
              placeholder={intl.formatMessage(messages.sourcePlaceholder)}
              description={
                chosen &&
                intl.formatMessage(copiedMessages.copied, {
                  // Only the owner ever manages roles, so no copy gets that.
                  count: chosen.permissions.filter(
                    (permission) => permission !== "roles.manage",
                  ).length,
                })
              }
              {...fieldProps(field)}
              value={chosen?.id ?? null}
              options={roles}
              isReadOnly={create.isPending}
            />
          );
        }}
      </form.Field>
    </Dialog>
  );
}
