# CRM load tests (k6)

Current step: login, create and update records, convert a lead, list, search, read and export records, calendar, with one user (smoke). There are no load profiles yet.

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
| `calendar` | `-Journey calendar` | Opens this week's calendar. Only reads |
| `convert-lead` | `-Journey convert-lead` | Creates a lead, then converts it. **Saves one lead, contact, account and opportunity** |
| `create-record` | `-Journey create-record` | Fills in the form of a random module. **Saves one record** |
| `filtered-search` | `-Journey filtered-search` | Searches a random module by a dropdown or a text field. Only reads |
| `list-records` | `-Journey list-records` | Opens a random page of a random module's list. Only reads |
| `mass-export` | `-Journey mass-export` | Exports 1 to 5 records of a random module. **Each export seems to add a notification for the user**, which cleanup does not remove |
| `read-record` | `-Journey read-record` | Opens a random record. Only reads |
| `search-panel` | `-Journey search-panel` | Opens the search panel of a random module. Only reads |
| `update-record` | `-Journey update-record` | Creates a record in a random module, then updates it. **Saves one record** |

All journeys except `access`, `calendar` and `convert-lead` need the module list; see "Getting the module list" below.
Set `CRM_MODULE_NAME` in the settings file to test a single module.

`create-record` reads each module's fields from the CRM. It skips a module when k6 cannot fill in a required field,
for example the file in Documents, and says so in the output.

`update-record` only updates records that it created itself. In a longer test, each user creates one record per module
and then keeps updating those.

Options can be combined: `scripts/run.ps1 -Instance baseline-dev -Journey convert-lead`.

## Report and live dashboard

```powershell
powershell -ExecutionPolicy Bypass -File scripts/run.ps1 -Instance baseline-dev -Journey list-records -Dashboard
```

This uses k6's [web dashboard](https://grafana.com/docs/k6/latest/results-output/web-dashboard/).

- **Smoke test:** saves a report with graphs as `results/<run ID>.html` and opens it when the test ends.
- **Longer profiles, once they exist:** also show the live dashboard at `http://127.0.0.1:5665`, which only this
  computer can reach. It updates every 30 seconds, so graphs appear after about a minute.
  k6 keeps running until you close its browser tab.

The live page has a bug in k6 2.4.0: it goes blank if it updates before the first iteration has finished. That is why
the smoke test does not show it. If it happens in a longer test, set a longer `K6_WEB_DASHBOARD_PERIOD`, such as `60s`.
The report is not affected.

k6 skips the report and prints a warning when a test is too short: under about 3 seconds for a smoke test, as with
`access`, or under about a minute for a longer profile.

To open nothing, set `K6_WEB_DASHBOARD_OPEN=false`. In CI, also set `K6_WEB_DASHBOARD_PORT=-1` so that k6 never waits.
On Linux or macOS use `DASHBOARD=yes JOURNEY=list-records bash scripts/run.sh run baseline-dev`, which does not open the report.

## Health check

```powershell
powershell -ExecutionPolicy Bypass -File scripts/run.ps1 health -Instance baseline-dev
```

Checks, in order, that the server answers (`/public/meta`), that login works, and that the logged-in API answers
(`/navigation`, `/meta/config`), then logs out. It stops at the first failure, prints each step's response time,
and exits with a non-zero code on failure. It creates nothing. On Linux or macOS use `bash scripts/run.sh health baseline-dev`.

## Getting the module list

```powershell
powershell -ExecutionPolicy Bypass -File scripts/run.ps1 modules -Instance baseline-dev
```

This logs in, reads the CRM's config and saves every module in which the user may create records to
`data/modules.<host>.json`. It only reads from the CRM. Run it again when modules or permissions change.
If it fails, the existing file is kept. On Linux or macOS use `bash scripts/run.sh modules baseline-dev`.

## Finding and deleting test records

Each run prints a run ID, for example `k6-20261223-160553`. Every record it creates is named
`LoadTest <run ID>-<user>-<iteration>`. Email addresses end in `@example.com` and phone numbers start with 000.

```powershell
# List the records of one run. Deletes nothing.
powershell -ExecutionPolicy Bypass -File scripts/run.ps1 cleanup -Instance baseline-dev -RunId k6-20261223-160553
# Delete them.
powershell -ExecutionPolicy Bypass -File scripts/run.ps1 cleanup -Instance baseline-dev -RunId k6-20261223-160553 -Delete
```

Cleanup searches every module in the saved module list. Only records with the exact run ID in their name are deleted.
If a module's search returns any other record, nothing is deleted in that module and the script reports an error.

The CRM remembers the last search of each user, even after logging out, and applies it to the lists they open. After a
`filtered-search` run, the user's lists can therefore look filtered or empty. Cleanup clears the search in every module,
so running it with any run ID puts the lists back to normal.

On Linux or macOS use `bash scripts/run.sh cleanup baseline-dev <run ID> [--delete]`.
On Linux or macOS use `bash scripts/run.sh inspect` and `JOURNEY=convert-lead bash scripts/run.sh run <name>`.

## Files

| Path | Purpose |
| --- | --- |
| `config/environments.js` | Host rules, target URL, credentials from the environment |
| `config/thresholds.js` | Pass/fail rules |
| `config/profiles/smoke.js` | One user, one pass |
| `src/main.js` | Entry point, selects `JOURNEY` and `PROFILE` |
| `src/journeys/` | What a user does: one file per journey |
| `src/payloads/` | Test data, ported from Locust's faker rules |
| `src/api/` | Requests only, one file per CRM area |
| `src/lib/http-client.js` | Sends every request, applies the host rules |
| `src/lib/session.js` | Logs in; one token per VU, reused and refreshed |
| `src/lib/password.js` | Encrypts the password (RSA-OAEP, SHA-256) |
| `src/lib/checks.js` | Checks and error messages, with credentials masked |
| `scripts/run.ps1`, `scripts/run.sh` | Load the instance settings and start k6 |
| `scripts/set-password.ps1` | Asks for the password and saves it in the settings file |
| `scripts/healthcheck.js` | Checks that the CRM answers and login works |
| `scripts/fetch-modules.js` | Saves the CRM's module list to `data/` |
| `scripts/cleanup.js` | Lists or deletes the records of one run |
| `docs/migration-map.md` | Analysis of the Locust project |

Empty for now: `ci/`.
