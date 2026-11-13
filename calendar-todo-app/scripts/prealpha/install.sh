#!/usr/bin/env bash
set -euo pipefail
source_dir=$(cd -- "$(dirname -- "$0")" && pwd)
(cd "$source_dir" && sha256sum -c SHA256SUMS)
install_dir="${XDG_DATA_HOME:-$HOME/.local/share}/actioninator-prealpha/releases/0.1.0-dev.1"
applications="${XDG_DATA_HOME:-$HOME/.local/share}/applications"
mkdir -p "$install_dir" "$applications"
if [[ "$source_dir" != "$install_dir" ]]; then cp -a "$source_dir/." "$install_dir/"; fi
chmod +x "$install_dir/launch.sh" "$install_dir/install.sh"
docker image inspect actioninator-prealpha:0.1.0-dev.1 >/dev/null 2>&1 || docker load -i "$install_dir/runtime-image.tar.gz"
# Quote the path for the Desktop Entry Exec format, including homes containing spaces.
exec_path=${install_dir//\\/\\\\}
exec_path=${exec_path//\"/\\\"}
exec_path=${exec_path//\$/\\\$}
exec_path=${exec_path//\`/\\\`}
exec_path=${exec_path//%/%%}
cat > "$applications/actioninator-prealpha.desktop" <<DESKTOP
[Desktop Entry]
Type=Application
Name=actioninator Pre-alpha
Comment=Version 0.1.0-dev.1 — isolated dev-test library
Exec="$exec_path/launch.sh"
Icon=$install_dir/icon.png
Terminal=false
Categories=Development;
StartupWMClass=actioninator
DESKTOP
command -v update-desktop-database >/dev/null && update-desktop-database "$applications" || true
printf 'Installed: %s\nLaunch from the application menu: actioninator Pre-alpha\n' "$install_dir"
