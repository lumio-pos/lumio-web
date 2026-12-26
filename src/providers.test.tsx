import { useQueryClient } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import { useLocale } from "react-aria-components";
import {
  defineMessages,
  FormattedMessage,
  FormattedNumber,
  type MessageDescriptor,
} from "react-intl";
import { expect, test } from "vitest";
import { createQueryClient } from "./lib/query-client.ts";
import { Providers } from "./providers.tsx";

const messages = defineMessages({
  complete: { id: "test.complete", defaultMessage: "Simpan pesanan" },
  withoutText: { id: "test.withoutText" },
  broken: { id: "test.broken", defaultMessage: "Halo {name" },
  withValue: { id: "test.withValue", defaultMessage: "Halo {name}" },
});

function renderMessage(message: MessageDescriptor) {
  render(
    <Providers queryClient={createQueryClient()}>
      <FormattedMessage {...message} />
    </Providers>,
  );
}

test("shows the default message without a missing translation error", () => {
  renderMessage(messages.complete);

  expect(screen.getByText("Simpan pesanan")).toBeInTheDocument();
  expect(console.error).not.toHaveBeenCalled();
});

// These three pass only because src/testing/setup.ts fails the test.
test.fails("a message without a text fails the test", () => {
  renderMessage(messages.withoutText);
});

test.fails("a message with broken syntax fails the test", () => {
  renderMessage(messages.broken);
});

test.fails("a message without its value fails the test", () => {
  renderMessage(messages.withValue);
});

test("gives both libraries the Indonesian locale and the app its query client", () => {
  const queryClient = createQueryClient();
  function Probe() {
    return (
      <p>
        {useLocale().locale} <FormattedNumber value={12_500} />{" "}
        {String(useQueryClient() === queryClient)}
      </p>
    );
  }

  render(
    <Providers queryClient={queryClient}>
      <Probe />
    </Providers>,
  );

  expect(screen.getByText("id-ID 12.500 true")).toBeInTheDocument();
});
