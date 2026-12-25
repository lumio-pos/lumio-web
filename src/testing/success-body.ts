import type { EmptySuccessBody } from "../lib/api/generated/model/index.valibot.ts";

type Client = typeof import("../lib/api/generated/endpoints.ts");

/** What a function of the client gives. Never for one that asks the API for nothing. */
export type AnswerOf<F> = F extends (
  ...args: never[]
) => Promise<infer Body extends { result: unknown }>
  ? // The contract types the result of the empty body as "any object or null",
    // which would let a test answer with any object.
    EmptySuccessBody extends Body
    ? Omit<Body, "result"> & { result: null }
    : Body
  : never;

/** Every answer of the client, so a new operation needs no edit here. */
export type SuccessBody = {
  [Name in keyof Client]: AnswerOf<Client[Name]>;
}[keyof Client];
