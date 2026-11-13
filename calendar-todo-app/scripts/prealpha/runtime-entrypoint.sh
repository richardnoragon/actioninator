#!/usr/bin/env sh
set -eu
umask 077
mkdir -p "$XDG_RUNTIME_DIR" "$XDG_DATA_HOME" "$XDG_CONFIG_HOME" "$XDG_CACHE_HOME" "$HOME/Documents"
exec /opt/actioninator/actioninator
