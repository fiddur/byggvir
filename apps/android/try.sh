#!/usr/bin/env bash
set -euo pipefail

here=$(cd "$(dirname "$0")" && pwd)
root=$(cd "$here/../.." && pwd)
app=io.github.fiddur.byggvir.develop
tests=io.github.fiddur.byggvir.trying
pictures=/sdcard/Android/media/$tests/pictures
slowness=${SLOWNESS:-1}
failed=
older=0.0.9
data=$(mktemp -d)
shots="$root/shots"
server=

export JAVA_HOME="${JAVA_HOME_21_X64:-${JAVA_HOME:-}}"

clean_up() {
  adb shell wm size reset || true
  adb shell wm density reset || true
  adb shell cmd uimode night auto > /dev/null || true
  if [ -n "$server" ]; then
    kill "$server" || true
    wait "$server" || true
    cat "$data/server.log"
  fi
  rm -rf "$data"
}
trap clean_up EXIT

build() {
  (cd "$here" && ./gradlew "$@")
}

if [[ " $* " == *" update "* ]]; then
  build :app:assembleDevelop -PbyggvirVersion="$older"
  cp "$here/app/build/outputs/apk/develop/app-develop.apk" "$data/older.apk"
fi
build :app:assembleDevelop :trying:assembleDevelop
cp "$here/app/build/outputs/apk/develop/app-develop.apk" "$data/byggvir.apk"
version=${BYGGVIR_VERSION:-$(node -p "require('$root/package.json').version")}

DATA_DIR="$data" APK_FILE="$data/byggvir.apk" APK_ID=$app BYGGVIR_VERSION="$version" \
  node "$here/try/server.ts" > "$data/server.log" 2>&1 &
server=$!
curl --silent --show-error --fail --retry 20 --retry-all-errors --retry-delay 1 http://localhost:3000/api/health
echo

run() {
  local look=$1 which=$2 told
  shift 2
  adb shell rm -rf "$pictures"
  adb logcat -c || true
  told=$(adb shell am instrument -w -e slowness "$slowness" -e additionalTestOutputDir "$pictures" -e class "$which" "$@" \
    "$tests/androidx.test.runner.AndroidJUnitRunner")
  echo "$told"
  mkdir -p "$shots/$look"
  adb pull "$pictures/." "$shots/$look" || true
  if ! grep -q '^OK (' <<< "$told"; then
    adb logcat -d | grep -E 'io\.github\.fiddur\.byggvir|AndroidRuntime|Byggvir' | tail -n 200 || true
    return 1
  fi
}

adb install -r "$here/trying/build/outputs/apk/develop/trying-develop.apk"
adb shell settings put global hide_error_dialogs 1

for look in "${@:-light}"; do
  adb uninstall "$app" > /dev/null 2>&1 || true
  adb shell wm size reset
  adb shell wm density reset
  adb shell cmd uimode night no > /dev/null || true
  case "$look" in
    light)
      adb install -r "$data/byggvir.apk"
      run light "$tests.ReadingTest,$tests.TimersTest,$tests.EditingTest" || failed=yes
      ;;
    dark)
      adb install -r "$data/byggvir.apk"
      adb shell cmd uimode night yes > /dev/null
      run dark "$tests.LooksTest" -e language sv-SE || failed=yes
      ;;
    wide)
      adb install -r "$data/byggvir.apk"
      adb shell wm size 2560x1600
      adb shell wm density 320
      run wide "$tests.LooksTest" || failed=yes
      ;;
    restart)
      adb install -r "$data/byggvir.apk"
      run restart "$tests.RestartTest" || failed=yes
      adb reboot
      adb wait-for-device
      timeout 300 adb shell 'while [ "$(getprop sys.boot_completed)" != 1 ]; do sleep 1; done'
      run restart "$tests.RestartTest" -e restarted yes || failed=yes
      ;;
    update)
      adb install -r "$data/older.apk"
      run update "$tests.UpdateTest" -e newVersion "$version" -e oldVersion "$older" || failed=yes
      ;;
    *) echo "There is no look called $look" >&2 && exit 1 ;;
  esac
done

[ -z "$failed" ]
