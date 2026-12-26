import { ApiError, type ErrorCode } from "./request.ts";

/**
 * Makes an answer of a refusal that asking again does not change, such as "not
 * found". As an error it would go away for as long as the query asks again.
 */
export async function nullOn<T>(
  code: ErrorCode,
  answer: Promise<T>,
): Promise<T | null> {
  try {
    return await answer;
  } catch (error) {
    if (error instanceof ApiError && error.hasCode(code)) return null;
    throw error;
  }
}
