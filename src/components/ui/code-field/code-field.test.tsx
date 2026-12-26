import { act, fireEvent, render, screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { useRef, useState } from "react";
import { expect, test, vi } from "vitest";
import { CodeField } from "./code-field.tsx";

type PageProps = {
  code?: string;
  isRefused?: boolean;
  isReadOnly?: boolean;
};

const onChange = vi.fn<(value: string) => void>();

// Like the page with the code: Enter sends it and the answer is a refusal, and
// the first change takes the refusal away.
function Page({ code = "", isRefused = false, isReadOnly }: PageProps) {
  const [value, setValue] = useState(code);
  const [isInvalid, setIsInvalid] = useState(isRefused);
  const ref = useRef<HTMLInputElement>(null);
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        setIsInvalid(true);
      }}
    >
      <CodeField
        ref={ref}
        label="Kode 6 angka"
        aria-describedby="hint"
        value={value}
        onChange={(newValue) => {
          onChange(newValue);
          setIsInvalid(false);
          setValue(newValue);
        }}
        isInvalid={isInvalid}
        isReadOnly={isReadOnly}
      />
      <p id="hint">Kode ada di email kamu</p>
      <button type="submit">Buat akun</button>
      <button type="button" onClick={() => ref.current?.focus()}>
        Ke kode
      </button>
      <button
        type="button"
        onMouseDown={(event) => event.preventDefault()}
        onClick={() => setValue("")}
      >
        Kosongkan
      </button>
    </form>
  );
}

function getInput() {
  return screen.getByRole<HTMLInputElement>("textbox", {
    name: "Kode 6 angka",
  });
}

function renderPage(props: PageProps = {}) {
  onChange.mockClear();
  const user = userEvent.setup();
  render(<Page {...props} />);
  // jsdom has no layout. Six cells of 60 with a gap of 8 are 400 wide.
  vi.spyOn(getInput(), "getBoundingClientRect").mockReturnValue(
    new DOMRect(100, 0, 400, 64),
  );
  return user;
}

function getRow() {
  return getInput().previousElementSibling as HTMLElement;
}

// The cells as a person sees them: "_" is an empty cell, "[4]" a cell with the
// focus border and "[|4]" one with the caret as well.
function getLook() {
  return Array.from(getRow().children, (cell) => {
    const text = cell.textContent || "_";
    if (!cell.hasAttribute("data-active")) return text;
    return cell.querySelector("span") ? `[|${text}]` : `[${text}]`;
  }).join("");
}

function hasRing() {
  return getRow().parentElement?.hasAttribute("data-focus-ring");
}

function getRedCells() {
  return getRow().querySelectorAll("[data-invalid]").length;
}

type User = ReturnType<typeof userEvent.setup>;

function clickCell(user: User, index: number) {
  return user.pointer({
    keys: "[MouseLeft]",
    target: getInput(),
    coords: { clientX: 100 + index * 68 + 30 },
  });
}

function focusCode(user: User) {
  return user.click(screen.getByRole("button", { name: "Ke kode" }));
}

async function typeCode(user: User, code: string) {
  await focusCode(user);
  await user.keyboard(code);
}

test("is one input with a name, a description and hidden cells", () => {
  renderPage({ code: "482" });

  expect(screen.getAllByRole("textbox")).toEqual([getInput()]);
  expect(getInput()).toHaveAccessibleDescription("Kode ada di email kamu");
  expect(getInput()).toHaveValue("482");
  expect(getInput()).toBeValid();
  expect(getRow()).toHaveAttribute("aria-hidden", "true");
});

test("asks a phone for its number keys and the code of a message", () => {
  renderPage();

  expect(getInput()).toHaveAttribute("inputmode", "numeric");
  expect(getInput()).toHaveAttribute("autocomplete", "one-time-code");
});

test("keeps a secret out of the memory of the browser", () => {
  render(
    <CodeField label="PIN" value="" onChange={onChange} autoComplete="off" />,
  );

  expect(screen.getByRole("textbox", { name: "PIN" })).toHaveAttribute(
    "autocomplete",
    "off",
  );
});

test("shows where the next digit goes only while it has the focus", async () => {
  const user = renderPage();
  expect(getLook()).toBe("______");

  await typeCode(user, "482");
  expect(getLook()).toBe("482[|_]__");

  await user.tab();
  expect(getLook()).toBe("482___");
});

test("keeps digits only, and the first six", async () => {
  const user = renderPage();

  await typeCode(user, "4a8 2-190");
  expect(getLook()).toBe("48219[0]");

  await user.keyboard("x");
  expect(getLook()).toBe("48219[0]");
  await user.keyboard("7");
  expect(getLook()).toBe("48219[0]");
  expect(onChange.mock.calls.flat()).toEqual([
    "4",
    "48",
    "482",
    "4821",
    "48219",
    "482190",
  ]);
});

test("backspace and delete remove a digit", async () => {
  const user = renderPage();
  await typeCode(user, "482190{Backspace}{Backspace}");
  expect(getLook()).toBe("4821[|_]_");

  await user.keyboard("{ArrowLeft}{ArrowLeft}{Delete}");
  expect(getLook()).toBe("48[|1]___");
});

test("the arrows move the caret and a selection is replaced", async () => {
  const user = renderPage();
  await typeCode(user, "482{ArrowLeft}{ArrowLeft}");
  expect(getLook()).toBe("4[|8]2___");

  await user.keyboard("9");
  expect(getLook()).toBe("49[|8]2__");

  // user-event does not select with Shift and the arrows.
  getInput().setSelectionRange(2, 4);
  fireEvent(document, new Event("selectionchange"));
  expect(getLook()).toBe("49[8][2]__");
  await user.keyboard("5");
  expect(getLook()).toBe("495[|_]__");
});

test("the arrows select one digit after the other in a full code", async () => {
  const user = renderPage();
  await typeCode(user, "482190{ArrowLeft}{ArrowLeft}");
  expect(getLook()).toBe("482[1]90");

  await user.keyboard("{ArrowRight}");
  expect(getLook()).toBe("4821[9]0");
  await user.keyboard("{Shift>}{ArrowLeft}{/Shift}");
  expect(getLook()).toBe("482[1][9]0");

  await user.keyboard("{Home}{ArrowLeft}55");
  expect(getLook()).toBe("55[2]190");
});

test("a click selects the digit of its cell or goes to the next empty cell", async () => {
  const user = renderPage({ code: "482" });

  await clickCell(user, 1);
  expect(getLook()).toBe("4[8]2___");
  await user.keyboard("7");
  expect(getLook()).toBe("47[|2]___");

  await clickCell(user, 5);
  expect(getLook()).toBe("472[|_]__");
});

test("the last digit of a full code is replaced once it is clicked", async () => {
  const user = renderPage();
  await typeCode(user, "482190");

  await clickCell(user, 5);
  await user.keyboard("7");
  expect(getLook()).toBe("48219[7]");
});

test("a press keeps the browser from placing its own caret", () => {
  renderPage({ code: "482190" });

  // Safari does that after the click and the next key replaces another digit.
  expect(fireEvent.mouseDown(getInput(), { clientX: 130 })).toBe(false);
  expect(getInput()).toHaveFocus();
  expect(getLook()).toBe("[4]82190");
});

test("the menu of the other button keeps what is selected", async () => {
  const user = renderPage({ code: "482190" });
  await focusCode(user);
  await user.keyboard("{Control>}a{/Control}");
  expect(getLook()).toBe("[4][8][2][1][9][0]");

  expect(fireEvent.mouseDown(getInput(), { button: 2 })).toBe(true);
  expect(getLook()).toBe("[4][8][2][1][9][0]");
});

test.each([
  ["", "[|_]_____"],
  ["482", "482[|_]__"],
  ["482190", "48219[0]"],
])("a click made by code keeps the active cell of %j", async (code, look) => {
  const user = renderPage({ code });
  await focusCode(user);

  act(() => getInput().click());

  expect(getLook()).toBe(look);
});

test("Tab into the field goes on after the last digit", async () => {
  const user = renderPage({ code: "482" });

  await user.tab();
  expect(getLook()).toBe("482[|_]__");
  await user.keyboard("1");
  expect(getLook()).toBe("4821[|_]_");
});

test("one wrong digit of a full code can be deleted and typed again", async () => {
  const user = renderPage({ code: "482190" });

  await clickCell(user, 1);
  await user.keyboard("{Backspace}");
  expect(getLook()).toBe("4[|2]190_");
  await user.keyboard("7");
  expect(getLook()).toBe("47[2]190");
});

test.each(["482 190", "482-190", "48219077", "Kode: 482190"])(
  "pasting %j replaces what is there",
  async (text) => {
    const user = renderPage();
    await typeCode(user, "12{ArrowLeft}");

    await user.paste(text);

    expect(getLook()).toBe("48219[0]");
    expect(onChange).toHaveBeenLastCalledWith("482190");
  },
);

test("pasting fewer digits adds them and pasting none changes nothing", async () => {
  const user = renderPage();
  await typeCode(user, "48");

  await user.paste("2 1");
  expect(getLook()).toBe("4821[|_]_");

  await clickCell(user, 0);
  await user.paste("abc");
  expect(getLook()).toBe("[4]821__");
});

test("takes a code that the browser fills in", async () => {
  const user = renderPage();
  await typeCode(user, "1");

  fireEvent.input(getInput(), { target: { value: "482190" } });

  expect(getLook()).toBe("48219[0]");
  expect(onChange).toHaveBeenLastCalledWith("482190");
});

test("shows no active cell when it is filled without the focus", () => {
  renderPage();

  fireEvent.input(getInput(), { target: { value: "482190" } });

  expect(getLook()).toBe("482190");
  expect(onChange).toHaveBeenLastCalledWith("482190");
});

test.each(["1", "111111"])(
  "a whole code that a phone keyboard inserts replaces %j",
  async (code) => {
    const user = renderPage({ code });
    await focusCode(user);

    fireEvent.input(getInput(), {
      target: { value: `${code}482190` },
      data: "482190",
    });

    expect(getLook()).toBe("48219[0]");
    expect(onChange).toHaveBeenLastCalledWith("482190");
  },
);

test("takes the input of an Android keyboard, which names no keys", async () => {
  const user = renderPage();
  await focusCode(user);

  for (const [value, data] of [
    ["4", "4"],
    ["48", "8"],
  ]) {
    fireEvent.keyDown(getInput(), { key: "Unidentified", keyCode: 229 });
    fireEvent.input(getInput(), { target: { value }, data });
  }
  expect(getLook()).toBe("48[|_]___");

  fireEvent.keyDown(getInput(), { key: "Unidentified", keyCode: 229 });
  fireEvent.input(getInput(), {
    target: { value: "4" },
    inputType: "deleteContentBackward",
  });
  expect(getLook()).toBe("4[|_]____");
});

test("leaves the text alone while a keyboard composes", async () => {
  const user = renderPage();
  await typeCode(user, "4");
  const input = getInput();

  fireEvent.compositionStart(input);
  fireEvent.input(input, { target: { value: "4８" }, data: "８" });
  expect(input).toHaveValue("4８");
  expect(getLook()).toBe("48[|_]___");
  fireEvent.compositionEnd(input, { data: "８" });
  expect(input).toHaveValue("48");
  expect(onChange).toHaveBeenLastCalledWith("48");

  fireEvent.compositionStart(input);
  fireEvent.input(input, { target: { value: "48あ" }, data: "あ" });
  fireEvent.compositionEnd(input, { data: "あ" });
  expect(input).toHaveValue("48");
  expect(getLook()).toBe("48[|_]___");
});

test("a refused code is red and selected when it gets the focus", async () => {
  const user = renderPage({ code: "482190", isRefused: true });
  expect(getInput()).toBeInvalid();
  expect(getRedCells()).toBe(6);
  expect(hasRing()).toBe(false);

  await focusCode(user);
  expect(hasRing()).toBe(true);

  await user.keyboard("a");
  expect(getLook()).toBe("482190");
  await user.keyboard("7");
  expect(getLook()).toBe("7[|_]____");
  expect(getInput()).toBeValid();
  expect(getRedCells()).toBe(0);
  expect(hasRing()).toBe(false);
});

test("a code refused while it has the focus is selected", async () => {
  const user = renderPage();
  await typeCode(user, "482190{Enter}");
  expect(getInput()).toBeInvalid();
  expect(hasRing()).toBe(true);

  await user.keyboard("7");
  expect(getLook()).toBe("7[|_]____");
});

test("one digit of a refused code can still be replaced", async () => {
  const user = renderPage({ code: "482190", isRefused: true });

  await clickCell(user, 2);
  expect(getLook()).toBe("48[2]190");
  expect(hasRing()).toBe(false);
  await user.keyboard("5");
  expect(getLook()).toBe("485[1]90");
});

test("read-only keeps the digits and shows no active cell", async () => {
  const user = renderPage({ code: "482190", isReadOnly: true });

  await typeCode(user, "7{Backspace}");
  await user.paste("555666");

  expect(getInput()).toHaveFocus();
  expect(getInput()).toHaveAttribute("readonly");
  expect(getLook()).toBe("482190");
  expect(onChange).not.toHaveBeenCalled();
});

test("starts at the first cell again after the page clears the code", async () => {
  const user = renderPage();
  await typeCode(user, "482190");

  await user.click(screen.getByRole("button", { name: "Kosongkan" }));
  expect(getInput()).toHaveFocus();
  expect(getLook()).toBe("[|_]_____");
});

test("autoFocus puts the caret in the first cell", () => {
  render(<CodeField label="Kode" value="" onChange={() => {}} autoFocus />);

  expect(screen.getByRole("textbox", { name: "Kode" })).toHaveFocus();
  expect(
    screen.getByRole("textbox").previousElementSibling?.firstElementChild,
  ).toHaveAttribute("data-active");
});
