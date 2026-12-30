#!/usr/bin/env bash
set -euo pipefail

here=$(cd "$(dirname "$0")" && pwd)
unsigned=$1
folder=$(mktemp -d)
trap 'rm -rf "$folder"' EXIT

"$here/new-key.sh" "$folder/key.p12" > "$folder/told"
told() { grep -A 1 "$1:" "$folder/told" | tail -n 1; }

ANDROID_KEY=$(told "Secret ANDROID_KEY")
ANDROID_KEY_PASSWORD=$(told "Secret ANDROID_KEY_PASSWORD")
ANDROID_SIGNER=$(told "Variable ANDROID_SIGNER")
export ANDROID_KEY ANDROID_KEY_PASSWORD ANDROID_SIGNER

"$here/sign.sh" "$unsigned" "$folder/signed.apk"
test -s "$folder/signed.apk"

if ANDROID_SIGNER=$(printf 'a%.0s' {1..64}) "$here/sign.sh" "$unsigned" "$folder/wrong.apk"; then
  echo "An app signed by another key was let through" >&2
  exit 1
fi
test ! -e "$folder/wrong.apk"

if "$here/new-key.sh" "$folder/key.p12"; then
  echo "A key was written over" >&2
  exit 1
fi
