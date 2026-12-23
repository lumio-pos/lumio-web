# Browser tests

Two Playwright suites. Both test the production build.

| Folder | API | Command | Runs |
|---|---|---|---|
| `mock/` | answers written in the tests | `bun run test:e2e` | on a developer machine and in CI |
| `real/` | the released `lumio-api`, in Docker | `bun run test:e2e:real` | on a developer machine only |

## The real API

`bun run test:e2e:real` builds the app, starts an empty stack, runs the tests in Chromium and removes the stack, also after a failed test or Ctrl+C. The next run removes what a killed run left. For another browser add `--project=firefox` or `--project=webkit`, one browser per run: the limits of the API count over the whole run.

It needs:

- Docker with Compose, for example Docker Desktop or OrbStack
- the GitHub CLI, signed in (`gh auth login`) with an account that can read the releases of `lumio-pos/lumio-api`
- the browsers: `bunx playwright install chromium firefox webkit`
- free ports 5180, 18025 and 18080 on localhost

The API is the release that `openapi.json` names in `info.version`. The first run downloads it and the Docker images, and prints nothing while the images load.

Run it once at a time per machine: a second run stops with a message. Do not build the app or run the other suite in the same checkout meanwhile, because both replace the build that the tests use. It was tried on macOS only.

The release is private, so it is kept outside this repository, in `~/.cache/lumio-e2e`.

### Settings of the API

The API gets its settings from `real/compose.yaml`. This repository is public. Name only settings the server needs to start, with made-up values.

### Mails

The API sends its mails to a stand-in, so none leaves the machine. The tests read them with `signUpCode`, `resetLink` and `invitationLink` from `real/stack.ts`.

To look at them, run `bun run test:e2e:real --debug`, which stops at each step, and open <http://127.0.0.1:18025>. The mails are gone when the run ends.

### Writing a test

- Use only what a user or an API client can see: the pages, the mails and the routes of `openapi.json`.
- Create few accounts. The API takes 20 sign-up requests an hour from one client, `createOwner` sends two of them, and every run starts from zero.
- Take each address from `uniqueEmail`, so that tests do not share an account.
