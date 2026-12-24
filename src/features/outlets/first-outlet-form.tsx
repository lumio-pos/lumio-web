import { revalidateLogic, useForm, useStore } from "@tanstack/react-form";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import { defineMessages, FormattedMessage, useIntl } from "react-intl";
import * as v from "valibot";
import { DiscardGuard } from "../../components/discard-guard.tsx";
import { fieldProps } from "../../components/form/field-props.ts";
import { focusFirstInvalidField } from "../../components/form/focus-field.ts";
import { showRefusal } from "../../components/form/show-refusal.ts";
import { SaveFailed } from "../../components/save-failed.tsx";
import { ButtonLink } from "../../components/ui/button/button-link.tsx";
import { Button } from "../../components/ui/button/button.tsx";
import { StatusBanner } from "../../components/ui/status-banner/status-banner.tsx";
import { TextField } from "../../components/ui/text-field/text-field.tsx";
import { useWorksInAllOutlets } from "../../lib/access.ts";
import {
  getGetSessionQueryKey,
  useCreateOutlet,
} from "../../lib/api/generated/endpoints.ts";
import type { Session } from "../../lib/api/generated/model/index.valibot.ts";
import { invalidateReads } from "../../lib/api/invalidate.ts";
import { ApiError } from "../../lib/api/request.ts";
import styles from "./first-outlet-form.module.css";
import { CutoffField, ZoneField } from "./outlet-fields.tsx";
import { newOutletInput, outletSchema } from "./outlet-input.ts";
import { refusedText } from "./refused-text.ts";

const messages = defineMessages({
  name: { id: "outlets.firstOutlet.name", defaultMessage: "Nama outlet" },
  address: { id: "outlets.firstOutlet.address", defaultMessage: "Alamat" },
  forReceipt: {
    id: "outlets.firstOutlet.forReceipt",
    defaultMessage: "Untuk struk. Boleh dikosongkan.",
  },
  cutoffHelper: {
    id: "outlets.firstOutlet.cutoffHelper",
    defaultMessage:
      "Penjualan sebelum jam ini masuk ke hari sebelumnya. Pilih 02.00 kalau outlet buka lewat tengah malam.",
  },
  create: { id: "outlets.firstOutlet.create", defaultMessage: "Buat outlet" },
  inTrial: {
    id: "outlets.firstOutlet.inTrial",
    defaultMessage: "Masa coba 30 hari sudah termasuk outlet ini.",
  },
  notSaved: {
    id: "outlets.firstOutlet.notSaved",
    defaultMessage: "Outlet belum tersimpan",
  },
  missingRight: {
    id: "outlets.firstOutlet.missingRight",
    defaultMessage:
      "Peranmu tidak lagi bisa menambah outlet. Isianmu tetap ada di sini. Minta pemilik usaha mengubah peranmu, lalu tekan Buat outlet lagi.",
  },
  onlySomeOutlets: {
    id: "outlets.firstOutlet.onlySomeOutlets",
    defaultMessage:
      "Kamu hanya bekerja di beberapa outlet, jadi tidak bisa menambah outlet. Minta pemilik usaha menambahkannya.",
  },
  savedBefore: {
    id: "outlets.firstOutlet.savedBefore",
    defaultMessage:
      "Outlet ini sudah tersimpan dengan isian sebelumnya. Ubah dari halaman Outlet.",
  },
  openOutlets: {
    id: "outlets.firstOutlet.openOutlets",
    defaultMessage: "Buka Outlet",
  },
});

/** The outlet is there, with what an earlier try sent. */
const isSavedBefore = (error: ApiError | null) =>
  error !== null && error.hasCode("E-100009");

type FirstOutletFormProps = {
  session: Session;
  /** The id of the text above, for a person who hears only the field. */
  introId: string;
  /** There is nothing left to do here, or this person cannot do it. */
  onLeave: () => void;
};

export function FirstOutletForm({
  session,
  introId,
  onLeave,
}: FirstOutletFormProps) {
  const intl = useIntl();
  const queryClient = useQueryClient();
  const formRef = useRef<HTMLFormElement>(null);
  const [failure, setFailure] = useState<Error | null>(null);
  const [defaultValues] = useState(newOutletInput);
  // The same for every try. The API knows a repeat by it, so an answer that got
  // lost never makes a second outlet.
  const [id] = useState(() => crypto.randomUUID());
  // What the form had at the first try without a clear answer. The outlet can
  // exist with these values, and then no later try changes it.
  const [maybeStored, setMaybeStored] = useState<typeof defaultValues>();
  const create = useCreateOutlet({
    mutation: {
      onSettled: (_, error) => {
        // Without it Beranda would lead back here when the next read of the
        // session fails.
        if (!error || isSavedBefore(error)) {
          queryClient.setQueryData<Session>(
            getGetSessionQueryKey(),
            (last) => last && { ...last, outletIds: [id] },
          );
        }
        // After a failure too: the outlet can exist although the answer got lost,
        // and the session tells it.
        void invalidateReads(
          queryClient,
          "/api/outlets",
          "/api/auth/get-session",
          "/api/subscription",
          "/api/invoices",
        );
      },
    },
  });

  const schema = outletSchema(intl);
  const form = useForm({
    defaultValues,
    validationLogic: revalidateLogic(),
    validators: { onDynamic: schema },
    onSubmitInvalid: ({ formApi }) =>
      focusFirstInvalidField(formRef.current, formApi),
    onSubmit: async ({ value, formApi }) => {
      try {
        await create.mutateAsync({ data: { id, ...v.parse(schema, value) } });
      } catch (error) {
        if (error instanceof ApiError && error.isWithoutClearAnswer) {
          setMaybeStored((first) => first ?? value);
        }
        const toField = refusedText(intl, "name", "address");
        if (!showRefusal(formRef.current, formApi, error, toField)) {
          setFailure(error as Error);
        }
      }
    },
  });
  const isDirty = useStore(form.store, (state) => !state.isDefaultValue);

  const hasOutlet = session.outletIds.length > 0;
  // Beranda would hide that the outlet exists without the change. The form makes
  // a new object of its values at every change.
  const isCorrected = useStore(
    form.store,
    ({ values }) => maybeStored !== undefined && values !== maybeStored,
  );
  const isUnsaved =
    !create.isSuccess && (isCorrected || isSavedBefore(create.error));
  // This page has no way to the invoices. The shell does.
  const isReadOnly = !session.subscriptionStatus.sellingAllowed;
  const worksInSome = useWorksInAllOutlets(session) === false;
  const isLeaving =
    (hasOutlet && !isUnsaved) ||
    isReadOnly ||
    // Not after a try: a refused form stays, because it says why.
    (worksInSome && create.isIdle);
  const leave = useEffectEvent(onLeave);
  useEffect(() => {
    if (isLeaving) leave();
  }, [isLeaving]);
  // Until the next page is there.
  const isSaving = create.isPending || isLeaving;

  return (
    <>
      <DiscardGuard isDirty={isDirty} isBusy={isSaving} />
      <form
        ref={formRef}
        className={styles.form}
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          if (form.state.isSubmitting) return;
          setFailure(null);
          void form.handleSubmit();
        }}
      >
        {isSavedBefore(create.error) ? (
          <StatusBanner
            tone="error"
            action={
              <ButtonLink to="/outlets" variant="secondary">
                <FormattedMessage {...messages.openOutlets} />
              </ButtonLink>
            }
          >
            <FormattedMessage {...messages.savedBefore} />
          </StatusBanner>
        ) : (
          <SaveFailed
            error={failure}
            session={session}
            title={intl.formatMessage(messages.notSaved)}
            messages={{
              "E-110011": intl.formatMessage(messages.missingRight),
              "E-180002": intl.formatMessage(messages.onlySomeOutlets),
            }}
          />
        )}
        <div className={styles.fields}>
          <form.Field name="name">
            {(field) => (
              <TextField
                label={intl.formatMessage(messages.name)}
                autoFocus
                {...fieldProps(field)}
                aria-describedby={introId}
                isReadOnly={isSaving}
              />
            )}
          </form.Field>
          <form.Field name="address">
            {(field) => (
              <TextField
                label={intl.formatMessage(messages.address)}
                placeholder={intl.formatMessage(messages.forReceipt)}
                {...fieldProps(field)}
                isReadOnly={isSaving}
              />
            )}
          </form.Field>
          <form.Field name="timeZone">
            {(field) => (
              <ZoneField {...fieldProps(field)} isReadOnly={isSaving} />
            )}
          </form.Field>
          <form.Field name="businessDayCutoff">
            {(field) => (
              <CutoffField
                description={intl.formatMessage(messages.cutoffHelper)}
                {...fieldProps(field)}
                isReadOnly={isSaving}
              />
            )}
          </form.Field>
        </div>
        <Button type="submit" isFullWidth isPending={isSaving}>
          <FormattedMessage {...messages.create} />
        </Button>
        {session.subscriptionStatus.state === "trial" && (
          <p className={`lumio-text-body-m ${styles.trial}`}>
            <FormattedMessage {...messages.inTrial} />
          </p>
        )}
      </form>
    </>
  );
}
