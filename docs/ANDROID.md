# The Android app

Byggvir has an app of its own for Android 8 and later. It is written in Kotlin with Jetpack Compose, talks to
one site at a time over the same REST API as the web app, and is downloaded from that site, not from Google
Play.

## Installing it

Open `/android` on the site with the phone, or scan the QR code that a computer shows there, and follow the
steps. The app already knows which site it came from: the server writes its own address into the file as it hands
it out, in a part that the signature does not cover. An app from somewhere else asks for the address the first
time.

Reading needs no account. Under More you sign in, in the browser, with the same passkey or Google account as on
the site. Each phone then stands under Settings, Connected apps, where it can be removed.

## Updates

The app asks the site for `/api/version` when it is opened, at most every half hour. When the site carries a
newer version than the one installed, the front page says so. Download and install fetches the file, checks
its size and SHA-256, and hands it to Android, which refuses it unless the same key has signed it. The first
time, Android wants to know that Byggvir may install apps. From Android 12 the later updates need no more
questions.

`oldest_app` in the same answer is the oldest app that the server still understands. Raise `OLDEST_APP` in
`apps/backend/src/services/android-app.ts` only when an older app would do harm, since those who have it must
update before they can go on.

## Timers

A timer is an exact alarm in Android, set with `AlarmManager.setAlarmClock`. It rings with the phone's alarm
sound when the app is closed, the screen is off or the phone is saving battery, and it is set again after a
restart and after an update. When it rings, a notification with Stop and a little more time is shown, and on a
locked phone the whole screen. It rings for five minutes and then gives up, with a notification that stays.

Android 13 and later ask whether the app may show notifications, the first time you start a timer. Without
them the timer still rings, but only the app shows which one it is.

## What the web app still does

Adding a passkey, linking Google, joining with an invitation, comments, the privacy policy and the terms open
in the browser. Everything else is in the app.

## The key that signs it

Android only updates an app with one that the same key has signed, so the key is made once and kept for ever.
Until there is a key, the server carries no app: `/android` answers 404 and nothing links to it.

1. Run `apps/android/new-key.sh ~/byggvir-key.p12` on your own computer. It needs Java's `keytool`, or Docker.
2. Save the file and the password it prints in a password manager. If they are lost, everyone who has the app
   must remove it and install it again.
3. On GitHub, under Settings, Environments, open the environment `release`, or make it, and let only `main` use it.
4. Add what the script prints to that environment: the secrets `ANDROID_KEY` and `ANDROID_KEY_PASSWORD`, and
   the variable `ANDROID_SIGNER`.

The next push to `main`, or a second run of the latest build there, then builds the app, signs it in a job of
its own, checks that the right key was used, and puts it in the image. Every build has a version of its own, `0.1.<number of the build>`.

A fork that wants its own app makes its own key and changes `applicationId` in `apps/android/app/build.gradle.kts`,
`APK_ID` and the signer.

| Variable          | Meaning                                                                                   |
| ----------------- | ----------------------------------------------------------------------------------------- |
| `APK_FILE`        | The app to hand out. Default `apk/byggvir.apk` in the image. Without the file, no app.    |
| `APK_ID`          | The application id of that app, which the sign-in answers to. `io.github.fiddur.byggvir`. |
| `BYGGVIR_VERSION` | The version of the build, for the server and the app in it. The image sets it.            |

## Working on it

Android Studio opens `apps/android`. On the command line, with JDK 21 and the Android SDK:

```sh
cd apps/android
./gradlew :app:assembleDevelop      # a build that installs beside the real app, signed with test.p12
./gradlew :core:test :app:lintDevelop
./try.sh light dark wide restart update     # everything, on the phone or emulator that adb finds
```

- `core` is plain Kotlin without Android: amounts, measures, filters, the overview, timers, sign-in. It says what
  `packages/shared` and the web app say, so a change there needs the same change here.
- `cases/` holds answers that `packages/shared` gives, written by `pnpm --filter byggvir-android write`, and
  `core` is tested against them. The same command writes the texts in `Written.kt` from the web's texts. `pnpm test`
  fails when they are out of date.
- `app` is the app itself: screens in `ui/`, timers in `timers/`.
- `trying` drives the installed app from the outside, against a real server that `try/server.ts` starts with
  recipes in it. `try.sh update` puts an older build on the phone and updates it from the server.

Libraries come from Google's copy of Maven Central first, since Maven Central turns GitHub's machines away with
`429 Too Many Requests` when many of them ask at once.

The workflow runs `try.sh` on Android 8 and Android 16 for every pull request that can matter to the app, and
keeps the pictures it takes.
