# How this project works

You start a script, the script starts k6, and k6 pretends to be a user who logs in and does one task in the CRM.
That task is called a **journey**.

For setup and commands, see the [README](../README.md). For what was moved from Locust, see the
[migration map](migration-map.md).

## The parts and who calls whom

Purple is code, grey is settings and output, green is outside the project.

```mermaid
flowchart TD
    env[".env.INSTANCE<br/>CRM address and login"] --> run["scripts/run.ps1 or run.sh<br/>You start here"]
    run --> main["k6 runs src/main.js<br/>Picks the journey"]
    config["config/<br/>Host rules, load, pass/fail rule"] --> main
    main --> results["Results<br/>Pass or fail, HTML report"]
    main --> journeys["src/journeys/<br/>What a user does"]
    journeys --> payloads["src/payloads/<br/>Fills in the forms"]
    journeys --> api["src/api/<br/>One function per request"]
    journeys --> lib["src/lib/<br/>Login, checks, waiting"]
    api --> http["src/lib/http-client.js<br/>The only way out"]
    http --> crm["SimpleCRM"]

    classDef code fill:#EEEDFE,stroke:#534AB7,color:#26215C
    classDef side fill:#EFEFEF,stroke:#5E5E5E,color:#2C2C2C
    classDef outside fill:#E1F5EE,stroke:#0F6E56,color:#04342C
    class run,main,journeys,payloads,api,lib,http code
    class env,config,results side
    class crm outside
```

## Folders

| Folder | What it holds |
| --- | --- |
| `scripts/` | The commands you run |
| `config/` | Allowed hosts, amount of load, pass/fail rule |
| `data/` | The saved module list of each instance |
| `src/main.js` | Picks the journey and the load profile |
| `src/journeys/` | **What** a user does, one file per task |
| `src/api/` | **How** to ask the CRM, one function per request |
| `src/payloads/` | Fills in forms with test data |
| `src/lib/` | Shared tools: login, checks, waiting, random picks |
| `results/` | HTML reports, not in git |

## What happens when you run a test

```mermaid
flowchart TD
    start["Start run.ps1 or run.sh<br/>Loads the .env file, makes a run ID"] --> ok{"Settings and<br/>host OK?"}
    ok -- No --> stop["Stop<br/>Nothing was sent"]
    ok -- Yes --> user
    subgraph user["Each user repeats this"]
        direction TB
        login["Log in, if needed"] --> front["Open the front page<br/>Once per login"]
        front --> task["Do the task and check every reply"]
        task --> wait["Wait a few seconds, like a person"]
    end
    user --> passed{"Did every<br/>check pass?"}
    passed -- Yes --> good["Exit code 0<br/>Test passed"]
    passed -- No --> bad["Exit code 99<br/>Test failed"]
```

- Each user logs in once and keeps the login until it is about to expire.
- The `access` journey is shorter: it only logs in and out.
- With the dashboard option, k6 also saves a report in `results/`.

## Example: `convert-lead`

```mermaid
sequenceDiagram
    participant P as src/payloads
    participant J as Journey
    participant C as SimpleCRM
    J->>C: GET /public/meta, POST /auth/login
    C-->>J: Login token
    J->>C: GET /navigation, GET /meta/config
    C-->>J: Menu and settings
    J->>C: GET /layout/CreateView/Leads
    C-->>J: Fields of the lead form
    J->>P: Fill in these fields
    P-->>J: Test data marked with the run ID
    J->>C: POST /module
    C-->>J: ID of the new lead
    J->>C: GET /layout/ConvertLead/ID
    C-->>J: Fields of the convert screen
    J->>P: Fill in these fields
    P-->>J: Contact, account and opportunity
    J->>C: POST /layout/setConvertLead/ID
    C-->>J: Three new records
```

Every request to the CRM goes through `src/api/` and then `src/lib/http-client.js`.

## Journeys that share code

| Journey | Also uses |
| --- | --- |
| `convert-lead`, `update-record` | `create-record`, to make their own test record first |
| `read-record`, `mass-export` | `list-records`, to find existing records |
| `filtered-search` | `search-panel` and `list-records` |
| `mixed` | All journeys except `access`. It picks a random one each time |
| `access`, `calendar` | No other journey |

## Three ideas behind the design

- **One way out.** Every request goes through `src/lib/http-client.js`, so the host rules cannot be skipped.
- **Forms are not hardcoded.** k6 asks the CRM which fields a form has, and `src/payloads/` fills them in. Custom
  modules therefore work without code changes.
- **Every test record is marked.** Its name starts with `LoadTest` and the run ID, so cleanup can find it.

## Where to start reading

These files are one complete path from the start to the CRM:

1. [src/main.js](../src/main.js)
2. [src/journeys/convert-lead.js](../src/journeys/convert-lead.js)
3. [src/api/records.js](../src/api/records.js)
4. [src/lib/http-client.js](../src/lib/http-client.js)

## Adding a journey

1. Add the request to a file in `src/api/`, if it does not exist yet.
2. Write the steps in a new file in `src/journeys/`.
3. Add it to `JOURNEYS` in `src/main.js`, and to `NEED_MODULE_LIST` if it uses the module list.
4. Add the names of new requests to `API_NAMES` in `config/thresholds.js`, so that their times are listed.
5. Run it once with the smoke profile.
