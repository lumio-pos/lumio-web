import { revalidateLogic, useForm } from "@tanstack/react-form";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { type RefObject, useState } from "react";
import { flushSync } from "react-dom";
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
import { StatusBanner } from "../../components/ui/status-banner/status-banner.tsx";
import { useToast } from "../../components/ui/toast/toast.tsx";
import { createEnrolmentCode } from "../../lib/api/generated/endpoints.ts";
import type {
  Device,
  ErrorDetail,
  Outlet,
  Session,
} from "../../lib/api/generated/model/index.valibot.ts";
import { invalidateReads } from "../../lib/api/invalidate.ts";
import { ApiError } from "../../lib/api/request.ts";
import { useCountdown } from "../../lib/use-countdown.ts";
import { CodeBox } from "./code-box.tsx";
import { revokedMessage } from "./revoke-device.tsx";

const messages = defineMessages({
  title: { id: "devices.connect.title", defaultMessage: "Hubungkan perangkat" },
  subtitle: {
    id: "devices.connect.subtitle",
    defaultMessage:
      "Pilih outlet tempat perangkat ini dipakai. Satu perangkat hanya untuk satu outlet.",
  },
  subtitleAgain: {
    id: "devices.connect.subtitleAgain",
    defaultMessage:
      "Buat kode baru untuk perangkat ini. Begitu kode dipakai, perangkat masuk lagi dan penjualan yang belum terkirim tetap aman.",
  },
  outlet: { id: "devices.connect.outlet", defaultMessage: "Outlet" },
  outletHelper: {
    id: "devices.connect.outletHelper",
    defaultMessage:
      "Staf bisa masuk ke perangkat ini kalau punya akses ke outlet ini.",
  },
  outletHelperAgain: {
    id: "devices.connect.outletHelperAgain",
    defaultMessage:
      "Pilih outlet lain kalau perangkat dipindah. Huruf notanya bisa berubah.",
  },
  outletPlaceholder: {
    id: "devices.connect.outletPlaceholder",
    defaultMessage: "Pilih outlet",
  },
  outletEmpty: {
    id: "devices.connect.outletEmpty",
    defaultMessage: "Pilih outlet dulu.",
  },
  outletGone: {
    id: "devices.connect.outletGone",
    defaultMessage: "Outlet ini tidak bisa dipakai lagi. Pilih outlet lain.",
  },
  cancel: { id: "devices.connect.cancel", defaultMessage: "Batal" },
  submit: { id: "devices.connect.submit", defaultMessage: "Buat kode" },
  failed: {
    id: "devices.connect.failed",
    defaultMessage: "Kode belum dibuat",
  },
  fullTitle: {
    id: "devices.connect.fullTitle",
    defaultMessage: "Outlet ini sudah punya 26 perangkat",
  },
  full: {
    id: "devices.connect.full",
    defaultMessage: "Cabut akses perangkat yang tidak dipakai lagi dulu.",
  },
  codeSubtitle: {
    id: "devices.connect.codeSubtitle",
    defaultMessage:
      "Buka Lumio di tablet atau komputer kasir, lalu ketik kode ini di layar Hubungkan. Kode hanya muncul sekali.",
  },
  expired: {
    id: "devices.connect.expired",
    defaultMessage: "Kode sudah lewat 10 menit. Buat kode baru.",
  },
  another: { id: "devices.connect.another", defaultMessage: "Buat kode lain" },
  done: { id: "devices.connect.done", defaultMessage: "Selesai" },
  close: { id: "devices.connect.close", defaultMessage: "Tutup" },
  renew: { id: "devices.connect.renew", defaultMessage: "Buat kode baru" },
});
const messagesWithValues = defineMessages<{
  titleAgain: { name: string };
  codeTitle: { outlet: string };
  codeTitleAgain: { name: string };
  codeSubtitleAgain: { name: string };
}>({
  titleAgain: {
    id: "devices.connect.titleAgain",
    defaultMessage: "Hubungkan ulang {name}",
  },
  codeTitle: {
    id: "devices.connect.codeTitle",
    defaultMessage: "Kode untuk {outlet}",
  },
  codeTitleAgain: {
    id: "devices.connect.codeTitleAgain",
    defaultMessage: "Kode hubungkan ulang {name}",
  },
  codeSubtitleAgain: {
    id: "devices.connect.codeSubtitleAgain",
    defaultMessage:
      "Ketik kode ini di layar Hubungkan pada {name}. Kode hanya muncul sekali.",
  },
});

/** How long the API lets a code live, in milliseconds. */
const lifetime = 10 * 60_000;

/** The time that the second press of a double click takes, at most. */
const doubleClick = 500;

type Code = { text: string; until: number; outletName: string };

type ConnectDeviceProps = Pick<LayerProps, "onClose" | "returnFocusTo"> & {
  /** One that connects again. Without it the code is for a new one. */
  device: Device | undefined;
  /** Where it can go. */
  outlets: Outlet[];
  /** Chosen from the start. */
  outletId: string | undefined;
  session: Session;
  formRef: RefObject<HTMLFormElement | null>;
};

/**
 * Makes a code that connects a till to an outlet, and shows it once. The code
 * stands nowhere but in this dialog, and goes with it.
 */
export function ConnectDevice({
  device,
  outlets,
  outletId,
  session,
  formRef,
  ...layerProps
}: ConnectDeviceProps) {
  const intl = useIntl();
  const showToast = useToast();
  const queryClient = useQueryClient();
  const [code, setCode] = useState<Code>();
  const [failure, setFailure] = useState<Error | null>(null);
  const create = useMutation({
    mutationFn: async (chosenId: string) => {
      const [{ result }] = await Promise.all([
        createEnrolmentCode(chosenId, { deviceId: device?.id }),
        // The second press would land on the button that closes the code.
        new Promise((done) => setTimeout(done, doubleClick)),
      ]);
      return result.code;
    },
    // By default the answer would outlive the dialog by five minutes.
    gcTime: 0,
  });
  const schema = v.object({
    outletId: v.string(intl.formatMessage(messages.outletEmpty)),
  });
  const form = useForm({
    defaultValues: {
      outletId: outlets.find(({ id }) => id === outletId)?.id ?? null,
    },
    validationLogic: revalidateLogic(),
    validators: { onDynamic: schema },
    onSubmitInvalid: ({ formApi }) =>
      focusFirstInvalidField(formRef.current, formApi),
    onSubmit: async ({ value, formApi }) => {
      const { outletId: chosenId } = v.parse(schema, value);
      // The clock here can be wrong, so it only measures. It starts before the
      // request, because the code can be as old as that.
      const until = Date.now() + lifetime;
      try {
        const text = await create.mutateAsync(chosenId);
        const outlet = outlets.find(({ id }) => id === chosenId);
        setCode({ text, until, outletName: outlet?.name ?? "" });
      } catch (error) {
        void invalidateReads(queryClient, "/api/devices", "/api/outlets");
        // Somebody else has revoked the device. With a filter its row goes too.
        if (device && error instanceof ApiError && error.hasCode("E-170005")) {
          layerProps.onClose();
          const { name } = device;
          return showToast(intl.formatMessage(revokedMessage, { name }));
        }
        // The field can only take the error once it is back.
        flushSync(() => setCode(undefined));
        if (!showRefusal(formRef.current, formApi, error, toRefusedField)) {
          setFailure(error as Error);
        }
      }
    },
  });
  const isFull = failure instanceof ApiError && failure.hasCode("E-170006");
  const send = () => {
    if (form.state.isSubmitting || isFull) return;
    setFailure(null);
    void form.handleSubmit();
  };
  const secondsLeft = useCountdown(code?.until ?? 0);

  function toRefusedField({ code: refusal }: ErrorDetail) {
    return ["E-180001", "E-180002", "E-180004"].includes(refusal)
      ? { name: "outletId", message: intl.formatMessage(messages.outletGone) }
      : undefined;
  }

  if (code) {
    const isExpired = secondsLeft === 0;
    return (
      <Dialog
        {...layerProps}
        title={
          device
            ? intl.formatMessage(messagesWithValues.codeTitleAgain, {
                name: device.name,
              })
            : intl.formatMessage(messagesWithValues.codeTitle, {
                outlet: code.outletName,
              })
        }
        subtitle={
          device
            ? intl.formatMessage(messagesWithValues.codeSubtitleAgain, {
                name: device.name,
              })
            : intl.formatMessage(messages.codeSubtitle)
        }
        banner={
          isExpired && (
            <StatusBanner tone="warning">
              <FormattedMessage {...messages.expired} />
            </StatusBanner>
          )
        }
        isBusy={create.isPending}
        footer={
          // Keys, or the button for the one could be pressed as the other.
          isExpired ? (
            <>
              <CloseButton key="close">
                <FormattedMessage {...messages.close} />
              </CloseButton>
              <Button key="renew" isPending={create.isPending} onPress={send}>
                <FormattedMessage {...messages.renew} />
              </Button>
            </>
          ) : (
            <>
              <Button
                key="another"
                variant="ghost"
                isPending={create.isPending}
                onPress={send}
              >
                <FormattedMessage {...messages.another} />
              </Button>
              <Button
                key="done"
                isDisabled={create.isPending}
                onPress={layerProps.onClose}
              >
                <FormattedMessage {...messages.done} />
              </Button>
            </>
          )
        }
      >
        <CodeBox code={code.text} device={device} secondsLeft={secondsLeft} />
      </Dialog>
    );
  }

  return (
    <Dialog
      {...layerProps}
      title={
        device
          ? intl.formatMessage(messagesWithValues.titleAgain, {
              name: device.name,
            })
          : intl.formatMessage(messages.title)
      }
      subtitle={intl.formatMessage(
        device ? messages.subtitleAgain : messages.subtitle,
      )}
      banner={
        <SaveFailed
          error={failure}
          session={session}
          title={intl.formatMessage(
            isFull ? messages.fullTitle : messages.failed,
          )}
          messages={{ "E-170006": intl.formatMessage(messages.full) }}
        />
      }
      formRef={formRef}
      isBusy={create.isPending}
      onSubmit={send}
      footer={
        <>
          <CloseButton>
            <FormattedMessage {...messages.cancel} />
          </CloseButton>
          <Button
            type="submit"
            isPending={create.isPending}
            aria-disabled={isFull}
          >
            <FormattedMessage {...messages.submit} />
          </Button>
        </>
      }
    >
      <form.Field
        name="outletId"
        // Another outlet can have room.
        listeners={{ onChange: () => setFailure(null) }}
      >
        {(field) => (
          <SelectField
            label={intl.formatMessage(messages.outlet)}
            description={intl.formatMessage(
              device ? messages.outletHelperAgain : messages.outletHelper,
            )}
            placeholder={intl.formatMessage(messages.outletPlaceholder)}
            autoFocus
            {...fieldProps(field)}
            options={outlets}
            isReadOnly={create.isPending}
          />
        )}
      </form.Field>
    </Dialog>
  );
}
