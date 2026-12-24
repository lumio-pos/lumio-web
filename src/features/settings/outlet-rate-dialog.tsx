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
import { Button } from "../../components/ui/button/button.tsx";
import { Checkbox } from "../../components/ui/checkbox/checkbox.tsx";
import { DecimalField } from "../../components/ui/decimal-field/decimal-field.tsx";
import { CloseButton } from "../../components/ui/dialog/close-button.tsx";
import { Dialog } from "../../components/ui/dialog/dialog.tsx";
import type { LayerProps } from "../../components/ui/dialog/layer.tsx";
import { useToast } from "../../components/ui/toast/toast.tsx";
import {
  getGetOutletBillSettingsQueryKey,
  useUpdateOutletBillSettings,
} from "../../lib/api/generated/endpoints.ts";
import type {
  Outlet,
  Session,
} from "../../lib/api/generated/model/index.valibot.ts";
import { formatDecimal } from "../../lib/decimal.ts";
import { keepSaved } from "./keep-saved.ts";
import { rateSchema, toRefusedRate } from "./rate.ts";
import { SettingNotSaved } from "./setting-not-saved.tsx";

const messages = defineMessages({
  description: {
    id: "settings.outletRate.description",
    defaultMessage: "Pakai kalau daerah outlet ini punya tarif berbeda.",
  },
  rate: {
    id: "settings.outletRate.rate",
    defaultMessage: "Tarif outlet ini (%)",
  },
  appliesFrom: {
    id: "settings.outletRate.appliesFrom",
    defaultMessage:
      "Berlaku untuk penjualan setelah tablet di outlet ini sinkron.",
  },
  cancel: { id: "settings.outletRate.cancel", defaultMessage: "Batal" },
  save: { id: "settings.outletRate.save", defaultMessage: "Simpan" },
  notSaved: {
    id: "settings.outletRate.notSaved",
    defaultMessage: "Tarif belum tersimpan",
  },
});
const titleMessage = defineMessage<{ outlet: string }>({
  id: "settings.outletRate.title",
  defaultMessage: "Tarif PBJT {outlet}",
});
const followsMessage = defineMessage<{ rate: string }>({
  id: "settings.outletRate.follows",
  defaultMessage: "Ikut tarif usaha ({rate}%)",
});
const savedMessage = defineMessage<{ outlet: string }>({
  id: "settings.outletRate.saved",
  defaultMessage: "Tarif {outlet} tersimpan",
});

export type OutletRate = {
  outlet: Outlet;
  businessRate: string;
  /** Null while the outlet follows the business. */
  ownRate: string | null;
};

type OutletRateDialogProps = OutletRate &
  Pick<LayerProps, "onClose" | "returnFocusTo"> & { session: Session };

/** The outlet follows the business, or it has a rate of its own. 0 is one. */
export function OutletRateDialog({
  outlet,
  businessRate,
  ownRate,
  session,
  onClose,
  returnFocusTo,
}: OutletRateDialogProps) {
  const intl = useIntl();
  const queryClient = useQueryClient();
  const showToast = useToast();
  const formRef = useRef<HTMLFormElement>(null);
  const [failure, setFailure] = useState<Error | null>(null);
  const save = useUpdateOutletBillSettings({
    mutation: keepSaved(
      queryClient,
      getGetOutletBillSettingsQueryKey(outlet.id),
    ),
  });
  const schema = v.variant("followsBusiness", [
    v.object({ followsBusiness: v.literal(true), rate: v.string() }),
    v.object({ followsBusiness: v.literal(false), rate: rateSchema(intl) }),
  ]);
  const shownBusinessRate = formatDecimal(intl, businessRate);
  const form = useForm({
    defaultValues: {
      followsBusiness: ownRate === null,
      rate: ownRate === null ? shownBusinessRate : formatDecimal(intl, ownRate),
    },
    validationLogic: revalidateLogic(),
    validators: { onDynamic: schema },
    onSubmitInvalid: ({ formApi }) =>
      focusFirstInvalidField(formRef.current, formApi),
    onSubmit: async ({ value, formApi }) => {
      const { followsBusiness, rate } = v.parse(schema, value);
      const pbjtRate = followsBusiness ? null : rate;
      try {
        // A try that failed can be stored all the same, so its rate is taken back
        // with a request.
        if (pbjtRate !== ownRate || save.isError) {
          await save.mutateAsync({ outletId: outlet.id, data: { pbjtRate } });
          showToast(intl.formatMessage(savedMessage, { outlet: outlet.name }));
        }
        onClose();
      } catch (error) {
        const isOnField = showRefusal(
          formRef.current,
          formApi,
          error,
          (detail) => toRefusedRate(intl, detail),
        );
        if (!isOnField) setFailure(error as Error);
      }
    },
  });

  return (
    <Dialog
      title={intl.formatMessage(titleMessage, { outlet: outlet.name })}
      subtitle={<FormattedMessage {...messages.description} />}
      formRef={formRef}
      isBusy={save.isPending}
      onClose={onClose}
      returnFocusTo={returnFocusTo}
      banner={
        <SettingNotSaved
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
          <Button type="submit" isPending={save.isPending}>
            <FormattedMessage {...messages.save} />
          </Button>
        </>
      }
    >
      <form.Field name="followsBusiness">
        {(field) => (
          <Checkbox
            label={intl.formatMessage(followsMessage, {
              rate: shownBusinessRate,
            })}
            autoFocus={ownRate === null}
            {...fieldProps(field)}
            isReadOnly={save.isPending}
          />
        )}
      </form.Field>
      <form.Subscribe selector={({ values }) => values.followsBusiness}>
        {(followsBusiness) => (
          <form.Field name="rate">
            {(field) => {
              const { value, ...props } = fieldProps(field);
              return (
                <DecimalField
                  label={intl.formatMessage(messages.rate)}
                  description={<FormattedMessage {...messages.appliesFrom} />}
                  autoFocus={ownRate !== null}
                  {...props}
                  value={followsBusiness ? shownBusinessRate : value}
                  isReadOnly={followsBusiness || save.isPending}
                />
              );
            }}
          </form.Field>
        )}
      </form.Subscribe>
    </Dialog>
  );
}
