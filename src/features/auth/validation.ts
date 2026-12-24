import { defineMessages, type IntlShape } from "react-intl";
import * as v from "valibot";
import { emailAddress } from "../../lib/email.ts";
import { newPassword, samePassword } from "../../lib/new-password.ts";

const messages = defineMessages({
  emailEmpty: {
    id: "auth.email.empty",
    defaultMessage: "Tulis email kamu.",
  },
  emailMalformed: {
    id: "auth.email.malformed",
    defaultMessage: "Tulis email lengkap, misalnya nama@gmail.com.",
  },
  passwordEmpty: {
    id: "auth.password.empty",
    defaultMessage: "Tulis kata sandi kamu.",
  },
  passwordTooShort: {
    id: "auth.password.tooShort",
    defaultMessage: "Kata sandi terlalu pendek. Pakai minimal 8 karakter.",
  },
  passwordTooLong: {
    id: "auth.password.tooLong",
    defaultMessage: "Kata sandi terlalu panjang. Pakai maksimal 128 karakter.",
  },
  passwordRefused: {
    id: "auth.password.refused",
    defaultMessage: "Kata sandi harus 8 sampai 128 karakter.",
  },
  repeatDifferent: {
    id: "auth.password.repeatDifferent",
    defaultMessage: "Kata sandi belum sama. Tulis ulang yang sama persis.",
  },
  businessNameEmpty: {
    id: "auth.businessName.empty",
    defaultMessage: "Tulis nama usaha kamu.",
  },
  businessNameTooLong: {
    id: "auth.businessName.tooLong",
    defaultMessage: "Nama usaha terlalu panjang. Pakai maksimal 100 karakter.",
  },
  businessNameRefused: {
    id: "auth.businessName.refused",
    defaultMessage: "Nama usaha ini tidak bisa dipakai. Tulis ulang namanya.",
  },
});

/** The texts for a field that the server refused, by error code. */
export const refusedFieldMessages = {
  "E-110001": messages.emailMalformed,
  "E-110002": messages.passwordRefused,
  "E-110003": messages.businessNameRefused,
};

export function emailField(intl: IntlShape) {
  return emailAddress({
    empty: intl.formatMessage(messages.emailEmpty),
    malformed: intl.formatMessage(messages.emailMalformed),
  });
}

export function passwordField(intl: IntlShape) {
  return v.pipe(
    v.string(),
    v.nonEmpty(intl.formatMessage(messages.passwordEmpty)),
  );
}

export function newPasswordField(intl: IntlShape) {
  return newPassword({
    tooShort: intl.formatMessage(messages.passwordTooShort),
    tooLong: intl.formatMessage(messages.passwordTooLong),
  });
}

export function businessNameField(intl: IntlShape) {
  return v.pipe(
    v.string(),
    v.trim(),
    v.nonEmpty(intl.formatMessage(messages.businessNameEmpty)),
    v.maxCodePoints(100, intl.formatMessage(messages.businessNameTooLong)),
  );
}

/** Goes in a pipe after the object with the fields `password` and `repeat`. */
export function repeatPassword(intl: IntlShape) {
  return samePassword(intl.formatMessage(messages.repeatDifferent));
}
