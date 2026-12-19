#!/usr/bin/env bash
# Uploads a release build to Cloudflare R2 through its S3 API (multipart, so
# no 300 MB limit). Same steps as the publish job in desktop-release.yml.
#
#   yarn release:upload            # uploads dist/
#   yarn release:upload <dir>
#
# Needs the aws cli (brew install awscli) and, in the environment or in
# .env.r2 at the repo root (gitignored):
#   R2_ACCOUNT_ID, R2_BUCKET, R2_PREFIX (may be empty),
#   R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY
#
# Order: installers and blockmaps, then latest*.yml (installed apps start
# updating the moment those land), then the fixed website download names.
# Mac-only or Windows-only builds upload whatever is in the folder.
#
# macOS and Windows are checked separately: a platform whose version is
# already on R2 is skipped, so the other one can be released later from the
# same folder. The run fails only when there is nothing new to upload.
set -euo pipefail

app_dir="$(cd "$(dirname "$0")/.." && pwd)"
dir="${1:-$app_dir/dist}"

if [ -f "$app_dir/.env.r2" ]; then
  set -a
  # shellcheck disable=SC1091
  . "$app_dir/.env.r2"
  set +a
fi

command -v aws >/dev/null || { echo "aws cli not found: brew install awscli" >&2; exit 1; }
for v in R2_ACCOUNT_ID R2_BUCKET R2_ACCESS_KEY_ID R2_SECRET_ACCESS_KEY; do
  [ -n "${!v:-}" ] || { echo "$v is not set (environment or .env.r2)." >&2; exit 1; }
done

export AWS_ACCESS_KEY_ID="$R2_ACCESS_KEY_ID"
export AWS_SECRET_ACCESS_KEY="$R2_SECRET_ACCESS_KEY"
export AWS_DEFAULT_REGION=auto
# Newer aws cli versions send checksums R2 rejects.
export AWS_REQUEST_CHECKSUM_CALCULATION=when_required
export AWS_RESPONSE_CHECKSUM_VALIDATION=when_required
endpoint="https://$R2_ACCOUNT_ID.r2.cloudflarestorage.com"
dest="s3://$R2_BUCKET${R2_PREFIX:+/$R2_PREFIX}"

version=$(node -p "require('$app_dir/package.json').version")
cd "$dir"
shopt -s nullglob

# 0 when the key is on R2, 1 when it is not. Anything else stops the upload.
on_r2() {
  local out
  if out=$(aws s3api head-object --bucket "$R2_BUCKET" \
    --key "${R2_PREFIX:+$R2_PREFIX/}$1" --endpoint-url "$endpoint" 2>&1); then
    return 0
  fi
  if grep -qE "404|Not Found" <<<"$out"; then return 1; fi
  echo "Could not reach R2: $out" >&2
  exit 1
}

upload=()    # installers of the platforms to publish
manifests=() # their latest*.yml
published=() # platform names, for the messages
skipped=()

# plan <platform> <manifest> <installer>...
# Queues one platform's files, or skips the platform when this version of it
# is already published. Each platform is decided on its own, so macOS and
# Windows can be released in separate runs from the same folder.
plan() {
  local label=$1 manifest=$2 remote=""
  shift 2
  if [ $# -eq 0 ] && [ ! -f "$manifest" ]; then return 0; fi # not built
  # A leftover manifest from an older build would point apps at old files.
  if [ -f "$manifest" ] && ! grep -qx "version: $version" "$manifest"; then
    echo "$manifest is not for $version ($(head -1 "$manifest")). Rebuild or delete it." >&2
    exit 1
  fi
  if [ $# -eq 0 ] || [ ! -f "$manifest" ]; then
    echo "The $label build in $dir is incomplete: the $version installers and $manifest go together. Rebuild." >&2
    exit 1
  fi

  if ! on_r2 "$1"; then
    upload+=("$@")
    manifests+=("$manifest")
    published+=("$label")
    return 0
  fi

  # A published version is immutable: users may already have it.
  if on_r2 "$manifest"; then
    remote=$(aws s3 cp "$dest/$manifest" - --endpoint-url "$endpoint")
  fi
  if ! grep -qx "version: $version" <<<"$remote"; then
    echo "$label $version installers are on R2, but $manifest there is not for $version: an earlier upload stopped partway, or a newer version is live. Bump package.json and rebuild." >&2
    exit 1
  fi
  if [ "$remote" = "$(cat "$manifest")" ]; then
    echo "Skipping $label: $version is already on R2."
  else
    echo "Skipping $label: $version is already on R2 from a different build. The published files stay as they are."
  fi
  skipped+=("$label")
}

mac_files=(*"$version"*.dmg *"$version"*-mac.zip)
win_files=(*"$version"*.exe)
plan macOS latest-mac.yml ${mac_files[@]+"${mac_files[@]}"}
plan Windows latest.yml ${win_files[@]+"${win_files[@]}"}

if [ ${#upload[@]} -eq 0 ]; then
  if [ ${#skipped[@]} -gt 0 ]; then
    echo "Nothing to upload: $version is already on R2 (${skipped[*]}). Bump package.json and rebuild." >&2
  else
    echo "No $version installers or latest*.yml in $dir. Run yarn dist:mac / dist:win first." >&2
  fi
  exit 1
fi

echo "Uploading $version (${published[*]}) from $dir to $dest"

# R2 answers AccessDenied when the token is read-only or for another bucket.
trap 'echo "If that says AccessDenied: the R2 token needs Object Read & Write on bucket $R2_BUCKET." >&2' ERR

for f in "${upload[@]}"; do
  for part in "$f" "$f.blockmap"; do
    [ -f "$part" ] || continue
    aws s3 cp "$part" "$dest/$part" \
      --cache-control "public, max-age=31536000, immutable" \
      --endpoint-url "$endpoint"
  done
done

for f in "${manifests[@]}"; do
  aws s3 cp "$f" "$dest/$f" \
    --cache-control "no-cache" \
    --content-type "text/yaml" \
    --endpoint-url "$endpoint"
done

link() {
  aws s3 cp "$1" "$dest/$2" \
    --cache-control "public, max-age=300" \
    --content-disposition "attachment; filename=\"$1\"" \
    --endpoint-url "$endpoint"
}
for f in "${upload[@]}"; do
  case "$f" in
    "Open Dram-$version-arm64.dmg") link "$f" Open-Dram-mac-arm64.dmg ;;
    "Open Dram-$version-x64.dmg") link "$f" Open-Dram-mac-x64.dmg ;;
    "Open Dram-Setup-$version.exe") link "$f" Open-Dram-Setup.exe ;;
  esac
done

echo "Done: $version is live (${published[*]})."
