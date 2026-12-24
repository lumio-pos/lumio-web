import { revalidateLogic, useForm, useStore } from "@tanstack/react-form";
import { useQueryClient } from "@tanstack/react-query";
import { useId, useRef, useState } from "react";
import {
  defineMessages,
  FormattedMessage,
  type MessageDescriptor,
  useIntl,
} from "react-intl";
import * as v from "valibot";
import { fieldProps } from "../../components/form/field-props.ts";
import { focusFirstInvalidField } from "../../components/form/focus-field.ts";
import {
  refusedTextMessage,
  showRefusal,
} from "../../components/form/show-refusal.ts";
import { SaveFailed } from "../../components/save-failed.tsx";
import { Button } from "../../components/ui/button/button.tsx";
import { Checkbox } from "../../components/ui/checkbox/checkbox.tsx";
import {
  DetailsSection,
  DetailsText,
} from "../../components/ui/details-section/details-section.tsx";
import { CloseButton } from "../../components/ui/dialog/close-button.tsx";
import type { LayerProps } from "../../components/ui/dialog/layer.tsx";
import { Drawer } from "../../components/ui/drawer/drawer.tsx";
import { SelectField } from "../../components/ui/select-field/select-field.tsx";
import { StatusBanner } from "../../components/ui/status-banner/status-banner.tsx";
import { TextField } from "../../components/ui/text-field/text-field.tsx";
import { useToast } from "../../components/ui/toast/toast.tsx";
import {
  useCreateDevicePrinter,
  useUpdateDevicePrinter,
} from "../../lib/api/generated/endpoints.ts";
import type {
  Device,
  DevicePrinter,
  ErrorDetail,
  Outlet,
  Session,
} from "../../lib/api/generated/model/index.valibot.ts";
import { invalidateReads } from "../../lib/api/invalidate.ts";
import { DeletePrinter } from "./delete-printer.tsx";
import styles from "./printer-form.module.css";
import {
  changesTo,
  connections,
  papers,
  printerSchema,
  type PrinterValues,
  toPrinterInput,
} from "./printer-input.ts";
import { connectionNames, limitMessage, paperNames } from "./printer-names.ts";
import type { Printers } from "./use-printers.ts";

const messages = defineMessages({
  add: { id: "devices.printer.add", defaultMessage: "Tambah printer" },
  change: { id: "devices.printer.change", defaultMessage: "Ubah printer" },
  tabletTitle: {
    id: "devices.printer.tabletTitle",
    defaultMessage: "Lebih gampang dari tablet",
  },
  tablet: {
    id: "devices.printer.tablet",
    defaultMessage:
      "Hanya tablet yang bisa mencari printer Bluetooth dan USB. Dari sini, alamatnya kamu isi sendiri.",
  },
  name: { id: "devices.printer.name", defaultMessage: "Nama" },
  connection: {
    id: "devices.printer.connection",
    defaultMessage: "Sambungan",
  },
  paper: { id: "devices.printer.paper", defaultMessage: "Lebar kertas" },
  paperHelper: {
    id: "devices.printer.paperHelper",
    defaultMessage: "Pilih 58 atau 80 mm kalau printer ini beda dari outlet.",
  },
  makeMain: {
    id: "devices.printer.makeMain",
    defaultMessage: "Jadikan printer utama",
  },
  isMain: { id: "devices.printer.isMain", defaultMessage: "Printer utama" },
  isMainHelper: {
    id: "devices.printer.isMainHelper",
    defaultMessage:
      "Harus selalu ada satu printer utama. Untuk mengganti, ubah printer lain lalu centang Jadikan printer utama.",
  },
  delete: { id: "devices.printer.delete", defaultMessage: "Hapus printer" },
  deleteHelper: {
    id: "devices.printer.deleteHelper",
    defaultMessage:
      "Tablet tidak bisa mencetak ke printer ini lagi setelah sinkron berikutnya.",
  },
  cancel: { id: "devices.printer.cancel", defaultMessage: "Batal" },
  save: { id: "devices.printer.save", defaultMessage: "Simpan" },
  added: { id: "devices.printer.added", defaultMessage: "Printer ditambahkan" },
  changed: {
    id: "devices.printer.changed",
    defaultMessage: "Perubahan disimpan",
  },
  notSaved: {
    id: "devices.printer.notSaved",
    defaultMessage: "Printer belum tersimpan",
  },
  savedBefore: {
    id: "devices.printer.savedBefore",
    defaultMessage:
      "Printer ini sudah tersimpan dengan isian sebelumnya. Tutup, lalu ubah dari daftar.",
  },
  deleted: {
    id: "devices.printer.deleted",
    defaultMessage: "Printer ini sudah dihapus.",
  },
  addressRefused: {
    id: "devices.printer.addressRefused",
    defaultMessage: "Alamat ini tidak bisa dipakai. Cek lagi tulisannya.",
  },
});
const messagesWithValues = defineMessages<{
  paperOfOutlet: { width: string };
  onlyThisPaper: { width: string };
  replaces: { name: string };
}>({
  paperOfOutlet: {
    id: "devices.printer.paperOfOutlet",
    defaultMessage: "Ikut outlet ({width})",
  },
  onlyThisPaper: {
    id: "devices.printer.onlyThisPaper",
    defaultMessage: "Hanya untuk printer ini. Outlet memakai {width}.",
  },
  replaces: {
    id: "devices.printer.replaces",
    defaultMessage: "Menggantikan {name} untuk struk dan tiket pesanan.",
  },
});

const addressLabels = defineMessages({
  bluetooth: {
    id: "devices.printer.bluetoothAddress",
    defaultMessage: "Alamat Bluetooth",
  },
  usb: { id: "devices.printer.usbAddress", defaultMessage: "ID USB" },
  network: {
    id: "devices.printer.networkAddress",
    defaultMessage: "Alamat IP dan port",
  },
});
const addressHelpers = defineMessages({
  bluetooth: {
    id: "devices.printer.bluetoothHelper",
    defaultMessage:
      "Di tablet: Pengaturan > Bluetooth > nama printer. Biasanya ada juga di struk tes printer.",
  },
  usb: {
    id: "devices.printer.usbHelper",
    defaultMessage:
      "Kode ini dibaca tablet saat printer dicolok, misalnya 04B8:0202.",
  },
  network: {
    id: "devices.printer.networkHelper",
    defaultMessage:
      "Alamat IP ada di struk tes printer atau di pengaturan router. Kebanyakan printer struk memakai port 9100.",
  },
});

const refusedFieldMessages: Partial<Record<string, MessageDescriptor>> = {
  name: refusedTextMessage,
  address: messages.addressRefused,
};

type PrinterFormProps = Pick<LayerProps, "onClose"> & {
  session: Session;
  device: Device;
  outlet: Outlet | undefined;
  /** As it was when the form opened. Without it the form is for a new one. */
  printer: DevicePrinter | undefined;
  printers: Printers;
};

/** In the drawer of the device, in place of its details. */
export function PrinterForm({
  session,
  device,
  outlet,
  printer,
  printers: { all = [], outletPaper },
  onClose,
}: PrinterFormProps) {
  const intl = useIntl();
  const showToast = useToast();
  const queryClient = useQueryClient();
  const formRef = useRef<HTMLFormElement>(null);
  const addressHelperId = useId();
  const [failure, setFailure] = useState<Error | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  // The same for every try. The API knows a repeat by it, so an answer that got
  // lost never makes a second printer.
  const [id] = useState(() => printer?.id ?? crypto.randomUUID());
  const mutation = {
    // After a failure too: the change can be stored although no answer came.
    onSettled: () => void invalidateReads(queryClient, "/api/devices"),
  };
  const create = useCreateDevicePrinter({ mutation });
  const update = useUpdateDevicePrinter({ mutation });
  const isSaving = create.isPending || update.isPending;

  // As it is now, because the tablet can change the printers too.
  const main = all.find(({ isDefault }) => isDefault);
  const isMain = main?.id === id;
  const others = all.filter((each) => each.id !== id);

  const [defaultValues] = useState(() => toPrinterInput(printer));
  const schema = printerSchema(intl, printer);
  const form = useForm({
    defaultValues,
    validationLogic: revalidateLogic(),
    validators: { onDynamic: schema },
    onSubmitInvalid: ({ formApi }) =>
      focusFirstInvalidField(formRef.current, formApi),
    onSubmit: async ({ value, formApi }) => {
      try {
        await save(v.parse(schema, value));
        onClose();
      } catch (error) {
        if (!showRefusal(formRef.current, formApi, error, toRefusedField)) {
          setFailure(error as Error);
        }
      }
    },
  });
  const isDirty = useStore(form.store, (state) => !state.isDefaultValue);
  const connection = useStore(form.store, (state) => state.values.connection);

  async function save(values: PrinterValues) {
    if (!printer) {
      const data = { id, ...values };
      await create.mutateAsync({ deviceId: device.id, data });
      showToast(intl.formatMessage(messages.added));
      return;
    }
    const data = changesTo(printer, values, update.variables?.data);
    if (Object.keys(data).length === 0) return;
    await update.mutateAsync({ deviceId: device.id, printerId: id, data });
    showToast(intl.formatMessage(messages.changed));
  }

  function toRefusedField({ code, field }: ErrorDetail) {
    const message = refusedFieldMessages[field];
    if (code !== "E-100005" || !message) return undefined;
    return { name: field, message: intl.formatMessage(message) };
  }

  function changeConnection(chosenId: string | null) {
    const chosen = connections.find((each) => each === chosenId);
    if (!chosen) return;
    form.setFieldValue("connection", chosen);
    // What stands there is an address of another kind. The stored one comes back
    // with its own.
    form.resetField("address");
    if (printer && printer.connection !== chosen) {
      form.setFieldValue("address", "", { dontValidate: true });
    }
  }

  const title = intl.formatMessage(printer ? messages.change : messages.add);
  const outletWidth =
    outletPaper && intl.formatMessage(paperNames[outletPaper]);

  return (
    <Drawer
      title={title}
      subtitle={[device.name, outlet?.name].filter(Boolean).join(" · ")}
      formRef={formRef}
      isDirty={isDirty}
      isBusy={isSaving}
      onClose={onClose}
      banner={
        <SaveFailed
          error={failure}
          session={session}
          title={intl.formatMessage(messages.notSaved)}
          messages={{
            "E-100009": intl.formatMessage(messages.savedBefore),
            "E-140010": intl.formatMessage(limitMessage),
            "E-140011": intl.formatMessage(messages.deleted),
          }}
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
            {printer ? <FormattedMessage {...messages.save} /> : title}
          </Button>
        </>
      }
    >
      <div className={styles.fields}>
        {!printer && connection !== "network" && (
          <StatusBanner
            tone="neutral"
            title={intl.formatMessage(messages.tabletTitle)}
            isStatic
          >
            <FormattedMessage {...messages.tablet} />
          </StatusBanner>
        )}
        <form.Field name="name">
          {(field) => (
            <TextField
              label={intl.formatMessage(messages.name)}
              autoComplete="off"
              autoFocus
              {...fieldProps(field)}
              isReadOnly={isSaving}
            />
          )}
        </form.Field>
        <form.Field name="connection">
          {(field) => (
            <SelectField
              label={intl.formatMessage(messages.connection)}
              options={connections.map((each) => ({
                id: each,
                name: intl.formatMessage(connectionNames[each]),
              }))}
              {...fieldProps(field)}
              onChange={changeConnection}
              isReadOnly={isSaving}
            />
          )}
        </form.Field>
        <div className={styles.address}>
          <form.Field name="address">
            {(field) => (
              <TextField
                label={intl.formatMessage(addressLabels[connection])}
                autoComplete="off"
                aria-describedby={addressHelperId}
                {...fieldProps(field)}
                isReadOnly={isSaving}
              />
            )}
          </form.Field>
          {/* It says how to find the address, so it stays beside an error. */}
          <div id={addressHelperId}>
            <DetailsText>
              <FormattedMessage {...addressHelpers[connection]} />
            </DetailsText>
          </div>
        </div>
        <form.Field name="paperWidth">
          {(field) => {
            const { value, onChange, ...props } = fieldProps(field);
            return (
              <SelectField
                {...props}
                label={intl.formatMessage(messages.paper)}
                value={value}
                onChange={(chosen) =>
                  onChange(papers.find((each) => each === chosen) ?? value)
                }
                options={papers.map((each) => ({
                  id: each,
                  name:
                    each === "outlet" && outletWidth
                      ? intl.formatMessage(messagesWithValues.paperOfOutlet, {
                          width: outletWidth,
                        })
                      : intl.formatMessage(paperNames[each]),
                }))}
                description={
                  value === "outlet"
                    ? intl.formatMessage(messages.paperHelper)
                    : outletWidth &&
                      intl.formatMessage(messagesWithValues.onlyThisPaper, {
                        width: outletWidth,
                      })
                }
                isReadOnly={isSaving}
              />
            );
          }}
        </form.Field>
        {isMain && (
          <Checkbox
            label={intl.formatMessage(messages.isMain)}
            description={intl.formatMessage(messages.isMainHelper)}
            value
            onChange={() => {}}
            isReadOnly
          />
        )}
        {main && !isMain && (
          <form.Field name="isDefault">
            {(field) => (
              <Checkbox
                label={intl.formatMessage(messages.makeMain)}
                description={intl.formatMessage(messagesWithValues.replaces, {
                  name: main.name,
                })}
                {...fieldProps(field)}
                isReadOnly={isSaving}
              />
            )}
          </form.Field>
        )}
        {printer && (
          <DetailsSection
            title={intl.formatMessage(messages.delete)}
            actions={
              <Button
                variant="danger"
                size="small"
                isDisabled={isSaving}
                onPress={() => setIsDeleting(true)}
              >
                <FormattedMessage {...messages.delete} />
              </Button>
            }
          >
            <DetailsText>
              <FormattedMessage {...messages.deleteHelper} />
            </DetailsText>
          </DetailsSection>
        )}
      </div>
      {printer && isDeleting && (
        <DeletePrinter
          session={session}
          device={device}
          printer={printer}
          // The API gives the place to the oldest one that is left.
          successor={isMain ? others.at(0) : undefined}
          onClose={() => setIsDeleting(false)}
          onDeleted={onClose}
        />
      )}
    </Drawer>
  );
}
