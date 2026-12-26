import { useQuery } from "@tanstack/react-query";
import { defineMessages, useIntl } from "react-intl";
import type { FieldProps } from "../../components/form/field-props.ts";
import { SelectField } from "../../components/ui/select-field/select-field.tsx";
import { StatusBanner } from "../../components/ui/status-banner/status-banner.tsx";
import { TextField } from "../../components/ui/text-field/text-field.tsx";
import type {
  Outlet,
  Session,
} from "../../lib/api/generated/model/index.valibot.ts";
import { outletsQuery } from "../../lib/outlets.ts";
import { hasFailed } from "../../lib/query-state.ts";
import {
  exampleReceiptNumber,
  type OutletWithPrefix,
} from "../../lib/receipt-prefix.ts";
import { formatCutoff } from "./business-day.ts";
import styles from "./outlet-fields.module.css";
import { readReceiptPrefix } from "./outlet-input.ts";
import { legalEntitiesQuery } from "./outlet-queries.ts";

const messages = defineMessages({
  receiptPrefix: {
    id: "outlets.fields.receiptPrefix",
    defaultMessage: "Awalan nomor nota",
  },
  timeZone: { id: "outlets.fields.timeZone", defaultMessage: "Zona waktu" },
  wib: {
    id: "outlets.fields.wib",
    defaultMessage: "WIB · Waktu Indonesia Barat",
  },
  wibPlaces: {
    id: "outlets.fields.wibPlaces",
    defaultMessage: "WIB · Jakarta, Sumatra, Jawa, Kalimantan Barat dan Tengah",
  },
  wita: {
    id: "outlets.fields.wita",
    defaultMessage: "WITA · Waktu Indonesia Tengah",
  },
  witaPlaces: {
    id: "outlets.fields.witaPlaces",
    defaultMessage: "WITA · Bali, Nusa Tenggara, Sulawesi, Kalimantan lainnya",
  },
  wit: {
    id: "outlets.fields.wit",
    defaultMessage: "WIT · Waktu Indonesia Timur",
  },
  witPlaces: {
    id: "outlets.fields.witPlaces",
    defaultMessage: "WIT · Maluku dan Papua",
  },
  cutoff: {
    id: "outlets.fields.cutoff",
    defaultMessage: "Pergantian hari bisnis",
  },
  legalEntity: {
    id: "outlets.fields.legalEntity",
    defaultMessage: "Badan usaha",
  },
  noLegalEntity: {
    id: "outlets.fields.noLegalEntity",
    defaultMessage: "Tidak ada (opsional)",
  },
  notLoaded: {
    id: "outlets.fields.notLoaded",
    defaultMessage: "Belum termuat",
  },
  legalEntitiesFailed: {
    id: "outlets.fields.legalEntitiesFailed",
    defaultMessage: "Badan usaha belum termuat, jadi belum bisa diubah.",
  },
});

const prefixMessages = defineMessages<{
  helper: { example: string };
  shared: { names: string };
}>({
  helper: {
    id: "outlets.fields.receiptPrefixHelper",
    defaultMessage:
      "Contoh: {example}. Kalau kosong, tablet membuatnya dari nama outlet. Nota lama tidak berubah. Tablet memakai awalan baru setelah tersambung lagi.",
  },
  shared: {
    id: "outlets.fields.receiptPrefixShared",
    defaultMessage:
      "{names} juga memakai awalan ini, jadi dua nota bisa bernomor sama.",
  },
});

const zones = [
  { id: "Asia/Jakarta", places: messages.wibPlaces, name: messages.wib },
  { id: "Asia/Makassar", places: messages.witaPlaces, name: messages.wita },
  { id: "Asia/Jayapura", places: messages.witPlaces, name: messages.wit },
] as const;

// Later in the day the API can refuse an hour together with another zone.
const offeredCutoffs = [
  "00:00",
  "01:00",
  "02:00",
  "03:00",
  "04:00",
  "05:00",
  "06:00",
];

type LabelledFieldProps<Value> = Omit<FieldProps<Value>, "label">;

type ReceiptPrefixFieldProps = LabelledFieldProps<string> & {
  session: Session;
  outletId: string;
};

export function ReceiptPrefixField({
  session,
  outletId,
  value,
  ...props
}: ReceiptPrefixFieldProps) {
  const intl = useIntl();
  const outlets: OutletWithPrefix[] =
    useQuery(outletsQuery(session)).data ?? [];
  const prefix = readReceiptPrefix(value);
  const names = outlets
    .filter(
      ({ id, receiptPrefix }) =>
        id !== outletId &&
        prefix !== undefined &&
        receiptPrefix?.toUpperCase() === prefix,
    )
    .map(({ name }) => name);
  return (
    <div className={styles.receiptPrefix}>
      <TextField
        {...props}
        label={intl.formatMessage(messages.receiptPrefix)}
        value={value}
        description={intl.formatMessage(prefixMessages.helper, {
          example: exampleReceiptNumber(prefix ?? "FUTURA", "A"),
        })}
      />
      {/* There from the start, because a screen reader stays silent about a
          live region that arrives together with its message. */}
      <div role="status" className={styles.shared}>
        {names.length > 0 && (
          <StatusBanner tone="warning" isStatic>
            {intl.formatMessage(prefixMessages.shared, {
              names: intl.formatList(names),
            })}
          </StatusBanner>
        )}
      </div>
    </div>
  );
}

export function ZoneField({
  onChange,
  ...props
}: LabelledFieldProps<Outlet["timeZone"]>) {
  const intl = useIntl();
  return (
    <SelectField
      {...props}
      label={intl.formatMessage(messages.timeZone)}
      onChange={(id) => {
        const zone = zones.find((each) => each.id === id);
        if (zone) onChange(zone.id);
      }}
      options={zones.map(({ id, places, name }) => ({
        id,
        name: intl.formatMessage(places),
        chosenName: intl.formatMessage(name),
      }))}
    />
  );
}

type CutoffFieldProps = LabelledFieldProps<string> & {
  /** The one of the outlet, which another client can have set to any minute. */
  saved?: string;
};

export function CutoffField({ saved, onChange, ...props }: CutoffFieldProps) {
  const intl = useIntl();
  const cutoffs = new Set(offeredCutoffs);
  if (saved !== undefined) cutoffs.add(saved);
  return (
    <SelectField
      {...props}
      label={intl.formatMessage(messages.cutoff)}
      onChange={(cutoff) => {
        if (cutoff !== null) onChange(cutoff);
      }}
      options={[...cutoffs]
        .sort()
        .map((cutoff) => ({ id: cutoff, name: formatCutoff(cutoff) }))}
    />
  );
}

const none = "none";

export function LegalEntityField({
  value,
  onChange,
  isReadOnly,
  ...props
}: LabelledFieldProps<string | null>) {
  const intl = useIntl();
  const legalEntities = useQuery(legalEntitiesQuery);
  const options = [
    { id: none, name: intl.formatMessage(messages.noLegalEntity) },
    ...(legalEntities.data ?? []),
  ];
  // Another person can have made it since the list was read.
  if (value !== null && !options.some(({ id }) => id === value)) {
    options.push({ id: value, name: intl.formatMessage(messages.notLoaded) });
  }
  return (
    <SelectField
      {...props}
      label={intl.formatMessage(messages.legalEntity)}
      value={value ?? none}
      onChange={(id) => onChange(id === none ? null : id)}
      isReadOnly={isReadOnly || !legalEntities.data}
      description={
        hasFailed(legalEntities) &&
        intl.formatMessage(messages.legalEntitiesFailed)
      }
      options={options}
    />
  );
}
