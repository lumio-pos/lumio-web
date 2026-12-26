import { once } from "node:events";
import { createServer } from "node:net";
import { webOrigin } from "./stack.ts";

export async function checkPort(url: string) {
  const { hostname, port } = new URL(url);
  const probe = createServer().listen(Number(port), hostname);
  try {
    await once(probe, "listening");
  } catch (cause) {
    throw new Error(
      `${url} is in use. Wait for the other run of these tests to end, or stop the program that uses the port.`,
      { cause },
    );
  }
  probe.close();
  await once(probe, "close");
}

// The first command of `bun run test:e2e:real`. A second run in the same checkout has to stop before
// the build and Playwright empty the folders that the first one uses.
if (import.meta.main) await checkPort(webOrigin);
