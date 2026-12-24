import { defineMessages, type IntlShape } from "react-intl";
import * as v from "valibot";
import type {
  Outlet,
  OutletUpdate,
} from "../../lib/api/generated/model/index.valibot.ts";

const messages = defineMessages({
  nameEmpty: {
    id: "outlets.input.nameEmpty",
    defaultMessage: "Tulis nama outlet.",
  },
  nameTooLong: {
    id: "outlets.input.nameTooLong",
    defaultMessage: "Nama outlet terlalu panjang. Pakai maksimal 100 karakter.",
  },
  addressTooLong: {
    id: "outlets.input.addressTooLong",
    defaultMessage: "Alamat terlalu panjang. Pakai maksimal 300 karakter.",
  },
  phoneTooLong: {
    id: "outlets.input.phoneTooLong",
    defaultMessage:
      "Nomor telepon terlalu panjang. Pakai maksimal 32 karakter.",
  },
});

/** What the fields of an outlet hold. */
export type OutletInput = {
  name: string;
  address: string;
  phone: string;
  timeZone: Outlet["timeZone"];
  businessDayCutoff: string;
  legalEntityId: string | null;
};

/** Turns the input into what the API takes. */
export function outletSchema(intl: IntlShape) {
  return v.object({
    name: v.pipe(
      v.string(),
      v.trim(),
      v.nonEmpty(intl.formatMessage(messages.nameEmpty)),
      v.maxCodePoints(100, intl.formatMessage(messages.nameTooLong)),
    ),
    address: optionalText(300, intl.formatMessage(messages.addressTooLong)),
    phone: optionalText(32, intl.formatMessage(messages.phoneTooLong)),
    timeZone: v.picklist(["Asia/Jakarta", "Asia/Makassar", "Asia/Jayapura"]),
    businessDayCutoff: v.string(),
    legalEntityId: v.nullable(v.string()),
  });
}

export type OutletValues = v.InferOutput<ReturnType<typeof outletSchema>>;

function optionalText(maxLength: number, tooLong: string) {
  return v.pipe(
    v.string(),
    v.trim(),
    v.maxCodePoints(maxLength, tooLong),
    v.transform((text) => text || null),
  );
}

export function newOutletInput(): OutletInput {
  return {
    name: "",
    address: "",
    phone: "",
    timeZone: zoneOfBrowser(),
    businessDayCutoff: "00:00",
    legalEntityId: null,
  };
}

export function toOutletInput(outlet: Outlet): OutletInput {
  return {
    name: outlet.name,
    address: outlet.address ?? "",
    phone: outlet.phone ?? "",
    timeZone: outlet.timeZone,
    businessDayCutoff: outlet.businessDayCutoff,
    legalEntityId: outlet.legalEntityId,
  };
}

/**
 * What differs from the outlet as it was. The rest stays out of the request, or
 * it would undo what somebody else has saved since. What an earlier try has
 * sent goes out again, because it can be stored although no answer came.
 */
export function changesTo(
  outlet: Outlet,
  values: OutletValues,
  sentBefore: OutletUpdate = {},
): Partial<OutletValues> {
  const changes: Partial<OutletValues> = { ...values };
  for (const key of Object.keys(values) as (keyof OutletValues)[]) {
    const isSame = values[key] === outlet[key];
    if (isSame && !(key in sentBefore)) delete changes[key];
  }
  return changes;
}

/** Most outlets are added where they stand. */
function zoneOfBrowser(): Outlet["timeZone"] {
  const hoursAhead = new Date().getTimezoneOffset() / -60;
  if (hoursAhead === 8) return "Asia/Makassar";
  if (hoursAhead === 9) return "Asia/Jayapura";
  return "Asia/Jakarta";
}
