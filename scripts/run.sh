#!/usr/bin/env bash
# Loads the instance settings, then runs k6.
#   scripts/run.sh                      use .env
#   scripts/run.sh run automate-be      use .env.automate-be
#   scripts/run.sh inspect              validate the script, sends nothing
#   scripts/run.sh cleanup automate-be <run ID> [--delete]
#                                       list, or delete, the leads that run created
#   JOURNEY=create-lead scripts/run.sh  choose what the user does (default: access)
set -euo pipefail
cd "$(dirname "$0")/.."

command="${1:-run}"
instance="${2:-}"
run_id="${3:-}"
if [[ ! "$command" =~ ^(run|inspect|cleanup)$ ]] || [[ "$command" == cleanup && ! "$run_id" =~ ^[A-Za-z0-9-]+$ ]] || [[ ! "$instance" =~ ^[A-Za-z0-9_-]*$ ]]; then
  echo "Usage: scripts/run.sh [run|inspect] [instance]" >&2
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
fi
export TEST_ID="${TEST_ID:-k6-$(date +%Y%m%d-%H%M%S)}"

# Values reach k6 as environment variables, not arguments, so they stay out of process lists.
exec k6 "$command" "$script"
