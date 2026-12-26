import { revalidateLogic, useForm } from "@tanstack/react-form";
import { useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";
import {
  defineMessage,
  defineMessages,
  FormattedMessage,
  useIntl,
} from "react-intl";
import * as v from "valibot";
import { fieldProps } from "../../components/form/field-props.ts";
import { focusFirstInvalidField } from "../../components/form/focus-field.ts";
import { showRefusal } from "../../components/form/show-refusal.ts";
import { SaveFailed } from "../../components/save-failed.tsx";
import { Button } from "../../components/ui/button/button.tsx";
import { CloseButton } from "../../components/ui/dialog/close-button.tsx";
import { Dialog } from "../../components/ui/dialog/dialog.tsx";
import type { LayerProps } from "../../components/ui/dialog/layer.tsx";
import { TextField } from "../../components/ui/text-field/text-field.tsx";
import { useToast } from "../../components/ui/toast/toast.tsx";
import { useUpdateLegalEntity } from "../../lib/api/generated/endpoints.ts";
import type {
  LegalEntity,
  Session,
} from "../../lib/api/generated/model/index.valibot.ts";
import { invalidateReads } from "../../lib/api/invalidate.ts";
import { legalEntitySchema } from "./legal-entity-input.ts";
import { legalEntitiesQuery } from "./outlet-queries.ts";
import { refusedText } from "./refused-text.ts";

const messages = defineMessages({
  title: {
    id: "outlets.renameLegalEntity.title",
    defaultMessage: "Ubah nama badan usaha",
  },
  subtitle: {
    id: "outlets.renameLegalEntity.subtitle",
    defaultMessage: "Nama baru langsung dipakai di semua outlet.",
  },
  name: {
    id: "outlets.renameLegalEntity.name",
    defaultMessage: "Nama badan usaha",
  },
  asRegistered: {
    id: "outlets.renameLegalEntity.asRegistered",
    defaultMessage: "Sesuai akta.",
  },
  cancel: { id: "outlets.renameLegalEntity.cancel", defaultMessage: "Batal" },
  save: {
    id: "outlets.renameLegalEntity.save",
    defaultMessage: "Simpan nama",
  },
  done: {
    id: "outlets.renameLegalEntity.done",
    defaultMessage: "Nama badan usaha disimpan",
  },
  notSaved: {
    id: "outlets.renameLegalEntity.notSaved",
    defaultMessage: "Nama badan usaha belum tersimpan",
  },
});
const usageMessage = defineMessage<{ count: number }>({
  id: "outlets.renameLegalEntity.usage",
  defaultMessage:
    "Sesuai akta. {count, plural, =0 {Belum dipakai outlet mana pun.} other {Dipakai di # outlet.}}",
});

type RenameLegalEntityProps = Pick<LayerProps, "onClose"> & {
  session: Session;
  /** As the list had it when the dialog opened. */
  legalEntity: LegalEntity;
  /** Undefined when nobody can tell. */
  outletCount: number | undefined;
};

export function RenameLegalEntity({
  session,
  legalEntity,
  outletCount,
  onClose,
}: RenameLegalEntityProps) {
  const intl = useIntl();
  const queryClient = useQueryClient();
  const showToast = useToast();
  const formRef = useRef<HTMLFormElement>(null);
  const [failure, setFailure] = useState<Error | null>(null);
  const update = useUpdateLegalEntity({
    mutation: {
      // Before the list is read again, which can take long or fail.
      onSuccess: ({ result }) => {
        queryClient.setQueryData(
          legalEntitiesQuery.queryKey,
          (list) =>
            list && {
              ...list,
              rows: list.rows.map((row) =>
                row.id === result.id ? result : row,
              ),
            },
        );
      },
      onSettled: () => void invalidateReads(queryClient, "/api/legal-entities"),
    },
  });
  const schema = legalEntitySchema(intl);
  const form = useForm({
    defaultValues: { name: legalEntity.name },
    validationLogic: revalidateLogic(),
    validators: { onDynamic: schema },
    onSubmitInvalid: ({ formApi }) =>
      focusFirstInvalidField(formRef.current, formApi),
    onSubmit: async ({ value, formApi }) => {
      try {
        const { name } = v.parse(schema, value);
        // An earlier try can be stored although no answer came.
        if (name !== legalEntity.name || update.isError) {
          await update.mutateAsync({
            legalEntityId: legalEntity.id,
            data: { name },
          });
          showToast(intl.formatMessage(messages.done));
        }
        onClose();
      } catch (error) {
        const toField = refusedText(intl, "name");
        if (!showRefusal(formRef.current, formApi, error, toField)) {
          setFailure(error as Error);
        }
      }
    },
  });

  return (
    <Dialog
      title={intl.formatMessage(messages.title)}
      subtitle={<FormattedMessage {...messages.subtitle} />}
      formRef={formRef}
      isBusy={update.isPending}
      onClose={onClose}
      banner={
        <SaveFailed
          error={failure}
          session={session}
          title={intl.formatMessage(messages.notSaved)}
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
          <Button type="submit" isPending={update.isPending}>
            <FormattedMessage {...messages.save} />
          </Button>
        </>
      }
    >
      <form.Field name="name">
        {(field) => (
          <TextField
            label={intl.formatMessage(messages.name)}
            description={
              outletCount === undefined
                ? intl.formatMessage(messages.asRegistered)
                : intl.formatMessage(usageMessage, { count: outletCount })
            }
            autoFocus
            {...fieldProps(field)}
            isReadOnly={update.isPending}
          />
        )}
      </form.Field>
    </Dialog>
  );
}
