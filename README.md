<<<<<<< HEAD
# CRM load tests (k6)

Current step: login and create lead, with one user (smoke). There are no load profiles yet.

## Setup

1. Install k6: `winget install k6 --source winget`
2. Copy `.env.example` to `.env` and fill in the values.
3. Set `CRM_HOST` to the backend URL of the instance, without `/Api/V8`. A base path is allowed, for example `https://baseline-dev.simplecrmdev.com/api`.

## Choosing the instance

Each instance has its own settings file. Use the normal password with `CRM_PASSWORD_ENCRYPTED=false`:
k6 gets the instance's public key and encrypts the password at each login, like the login page does.
On Windows, `scripts/set-password.ps1 -Instance <name>` asks for the password and saves it for you.

| File | Run with |
| --- | --- |
| `.env` | `scripts/run.ps1` |
| `.env.automate-be` | `scripts/run.ps1 -Instance automate-be` |
| `.env.<name>` | `scripts/run.ps1 -Instance <name>` |

Any host under `ALLOWED_DOMAINS` in `config/environments.js` is accepted. Hosts in `BLOCKED_HOSTS` are always refused.
The rules cannot tell staging from production, so check the `Target:` line that each run prints.

## Run

From this folder, in PowerShell:

```powershell
powershell -ExecutionPolicy Bypass -File scripts/run.ps1 inspect
powershell -ExecutionPolicy Bypass -File scripts/run.ps1
```

`inspect` validates the script and sends nothing. The second command runs the default journey, `access`.

| Journey | Run with | What it does |
| --- | --- | --- |
| `access` | (default) | Logs in and out. Creates nothing |
| `create-lead` | `-Journey create-lead` | Logs in, opens the front page and the lead form, **saves one real lead** |

Options can be combined: `scripts/run.ps1 -Instance baseline-dev -Journey create-lead`.

## Finding and deleting test leads

Each run prints a run ID, for example `k6-20261223-160553`. Every lead it creates has the last name
`LoadTest <run ID>-<user>-<iteration>`, an `@example.com` email and a phone number starting with 000.

```powershell
# List the leads of one run. Deletes nothing.
powershell -ExecutionPolicy Bypass -File scripts/run.ps1 cleanup -Instance baseline-dev -RunId k6-20261223-160553
# Delete them.
powershell -ExecutionPolicy Bypass -File scripts/run.ps1 cleanup -Instance baseline-dev -RunId k6-20261223-160553 -Delete
```

Only leads with the exact run ID in their name are deleted. If the CRM returns any other lead, the script stops
without deleting anything. On Linux or macOS use `bash scripts/run.sh cleanup baseline-dev <run ID> [--delete]`.
On Linux or macOS use `bash scripts/run.sh inspect` and `JOURNEY=create-lead bash scripts/run.sh run <name>`.

## Files

| Path | Purpose |
| --- | --- |
| `config/environments.js` | Host rules, target URL, credentials from the environment |
| `config/thresholds.js` | Pass/fail rules |
| `config/profiles/smoke.js` | One user, one pass |
| `src/main.js` | Entry point, selects `JOURNEY` and `PROFILE` |
| `src/journeys/` | What a user does: `access`, `create-lead` |
| `src/payloads/` | Test data, ported from Locust's faker rules |
| `src/api/` | Requests only, one file per CRM area |
| `src/lib/http-client.js` | Sends every request, applies the host rules |
| `src/lib/session.js` | Logs in; one token per VU, reused and refreshed |
| `src/lib/password.js` | Encrypts the password (RSA-OAEP, SHA-256) |
| `src/lib/checks.js` | Checks and error messages, with credentials masked |
| `scripts/run.ps1`, `scripts/run.sh` | Load the instance settings and start k6 |
| `scripts/set-password.ps1` | Asks for the password and saves it in the settings file |
| `scripts/cleanup.js` | Lists or deletes the leads of one run |
| `docs/migration-map.md` | Analysis of the Locust project |

Empty for now: `data/`, `ci/`.
=======
# simplecrm-k6-test
>>>>>>> 0c7864f05e88453213cdc9183c4d92a0002f3ca0
