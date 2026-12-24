import { revalidateLogic, useForm, useStore } from "@tanstack/react-form";
import { useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";
import {
  defineMessage,
  defineMessages,
  FormattedMessage,
  type IntlShape,
  useIntl,
} from "react-intl";
import * as v from "valibot";
import { DiscardGuard } from "../../components/discard-guard.tsx";
import { fieldProps } from "../../components/form/field-props.ts";
import { focusFirstInvalidField } from "../../components/form/focus-field.ts";
import { showRefusal } from "../../components/form/show-refusal.ts";
import { LoadFailed } from "../../components/layout/load-failed.tsx";
import { Button } from "../../components/ui/button/button.tsx";
import { Card } from "../../components/ui/card/card.tsx";
import { DecimalField } from "../../components/ui/decimal-field/decimal-field.tsx";
import { ConfirmDialog } from "../../components/ui/dialog/confirm-dialog.tsx";
import { OptionCards } from "../../components/ui/option-cards/option-cards.tsx";
import { useToast } from "../../components/ui/toast/toast.tsx";
import { readOnlyReason, useWorksInAllOutlets } from "../../lib/access.ts";
import {
  getGetBillSettingsQueryKey,
  useGetBillSettings,
  useUpdateBillSettings,
} from "../../lib/api/generated/endpoints.ts";
import type {
  BillSettings,
  Session,
} from "../../lib/api/generated/model/index.valibot.ts";
import { formatDecimal } from "../../lib/decimal.ts";
import { formatRupiah } from "../../lib/format.ts";
import { hasFailed, useRetry } from "../../lib/query-state.ts";
import pageStyles from "./cards.module.css";
import { everyOutletMessage } from "./every-outlet-message.ts";
import { FieldSkeleton } from "./field-skeleton.tsx";
import formStyles from "./form.module.css";
import { keepSaved } from "./keep-saved.ts";
import styles from "./pbjt-card.module.css";
import { rateSchema, toRefusedRate } from "./rate.ts";
import { SettingNotSaved } from "./setting-not-saved.tsx";

const messages = defineMessages({
  title: { id: "settings.pbjt.title", defaultMessage: "PBJT" },
  description: {
    id: "settings.pbjt.description",
    defaultMessage:
      "Pajak daerah untuk makanan dan minuman. Cek tarif di daerahmu, paling tinggi 10%.",
  },
  loadFailed: {
    id: "settings.pbjt.loadFailed",
    defaultMessage: "Tarif pajak belum bisa dibuka",
  },
  rate: { id: "settings.pbjt.rate", defaultMessage: "Tarif PBJT (%)" },
  noTax: {
    id: "settings.pbjt.noTax",
    defaultMessage: "Isi 0 kalau usahamu tidak memungut PBJT.",
  },
  mode: { id: "settings.pbjt.mode", defaultMessage: "Cara hitung" },
  added: {
    id: "settings.pbjt.added",
    defaultMessage: "Ditambahkan di struk",
  },
  addedDescription: {
    id: "settings.pbjt.addedDescription",
    defaultMessage: "Harga di menu belum termasuk pajak",
  },
  included: {
    id: "settings.pbjt.included",
    defaultMessage: "Sudah termasuk di harga",
  },
  scope: {
    id: "settings.pbjt.scope",
    defaultMessage:
      "Berlaku untuk semua outlet dan hanya untuk produk yang kena pajak. Penjualan lama tidak berubah.",
  },
  save: { id: "settings.pbjt.save", defaultMessage: "Simpan" },
  saved: { id: "settings.pbjt.saved", defaultMessage: "PBJT tersimpan" },
  notSaved: {
    id: "settings.pbjt.notSaved",
    defaultMessage: "PBJT belum tersimpan",
  },
  toIncluded: {
    id: "settings.pbjt.toIncluded",
    defaultMessage: "Ubah jadi pajak sudah termasuk di harga?",
  },
  raisePrices: {
    id: "settings.pbjt.raisePrices",
    defaultMessage:
      "Harga produk tidak ikut berubah. Kalau harga sekarang belum termasuk pajak, naikkan dulu di Produk supaya pendapatanmu tidak berkurang.",
  },
  toAdded: {
    id: "settings.pbjt.toAdded",
    defaultMessage: "Ubah jadi pajak ditambahkan di struk?",
  },
  lowerPrices: {
    id: "settings.pbjt.lowerPrices",
    defaultMessage:
      "Harga produk tidak ikut berubah. Kalau harga sekarang sudah termasuk pajak, turunkan dulu di Produk supaya pelanggan tidak membayar lebih.",
  },
  changeMode: {
    id: "settings.pbjt.changeMode",
    defaultMessage: "Ubah cara hitung",
  },
});
const addedFigureMessage = defineMessage<{ price: string; tax: string }>({
  id: "settings.pbjt.addedFigure",
  defaultMessage: "{price} + {tax}",
});
const includedDescriptionMessage = defineMessage<{ tax: string }>({
  id: "settings.pbjt.includedDescription",
  defaultMessage: "Pajak {tax} sudah ada di harga",
});

/** The tax of the whole business. */
export function PbjtCard({ session }: { session: Session }) {
  const intl = useIntl();
  const settings = useGetBillSettings();
  const { titleRef, retry } = useRetry([settings]);
  const [failure, setFailure] = useState<Error | null>(null);
  // While nobody can tell, the API decides. A refused save asks again, and the
  // form keeps the first answer for the same reason as the right below.
  const worksInAll = useWorksInAllOutlets(session);
  const [firstAnswer, setFirstAnswer] = useState(worksInAll);
  if (firstAnswer === undefined && worksInAll !== undefined) {
    setFirstAnswer(worksInAll);
  }
  const worksInSome = firstAnswer === false;
  // A refused save reads the session again. Asked at every render, this would
  // take the button away while the text says to press it once more.
  const [hasRight] = useState(() =>
    session.permissions.includes("bill-settings.manage"),
  );
  return (
    <>
      {failure && (
        <div className={pageStyles.banner}>
          <SettingNotSaved
            error={failure}
            session={session}
            title={intl.formatMessage(messages.notSaved)}
            messages={{ "E-180002": intl.formatMessage(everyOutletMessage) }}
          />
        </div>
      )}
      <Card
        ref={titleRef}
        title={intl.formatMessage(messages.title)}
        description={
          <FormattedMessage
            {...(hasRight && worksInSome
              ? everyOutletMessage
              : messages.description)}
          />
        }
      >
        {settings.data ? (
          <PbjtForm
            session={session}
            saved={settings.data.result}
            mayWrite={hasRight && !worksInSome}
            onFailure={setFailure}
          />
        ) : hasFailed(settings) ? (
          <LoadFailed
            title={intl.formatMessage(messages.loadFailed)}
            isRetrying={settings.isFetching}
            onRetry={() => void retry()}
          />
        ) : (
          <>
            <FieldSkeleton />
            <FieldSkeleton />
          </>
        )}
      </Card>
    </>
  );
}

function toInput(intl: IntlShape, { pbjtRate, isTaxInclusive }: BillSettings) {
  return { rate: formatDecimal(intl, pbjtRate), isTaxInclusive };
}

type PbjtFormProps = {
  session: Session;
  saved: BillSettings;
  mayWrite: boolean;
  /** Null when the person tries again. */
  onFailure: (error: Error | null) => void;
};

function PbjtForm({ session, saved, mayWrite, onFailure }: PbjtFormProps) {
  const intl = useIntl();
  const queryClient = useQueryClient();
  const showToast = useToast();
  const formRef = useRef<HTMLFormElement>(null);
  const [answer, setAnswer] = useState<(isSure: boolean) => void>();
  const locked = readOnlyReason(intl, session);
  const save = useUpdateBillSettings({
    mutation: keepSaved(queryClient, getGetBillSettingsQueryKey()),
  });
  const schema = v.object({
    rate: rateSchema(intl),
    isTaxInclusive: v.boolean(),
  });
  const form = useForm({
    defaultValues: toInput(intl, saved),
    validationLogic: revalidateLogic(),
    validators: { onDynamic: schema },
    onSubmitInvalid: ({ formApi }) =>
      focusFirstInvalidField(formRef.current, formApi),
    onSubmit: async ({ value, formApi }) => {
      const { rate, isTaxInclusive } = v.parse(schema, value);
      // Somebody else can have changed the other field while this form was open.
      // A touched one goes out also when it was put back, because an earlier try
      // can have stored it although its answer got lost.
      const { fieldMeta } = formApi.state;
      const data = {
        pbjtRate: fieldMeta.rate?.isDirty ? rate : undefined,
        isTaxInclusive: fieldMeta.isTaxInclusive?.isDirty
          ? isTaxInclusive
          : undefined,
      };
      const isNewMode = data.isTaxInclusive === !saved.isTaxInclusive;
      if (isNewMode && !(await ask())) return;
      try {
        const { result } = await save.mutateAsync({ data });
        formApi.reset(toInput(intl, result));
        showToast(intl.formatMessage(messages.saved));
      } catch (error) {
        const isOnField = showRefusal(
          formRef.current,
          formApi,
          error,
          (detail) => toRefusedRate(intl, detail),
        );
        if (!isOnField) onFailure(error as Error);
      }
    },
  });
  const isDirty = useStore(form.store, (state) => !state.isDefaultValue);
  const isSubmitting = useStore(form.store, (state) => state.isSubmitting);
  const { rate, isTaxInclusive } = useStore(
    form.store,
    (state) => state.values,
  );
  const isReadOnly = !mayWrite || locked !== undefined || save.isPending;

  // Every price of the business is read in another way after it.
  const ask = () =>
    new Promise<boolean>((resolve) => {
      setAnswer(() => (isSure: boolean) => {
        setAnswer(undefined);
        resolve(isSure);
      });
    });

  return (
    <>
      <DiscardGuard
        isDirty={isDirty}
        isBusy={isSubmitting}
        onDiscard={() => form.reset()}
      />
      {answer && (
        <ConfirmDialog
          title={intl.formatMessage(
            isTaxInclusive ? messages.toIncluded : messages.toAdded,
          )}
          confirmLabel={intl.formatMessage(messages.changeMode)}
          tone="primary"
          onClose={() => answer(false)}
          onConfirm={() => answer(true)}
        >
          <FormattedMessage
            {...(isTaxInclusive ? messages.raisePrices : messages.lowerPrices)}
          />
        </ConfirmDialog>
      )}
      <form
        ref={formRef}
        className={formStyles.form}
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          if (form.state.isSubmitting) return;
          onFailure(null);
          void form.handleSubmit();
        }}
      >
        <div className={styles.rate}>
          <form.Field name="rate">
            {(field) => (
              <DecimalField
                label={intl.formatMessage(messages.rate)}
                description={<FormattedMessage {...messages.noTax} />}
                {...fieldProps(field)}
                isReadOnly={isReadOnly}
              />
            )}
          </form.Field>
        </div>
        <form.Field name="isTaxInclusive">
          {(field) => {
            const { value, onChange, ...props } = fieldProps(field);
            return (
              <OptionCards
                {...props}
                label={intl.formatMessage(messages.mode)}
                value={value ? "included" : "added"}
                onChange={(mode) => onChange(mode === "included")}
                options={toModes(intl, rate)}
                isReadOnly={isReadOnly}
              />
            );
          }}
        </form.Field>
        <p className={`lumio-text-caption ${styles.scope}`}>
          <FormattedMessage {...messages.scope} />
        </p>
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
    </>
  );
}

const examplePrice = 20_000;

/** Both ways with a price as an example, and the tax of the typed rate. */
function toModes(intl: IntlShape, typedRate: string) {
  const { success, output } = v.safeParse(rateSchema(intl), typedRate);
  // Without a tax the two ways would look the same.
  const rate = (success && Number(output)) || 10;
  const amount = Math.round((examplePrice * rate) / 100);
  const price = formatRupiah(intl, examplePrice);
  const tax = formatRupiah(intl, amount);
  return [
    {
      id: "added",
      title: intl.formatMessage(messages.added),
      figure: intl.formatMessage(addedFigureMessage, { price, tax }),
      description: intl.formatMessage(messages.addedDescription),
    },
    {
      id: "included",
      title: intl.formatMessage(messages.included),
      figure: formatRupiah(intl, examplePrice + amount),
      description: intl.formatMessage(includedDescriptionMessage, { tax }),
    },
  ];
}
