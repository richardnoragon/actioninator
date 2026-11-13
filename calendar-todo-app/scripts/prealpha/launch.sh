#!/usr/bin/env bash
set -euo pipefail
umask 077
release_dir=$(cd -- "$(dirname -- "$0")" && pwd)
image='actioninator-prealpha:0.1.0-dev.1'
# Reuse existing pre-alpha libraries without moving SQLite files.
profile=${ACTIONINATOR_PREALPHA_PROFILE:-${ACTION_INATOR_PREALPHA_PROFILE:-${CORE_INATOR_PREALPHA_PROFILE:-}}}
if [[ -z "$profile" ]]; then
  data_root=${XDG_DATA_HOME:-$HOME/.local/share}
  profile="$data_root/actioninator-prealpha/profile"
  if [[ ! -d "$profile" && -d "$data_root/action-inator-prealpha/profile" ]]; then
    profile="$data_root/action-inator-prealpha/profile"
  elif [[ ! -d "$profile" && -d "$data_root/core-inator-prealpha/profile" ]]; then
    profile="$data_root/core-inator-prealpha/profile"
  fi
fi
mkdir -p "$profile/logs"
profile=$(cd "$profile" && pwd)
exec >>"$profile/logs/launcher.log" 2>&1
printf '\nStarting actioninator pre-alpha at %s\n' "$(date -Is)"
command -v docker >/dev/null || { echo 'Docker is required for this laptop build.'; exit 1; }
docker info >/dev/null || { echo 'Docker is unavailable. Start Docker and retry.'; exit 1; }
[[ -n ${DISPLAY:-} ]] || { echo 'No graphical session found. Launch from the desktop session.'; exit 1; }
command -v xauth >/dev/null || { echo 'xauth is required to connect to this desktop.'; exit 1; }
expected_image=$(cat "$release_dir/runtime-image.id")
actual_image=$(docker image inspect "$image" --format '{{.Id}}' 2>/dev/null || true)
if [[ "$actual_image" != "$expected_image" ]]; then
  docker load -i "$release_dir/runtime-image.tar.gz"
fi
# Prevent competing app processes from opening the same dev-test profile.
exec 9>"$profile/launcher.lock"
flock -n 9 || { echo 'This dev-test profile is already open.'; exit 0; }
auth_file=$(mktemp)
trap 'rm -f "$auth_file"' EXIT
xauth nlist "$DISPLAY" | sed 's/^..../ffff/' | xauth -f "$auth_file" nmerge -
[[ -s $auth_file ]] || { echo 'Could not read the graphical session authentication cookie.'; exit 1; }
timezone_path=$(readlink -f /etc/localtime)
timezone_args=(--mount type=bind,src=/etc/localtime,dst=/etc/localtime,readonly)
if [[ "$timezone_path" == */zoneinfo/* ]]; then
  timezone_args+=(--env "TZ=${timezone_path#*/zoneinfo/}" --mount type=bind,src=/usr/share/zoneinfo,dst=/usr/share/zoneinfo,readonly)
fi
docker run "${timezone_args[@]}" --rm --init --user "$(id -u):$(id -g)" --shm-size=1g \
  --env "DISPLAY=$DISPLAY" --env XAUTHORITY=/tmp/xauthority \
  --env HOME=/profile --env XDG_DATA_HOME=/profile/data \
  --env XDG_CONFIG_HOME=/profile/config --env XDG_CACHE_HOME=/profile/cache \
  --env XDG_RUNTIME_DIR=/tmp/actioninator-runtime \
  --mount "type=bind,src=$auth_file,dst=/tmp/xauthority,readonly" \
  --mount type=bind,src=/tmp/.X11-unix,dst=/tmp/.X11-unix,readonly \
  --mount "type=bind,src=$profile,dst=/profile" \
  "$image"
