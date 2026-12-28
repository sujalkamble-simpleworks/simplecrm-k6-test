#!/usr/bin/env bash
# Loads the instance settings, then runs k6.
#   scripts/run.sh                      use .env
#   scripts/run.sh run automate-be      use .env.automate-be
#   scripts/run.sh inspect              validate the script, sends nothing
#   scripts/run.sh modules automate-be  save the CRM's module list to data/
#   scripts/run.sh health automate-be   check that the CRM answers and login works, creates nothing
#   scripts/run.sh cleanup automate-be <run ID> [--delete]
#                                       list, or delete, the records that run created
#   JOURNEY=convert-lead scripts/run.sh choose what the user does (default: access)
#   PROFILE=light scripts/run.sh        choose how much load to apply (default: smoke)
#   DASHBOARD=yes scripts/run.sh        save an HTML report with graphs, and watch longer tests live
set -euo pipefail
cd "$(dirname "$0")/.."

command="${1:-run}"
instance="${2:-}"
run_id="${3:-}"
if [[ ! "$command" =~ ^(run|inspect|cleanup|modules|health)$ ]] || [[ "$command" == cleanup && ! "$run_id" =~ ^[A-Za-z0-9-]+$ ]] || [[ ! "$instance" =~ ^[A-Za-z0-9_-]*$ ]]; then
  echo "Usage: scripts/run.sh [run|inspect|modules|health] [instance]" >&2
  echo "       scripts/run.sh cleanup <instance> <run ID> [--delete]" >&2
  exit 2
fi

if [[ "$command" != inspect ]]; then
  env_file=".env${instance:+.$instance}"
  if [[ ! -f "$env_file" ]]; then
    echo "$env_file not found. Copy .env.example to $env_file and fill it in." >&2
    exit 1
  fi
  # Read line by line instead of using `source`, so nothing in a value is executed.
  while IFS= read -r line || [[ -n "$line" ]]; do
    line="${line%$'\r'}"
    [[ "$line" =~ ^[[:space:]]*([A-Za-z_][A-Za-z0-9_]*)[[:space:]]*=[[:space:]]*(.*)$ ]] || continue
    key="${BASH_REMATCH[1]}"
    value="${BASH_REMATCH[2]}"
    value="${value%"${value##*[![:space:]]}"}"
    if [[ "$value" =~ ^\"(.*)\"$ || "$value" =~ ^\'(.*)\'$ ]]; then
      value="${BASH_REMATCH[1]}"
    fi
    # A variable that is already set wins over the file.
    [[ -n "${!key:-}" ]] || export "$key=$value"
  done < "$env_file"
fi

script=src/main.js
if [[ "$command" == cleanup ]]; then
  export TEST_ID="$run_id" CLEANUP_DELETE=no
  [[ "${4:-}" == --delete ]] && CLEANUP_DELETE=yes
  command=run
  script=scripts/cleanup.js
elif [[ "$command" == modules ]]; then
  command=run
  script=scripts/fetch-modules.js
elif [[ "$command" == health ]]; then
  command=run
  script=scripts/healthcheck.js
fi
export TEST_ID="${TEST_ID:-k6-$(date +%Y%m%d-%H%M%S)}"

# The timings of every API are saved here at the end of a test.
mkdir -p results

# k6's own web dashboard. Any K6_WEB_DASHBOARD_... setting that is already set is kept.
if [[ "${DASHBOARD:-}" == yes && "$command" == run && "$script" == src/main.js ]]; then
  export K6_WEB_DASHBOARD=true K6_WEB_DASHBOARD_EXPORT="results/$TEST_ID.html"
  export K6_WEB_DASHBOARD_HOST="${K6_WEB_DASHBOARD_HOST:-127.0.0.1}" # otherwise the whole network could open the page
  # A smoke test is too short to watch, so it only gets the report. The short period gives k6 enough data for it.
  if [[ "${PROFILE:-smoke}" == smoke ]]; then
    export K6_WEB_DASHBOARD_PORT="${K6_WEB_DASHBOARD_PORT:--1}" K6_WEB_DASHBOARD_PERIOD="${K6_WEB_DASHBOARD_PERIOD:-1s}"
  else
    export K6_WEB_DASHBOARD_OPEN="${K6_WEB_DASHBOARD_OPEN:-true}" K6_WEB_DASHBOARD_PERIOD="${K6_WEB_DASHBOARD_PERIOD:-5s}"
    echo "Live dashboard: http://127.0.0.1:5665 (close its browser tab when the test is done, then k6 lists the time of every API)"
  fi
  echo "Graphs: $K6_WEB_DASHBOARD_EXPORT (saved when the test ends, unless the test was too short)"
fi

# Values reach k6 as environment variables, not arguments, so they stay out of process lists.
if [[ "$command" == inspect ]]; then
  exec k6 inspect --include-system-env-vars "$script" # without this option, it ignores JOURNEY and PROFILE
fi
exec k6 run "$script"
