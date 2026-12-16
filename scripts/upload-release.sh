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
installers=(*"$version"*.dmg *"$version"*.zip *"$version"*.exe)
manifests=()
for f in latest.yml latest-mac.yml; do
  [ -f "$f" ] || continue
  # A leftover manifest from an older build would point apps at old files.
  if ! grep -qx "version: $version" "$f"; then
    echo "$f is not for $version ($(head -1 "$f")). Rebuild or delete it." >&2
    exit 1
  fi
  manifests+=("$f")
done
if [ ${#installers[@]} -eq 0 ] || [ ${#manifests[@]} -eq 0 ]; then
  echo "No $version installers or latest*.yml in $dir. Run yarn dist:mac / dist:win first." >&2
  exit 1
fi

# A published version is immutable: users may already have it.
key="${R2_PREFIX:+$R2_PREFIX/}${installers[0]}"
if out=$(aws s3api head-object --bucket "$R2_BUCKET" --key "$key" --endpoint-url "$endpoint" 2>&1); then
  echo "$version is already on R2 ($key). Bump package.json and rebuild." >&2
  exit 1
elif ! grep -qE "404|Not Found" <<<"$out"; then
  echo "Could not reach R2: $out" >&2
  exit 1
fi

echo "Uploading $version from $dir to $dest"

# R2 answers AccessDenied when the token is read-only or for another bucket.
trap 'echo "If that says AccessDenied: the R2 token needs Object Read & Write on bucket $R2_BUCKET." >&2' ERR

for f in "${installers[@]}" *"$version"*.blockmap; do
  aws s3 cp "$f" "$dest/$f" \
    --cache-control "public, max-age=31536000, immutable" \
    --endpoint-url "$endpoint"
done

for f in "${manifests[@]}"; do
  aws s3 cp "$f" "$dest/$f" \
    --cache-control "no-cache" \
    --content-type "text/yaml" \
    --endpoint-url "$endpoint"
done

link() {
  [ -f "$1" ] || return 0
  aws s3 cp "$1" "$dest/$2" \
    --cache-control "public, max-age=300" \
    --content-disposition "attachment; filename=\"$1\"" \
    --endpoint-url "$endpoint"
}
link "Open Dram-$version-arm64.dmg" Open-Dram-mac-arm64.dmg
link "Open Dram-$version-x64.dmg" Open-Dram-mac-x64.dmg
link "Open Dram-Setup-$version.exe" Open-Dram-Setup.exe

echo "Done: $version is live."
