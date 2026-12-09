#!/usr/bin/env bash
set -euo pipefail

script_dir=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)
bash "$script_dir/prerequisites.sh"
source "$script_dir/settings.sh"
[[ -r "$HOME/.config/agents/ca-bundle.pem" ]] || {
    printf '%s\n' 'CA bundle отсутствует: выполните этап доверия перед запуском gateway.' >&2
    exit 1
}
umask 077

if [[ $gateway_mode == dedicated ]]; then
    launcher="$HOME/.local/bin/agent-hermes-a2a"
else
    launcher="$HOME/.local/bin/agent-slot-up"
fi
if [[ ! -x "$launcher" ]]; then
    printf '%s\n' "$launcher is missing or not executable. Apply the container's dotfiles checkout." >&2
    exit 1
fi

runtime="${HERMES_HOME:-$HOME/.hermes}"
mkdir -p "$runtime"
if [[ $gateway_mode == dedicated ]]; then
    nohup setsid flock -n -E 0 "$runtime/a2a-gateway.lock" "$launcher" >> "$runtime/gateway.log" 2>&1 < /dev/null &
else
    nohup setsid "$launcher" >> "$runtime/gateway.log" 2>&1 < /dev/null &
fi
