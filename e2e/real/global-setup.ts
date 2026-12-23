import { execFileSync } from "node:child_process";
import { hash } from "node:crypto";
import { existsSync, readFileSync, renameSync, rmSync } from "node:fs";
import type { Http2SecureServer } from "node:http2";
import { homedir } from "node:os";
import { join } from "node:path";
import { preview } from "vite";
import openapi from "../../openapi.json" with { type: "json" };
import { checkPort } from "./check-port.ts";
import { apiUrl, mailUrl, webOrigin } from "./stack.ts";

const release = openapi.info.version;
// Outside the repository, because the server is private and the repository is public.
const cache = join(homedir(), ".cache", "lumio-e2e");
const releaseDir = join(cache, `lumio-${release}`);

function compose(...args: string[]) {
  return execFileSync("docker", ["compose", "--progress", "quiet", ...args], {
    cwd: import.meta.dirname,
    encoding: "utf8",
    env: {
      ...process.env,
      // Values of the developer would win over compose.yaml, and the kit would remove that project.
      COMPOSE_FILE: undefined,
      COMPOSE_PROJECT_NAME: undefined,
      LUMIO_RELEASE_DIR: releaseDir,
    },
  });
}

const removeStack = () =>
  compose("down", "--volumes", "--remove-orphans", "--timeout", "0");

// The release moves to its place as the last step, so a run that stops halfway leaves nothing that
// the next run takes for a complete one.
function downloadRelease() {
  if (existsSync(releaseDir)) return;
  const file = `lumio-${release}.tar.gz`;
  const download = join(cache, "download");
  rmSync(download, { recursive: true, force: true });
  try {
    execFileSync(
      "gh",
      [
        ...["release", "download", `v${release}`],
        ...["--repo", "lumio-pos/lumio-api"],
        ...["--pattern", `${file}*`, "--dir", download],
      ],
      { stdio: "inherit" },
    );
  } catch (cause) {
    throw new Error(
      `Cannot download lumio-api v${release}. Install the GitHub CLI and run "gh auth login" with an account that can read lumio-pos/lumio-api.`,
      { cause },
    );
  }
  const [expected] = readFileSync(
    join(download, `${file}.sha256`),
    "utf8",
  ).split(" ");
  const actual = hash("sha256", readFileSync(join(download, file)));
  if (actual !== expected)
    throw new Error(`${file} does not match its SHA-256 checksum`);
  // The database reads its files as another user, so a strict umask must not change their modes.
  execFileSync("tar", ["-xzpf", file], { cwd: download });
  renameSync(join(download, `lumio-${release}`), releaseDir);
  rmSync(download, { recursive: true });
}

export default async function globalSetup() {
  // Without options, so that Docker names what is missing, its daemon or Compose.
  execFileSync("docker", ["compose", "ls"], { stdio: "pipe" });
  // All runs on a machine share the stack and the download folder. So the web server takes its port
  // first and keeps it to the end, and a second run stops here.
  const server = await preview({
    configFile: false,
    preview: {
      port: Number(new URL(webOrigin).port),
      strictPort: true,
      // Over http, WebKit drops the session cookie, which is Secure. The certificate comes later,
      // from the stack.
      https: {},
      proxy: {
        "/api": {
          target: apiUrl,
          rewrite: (path) => path.replace(/^\/api/, ""),
        },
      },
    },
  });
  // Playwright does not call `stop` after SIGTERM or an interrupt in the middle of the setup.
  process.once("exit", removeStack);
  const stop = async () => {
    removeStack();
    // An editor keeps this process alive, and the next stack can belong to another run.
    process.off("exit", removeStack);
    await server.close();
  };
  try {
    downloadRelease();
    removeStack();
    // With OrbStack, the stack starts without an error when another program holds one of its ports,
    // and the tests then talk to that program.
    for (const url of [apiUrl, mailUrl]) await checkPort(url);
    compose("up", "--wait");
    // The certs container has ended by now, so its file is read through another one.
    const pem = compose("exec", "mail", "cat", "/certs/tls.pem");
    (server.httpServer as Http2SecureServer).setSecureContext({
      cert: pem,
      key: pem,
    });
  } catch (error) {
    console.error(compose("logs"));
    await stop();
    throw error;
  }
  return stop;
}
