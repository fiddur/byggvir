#!/usr/bin/env bash
set -euo pipefail

unsigned=$1
signed=$2
: "${ANDROID_KEY:?}" "${ANDROID_KEY_PASSWORD:?}" "${ANDROID_SIGNER:?}"

apksigner=$(find "$ANDROID_HOME/build-tools" -name apksigner -type f | sort -V | tail -n 1)
folder=$(mktemp -d)
trap 'rm -rf "$folder"' EXIT
(umask 077 && base64 --decode <<< "$ANDROID_KEY" > "$folder/key.p12")

"$apksigner" sign --ks "$folder/key.p12" --ks-pass env:ANDROID_KEY_PASSWORD --ks-key-alias byggvir \
  --out "$folder/signed.apk" "$unsigned"

signers=$("$apksigner" verify --min-sdk-version 26 --print-certs "$folder/signed.apk" \
  | sed -n 's/.*certificate SHA-256 digest: //p' | sort -u)
if [ "$signers" != "$ANDROID_SIGNER" ]; then
  echo "The app was signed by '$signers' and not by '$ANDROID_SIGNER'" >&2
  exit 1
fi

mv "$folder/signed.apk" "$signed"
echo "Signed by $signers"
