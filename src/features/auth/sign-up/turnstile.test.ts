import { fireEvent } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { fakeTurnstile } from "../../../testing/turnstile.ts";
import { createChallenge } from "./turnstile.ts";

let cloudflare: ReturnType<typeof fakeTurnstile>;

beforeEach(() => {
  cloudflare = fakeTurnstile();
  window.turnstile = cloudflare.turnstile;
});
afterEach(() => {
  delete window.turnstile;
  vi.useRealTimers();
});

const send = vi.fn<(token: string) => Promise<void>>(() => Promise.resolve());

/** Lets everything run that waits for nothing but its turn. */
const settle = () => new Promise((done) => setTimeout(done));

function openForm() {
  const challenge = createChallenge("always");
  const leave = challenge.show(document.createElement("div"));
  return { ...challenge, leave };
}

const scripts = () =>
  document.head.querySelectorAll<HTMLScriptElement>(
    'script[src^="https://challenges.cloudflare.com/"]',
  );

test("each request gets a token of its own", async () => {
  const { withToken } = openForm();
  const noConnection = new Error("no connection");
  send.mockRejectedValueOnce(noConnection);

  await expect(withToken(send)).rejects.toBe(noConnection);
  await withToken(send);
  await withToken(send);
  expect(send.mock.calls).toEqual([["token-1"], ["token-2"], ["token-3"]]);
});

test("a request waits for the token", async () => {
  cloudflare.takeOver();
  const { withToken } = openForm();
  const answer = withToken(send);
  await settle();
  expect(send).not.toHaveBeenCalled();

  cloudflare.pass();
  await answer;
  expect(send).toHaveBeenCalledWith("token-1");
});

test("a token that has expired is not sent", async () => {
  cloudflare.takeOver();
  const { withToken } = openForm();
  await settle();
  cloudflare.pass();
  cloudflare.expire();
  const answer = withToken(send);
  cloudflare.pass();

  await answer;
  expect(send.mock.calls).toEqual([["token-2"]]);
});

test("a person who has to act hears it at once, and can send after that", async () => {
  cloudflare.takeOver();
  const { withToken } = openForm();
  const answer = withToken(send);
  await settle();
  cloudflare.askPerson();
  await expect(answer).rejects.toMatchObject({ reason: "unsolved" });
  await expect(withToken(send)).rejects.toMatchObject({ reason: "unsolved" });

  cloudflare.pass();
  await withToken(send);
  expect(send.mock.calls).toEqual([["token-1"]]);
});

test("a box that comes up during a request does not stop the next one", async () => {
  const { show, withToken } = createChallenge("interaction-only");
  show(document.createElement("div"));
  await withToken(() => {
    cloudflare.expire();
    cloudflare.askPerson();
    return Promise.resolve();
  });

  await withToken(send);
  expect(send).toHaveBeenCalledWith("token-2");
});

test("the request after a failed challenge begins a new one", async () => {
  cloudflare.takeOver();
  const { withToken } = openForm();
  const answer = withToken(send);
  await settle();
  cloudflare.fail();
  await expect(answer).rejects.toMatchObject({ reason: "failed" });

  const nextAnswer = withToken(send);
  cloudflare.pass();
  await nextAnswer;
  expect(send).toHaveBeenCalledWith("token-1");
});

test("a request gives up after 30 seconds", async () => {
  vi.useFakeTimers();
  cloudflare.takeOver();
  const { withToken } = openForm();
  const answer = withToken(send);
  const failed = expect(answer).rejects.toMatchObject({
    reason: "unavailable",
  });
  await vi.advanceTimersByTimeAsync(30_000);
  await failed;
  expect(send).not.toHaveBeenCalled();
});

test("a request that waits ends with its page", async () => {
  cloudflare.takeOver();
  const { withToken, leave } = openForm();
  const answer = withToken(send);
  await settle();
  leave();

  await expect(answer).rejects.toMatchObject({ reason: "unavailable" });
  expect(cloudflare.hasWidget()).toBe(false);
});

test("a challenge that shows only when needed begins with the request and goes with it", async () => {
  cloudflare.takeOver();
  const { show, withToken } = createChallenge("interaction-only");
  show(document.createElement("div"));
  await settle();
  expect(cloudflare.hasWidget()).toBe(false);

  const answer = withToken(send);
  await settle();
  expect(cloudflare.hasWidget()).toBe(true);
  cloudflare.pass();
  await answer;
  expect(cloudflare.hasWidget()).toBe(false);
});

test("a script that never comes is asked for again after 30 seconds", async () => {
  vi.useFakeTimers();
  delete window.turnstile;
  const onUnavailable = vi.fn();
  const { show, start } = createChallenge("always", onUnavailable);
  show(document.createElement("div"));
  const [silentScript] = scripts();
  await vi.advanceTimersByTimeAsync(30_000);
  expect(onUnavailable).toHaveBeenCalledOnce();

  void start();
  const [nextScript] = scripts();
  expect(nextScript.src).not.toBe(silentScript.src);
  fireEvent.error(nextScript);
  expect(scripts()).toHaveLength(0);
});

test("loads the script once, and again after a failure", async () => {
  delete window.turnstile;
  const onUnavailable = vi.fn();
  const { show, start, withToken } = createChallenge("always", onUnavailable);
  show(document.createElement("div"));
  void start();
  expect(scripts()).toHaveLength(1);

  // An ad blocker answers with an empty script, which loads without an error.
  fireEvent.load(scripts()[0]);
  await settle();
  expect(onUnavailable).toHaveBeenCalledWith(
    expect.objectContaining({ reason: "unavailable" }),
  );
  expect(scripts()).toHaveLength(0);

  const answer = withToken(send);
  window.turnstile = cloudflare.turnstile;
  fireEvent.load(scripts()[0]);
  await answer;
  expect(send).toHaveBeenCalledWith("token-1");
  scripts()[0]?.remove();
});
