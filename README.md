# CRM load tests (k6)

Current step: login, create and update records, convert a lead, list, search, read and export records, calendar, with one user (smoke), 3 users (light) or as a capacity test.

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
| `filtered-search` | `-Journey filtered-search` | Searches a random module by a dropdown or a text field, then clears the search. Only reads |
| `list-records` | `-Journey list-records` | Opens a random page of a random module's list. Only reads |
| `mass-export` | `-Journey mass-export` | Exports 1 to 5 records of a random module. **Each export seems to add a notification for the user**, which cleanup does not remove |
| `mixed` | `-Journey mixed` | Does all the other tasks except `access`, in the proportions Locust used. Use it to test the whole instance. **Saves records** |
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

## How much load

| Profile | Run with | What it does |
| --- | --- | --- |
| `smoke` | (default) | One user, one pass. Shows that a journey works |
| `light` | `-Profile light` | 3 users for 3 minutes. Good for watching the live dashboard. Not a capacity test |

Before any profile except `smoke`, k6 tries the login once and stops if it fails, so a wrong password is sent only once.

### When a test fails

| Rule | Applies to | What happens |
| --- | --- | --- |
| Any check fails | `smoke` | The test fails |
| More than 1% of the checks fail | All other profiles | The test fails |
| More than 10% of the checks fail (50% for `spike`) | All other profiles | The test stops early |

There are no response-time limits yet, so a slow request does not fail a test.

### Capacity tests

| Profile | Question it answers | Load, as a share of the peak | Time |
| --- | --- | --- | --- |
| `baseline` | How fast is it on a normal day? | 50% | 10 min |
| `load` | Does it cope with the busiest hour? | 0 to 100%, then hold | 27 min |
| `scalability` | Do more servers handle more work? | 50, 100, 150, 200% | 40 min |
| `stress` | At what point does it break? | 100, 200, 300, 400% | 20 min |
| `spike` | Does it survive a sudden rush? | 30%, jump to 300%, back to 30% | 14 min |
| `soak` | Does it stay stable for hours? | 70% | 4 hours |
| `scale-in` | Do users notice when servers are removed? | 100%, then 10% | 33 min |

These put heavy load on an instance, so they need two settings in its settings file:

```text
LOAD_TEST_ALLOWED=yes
PEAK_USERS=50
```

Add the first one only when the people who run the instance agree. `PEAK_USERS` is the number of people who use the CRM
at the same moment in the busiest hour. **50 is only an example.** Then choose a profile and a journey:

```powershell
powershell -ExecutionPolicy Bypass -File scripts/run.ps1 -Instance <name> -Journey mixed -Profile baseline -Dashboard
```

- **`-Journey mixed` tests the whole instance**, see below. Any other journey shows how much of that one task the instance
  can handle.
- **Tasks per minute** = `PEAK_USERS` * 60 / seconds per task. For `mixed` that is 50 * 60 / 4 = 750. The seconds
  per journey, and all shares and times, are assumptions in `config/profiles/capacity.js`.
- **k6 prints its plan first**, with the number of tasks and saved records. `mixed`, `convert-lead` and
  `create-record` can save thousands of records. Cleanup deletes one record at a time and stops
  after an hour; run it again to continue.
- **`dropped_iterations` above 0** means that the CRM was too slow for the planned load. `baseline`, `load`, `soak` and
  `scale-in` then fail.
- **`stress` is expected to fail.** The point where it stops is the result.
- **For `soak` with the dashboard**, set `K6_WEB_DASHBOARD_PERIOD=30s` to keep the report small.
- **All users share one login for now.** Their searches can briefly shorten each other's lists, so the results are not final
  until there are separate test users.

### Testing the whole instance

With `mixed`, each user keeps picking a random task, as in Locust. Out of 21 tasks:

- 6 read a record, 4 open a list, 3 open a search panel
- 2 search, 2 update a record
- 1 each creates a record, converts a lead, opens the calendar and exports records

Try it with `light` first. That saves about 40 to 50 records, which `cleanup` removes:

```powershell
powershell -ExecutionPolicy Bypass -File scripts/run.ps1 -Instance baseline-dev -Journey mixed -Profile light -Dashboard
```

## Results

### Timing of every API

At the end of each test, k6 lists every API that was called, with the slowest first. An example with made-up numbers:

```text
PASSED | journey: read-record | profile: light | run ID: k6-20261224-150000
Tasks: 90 | API calls: 180 | Failed calls: 0 | Most users: 3 | Seconds: 185

  API                               Calls     Failed    Fastest    Average     Median  95% under    Slowest
  POST /auth/login                      4          0     1.14 s     1.99 s     2.02 s     2.75 s     2.78 s
  GET /layout/ListView/:module         45          0      95 ms     266 ms     203 ms     424 ms     2.07 s
```

The same table is saved as `results/<run ID>-apis.html`. "95% under" means that 95% of the calls were faster than this.

### Live dashboard and graphs

```powershell
powershell -ExecutionPolicy Bypass -File scripts/run.ps1 -Instance baseline-dev -Journey read-record -Profile light -Dashboard
```

This uses k6's [web dashboard](https://grafana.com/docs/k6/latest/results-output/web-dashboard/). It only shows totals,
not single APIs.

- **`light` and longer profiles:** open the live dashboard at `http://127.0.0.1:5665`, which only this computer can
  reach. It updates every 5 seconds. **Close its browser tab when the test is done:** k6 waits for that before it lists
  the APIs. Stop a test early with Ctrl+C.
- **`smoke`:** too short to watch live.

Both save graphs as `results/<run ID>.html`, unless the test was very short, and open the page with the API timings when
the test ends.

The live page of k6 2.4.0 goes blank if it updates before the first iteration has finished. `src/main.js` prevents that
by recording one empty value first, so the shortest iteration in the graphs is always 0.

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

The CRM remembers the last search of each user, even after logging out, and applies it to the lists they open. `filtered-search`
therefore clears its search afterwards. If a test was stopped halfway and a list still looks filtered, run cleanup with
any run ID: it clears the search in every module.

On Linux or macOS use `bash scripts/run.sh cleanup baseline-dev <run ID> [--delete]`.
On Linux or macOS use `bash scripts/run.sh inspect` and `JOURNEY=convert-lead bash scripts/run.sh run <name>`.

## Files

| Path | Purpose |
| --- | --- |
| `config/environments.js` | Host rules, target URL, credentials from the environment |
| `config/thresholds.js` | Pass/fail rules |
| `config/profiles/smoke.js` | One user, one pass |
| `config/profiles/light.js` | 3 users for 3 minutes |
| `config/profiles/capacity.js` | The capacity tests, and how their load is calculated |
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
| `docs/architecture.md` | How the project works, with diagrams. Start here if you are new |
| `docs/migration-map.md` | Analysis of the Locust project |

Empty for now: `ci/`.
