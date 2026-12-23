type Client = typeof import("../lib/api/generated/endpoints.ts");

/** What a function of the client gives. Never for one that asks the API for nothing. */
export type AnswerOf<F> = F extends (
  ...args: never[]
) => Promise<infer Body extends { result: unknown }>
  ? Body
  : never;

/** Every answer of the client, so a new operation needs no edit here. */
export type SuccessBody = {
  [Name in keyof Client]: AnswerOf<Client[Name]>;
}[keyof Client];
