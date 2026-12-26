import { useForm } from "@tanstack/react-form";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { useRef } from "react";
import { Dialog, Modal, ModalOverlay } from "react-aria-components";
import { expect, onTestFinished, test, vi } from "vitest";
import { DateField } from "../ui/date-field/date-field.tsx";
import { TextArea } from "../ui/text-area/text-area.tsx";
import { TextField } from "../ui/text-field/text-field.tsx";
import { fieldProps } from "./field-props.ts";
import { focusFirstInvalidField } from "./focus-field.ts";

type Errors = Partial<
  Record<"email" | "password" | "note" | "date", { message: string }>
>;

type SignUp = {
  password: string;
  email: string;
  note: string;
  date: string | undefined;
};

const wrong = { message: "Tulis ulang." };

/** The values name the password first, the page shows the email first. */
function SignUpForm({ errors }: { errors: Errors }) {
  const formRef = useRef<HTMLFormElement>(null);
  const defaultValues: SignUp = {
    password: "",
    email: "",
    note: "",
    date: "2026-12-20",
  };
  const form = useForm({
    defaultValues,
    validators: {
      onSubmit: () => ({ fields: errors }),
    },
    onSubmitInvalid: ({ formApi }) =>
      focusFirstInvalidField(formRef.current, formApi),
  });
  return (
    <form
      ref={formRef}
      onSubmit={(event) => {
        event.preventDefault();
        void form.handleSubmit();
      }}
    >
      <form.Field name="email">
        {(field) => <TextField label="Email" {...fieldProps(field)} />}
      </form.Field>
      <form.Field name="password">
        {(field) => (
          <TextField
            label="Kata sandi"
            {...fieldProps(field)}
            trailing={<button type="button">Tampilkan</button>}
          />
        )}
      </form.Field>
      <form.Field name="note">
        {(field) => <TextArea label="Catatan" {...fieldProps(field)} />}
      </form.Field>
      <form.Field name="date">
        {(field) => <DateField label="Tanggal" {...fieldProps(field)} />}
      </form.Field>
      <button type="submit">Kirim kode</button>
    </form>
  );
}

test.each<[string, Errors]>([
  ["Email", { password: wrong, email: wrong }],
  ["Kata sandi", { password: wrong }],
  ["Catatan", { note: wrong }],
])("%s is the first wrong field on the page", async (label, errors) => {
  const user = userEvent.setup();
  render(<SignUpForm errors={errors} />);

  await user.click(screen.getByRole("button", { name: "Kirim kode" }));

  expect(screen.getByLabelText(label)).toHaveFocus();
  // The focus that arrives reads the error, so it is not spoken twice.
  expect(screen.getByRole("status")).toBeEmptyDOMElement();
});

test("a wrong date takes the focus on its first part", async () => {
  const user = userEvent.setup();
  render(<SignUpForm errors={{ date: wrong }} />);

  await user.click(screen.getByRole("button", { name: "Kirim kode" }));

  expect(screen.getAllByRole("spinbutton")[0]).toHaveFocus();
});

test("an iPhone finds the first part of a wrong date too", async () => {
  const platform = vi.spyOn(navigator, "platform", "get");
  platform.mockReturnValue("iPhone");
  onTestFinished(() => platform.mockRestore());
  const user = userEvent.setup();
  render(<SignUpForm errors={{ date: wrong }} />);
  expect(screen.queryByRole("spinbutton")).not.toBeInTheDocument();

  await user.click(screen.getByRole("button", { name: "Kirim kode" }));

  const date = screen.getByRole("group", { name: "Tanggal" });
  expect(within(date).getAllByRole("textbox")[0]).toHaveFocus();
});

test("Enter in a date sends the form", async () => {
  const user = userEvent.setup();
  render(<SignUpForm errors={{ email: wrong }} />);
  await user.click(screen.getAllByRole("spinbutton")[0]);

  await user.keyboard("{Enter}");

  expect(screen.getByLabelText("Email")).toHaveFocus();
});

test("the first wrong field comes into view with its error", async () => {
  const scrolled: (string | null)[] = [];
  vi.spyOn(Element.prototype, "scrollIntoView").mockImplementation(function (
    this: Element,
  ) {
    scrolled.push(this.textContent);
  });
  const user = userEvent.setup();
  render(<SignUpForm errors={{ email: wrong, password: wrong }} />);

  await user.click(screen.getByRole("button", { name: "Kirim kode" }));

  expect(scrolled).toEqual(["EmailTulis ulang."]);
});

const spokenError = () =>
  within(screen.getByRole("status")).getByRole("img", {
    name: "Tulis ulang.",
  });

test("speaks the error of a field that has the focus already, at every submit", async () => {
  const user = userEvent.setup();
  render(<SignUpForm errors={{ email: wrong, password: wrong }} />);
  const email = screen.getByLabelText("Email");
  await user.click(email);
  const onFocus = vi.fn();
  email.addEventListener("focus", onFocus);

  await user.keyboard("{Enter}");
  const first = spokenError();
  await user.keyboard("{Enter}");

  expect(spokenError()).not.toBe(first);
  expect(email).toHaveFocus();
  // A focus that leaves and comes back would read the error a second time.
  expect(onFocus).not.toHaveBeenCalled();
});

test("speaks the error of a field in an open dialog too", async () => {
  const user = userEvent.setup();
  render(
    <>
      <p role="status">Di balik dialog</p>
      <ModalOverlay isOpen>
        <Modal>
          <Dialog aria-label="Daftar">
            <SignUpForm errors={{ email: wrong }} />
          </Dialog>
        </Modal>
      </ModalOverlay>
    </>,
  );

  await user.type(screen.getByLabelText("Email"), "rina{Enter}");

  // The dialog hides the first of the two, and getByRole finds one only.
  expect(spokenError()).toBeInTheDocument();
});

test("the spoken error is gone after 7 seconds", async () => {
  vi.useFakeTimers();
  onTestFinished(() => {
    vi.useRealTimers();
  });
  render(<SignUpForm errors={{ email: wrong }} />);
  const email = screen.getByLabelText("Email");
  email.focus();
  await act(async () => {
    fireEvent.submit(email);
    await vi.advanceTimersByTimeAsync(6999);
  });
  expect(screen.getByRole("status")).not.toBeEmptyDOMElement();

  await vi.advanceTimersByTimeAsync(1);

  expect(screen.getByRole("status")).toBeEmptyDOMElement();
});

test("the focus finds the error of a refused request on the field", async () => {
  function RefusedForm() {
    const formRef = useRef<HTMLFormElement>(null);
    const form = useForm({ defaultValues: { email: "" } });
    async function send() {
      await Promise.resolve();
      form.setErrorMap({ onSubmit: { fields: { email: wrong } } });
      focusFirstInvalidField(formRef.current, form);
    }
    return (
      <form ref={formRef} onFocus={({ target }) => onFocus(target.ariaInvalid)}>
        <form.Field name="email">
          {(field) => <TextField label="Email" {...fieldProps(field)} />}
        </form.Field>
        <button type="button" onClick={() => void send()}>
          Kirim kode
        </button>
      </form>
    );
  }
  const onFocus = vi.fn<(isInvalid: string | null) => void>();
  const user = userEvent.setup();
  render(<RefusedForm />);

  await user.click(screen.getByRole("button", { name: "Kirim kode" }));

  expect(screen.getByLabelText("Email")).toHaveFocus();
  expect(onFocus).toHaveBeenLastCalledWith("true");
});
