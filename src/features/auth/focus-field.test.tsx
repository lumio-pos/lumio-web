import { useForm } from "@tanstack/react-form";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { useRef } from "react";
import { expect, onTestFinished, test, vi } from "vitest";
import { focusFirstInvalidField } from "./focus-field.ts";

type Errors = { email?: { message: string }; password?: { message: string } };

const wrong = { message: "Tulis ulang." };

/** The values name the password first, the page shows the email first. */
function SignUpForm({ errors }: { errors: Errors }) {
  const formRef = useRef<HTMLFormElement>(null);
  const form = useForm({
    defaultValues: { password: "", email: "" },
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
        {({ name }) => <input name={name} aria-label="Email" />}
      </form.Field>
      <form.Field name="password">
        {({ name }) => <input name={name} aria-label="Kata sandi" />}
      </form.Field>
      <button type="submit">Kirim kode</button>
    </form>
  );
}

test.each<[string, Errors]>([
  ["Email", { password: wrong, email: wrong }],
  ["Kata sandi", { password: wrong }],
])("%s is the first wrong field on the page", async (label, errors) => {
  const user = userEvent.setup();
  render(<SignUpForm errors={errors} />);

  await user.click(screen.getByRole("button", { name: "Kirim kode" }));

  expect(screen.getByLabelText(label)).toHaveFocus();
  // The focus that arrives reads the error, so it is not spoken twice.
  expect(screen.getByRole("status")).toBeEmptyDOMElement();
});

test("speaks the error of a field that has the focus already, at every submit", async () => {
  const user = userEvent.setup();
  render(<SignUpForm errors={{ email: wrong, password: wrong }} />);
  const email = screen.getByLabelText("Email");
  await user.click(email);
  const onFocus = vi.fn();
  email.addEventListener("focus", onFocus);
  const spoken = () =>
    within(screen.getByRole("status")).getByRole("img", {
      name: "Tulis ulang.",
    });

  await user.keyboard("{Enter}");
  const first = spoken();
  await user.keyboard("{Enter}");

  expect(spoken()).not.toBe(first);
  expect(email).toHaveFocus();
  // A focus that leaves and comes back would read the error a second time.
  expect(onFocus).not.toHaveBeenCalled();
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
      <form ref={formRef}>
        <form.Field name="email">
          {({ name, state }) => (
            <input
              name={name}
              aria-label="Email"
              aria-invalid={state.meta.errors.length > 0}
              onFocus={({ currentTarget }) =>
                onFocus(currentTarget.getAttribute("aria-invalid"))
              }
            />
          )}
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

  expect(onFocus.mock.calls).toEqual([["true"]]);
});
