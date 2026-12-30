#!/usr/bin/env bash
set -euo pipefail

file=${1:?Tell where to save the key, such as ~/byggvir-key.p12}
if [ -e "$file" ]; then
  echo "$file already exists. A new key cannot update the apps that the old one signed, so nothing was done." >&2
  exit 1
fi

umask 077
folder=$(cd "$(dirname "$file")" && pwd)
name=$(basename "$file")
if git -C "$folder" rev-parse --is-inside-work-tree > /dev/null 2>&1; then
  echo "$folder is in a git repository. Save the key somewhere else, so that it is never published." >&2
  exit 1
fi

KEY_PASSWORD=$(head -c 512 /dev/urandom | LC_ALL=C tr -dc 'A-Za-z0-9' | cut -c 1-40)
export KEY_PASSWORD

tool() {
  if command -v keytool > /dev/null && keytool -help > /dev/null 2>&1; then
    (cd "$folder" && keytool "$@")
  else
    docker run --rm --user "$(id -u):$(id -g)" --env KEY_PASSWORD --volume "$folder:/key" --workdir /key \
      eclipse-temurin:21-jdk keytool "$@"
  fi
}

made=
clean_up() {
  if [ -z "$made" ]; then
    rm -f "$file"
    echo "No key was made." >&2
  fi
}
trap clean_up EXIT

tool -genkeypair -keystore "$name" -storetype PKCS12 -storepass:env KEY_PASSWORD -alias byggvir \
  -keyalg RSA -keysize 4096 -sigalg SHA256withRSA -validity 36500 -dname "CN=Byggvir" >&2
chmod 600 "$file"
signer=$(tool -list -v -keystore "$name" -storepass:env KEY_PASSWORD -alias byggvir \
  | sed -n 's/.*SHA256: //p' | head -n 1 | tr -d ':' | tr 'A-F' 'a-f')
test "${#signer}" = 64
made=yes

cat <<TEXT

The key is saved in $folder/$name.

Save the file and its password somewhere safe, such as a password manager. Without them, no app that people have
installed can ever be updated again. Whoever has them can make apps that phones take for Byggvir.

On GitHub, under Settings, Environments, make the environment "release". Under "Deployment branches and tags", choose
"Selected branches and tags" and add only main. Then add to that environment:

Secret ANDROID_KEY:
$(base64 < "$file" | tr -d '\n')

Secret ANDROID_KEY_PASSWORD:
$KEY_PASSWORD

Variable ANDROID_SIGNER:
$signer

The next change that is merged to main then carries the app.
TEXT
