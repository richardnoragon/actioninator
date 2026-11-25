#!/usr/bin/env bash
set -euo pipefail
if [[ ${1:-} == --help ]]; then
  printf 'Usage: bash scripts/prealpha/package.sh [new-output-directory]\nBuilds and verifies a Linux x86_64 development preview with corresponding sources.\n'
  exit 0
fi
repo_root=$(cd "$(dirname "$0")/../../.." && pwd)
app_root="$repo_root/calendar-todo-app"
version=0.1.0-dev.2
output=${1:-"$repo_root/releases/actioninator-$version-linux-x86_64"}
[[ ! -e "$output" ]] || { echo "Output already exists: $output" >&2; exit 1; }
for command in docker git python3 sha256sum tar gzip; do command -v "$command" >/dev/null; done
stage=$(mktemp -d)
container=''
cleanup() { [[ -z "$container" ]] || docker rm "$container" >/dev/null; rm -rf "$stage"; }
trap cleanup EXIT
docker build --platform linux/amd64 -f "$app_root/docker/Dockerfile" -t actioninator-package-verification "$app_root" > "$stage/verification.log" 2>&1 || { cat "$stage/verification.log"; exit 1; }
container=$(docker create actioninator-package-verification)
docker cp "$container:/app/src-tauri/target/debug/calendar-todo-app" "$stage/actioninator"
cp "$app_root/scripts/prealpha/"{Dockerfile,launch.sh,install.sh,runtime-entrypoint.sh,README.txt} "$stage/"
cp "$repo_root/LICENSE.md" "$stage/LICENSE.md"
cp "$app_root/src-tauri/icons/128x128.png" "$stage/icon.png"
python3 - "$repo_root" "$stage" <<'PYTHON'
import hashlib,json,pathlib,subprocess,sys,tarfile
repo,stage=map(pathlib.Path,sys.argv[1:])
paths=subprocess.check_output(['git','-C',str(repo),'ls-files','--cached','--others','--exclude-standard','-z']).decode().split('\0')
with tarfile.open(stage/'corresponding-source.tar.gz','w:gz') as archive:
    for name in sorted(set(paths)):
        path=repo/name
        if name and not name.startswith('releases/') and (path.is_file() or path.is_symlink()):
            archive.add(path,arcname=name,recursive=False)
manifest={'product':'Actioninator','version':'0.1.0-dev.2','build':'debug, embedded production UI','platform':'Linux x86_64 / Docker / X11 or XWayland','license':'GPL-3.0-only','baseCommit':subprocess.check_output(['git','-C',str(repo),'rev-parse','HEAD'],text=True).strip(),'source':'Working-tree snapshot; corresponding-source.tar.gz','sourceSha256':hashlib.sha256((stage/'corresponding-source.tar.gz').read_bytes()).hexdigest(),'binarySha256':hashlib.sha256((stage/'actioninator').read_bytes()).hexdigest(),'sampleData':'v1; fictional data seeded atomically on first empty-profile launch', 'verification':'Current-source Docker core/UI/build/native-IPC gate passed; see verification.log'}
(stage/'manifest.json').write_text(json.dumps(manifest,indent=2)+'\n')
PYTHON
docker build --platform linux/amd64 -t "actioninator-prealpha:$version" "$stage"
docker image inspect "actioninator-prealpha:$version" --format '{{.Id}}' > "$stage/runtime-image.id"
docker save "actioninator-prealpha:$version" | gzip -1 > "$stage/runtime-image.tar.gz"
(cd "$stage" && sha256sum actioninator runtime-image.tar.gz runtime-image.id launch.sh install.sh Dockerfile runtime-entrypoint.sh README.txt LICENSE.md icon.png manifest.json corresponding-source.tar.gz verification.log > SHA256SUMS)
mkdir -p "$(dirname "$output")"
# mkdir refuses collisions; no existing release is removed or overwritten.
mkdir "$output"
cp -a "$stage/." "$output/"
printf 'Development preview prepared: %s\n' "$output"
