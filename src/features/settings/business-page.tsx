import { revalidateLogic, useForm, useStore } from "@tanstack/react-form";
import { useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { defineMessages, FormattedMessage, useIntl } from "react-intl";
import * as v from "valibot";
import { DiscardGuard } from "../../components/discard-guard.tsx";
import { fieldProps } from "../../components/form/field-props.ts";
import { focusFirstInvalidField } from "../../components/form/focus-field.ts";
import {
  refusedTextMessage,
  showRefusal,
} from "../../components/form/show-refusal.ts";
import { LoadFailed } from "../../components/layout/load-failed.tsx";
import { PendingStatus } from "../../components/pending-status.tsx";
import { Button } from "../../components/ui/button/button.tsx";
import { Card } from "../../components/ui/card/card.tsx";
import { TextField } from "../../components/ui/text-field/text-field.tsx";
import { useToast } from "../../components/ui/toast/toast.tsx";
import { readOnlyReason } from "../../lib/access.ts";
import {
  getGetTenantQueryKey,
  useGetTenant,
  useUpdateTenant,
} from "../../lib/api/generated/endpoints.ts";
import type { Session } from "../../lib/api/generated/model/index.valibot.ts";
import { hasFailed, isLoading, useRetry } from "../../lib/query-state.ts";
import { FieldSkeleton } from "./field-skeleton.tsx";
import styles from "./form.module.css";
import { keepSaved } from "./keep-saved.ts";
import { SettingNotSaved } from "./setting-not-saved.tsx";
import { SettingsPage } from "./settings-page.tsx";

const messages = defineMessages({
  title: { id: "settings.business.title", defaultMessage: "Nama usaha" },
  description: {
    id: "settings.business.description",
    defaultMessage:
      "Muncul di back office, aplikasi pemilik, dan tagihan berikutnya. Tagihan yang sudah terbit tetap memakai nama lama.",
  },
  name: { id: "settings.business.name", defaultMessage: "Nama usaha" },
  onlyOwner: {
    id: "settings.business.onlyOwner",
    defaultMessage: "Hanya pemilik usaha yang bisa mengubah nama ini.",
  },
  save: { id: "settings.business.save", defaultMessage: "Simpan" },
  saved: {
    id: "settings.business.saved",
    defaultMessage: "Nama usaha tersimpan",
  },
  notSaved: {
    id: "settings.business.notSaved",
    defaultMessage: "Nama usaha belum tersimpan",
  },
  loadFailed: {
    id: "settings.business.loadFailed",
    defaultMessage: "Nama usaha belum bisa dibuka",
  },
  empty: {
    id: "settings.business.empty",
    defaultMessage: "Tulis nama usaha kamu.",
  },
  tooLong: {
    id: "settings.business.tooLong",
    defaultMessage: "Nama usaha terlalu panjang. Pakai maksimal 100 karakter.",
  },
});

export function BusinessPage({ session }: { session: Session }) {
  const intl = useIntl();
  // The sidebar keeps the name for some minutes, a form needs the one of now.
  const tenant = useGetTenant({ query: { staleTime: 0 } });
  const { titleRef, retry } = useRetry([tenant]);
  const [failure, setFailure] = useState<Error | null>(null);
  return (
    <SettingsPage session={session} part="business">
      <PendingStatus isPending={isLoading(tenant)} />
      <SettingNotSaved
        error={failure}
        session={session}
        title={intl.formatMessage(messages.notSaved)}
      />
      <Card
        ref={titleRef}
        title={intl.formatMessage(messages.title)}
        description={<FormattedMessage {...messages.description} />}
      >
        {tenant.data ? (
          <BusinessNameForm
            session={session}
            savedName={tenant.data.result.name}
            onFailure={setFailure}
          />
        ) : hasFailed(tenant) ? (
          <LoadFailed
            title={intl.formatMessage(messages.loadFailed)}
            isRetrying={tenant.isFetching}
            onRetry={() => void retry()}
          />
        ) : (
          <FieldSkeleton />
        )}
      </Card>
    </SettingsPage>
  );
}

type BusinessNameFormProps = {
  session: Session;
  savedName: string;
  /** Null when the person tries again. */
  onFailure: (error: Error | null) => void;
};

function BusinessNameForm({
  session,
  savedName,
  onFailure,
}: BusinessNameFormProps) {
  const intl = useIntl();
  const queryClient = useQueryClient();
  const showToast = useToast();
  const formRef = useRef<HTMLFormElement>(null);
  // A refused save reads the session again. Asked at every render, this would
  // take the button away while the text says to press it once more.
  const [mayWrite] = useState(() =>
    session.permissions.includes("outlets.manage"),
  );
  const locked = readOnlyReason(intl, session);
  const save = useUpdateTenant({
    mutation: keepSaved(queryClient, getGetTenantQueryKey()),
  });
  const schema = v.object({
    name: v.pipe(
      v.string(),
      v.trim(),
      v.nonEmpty(intl.formatMessage(messages.empty)),
      v.maxCodePoints(100, intl.formatMessage(messages.tooLong)),
    ),
  });
  const form = useForm({
    defaultValues: { name: savedName },
    validationLogic: revalidateLogic(),
    validators: { onDynamic: schema },
    onSubmitInvalid: ({ formApi }) =>
      focusFirstInvalidField(formRef.current, formApi),
    onSubmit: async ({ value, formApi }) => {
      const data = v.parse(schema, value);
      try {
        // Also a name without a change goes out. An earlier try can have stored
        // another one, although its answer got lost.
        await save.mutateAsync({ data });
        // Without the values it takes a name that somebody else saves later.
        formApi.reset(data);
        showToast(intl.formatMessage(messages.saved));
      } catch (error) {
        const isOnField = showRefusal(
          formRef.current,
          formApi,
          error,
          ({ field }) => ({
            name: field,
            message: intl.formatMessage(refusedTextMessage),
          }),
        );
        if (!isOnField) onFailure(error as Error);
      }
    },
  });
  const isDirty = useStore(form.store, (state) => !state.isDefaultValue);

  return (
    <form
      ref={formRef}
      className={styles.form}
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        if (form.state.isSubmitting) return;
        onFailure(null);
        void form.handleSubmit();
      }}
    >
      <DiscardGuard
        isDirty={isDirty}
        isBusy={save.isPending}
        onDiscard={() => {
          form.reset();
          onFailure(null);
        }}
      />
      <div className={styles.name}>
        <form.Field name="name">
          {(field) => (
            <TextField
              label={intl.formatMessage(messages.name)}
              description={
                !mayWrite && <FormattedMessage {...messages.onlyOwner} />
              }
              autoComplete="organization"
              {...fieldProps(field)}
              isReadOnly={!mayWrite || locked !== undefined || save.isPending}
            />
          )}
        </form.Field>
      </div>
      {mayWrite && (
        <Button
          type="submit"
          isPending={save.isPending}
          unavailableReason={locked}
        >
          <FormattedMessage {...messages.save} />
        </Button>
      )}
    </form>
  );
}
