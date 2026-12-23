import { createIntl } from "react-intl";
import * as v from "valibot";
import { expect, test } from "vitest";
import {
  businessNameField,
  emailField,
  newPasswordField,
  passwordField,
  refusedFieldMessages,
  repeatPassword,
} from "./validation.ts";

const intl = createIntl({ locale: "id", defaultLocale: "id" });

const malformedEmail = "Tulis email lengkap, misalnya nama@gmail.com.";
const tooShort = "Kata sandi terlalu pendek. Pakai minimal 8 karakter.";
const tooLong = "Kata sandi terlalu panjang. Pakai maksimal 128 karakter.";
const notTheSame = "Kata sandi belum sama. Tulis ulang yang sama persis.";

/** The text a form shows: the first issue of the field. */
function errorOf(field: v.GenericSchema<string>, value: string) {
  return v.safeParse(field, value).issues?.[0].message;
}

test.each(["", "   "])("asks for an email when it is %j", (value) => {
  expect(errorOf(emailField(intl), value)).toBe("Tulis email kamu.");
});

test.each([
  "rina",
  "rina.wijaya@gmail",
  "@gmail.com",
  "rina@",
  "rina@.com",
  "rina@gmail.",
  "rina@@gmail.com",
  "rina wijaya@gmail.com",
  "rina@gmail.com, budi@gmail.com",
  `${"a".repeat(245)}@gmail.com`,
])("refuses the malformed email %s", (value) => {
  expect(errorOf(emailField(intl), value)).toBe(malformedEmail);
});

// openapi.json: a plain ASCII address of 3 to 254 characters, local@domain,
// with dots only between the atoms of the local part and at least two labels
// in the domain.
test.each([
  "a@b.co",
  "o'brien@toko.co.id",
  "rina+kasir@gmail.com",
  "rina.wijaya.2@mail.toko-senja.co.id",
  "!#$%&'*+-/=?^_`{|}~@contoh.id",
  "_@contoh.id",
  "-rina-@contoh.id",
  "12345@67890.id",
  "RINA@GMAIL.COM",
  "rina@xn--bcher-kva.example",
  "rina@a.b.c.d.e.f.id",
  "rina@1.2",
  `${"a".repeat(64)}@contoh.id`,
  `${"a".repeat(244)}@gmail.com`,
])("accepts the odd but valid email %s", (value) => {
  expect(errorOf(emailField(intl), value)).toBeUndefined();
});

test("refuses a very long email at once", { timeout: 1000 }, () => {
  const value = `a@${".a".repeat(50_000)}@`;
  expect(errorOf(emailField(intl), value)).toBe(malformedEmail);
});

test("drops the blanks around an email", () => {
  expect(v.parse(emailField(intl), " rina@contoh.id\n")).toBe("rina@contoh.id");
});

test("a sign-in password only has to be there, and blanks count", () => {
  expect(errorOf(passwordField(intl), "")).toBe("Tulis kata sandi kamu.");
  expect(v.parse(passwordField(intl), " ")).toBe(" ");
});

test.each([
  ["", tooShort],
  ["1234567", tooShort],
  ["\u{1F511}".repeat(4), tooShort],
  ["12345678", undefined],
  ["\u{1F511}".repeat(8), undefined],
  ["\u{1F511}".repeat(128), undefined],
  ["\u{1F511}".repeat(129), tooLong],
  ["a".repeat(128), undefined],
  ["a".repeat(129), tooLong],
])("counts the characters of the new password %s", (value, error) => {
  expect(errorOf(newPasswordField(intl), value)).toBe(error);
});

test("keeps the blanks around a new password", () => {
  expect(v.parse(newPasswordField(intl), " rahasia ")).toBe(" rahasia ");
});

test.each([
  ["", "Tulis nama usaha kamu."],
  ["  \t ", "Tulis nama usaha kamu."],
  ["a".repeat(101), "Nama usaha terlalu panjang. Pakai maksimal 100 karakter."],
  [` ${"\u{1F35C}".repeat(100)} `, undefined],
])("checks the business name %j", (value, error) => {
  expect(errorOf(businessNameField(intl), value)).toBe(error);
});

test("drops the blanks around a business name", () => {
  expect(v.parse(businessNameField(intl), "  Kopi Senja ")).toBe("Kopi Senja");
});

const newPasswordForm = v.pipe(
  v.object({ password: newPasswordField(intl), repeat: v.string() }),
  repeatPassword(intl),
);

test.each([
  ["rahasia-1", "rahasia-1", {}],
  ["rahasia-1", "rahasia-2", { repeat: [notTheSame] }],
  ["rahasia-1", "rahasia-1 ", { repeat: [notTheSame] }],
  ["rahasia-1", "", { repeat: [notTheSame] }],
  ["pendek", "pendek", { password: [tooShort] }],
  ["pendek", "lain", { password: [tooShort], repeat: [notTheSame] }],
  ["", "", { password: [tooShort], repeat: [notTheSame] }],
])("password %j with repeat %j", (password, repeat, errors) => {
  const result = v.safeParse(newPasswordForm, { password, repeat });

  expect(result.issues ? v.flatten(result.issues).nested : {}).toEqual(errors);
});

test("has a text for each field the server can refuse", () => {
  expect(
    Object.entries(refusedFieldMessages).map(([code, message]) => [
      code,
      intl.formatMessage(message),
    ]),
  ).toEqual([
    ["E-110001", malformedEmail],
    ["E-110002", "Kata sandi harus 8 sampai 128 karakter."],
    ["E-110003", "Nama usaha ini tidak bisa dipakai. Tulis ulang namanya."],
  ]);
});
