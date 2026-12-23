import { defineMessages, type IntlShape } from "react-intl";
import * as v from "valibot";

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

// Looser than the server on purpose. Valibot's email() and rfcEmail() refuse
// addresses the server takes, or let through a domain without a dot.
const emailShape = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function emailField(intl: IntlShape) {
  const malformed = intl.formatMessage(messages.emailMalformed);
  return v.pipe(
    v.string(),
    v.trim(),
    v.nonEmpty(intl.formatMessage(messages.emailEmpty)),
    // One check, because Valibot goes on after a failed one, and the expression
    // takes minutes for a very long text.
    v.check(
      (email) => email.length <= 254 && emailShape.test(email),
      malformed,
    ),
  );
}

export function passwordField(intl: IntlShape) {
  return v.pipe(
    v.string(),
    v.nonEmpty(intl.formatMessage(messages.passwordEmpty)),
  );
}

export function newPasswordField(intl: IntlShape) {
  return v.pipe(
    v.string(),
    v.minCodePoints(8, intl.formatMessage(messages.passwordTooShort)),
    v.maxCodePoints(128, intl.formatMessage(messages.passwordTooLong)),
  );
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
  return v.forward(
    v.check(
      ({ password, repeat }: { password: string; repeat: string }) =>
        repeat !== "" && repeat === password,
      intl.formatMessage(messages.repeatDifferent),
    ),
    ["repeat"],
  );
}
