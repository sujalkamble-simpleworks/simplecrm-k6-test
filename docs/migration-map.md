# Locust to k6 migration map

Phase 1 analysis, 2026-12-23. No k6 code has been written and no request was sent to any CRM host.

- **Source:** `Desktop/Performance Testing/simplecrm-api-tests/`, branch `locust/completeCRM`, including its uncommitted changes. The brief named `./locust-tests`, which does not exist.
- **Not opened:** `.env`. Key names come from `.env.example` and the source code.
- **Paths:** file references are relative to `simplecrm-api-tests/`.
- **Labels:** "Confirmed" means read in code or recorded output. "Assumed" means it needs your answer.

## 1. What runs today

Most of the suite is not wired up. `locustfile.py:58-63` selects one flow through `CRM_FLOW`:

| `CRM_FLOW` | Active flow | Status |
| --- | --- | --- |
| `listview-users` | `ListViewUsersTaskSet` | Active |
| anything else (default `sweep`) | `LoginLoadTaskSet` | Active, marked "temporarily" |
| none | `CRMWorkflow` | Defined, not reachable (commented out, lines 65-69) |
| none | `SelfHarvestingTaskSet` | Imported, not reachable. This is the only weighted, mixed-traffic flow |

`CRM_WORKFLOW_MODE` is read but has no effect. There is no `LoadTestShape`, no Locust config file, and no user-class weight. Load is set only by CLI flags; the README examples use `-u 20 -r 20`, with `-t 5m` for login load.

## 2. User classes and flows

### 2.1 `CRMUser` (`locustfile.py:52`)

The only class in the main entry point. `host = CRM_HOST`, `wait_time = between(1, 3)`. No `on_stop` exists anywhere, so only flows that call logout themselves end their session.

### 2.2 Task sets

| Task set | on_start | Tasks, in order or by weight | Ends |
| --- | --- | --- | --- |
| `LoginLoadTaskSet` (`tasks/loginload.py`) | none | Sequential: login, logout | Loops. **Logs in every iteration on purpose** |
| `ListViewUsersTaskSet` (`tasks/listview_users.py`) | login, front page, load modules | ListView page 1 for all 15 modules, wait 1-3 s after each | Loops |
| `LoginTaskSet` (`tasks/login.py`) | login, front page | `finish` | Stops user |
| `CrudOperationTaskSet` (`tasks/crudoperation.py`) | login, front page, load modules | Equal weight: `list_view`, `create_view`, `crud` (create, read, update, delete), each over all modules | Loops |
| `LeadsTaskSet` (`tasks/leadsflow.py`) | login, front page | Sequential: `create_lead`, `convert_lead` | Loops (see bug B5) |
| `CRMWorkflow` (`locustfile.py:16`) | builds the sub-flows | Sequential: login, login + logout, CRUD sweep, leads, finish | Stops user after one pass |

"Front page" is `GET /navigation` then `GET /meta/config`. The dashboard call is commented out.

### 2.3 `SelfHarvestingTaskSet` (`tasks/self_harvesting.py`)

`on_start`: login, front page, load modules, then one ListView call per module to collect record IDs. That is **18 requests per user before any task runs**. Each task picks a random module.

Every task sleeps for its own think time **and then** the class-level 1-3 s wait.

| Task | Weight | Share | Own think time (s) | Requests per run |
| --- | --- | --- | --- | --- |
| `read_record_task` | 6 | 26.1% | 1-3 | 1 (falls back to a ListView if the pool is empty) |
| `list_view_task` | 4 | 17.4% | 2-4 | 1, random page 1-5 |
| `search_view_task` | 3 | 13.0% | 2-5 | 1 |
| `filtered_search_task` | 2 | 8.7% | 3-6 | 1, plus search metadata the first time per module |
| `update_record_task` | 2 | 8.7% | 5-10 | 1, plus CreateView the first time per module |
| `create_record_task` | 1 | 4.3% | 8-15 | 1, plus CreateView the first time per module |
| `calendar_view_task` | 1 | 4.3% | 4-8 | 1 |
| `mass_update_task` | 1 | 4.3% | 6-12 | 3 |
| `mass_export_task` | 1 | 4.3% | 4-8 | 2 |
| `create_and_convert_lead_task` | 1 | 4.3% | 10-18 | 3, plus CreateView the first time |
| `convert_existing_lead_task` | 1 | 4.3% | 10-18 | 2, plus a ListView when its queue is empty |
| **Total** | **23** | **100%** | | |

### 2.4 Standalone rate-limit probes (`rate_limit probes/`)

These are functional checks of the limiter, not load tests.

| Class | What it does |
| --- | --- |
| `CrudRateLimitUser` | Users 1-5 each repeat one of ListView, DetailView, Update, Create, Delete (default 11 times), then log out |
| `AuthRateLimitUser` | Login, then dashboard, license, config and notifications, then logout |
| `RateLimitUser` | Login, then 11 GETs to one endpoint. `wait_time = between(0, 1)` |
| `TwoUserRateLimitIsolationUser` | Exceeds user A's limit, then checks user B still works |
| `DummyIPRateLimitUser` | Login, then GETs with spoofed `X-Forwarded-For` and `X-Real-IP` |
| `InternalExportUser` | Login, export action, mass export, logout. `wait_time = between(1, 3)` |

## 3. Endpoints

All paths start with `/Api/V8`. **H** means these headers: `Authorization: <token_type> <access_token>`, `Content-Type: application/json`, `Accept: application/vnd.api+json`. "ts" means a `timestamp=<epoch ms>` cache-buster query parameter.

"Default" success means Locust's own rule: any status below 400 passes. k6's `http_req_failed` also treats 200-399 as success, so the two match.

| # | Method and path | Payload | Success | Extracted | Proposed k6 `name` tag |
| --- | --- | --- | --- | --- | --- |
| 1 | POST `/auth/login` + ts | Section 4 | 200 and `access_token` present | `access_token`, `token_type` | `POST /auth/login` |
| 2 | POST `/auth/logout` + ts | none | 200, 204 | | `POST /auth/logout` |
| 3 | GET `/navigation` | | Default | | `GET /navigation` |
| 4 | GET `/meta/config` | | Default | Module list, in `fetch_modules.py` only | `GET /meta/config` |
| 5 | GET `/layout/ListView/{module}/1` with `page[number]`, `page[size]`, ts on some calls | | 200 or default, varies by caller | Record IDs, lead conversion status | `GET /layout/ListView/:module` |
| 6 | GET #5 plus `filter[field][eq]=v` or `filter[field][like]=%25term%25` | | Default | IDs (broken, see B3) | `GET /layout/ListView/:module?filter` |
| 7 | GET `/layout/CreateView/{module}/1` | | 200, valid JSON | Field definitions from `data.templateMeta.data[].attributes[][]` | `GET /layout/CreateView/:module` |
| 8 | POST `/module` | `{data:{type, attributes}}` | 201 and `data.id` present | `data.id` | `POST /module` |
| 9 | GET `/module/{module}/{id}` | | Default | | `GET /module/:module/:id` |
| 10 | PATCH `/module` | `{data:{type, id, attributes}}` | 200, 201 | | `PATCH /module` |
| 11 | DELETE `/module/{module}/{id}` + ts | | 200, 204 | | `DELETE /module/:module/:id` |
| 12 | GET `/layout/ConvertLead/Leads/{id}` + ts | | 200 | | `GET /layout/ConvertLead/:id` |
| 13 | POST `/layout/setConvertLead/Leads/{id}` + ts | Section 5.3 | 200 in `leadsflow`, 200 or 201 in `self_harvesting` | | `POST /layout/setConvertLead/:id` |
| 14 | GET `/modules/{module}/views/search` + ts | | 200, valid JSON | Searchable fields and options | `GET /modules/:module/views/search` |
| 15 | GET `/layout/MassUpdate/{module}/1?isAllRowSelected=0` + ts | | 200, valid JSON | | `GET /layout/MassUpdate/:module` |
| 16 | GET `/modules/Users/views/popup` with page 1, size 20, `sort=-date_entered`, ts | | 200, valid JSON | First user's id and name | `GET /modules/Users/views/popup` |
| 17 | PATCH `/bulkActions/massUpdate` + ts | `{action:"update", data:{type, id:[1-3 ids], attributes:{assigned_user_id, assigned_user_name}}}` | 200, 201 | | `PATCH /bulkActions/massUpdate` |
| 18 | GET `/moreActions?action=export&actionModuleType={module}` + ts | | 200, valid JSON | | `GET /moreActions?action=export` |
| 19 | POST `/bulkActions/massExport` + ts | `{action:"export", data:{type, id:[1-5 ids]}}` | 200, 201 | | `POST /bulkActions/massExport` |
| 20 | GET `/calendarlayout/calendarview/1` with Sunday-Saturday dates, `calendarType=agendaWeek`, `userData[]=1`, ts | | 200 | Activities in `data.calendardata[]` (k6 checks this, Locust does not) | `GET /calendarlayout/calendarview` |
| 21 | GET `/layout/DetailView/{module}/1/{id}` + ts | | 200 | | `GET /layout/DetailView/:module/:id` (probe only) |
| 22 | GET `/dashboard/0` | | 200 | | `GET /dashboard/:id` (probe only) |
| 23 | GET `/license/status` | | 200 | | `GET /license/status` (probe only) |
| 24 | GET `/notification/list?page[size]=10` | | 200 | | `GET /notification/list` (probe only) |

All requests except login send H. The module name will be a separate `module` tag, so results can still be split per module without creating a metric name for each one.

**Modules (15, from `modules.json`):** AOK_KnowledgeBase, AOS_Invoices, AOS_Product_Categories, AOS_Products, AOS_Quotes, Accounts, Calls, Cases, Contacts, Documents, Leads, Meetings, Notes, Opportunities, Tasks. The list is produced by `fetch_modules.py`, which keeps modules the user can create in and drops Emails, AOR_Reports and scrm_Feedback.

**Decision, 2026-12-24:** k6 uses every module that `scripts/fetch-modules.js` finds for the instance. On baseline-dev that is 18: the 15 above plus `scrm_Quality`, `scrm_Test` and `scrm_test_product`.

## 4. Auth

- **Login body:** `grant_type=password`, `client_id`, `client_secret`, `username`, `password`, sent as JSON.
- **Password format:** when `CRM_PASSWORD_ENCRYPTED` is true (the default), the value is already encrypted and is sent unchanged on every login. When false, it is encrypted per request: PBKDF2-SHA512, 999 rounds, 32-byte random salt, AES-256-CBC, then base64 of JSON `{amtext, slam_ltol (salt hex), iavmol (IV hex)}`.
- **Token lifetime: 8 hours.** baseline-dev returned `expires_in` 28799 on 2026-12-23. Locust never reads it.
- **Refresh: none.** There is no refresh call and no re-login on 401, so a run longer than the token lifetime would fail every request.
- **Login failure stops that user permanently** (`utils/helpers.py:50-58`).
- **One account for all users.** Every simulated user logs in as `CRM_USERNAME`.

### Rate limiter (observed in `app.log`, 2026-11-05)

- ListView, Create and Navigation each returned 200 for 10 requests in quick succession and **429 on the 11th**, with `Retry-After: 10`.
- ListView and Create reached 10 separately during the same run, so the limit appears to be per endpoint or per token, not global.
- Login also returned 429, with `Retry-After` of 90 early on and 10 later. The threshold is not clear from the log.

**This decides whether the load test is valid.** With the limiter on and one shared account, k6 would measure the limiter, not CRM capacity or autoscaling. See Q4.

## 5. Payload rules (`faker_utils.py`, `utils/payloads.py`)

### 5.1 Record create and update

Bodies are built from the fields CreateView returns. For each field, the first matching rule wins:

1. `assigned_user_name`, `modified_by_name`, `created_by_name`: `{id:"1", value:"admin"}`
2. Skipped types: relate, parent, link, id, image, file, html, iframe, line_item, function, readonly
3. Name contains amount, price, cost, discount, tax, shipping, rate, total, subtotal or unit, and type is numeric, varchar, char or missing: 10.00-10000.00
4. Name contains email, phone/mobile, name, url/link: matching fake value
5. enum, dynamicenum, radioenum: one random option. multienum: 1-2 options
6. By type: bool, currency, date, datetime, decimal (4 dp), float, int (1-10000), phone, text, wysiwyg, address, url, varchar
7. Unknown type: omitted and logged once

Date rules: start is within the next 30 days; end is 30-240 minutes after start; due is 1-14 days after start. Formats are `YYYY-MM-DD` and `YYYY-MM-DD HH:MM:SS`.

### 5.2 Changes needed to meet your safety rules

| Locust today | k6 |
| --- | --- |
| `safe_email()` uses example.com, .org and .net | `@example.com` only, unique per VU and iteration |
| Phones are 10 random digits and could be real | Clearly fake range (format to be confirmed, Q9) |
| `fake.url()` can produce real domains | `https://example.com/...` |
| No run marker on created records | Test run ID in a name or description field (Q8) |

### 5.3 Lead conversion

A flat body with `module`, `record`, `action: "ConvertLead"` and prefixed fields. It creates a Contact, an Account and an Opportunity. Notes, Calls, Meetings and Tasks fields are sent empty. The close date uses `DD/MM/YYYY`, unlike every other date.

**In k6** the fields come from the convert screen itself (#12), which returns them in the same layout as CreateView. On baseline-dev these are the same 40 fields that Locust sends. Values that the screen copied from the lead are kept. k6 also checks `data.createdRecords` in the reply to #13.

### 5.4 How ListView behaves (checked on baseline-dev, 2026-12-24)

- **It remembers searches.** A ListView request with a filter changes what later requests without a filter return, for the same user and in later sessions too. A search with `like "%%"` clears it. VUs that share a login therefore change each other's lists: use separate test users for load tests.
- **It leaves out one record per full page.** `page[size]=20` returns 19 records and `page[size]=40` returns 39. In Leads, one record on the page of 40 was on neither of the two pages of 20.

### 5.5 How mass export behaves (checked on baseline-dev, 2026-12-24)

- The reply is HTTP 201 with one new record (`data.id`, `is_read`, `description`, ...), not the exported file. The fields look like a notification for the user. Not confirmed: the file is probably made in the background.
- The response time therefore probably does not include making the file. Watch the background workers during load tests.
- Every export leaves one of these records behind. `scripts/cleanup.js` does not remove them.
- The export dialog offers csv and xlsx. Locust does not send a choice, so k6 does not either.

## 6. Config keys

There is one URL, `CRM_HOST`, and it is the **backend API**. No frontend URL is used anywhere.

| Key | Purpose | In `.env.example` |
| --- | --- | --- |
| `CRM_HOST` | Backend base URL. Has a hardcoded fallback in `configs.py:25` | Yes |
| `CRM_CLIENT_ID`, `CRM_CLIENT_SECRET` | OAuth client. **Secret** | Yes |
| `CRM_USERNAME`, `CRM_PASSWORD` | Main account. **Secret** | Yes |
| `CRM_USERNAME_B`, `CRM_PASSWORD_B` | Second account for the isolation probe. **Secret** | Yes |
| `CRM_PASSWORD_ENCRYPTED`, `CRM_AES_MODE` | Password handling | Yes |
| `CRM_AES_KEY` | Encryption key. **Secret** | Yes |
| `CRM_MODULES_PATH`, `CRM_MODULE_NAME` | Module list, optional single module | Yes |
| `CRM_FLOW`, `CRM_WORKFLOW_MODE`, `CRM_HARVEST_PAGE_SIZE` | Flow selection, page size (default 20) | **No** |
| `CRM_RATE_LIMIT_ENDPOINT`, `CRM_RATE_LIMIT_REQUESTS`, `CRM_RECORD_ID`, `CRM_DUMMY_IP`, `CRM_API_WAIT_SECONDS`, `CRM_CACHE_BUST`, `CRM_MASS_EXPORT_PAYLOAD` | Probes only | **No** |

Hosts found in the project: `internalcrmv267baseline.simplecrmondemand.com` (code default), `automate-be.simplecrmdev.com` (`.env.example`), `internalcrmcp4.simplecrmdev.com` (log and comments). Decision, 2026-12-23: k6 may target any instance under these two domains except `internalcrmv267baseline.simplecrmondemand.com`. `CRM_HOST` may include a base path such as `/api`.

## 7. Python-only dependencies

| Python | Used for | k6 replacement |
| --- | --- | --- |
| locust, gevent | Runner, waits | k6 scenarios, `sleep()` |
| Faker | Field values | Small generator in `src/payloads/`, plus pre-generated files loaded with `SharedArray` for large runs |
| pycryptodome | Password encryption | None if the password is pre-encrypted (default). Otherwise k6 `crypto.subtle`: PBKDF2 and AES-CBC are documented, **SHA-512 with PBKDF2 is not confirmed** and needs a local test |
| pycryptodome in `fetch_modules.py` | Config decryption | Keep `modules.json` as a static data file, refreshed by a script outside k6 |
| python-dotenv | Loads `.env` | `scripts/run.sh` loads it, scripts read `__ENV` |
| requests | `fetch_modules.py` | Node script using built-in `fetch` |
| logging to `app.log` | Diagnostics | k6 metrics and tags. No response bodies logged |
| `compare_runs.py` | Compares Locust CSVs | `scripts/compare-runs`, reading k6 summary JSON |

k6 docs checked on 2026-12-23: `--out opentelemetry` is the documented output; `experimental-prometheus-rw` is deprecated as of v2.4.0; `exec.vu.idInTest` and `exec.scenario.iterationInTest` are unique across distributed instances.

## 8. Bugs and gaps in the Locust suite

| # | Finding | Where | Proposed k6 handling |
| --- | --- | --- | --- |
| B1 | The mixed-traffic flow and CRMWorkflow cannot run; the README says they do | `locustfile.py:58-69` | Port both as selectable journeys |
| B2 | A failed login, including a 429, removes that user for good, so load drops silently | `utils/helpers.py:50-58` | Count the failure, back off, retry |
| B3 | Filtered search looks for IDs in the wrong place for the current ListView format, so it never collects any | `self_harvesting.py:365-367` | Use one shared parser |
| B4 | No token refresh or 401 handling | `utils/helpers.py` | Refresh before expiry, re-login once on 401 |
| B5 | The "run once" counter in the leads flow does nothing, so it loops | `leadsflow.py:33-38` | One iteration per lead |
| B6 | If CreateView fails on a later loop, the previous lead ID is reused and converted again | `leadsflow.py:44-47` | Local variable per iteration |
| B7 | Users collect the same first page of leads and can convert the same lead twice | `self_harvesting.py:144-150, 634` | Partition by VU, or convert only leads created by the test |
| B8 | **Update, mass update and convert change existing records**, not just test data. Mass update reassigns them to another user | `self_harvesting.py:406, 447, 617` | Restrict to records created by the run (Q7) |
| B9 | Nothing cleans up the mixed flow, and records created by lead conversion are never deleted | `self_harvesting.py` | Tag records, add a cleanup script |
| B10 | CRUD deletes are skipped if the user stops mid-chain, leaving records behind | `crudoperation.py:103-112` | Cleanup by run ID |
| B11 | Name rules run before type rules: a boolean such as `email_opt_out` would get an email string | `faker_utils.py:182-189` | Check bool and enum types first |
| B12 | Number keywords match inside words, so a text field containing "rate" in "corporate" gets a number | `faker_utils.py:47-50, 176` | Match whole name parts |
| B13 | If an end date comes before its start date in the layout, the order is not enforced | `faker_utils.py:139-148` | Generate starts first |
| B14 | The export probe's default body differs from the main flow's body and probably fails | `internal.py:75` | Use the main flow's body |
| B15 | README names files and a mixin that do not exist, and says delete is disabled although it is active | `Readme.md:52, 64, 86-91` | New README |
| B16 | Metric names contain usernames and request numbers | `listview_users.py`, probes | Fixed names plus tags |
| B17 | The export probe logs up to 1000 characters of response body, which may hold customer data | `internal.py:40-46` | Do not log bodies |

## 9. Secrets found

Values are deliberately left out. `configs.py` in the working tree has no hardcoded secrets; its defaults are empty.

| Location | What |
| --- | --- |
| Commit `833f25a` (branch `origin/ritesh`): `.env` | A committed `.env`. Not opened |
| Commit `833f25a`: `locust.py:32, 33, 35` | client_id, client_secret, password |
| Commit `833f25a`: `core/auth.py:25` | Encrypted password, in a comment |
| Commits `b400f7f` and `7e7511a`: `utils/payloads.py:12, 13, 15` | client_id, client_secret, password. In the history of most branches, including `locust/completeCRM` |
| `app.log:1` | A 688-character encoded blob, not identified. The file is git-ignored |

An encrypted password is still a working credential here, because the login endpoint accepts the same encrypted value repeatedly. Rotate these if they are still valid.

## 10. Load model

### What Locust actually produced (reference only, not a target)

| Flow | Calculation | Per user | At 20 users |
| --- | --- | --- | --- |
| Login load | Two waits averaging 2 s, plus measured 1.905 s login and 0.188 s logout = 6.09 s for 2 requests | 0.33 req/s | about 6.6 req/s |
| Mixed flow | Average 5.17 s task think time + 2 s class wait = 7.17 s for 1.26 requests, ignoring response time and setup | up to 0.18 req/s | up to 3.5 req/s |

The login figure matches the recorded run (`reports/prod_1user_stats.csv`: 0.337 req/s, 19 requests, 0 failures). The mixed-flow figure is **calculated only**; no recorded run of it exists.

### How k6 sets the rates

`config/profiles/capacity.js` holds the calculation:

1. Start from the number of people who use the CRM at the same moment in the busiest hour (`PEAK_USERS`). **Currently unknown**; 50 is an example.
2. Tasks per minute = `PEAK_USERS` x 60 / seconds per task. The seconds are the average pause of the journey plus an assumed answer time.
3. Each profile uses a share of that rate, for example 50% for `baseline` and up to 400% for `stress`.
4. `preAllocatedVUs` = users at the busiest point x 1.5, with `maxVUs` at 3 times those users (both assumed).

The `mixed` journey uses the traffic shares in section 2.3. Any other journey tests a single task.

## 11. Mapping to the k6 project

| Locust | k6 |
| --- | --- |
| `utils/helpers.py` | `src/api/` (auth, navigation, layout, records, leads, search, bulk, calendar), `src/lib/session`, `src/lib/checks` |
| `loginload.py` | `src/journeys/login-logout` |
| `listview_users.py` | `src/journeys/listview-sweep` |
| `crudoperation.py` | `src/journeys/crud` |
| `leadsflow.py`, lead tasks | `src/journeys/convert-lead.js` (creates a lead, then converts it) |
| `self_harvesting.py`, `create_record_task` | `src/journeys/create-record.js`. Opens the form before every record, as a user does; Locust opens it once per module. Skips modules with a required field it cannot fill in: on baseline-dev, Documents (`filename`) and AOK_KnowledgeBase (`author`) |
| `self_harvesting.py`, `update_record_task` | `src/journeys/update-record.js`. Only updates records that the same VU created, one per module, which fixes B8 for updates. The first pick of a module therefore costs a form and a create on top of the update |
| `self_harvesting.py`, the weighted mix (section 2.3) | `src/journeys/mixed.js`. Same weights, without `mass_update_task` and `convert_existing_lead_task`, so 21 instead of 23 |
| `self_harvesting.py`, `calendar_view_task` | `src/journeys/calendar.js`. TODO: like Locust it always opens the calendar of user 1 (admin); open each test user's own calendar once there are separate test users |
| `self_harvesting.py`, `mass_export_task` | `src/journeys/mass-export.js`. Opens a list first when it knows no records yet; Locust skips the export then |
| `self_harvesting.py`, search tasks | `src/journeys/search-panel.js` and `src/journeys/filtered-search.js`. Result IDs are read with the shared list parser, which fixes B3. On baseline-dev the panel lists its fields under `data.attributes.basic_search`, with dropdowns of type `multienum`. Locust cannot read that, so there its filtered search always searches `name` for "a". k6 reads it, and reports and skips a panel without searchable fields. `filtered-search` then sends one extra request that clears the search, see 5.4 |
| Other `self_harvesting.py` tasks | `src/journeys/` mass-update |
| Task weights | `config/traffic-mix.js` |
| `faker_utils.py`, `utils/payloads.py` | `src/payloads/` |
| `modules.json` | `data/modules.<host>.json` |
| `rate_limit probes/` | Not ported unless you want them (Q10) |

**Phase 2 flow, login plus create lead:** #1 login, #3 navigation, #4 config, #7 CreateView for Leads, #8 create lead.

## 12. Questions

### Needed before Phase 2

- **Q1.** Is `simplecrm-api-tests` the right source project?
- **Q2.** Which staging hosts are allowed? **Answered:** any instance except the old baseline host (section 6).
- **Q3.** Which flow should k6 treat as the real traffic mix? Proposed: the weighted `SelfHarvestingTaskSet`, with login load kept as a separate journey.
- **Q4.** Can the rate limiter be raised or turned off on staging for the load generators, or can you provide many test accounts? If neither, capacity cannot be measured.
- **Q5.** What is the token lifetime? **Answered:** login returns `expires_in`, about 8 hours. k6 logs in again at 90% of that.
- **Q6.** Will `CRM_PASSWORD` stay pre-encrypted? **Answered:** no. baseline-dev uses RSA-OAEP with SHA-256, and its public key is in `GET /public/meta` (`otherData.encryptionKey`). A captured value was accepted at 16:05 and 16:14 on 2026-12-23, then refused at 16:18, so k6 encrypts the password at each login. Locust has no RSA code. Still open: is the key rotated, or different per server?

### Needed before Phase 3

- **Q7.** May update, mass update and convert touch existing staging records, or only records the run created? Proposed: only its own.
- **Q8.** Which field should hold the test run ID? Proposed: last name for people, name for other modules, and description where present.
- **Q9.** What phone format does the CRM accept, so an obviously fake one passes validation?
- **Q10.** Should the rate-limit probes be ported? Proposed: no, keep them in Locust.
- **Q11.** Was `reports/prod_1user_stats.csv` recorded against production?

### Needed before Phase 4

- **Q12.** Hosting: Kubernetes, AWS ASG or other?
- **Q13.** Grafana data source, and is there an OpenTelemetry collector to send to?
- **Q14.** Expected peak requests per second, and any response-time or error-rate targets? None exist in Locust.
- **Q15.** Where does instance count come from? k6 cannot see it; it must come from your hosting metrics.

## 13. Not verified

- Every endpoint, payload and response shape is taken from code, not from live calls.
- The Locust unit tests were not run, because running them writes into the read-only project.
- k6 and Docker are not installed on this machine. k6 is needed for `k6 inspect` in Phase 2.
