import { useStore } from "@tanstack/react-form";
import { useId } from "react";
import { defineMessages, useIntl } from "react-intl";
import { fieldProps } from "../../../components/form/field-props.ts";
import { SelectField } from "../../../components/ui/select-field/select-field.tsx";
import { TextField } from "../../../components/ui/text-field/text-field.tsx";
import type { Tender } from "../../../lib/api/generated/model/index.valibot.ts";
import type { RefundChoices } from "./refund-input.ts";
import styles from "./refund-payment.module.css";
import type { RefundForm } from "./use-refund-form.ts";

const messages = defineMessages({
  tender: {
    id: "reports.refund.payment.tender",
    defaultMessage: "Bayar kembali lewat",
  },
  chooseTender: {
    id: "reports.refund.payment.chooseTender",
    defaultMessage: "Pilih metode",
  },
  shift: { id: "reports.refund.payment.shift", defaultMessage: "Shift" },
  chooseShift: {
    id: "reports.refund.payment.chooseShift",
    defaultMessage: "Pilih shift",
  },
  noShift: {
    id: "reports.refund.payment.noShift",
    defaultMessage: "Tidak ada",
  },
  reference: {
    id: "reports.refund.payment.reference",
    defaultMessage: "No. referensi (opsional)",
  },
  shiftsHidden: {
    id: "reports.refund.payment.shiftsHidden",
    defaultMessage:
      "Kamu tidak punya akses ke daftar shift. Bayar kembali lewat metode lain.",
  },
  fromSlip: {
    id: "reports.refund.payment.fromSlip",
    defaultMessage:
      "Ambil dari slip refund EDC. Nomor ini dicari saat mencocokkan pembayaran di Tutup hari.",
  },
  fromTransfer: {
    id: "reports.refund.payment.fromTransfer",
    defaultMessage:
      "Ambil dari bukti transfer. Nomor ini dicari saat mencocokkan pembayaran di Tutup hari.",
  },
});
const outletMessages = defineMessages<{
  fromDrawer: { outlet: string };
  noOpenShift: { outlet: string };
}>({
  fromDrawer: {
    id: "reports.refund.payment.fromDrawer",
    defaultMessage:
      "Tunai keluar dari laci shift yang dipilih. Hanya shift yang masih buka di {outlet} yang bisa dipilih.",
  },
  noOpenShift: {
    id: "reports.refund.payment.noOpenShift",
    defaultMessage:
      "Tidak ada shift yang buka di {outlet}, jadi tunai tidak bisa dikeluarkan. Bayar kembali lewat transfer bank atau metode lain.",
  },
});

type RefundPaymentProps = Pick<RefundChoices, "tenders" | "shifts"> & {
  form: RefundForm;
  canSeeShifts: boolean;
  outletName: string;
  /** Why cash cannot be paid back now. */
  noCashReason: string | undefined;
  isReadOnly: boolean;
};

/** How the money goes back, and what a refund by this method also needs. */
export function RefundPayment({
  form,
  tenders,
  shifts,
  canSeeShifts,
  outletName,
  noCashReason,
  isReadOnly,
}: RefundPaymentProps) {
  const intl = useIntl();
  const noteId = useId();
  const tenderId = useStore(form.store, ({ values }) => values.tenderId);
  const kind = tenders.find(({ id }) => id === tenderId)?.kind;

  function note(forKind: Tender["kind"]) {
    const values = { outlet: outletName };
    if (forKind === "edc_card" || forKind === "edc_qris") {
      return intl.formatMessage(messages.fromSlip);
    }
    if (forKind !== "cash") return intl.formatMessage(messages.fromTransfer);
    if (!canSeeShifts) return intl.formatMessage(messages.shiftsHidden);
    return shifts.length === 0
      ? intl.formatMessage(outletMessages.noOpenShift, values)
      : intl.formatMessage(outletMessages.fromDrawer, values);
  }

  return (
    <div>
      <div className={styles.fields}>
        <form.Field name="tenderId">
          {(field) => (
            <SelectField
              {...fieldProps(field)}
              label={intl.formatMessage(messages.tender)}
              placeholder={intl.formatMessage(messages.chooseTender)}
              // One that is turned off by now has no name to show.
              value={kind ? tenderId : null}
              options={tenders}
              isReadOnly={isReadOnly}
            />
          )}
        </form.Field>
        {kind === "cash" && (
          <form.Field name="shiftId">
            {(field) => {
              const { value, error, ...props } = fieldProps(field);
              const isOpen = shifts.some(({ id }) => id === value);
              const none = intl.formatMessage(messages.noShift);
              return (
                <SelectField
                  {...props}
                  label={intl.formatMessage(messages.shift)}
                  placeholder={
                    noCashReason
                      ? none
                      : intl.formatMessage(messages.chooseShift)
                  }
                  value={isOpen ? value : null}
                  options={
                    noCashReason
                      ? [{ id: "none", name: none }]
                      : shifts.map(({ id, openedBy, deviceName }) => ({
                          id,
                          // The API does not know every staff member of a till.
                          name: [openedBy.name, deviceName]
                            .filter(Boolean)
                            .join(" · "),
                        }))
                  }
                  error={noCashReason ?? error}
                  isReadOnly={isReadOnly}
                />
              );
            }}
          </form.Field>
        )}
        {kind && kind !== "cash" && (
          <form.Field name="referenceNumber">
            {(field) => (
              <TextField
                {...fieldProps(field)}
                label={intl.formatMessage(messages.reference)}
                aria-describedby={noteId}
                autoComplete="off"
                isReadOnly={isReadOnly}
              />
            )}
          </form.Field>
        )}
      </div>
      {/* There from the start, because a screen reader stays silent about a live
          region that arrives together with its message. */}
      <div role="status" id={noteId}>
        {kind && (
          <p className={`lumio-text-caption ${styles.note}`}>{note(kind)}</p>
        )}
      </div>
    </div>
  );
}
