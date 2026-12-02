# Luwas — Campus SOS for PWD students

Luwas (Cebuano for “save” or “rescue”) is a mobile SOS app built for PWD students. It gives students a large one-tap SOS, silent shake- and voice-triggered options, push notifications that reach a phone when the app is closed, and live location sharing with the responders responsible for their program. Program admins see only their own students, while a campus emergency director can alert and vibrate every device on campus.

This repository is the capstone prototype: an Expo/React Native app in [`mobile/`](./mobile) plus a small dependency-free sync server in [`server/`](./server).

---

## What the app does

| Requirement | How Luwas implements it |
| --- | --- |
| Silent SOS when shaken | `useShakeSos` watches the accelerometer. Three sharp shakes within a second send a silent SOS **immediately** (no countdown, so it works from a pocket); a phone-vibration pattern and a toast confirm it, and the student can cancel from the home screen afterwards. It only works while the app is open. The on-screen SOS button has the 5-second cancel countdown. Silent mode uses haptics only, with no siren or sound. |
| Voice SOS | With the setting on, `useVoiceSos` listens for `help`, `help me`, `sos`, `emergency`, `tulong`, `saklolo` or `tabang` (English and Filipino, `en-PH`/`fil-PH`). Saying the **same phrase twice within 5 seconds** calls the same handler as shake-to-SOS, so cooldown, vibration and toast are identical. It only listens while Luwas is open and turns off if microphone permission is denied. Web/unsupported devices show it as unavailable. |
| Location finder for the SOS | Every alert captures a GPS/approximate snapshot and a human-readable label. Students see their own location; admins see the alert pin on a campus map and can open it in their maps app. |
| Push notifications | After a signed-in student session on a real device, the app registers an Expo push token with the server. SOS alerts and broadcasts push to student devices allowed to see them. SOS alerts and emergency broadcasts use the high-priority Android `emergency` channel. Tapping a push opens **My alerts** for students. Notification text never includes the student's location or disability. Administrators monitor alerts on the web dashboard. |
| Different admin per program | Program admins (`BSIT`, `BSN`, `BSBA`, …) only see and respond to alerts from their own program. A campus director sees all programs. |
| Simple UI for PWD users | One dominant SOS control, large touch targets, short flows, high contrast, plain language, screen-reader labels, and layouts that respect the system text size. |
| Campus-wide emergency | A campus director can send an emergency. Every signed-in device shows a full-screen alert and vibrates repeatedly until the user acknowledges it. |
| Login with school ID | Login accepts only a school ID number. The prototype uses a mock registrar directory shaped like a real student-information-system response. |
| SMS-free / silent workflow | Responders are notified in-app (demo) or through the sync server (live demo). The phone does not need to speak or play a sound. |

---

## Quick start

Requirements: Node.js 20+ and npm. Shake, vibration, real GPS, push and voice need a physical phone with a **development build**: see [Run it on your phone](#run-it-on-your-phone). **Expo Go and the web preview cannot receive remote push or use voice recognition**; they are for UI demos only, and iPhones cannot use the App Store version of Expo Go with SDK 58.

```bash
# 1. Install the mobile dependencies
cd mobile
npm install

# 2. Start the app (choose one)
npm run web        # browser preview at http://localhost:8081
npm start          # QR code; Expo Go works for the UI demo, not push/voice

# 3. Optional: start live sync in a second terminal
cd ..
npm run server:demo   # http://localhost:8787, every account's login code is 123456
# or: npm run server  # login codes are printed in this terminal instead
```

From the repository root you can also use:

```bash
npm start          # same as cd mobile && npm start
npm run web
npm run server
npm run server:demo # builds admin web + starts server with demo OTP (123456)
npm run admin:dev  # admin web dev server (Vite)
npm run admin:build
npm run check      # TypeScript + ESLint + all tests
npm test           # server integration tests + mobile unit tests + admin web tests
```

### Demo accounts

Spaces and dashes in an ID are ignored, so `202310482` also works. How sign-in works depends on whether the sync server is reachable:

- **Server running:** enter the ID, then the 6-digit login code. The server prints the code in its console (a stand-in for an SMS), or uses `123456` when started with `npm run server:demo`.
- **No server (development or demo builds only):** the app signs in locally against the bundled mock directory, with no code.

Student accounts (mobile app):

| ID number | Name | Role |
| --- | --- | --- |
| `2023-10482` | Maria Santos | Student · BSIT · low vision |
| `2022-06652` | Carlo Mendoza | Student · BSIT |
| `2021-09322` | Ana Villamor | Student · BSN |
| `2022-18831` | Jomar Dela Cruz | Student · BSBA |
| `2024-01120` | Paolo Reyes | Student · BSED |
| `2023-07741` | Grace Lim | Student · BSCE |

Administrator accounts (web dashboard):

| ID number | Name | Role |
| --- | --- | --- |
| `ADM-BSIT` | Rico Fernandez | BSIT program admin |
| `ADM-BSN` | Lorna Aquino | BSN program admin |
| `ADM-BSBA` | Dennis Tan | BSBA program admin |
| `CAMPUS-0001` | Engr. Liza Ramos | Campus emergency director |

In development and demo builds, the mobile login screen also has one-tap demo buttons for student accounts. They are hidden in production builds (see [Security model](#security-model)).

### Admin web dashboard

Administrators use the web dashboard, not the mobile app. The dashboard is served by the sync server at `/admin` (same origin as the API).

1. Build the dashboard: `npm run admin:build`
2. Start the server: `npm run server:demo` (this builds and serves the dashboard)
3. Open the dashboard:
   - On the server laptop: `http://localhost:8787/admin`
   - From another computer on the same LAN: `http://<laptop-ip>:8787/admin`

Sign in with an administrator school ID and the 6-digit one-time code (demo code: `123456` when using `server:demo`). Student accounts are not allowed on the dashboard.

For MapTiler tiles in the admin map, set `VITE_MAPTILER_KEY` when building `admin-web`. Restrict the key by HTTP referrer in the MapTiler dashboard.

### Map tiles

The app renders maps with its own `TileMap` component (no Leaflet, react-leaflet or MapLibre). It requests standard XYZ tiles for all three callers: the admin map, the student location modal and the alert details sheet.

The keyless default is OpenStreetMap, with maximum zoom `19`:

```dotenv
EXPO_PUBLIC_TILE_URL="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
EXPO_PUBLIC_TILE_ATTRIBUTION="© OpenStreetMap contributors"
```

1. Create `mobile/.env` from the example:

   ```bash
   cp mobile/.env.example mobile/.env
   ```

2. If you want a keyed production provider, keep the `{z}`, `{x}` and `{y}` placeholders and use the optional key variable:

   ```dotenv
   EXPO_PUBLIC_TILE_URL="https://api.maptiler.com/maps/streets-v2/{z}/{x}/{y}.png"
   EXPO_PUBLIC_TILE_ATTRIBUTION="© MapTiler © OpenStreetMap contributors"
   EXPO_PUBLIC_TILE_API_KEY="YOUR_KEY"
   ```

3. Reload the app. If a tile URL is invalid, the map shows **Map tiles unavailable** with coordinates instead; pins and **Open in maps** still work.

If the server keeps showing an old tile URL, stop Expo and clear the bundler cache (`npx expo start --clear`) because `EXPO_PUBLIC_` values are embedded when the bundle is built.

`EXPO_PUBLIC_` values are visible in the app bundle, so only use a restricted client-side key, never a secret.

### Campus configuration

The campus facts the app needs at runtime live in `server/campus.json` (plain JSON, no code changes required to move the campus):

```json
{
  "campus": {
    "name": "Luwas",
    "map": {
      "center": { "lat": 10.297, "lng": 123.895 },
      "zoom": 16
    },
    "landmarks": [
      { "name": "Campus Main Gate", "lat": 10.2974, "lng": 123.8937 },
      { "name": "Main Library", "lat": 10.2968, "lng": 123.8946 }
    ]
  }
}
```

| Field | Meaning |
| --- | --- |
| `campus.name` | Display name of the campus (used in copy and labels). |
| `campus.map.center.lat` / `campus.map.center.lng` | Map center used as the default campus view. |
| `campus.map.zoom` | Default map zoom for the campus view. |
| `campus.landmarks[]` | Landmark list: `name`, `lat`, `lng`. The first entry is the fallback for nearest-landmark math. |

The sync server loads this file through `server/campus.mjs` (`loadCampusConfig`, with the values above as fallback). The admin web dashboard (`admin-web/src/lib/campus.ts`) uses the same defaults for the alert map (center + zoom) and landmark labels, and the mobile app (`mobile/src/lib/campus.ts`, `mobile/src/lib/geo.ts`) uses the campus center plus the landmark list to label GPS fixes: a fix inside the campus radius resolves to the nearest landmark instead of an "Off-campus location".

### A five-minute demo script

1. On the web preview, sign in as **Maria Santos** (`2023-10482`). Tap **SOS** and let the 5-second countdown finish. Cancel first to show the safety countdown, then send one for real.
2. Open the admin web dashboard (`http://localhost:8787/admin`) and sign in as **Rico Fernandez** (`ADM-BSIT`). Maria's alert is in the queue with her location. Acknowledge it, then open the map.
3. Sign out and sign in as **Lorna Aquino** (`ADM-BSN`). Maria's BSIT alert is hidden, proving program-level scoping.
4. On a physical phone signed in as a student, enable **Silent SOS**, shake the phone three times, and watch the silent alert arrive.
5. As **Engr. Liza Ramos** (`CAMPUS-0001`) on the web dashboard, send a campus-wide emergency. On the student phone: the full-screen alert appears and the phone vibrates in a loop until **I understand — acknowledge** is tapped.
6. To show multiple phones at once, start the sync server and connect each device to the same Wi-Fi. See below.

---

## Run it on your phone

The app is built on Expo SDK 58 and now includes native modules for **push notifications** (`expo-notifications`) and **voice recognition** (`expo-speech-recognition`). Expo Go includes only its bundled modules, so:

- **Expo Go:** UI, SOS flow and live sync work, but there is **no remote push and no Voice SOS**.
- **Web preview:** no remote push, no microphone listening, no accelerometer and no vibration. The controls are hidden or marked unavailable.
- **Real push and voice need a development build or standalone build** installed on the phone.

The phone and laptop must be on the same Wi-Fi for live sync, and the sync server must be running (`npm run server:demo` from the repository root makes every login code `123456`). Push also needs internet access from the phone to Expo's Push Service.

### Android, recommended: development build (push + voice)

1. Start the server in one terminal:

   ```bash
   # from the repository root
   npm run server:demo
   ```

2. In a second terminal, configure EAS and build a development client:

   ```bash
   cd mobile
   npx eas-cli@latest login
   npx eas-cli@latest build:configure        # first time only; links the EAS project
   npx eas-cli@latest credentials --platform android
   npx eas-cli@latest build --profile development --platform android
   ```

   `build:configure` creates/links the EAS project and writes its ID into `mobile/app.json` as `expo.extra.eas.projectId`. The app reads that ID when requesting an Expo push token; confirm it with `npx eas-cli@latest project:info`. In `eas credentials`, set up **FCM V1** with a Firebase service-account JSON file. Without the EAS project ID and FCM credentials, token registration safely returns `null` and push stays off.

3. Open the download link on the phone and install the APK (allow "install unknown apps" when asked).
4. Start the dev server and open the project with the new dev client:

   ```bash
   npx expo start --dev-client
   ```

   Scan the QR code with the installed Luwas development build, not Expo Go. To reload after changing app code, use the dev client; to change native config (`app.json` plugins/permissions), make a new development build.

5. In the app, sign in with a real server session (for example `2023-10482` and `123456`). A successful login registers the push token. Check **Profile → Push notifications**: it should read **On**. As `CAMPUS-0001`, send an emergency broadcast; the phone receives it even after Luwas is closed. Open **Profile → Voice SOS** on a student account, turn it on, allow microphone access, then say “tulong” twice within 5 seconds.

### Android, local build without EAS

If Android Studio and the Android SDK are installed, build and install locally instead of using EAS:

```bash
cd mobile
npx expo run:android
```

This generates the native `android/` folder (do not edit it by hand). Push still needs an EAS project ID and FCM credentials, so run `npx eas-cli@latest build:configure` and `npx eas-cli@latest credentials --platform android` once first. Change the server URL under **Profile → Campus sync** to `http://<laptop-IP>:8787` (the server prints it as "Network:"). Development builds may use plain `http://` to private-network addresses only; they refuse a public `http://` server.

### Android, Expo Go (UI demo only)

1. Install Expo Go for SDK 58 on the phone.
2. Run `npm run server:demo` in one terminal and `npm start` in another.
3. Scan the QR code. Sign in with `2023-10482` and `123456`.

Shake, push and Voice SOS will be unavailable in Expo Go. Use the development build above to test them.

### iPhone

1. **Apple Developer Program (US$99/year):** use `npx eas-cli@latest build --profile development --platform ios` (or `production`) and install via TestFlight. This is the route for SDK 58 and for push/voice on iOS; configure APNs with `npx eas-cli@latest credentials --platform ios`.
2. **Safari (limited demo):** run `npm run web`, then open `http://<laptop-IP>:8081` on the phone. Screens, SOS flow and live sync work, but there is **no push, voice, shake or vibration**. Start the server with `LUWAS_ALLOWED_ORIGINS=http://<laptop-IP>:8081 npm run server:demo`, then set **Profile → Campus sync** to `http://<laptop-IP>:8787`.

### Troubleshooting

- **Same Wi-Fi:** the phone and laptop must be on the same network. Many campus Wi-Fi networks isolate devices from each other; use a phone hotspot, or the laptop's hotspot, for the demo.
- **Server running:** start `npm run server:demo` in its own terminal from the repository root and leave it open. Every account's one-time code is `123456` (printed in that terminal).
- **Find the laptop IP:** run `hostname -I` on the laptop and take the first address (for example `192.168.254.121`). Use `http://<laptop-IP>:8787` in **Profile → Campus sync**. Never use `localhost`: on the phone that means the phone itself.
- **Test from the phone:** open `http://<laptop-IP>:8787/api/health` in the phone's browser. If it does not say `"ok":true`, the problem is the network or firewall, not the app. The `build` hash must match the `Build:` line printed by the running server; a different value means an old server process is still answering. Then tap **Test connection** in **Profile → Campus sync** — the result line shows the reason and the time of the last check.
- **Address rejected or connection blocked:** demo builds accept only `https://` or plain `http://` to private-network addresses. An `http://` public address is refused. On Android release builds, cleartext HTTP must be enabled in the native build (the `preview` profile does this); older builds will show "connection refused or blocked".
- Windows/macOS firewalls may block Node. Allow it for private networks, or allow ports 8081 and 8787.
- **Sign-in mode:** the login screen now states whether it is in **Live mode** (server connected, use the one-time code) or **Demo mode** (local sample data). If the saved server is unreachable, it asks before using Demo mode. To switch, start the server and set its address in **Profile → Campus sync**.
- Shake and Voice SOS only work while Luwas is open. Push works while closed, but needs internet, notification permission, an EAS project ID, FCM credentials, and a signed-in live session.
- If a token becomes stale, Expo returns `DeviceNotRegistered` and the server drops it automatically. Check **Profile → Push notifications** after reinstalling the app.

### Local Android build (no EAS)

Prerequisites:

- Node 22.13+ and npm (this machine uses Node 24). Check with `node -v`.
- JDK 17 at `~/.jdks/jdk-17.0.21.1+2` (Temurin). The build script sets `org.gradle.java.home` in the generated `android/gradle.properties`, so system Java 21/25 stays untouched. If you move the JDK, set `LUWAS_JAVA_HOME` before running the script.
- Android SDK at `~/Android` (`ANDROID_HOME`) with `platform-tools`, `platforms/android-37.0`, `build-tools/37.0.0`, `ndk/27.1.12297006`, and accepted licenses. SDK command-line tools are at `~/Android/cmdline-tools/latest/bin`.

One-time shell setup. In `~/.zshrc`, these lines are already present; reload them with `source ~/.zshrc`:

```sh
export ANDROID_HOME=$HOME/Android
export PATH=$PATH:$ANDROID_HOME/cmdline-tools/latest/bin:$ANDROID_HOME/platform-tools:$ANDROID_HOME/emulator
```

Build the preview APK:

```bash
cd /home/zy/Documents/Capstone_1/mobile
npm run build:android:local
```

The script runs `LUWAS_ALLOW_CLEARTEXT_TRAFFIC=true npx expo prebuild --platform android --clean`, writes the project-local Java/SDK properties, runs `cd android && ./gradlew assembleRelease`, signs the APK with a **testing-only** keystore outside the repo (`~/.android/luwas-preview-testing.jks`), then copies and hashes the APK. Do not use that keystore for the Play Store. Default builds require `mobile/google-services.json`; use `npm run build:android:local -- --no-push` or set `LUWAS_REQUIRE_PUSH=false` to build without it, and the Profile then shows `Not set up: Firebase file missing in this build`.

The finished APK is at `/home/zy/Documents/Capstone_1/luwas-preview-local.apk`. The script prints its size and SHA-256. The generated `android/` folder, build outputs, `.env`, and keystores are ignored by Git.

To install over USB:

1. On the phone, open **Settings → About phone** and tap **Build number** seven times to enable Developer options.
2. In **Developer options**, turn on **USB debugging**, connect the phone by USB, and accept the **Allow USB debugging** prompt.
3. Run:

   ```bash
   adb devices
   adb install -r /home/zy/Documents/Capstone_1/luwas-preview-local.apk
   ```

   `adb devices` must show the phone as `device`. If it says `unauthorized`, unlock the phone and accept the prompt.

Common fixes:

- **Wrong Java version** (`Unsupported class file major version`, or Gradle complains about Java 21/25): verify with `"$HOME/.jdks/jdk-17.0.21.1+2/bin/java" -version`. The script sets `org.gradle.java.home`; if you moved the JDK, export `LUWAS_JAVA_HOME=/path/to/jdk-17`.
- **Missing SDK license**: run `yes | "$ANDROID_HOME/cmdline-tools/latest/bin/sdkmanager" --licenses`.
- **SDK location not found**: ensure `android/local.properties` contains `sdk.dir=/home/zy/Android`, or export `ANDROID_HOME=/home/zy/Android`. The script writes `local.properties` on every build.
- **Gradle out of memory**: increase `org.gradle.jvmargs` in `android/gradle.properties` (the script sets `-Xmx4096m -XX:MaxMetaspaceSize=1g`). If the machine has less RAM, lower `-Xmx`.
- **Cleartext refused/blocked**: plain `http://` to a LAN server needs `LUWAS_ALLOW_CLEARTEXT_TRAFFIC=true` at prebuild time. The script sets it; a manual prebuild must set it too.

---

## Live sync between phones

Demo mode stores all alerts and announcements on the device. Live sync makes a student's SOS appear on an admin's phone.

1. Start the server on the computer:

   ```bash
   npm run server
   ```

   The server prints a LAN address such as `http://192.168.1.10:8787`. Use that address on physical phones; the web preview can use `http://localhost:8787`.

2. Put the computer and all phones on the same Wi-Fi network.
3. Open the app and sign in. It uses the address derived from the Expo dev-server host, or the one saved under **Profile → Campus sync**. When the server is reachable, signing in uses a one-time code and turns live sync on automatically.
4. Sign in as a student on one device and as the matching program admin on another.

The server keeps state in `server/data.json` (file mode 600) and exposes:

| Endpoint | Who | Purpose |
| --- | --- | --- |
| `GET /api/health` | anyone | Liveness check (no data) |
| `POST /api/auth/request`, `POST /api/auth/verify` | anyone, rate-limited | One-time-code login, returns a signed token valid for 8 hours |
| `GET /api/me`, `GET /api/state`, `GET /api/stream` (SSE) | signed in | Only the alerts and announcements the person may see |
| `POST /api/alerts` | students | Send an SOS (identity and program come from the token) |
| `PATCH /api/alerts/:id` | student (cancel own / set own alert's type), admin in scope (acknowledge, resolve) | Change alert status or emergency type |
| `POST /api/broadcasts`, `PATCH /api/broadcasts/:id` | admins | Program admins reach only their program; only the campus director sends campus-wide |
| `POST /api/push-token`, `DELETE /api/push-token` | signed in | Register/remove an Expo push token (at most three per person) |
| `POST /api/reset` | campus director | Reset demo data (also clears stored push tokens) |

Reset the demo data with `npm run server:reset` or the **Reset demo data** button in Profile. The app polls every 4 seconds; SSE is implemented server-side but not consumed by the prototype client.

Push delivery is best effort: the server posts to `https://exp.host/--/api/v2/push/send` in batches of 100, swallows delivery errors so an SOS is never rejected, and removes tokens when Expo answers `DeviceNotRegistered`. SOS messages contain only the alert id and kind; broadcasts carry their title/message and severity. Neither contains the student's location or disability.

> The sync server is still a prototype: it keeps state in memory with a JSON snapshot and has no real SMS gateway or audit log. Do not expose it to the public internet. See the [Security model](#security-model) for what it does enforce.

### Server settings (all optional)

| Variable | Effect |
| --- | --- |
| `PORT`, `HOST` | Listen address (default `0.0.0.0:8787`) |
| `LUWAS_DEMO_OTP` | Fixed 6-digit login code for demos. Never set in production. |
| `LUWAS_DATA_DIR` | Folder for `data.json` and `.secret` (default: `server/`) |
| `LUWAS_SECRET` | Token signing secret (at least 32 characters). Default: generated into `server/.secret`. |
| `LUWAS_ALLOWED_ORIGINS` | Comma-separated browser origins allowed by CORS (default: local Expo web ports; loopback origins on any port are also accepted) |
| `LUWAS_PUSH_URL` | Expo Push Service endpoint (default `https://exp.host/--/api/v2/push/send`). Tests point it at a local stub. |
| `LUWAS_TLS_KEY`, `LUWAS_TLS_CERT` | Paths to a key and certificate to serve HTTPS |
| `LUWAS_TRUST_PROXY=1` | Read client IPs from `X-Forwarded-For` (only behind a trusted proxy) |

---

## Security model

What the prototype now enforces, and what is still missing.

**Enforced**

- Every data endpoint needs a signed bearer token. Tokens come from a one-time-code login (5-minute code, 5 attempts, single use) and expire after 8 hours.
- Roles and programs are enforced on the server: students see only their own alerts, program admins only their program, and only the campus director can send campus-wide announcements or reset data.
- Alerts and announcements are built from whitelisted, validated fields. Clients cannot set identity, program, status, or who acknowledged an alert.
- Rate limits on requests, login, SOS, announcements and push registration; 64 KB body limit; capped live connections; CORS allowlist; request timeouts.
- Push tokens are validated against the Expo token format, capped at three per person, removed on logout/reset, and dropped when Expo reports `DeviceNotRegistered`. Notification text never contains location or disability.
- The app keeps its session token and profile in the OS keychain/keystore (`expo-secure-store`) and does not cache the server's alerts on the device in live mode.
- Production builds only talk to `https://` servers. Plain `http://` is allowed in development builds for the LAN demo, and in explicit demo builds (`EXPO_PUBLIC_DEMO_MODE=true`) only to private-network addresses.
- The demo directory, demo buttons and offline sign-in are off in production builds. Set `EXPO_PUBLIC_DEMO_MODE=true` to build a demo version on purpose.

**Safety behaviour**

- The app never invents a location. If GPS fails it uses the last known fix (flagged as such), then the campus landmark the student chose on Home (flagged as "selected by student"). If none is available it sends the alert marked "location unavailable" so responders know to call the student.
- An SOS that cannot reach the server is queued and retried every 5 seconds until it is delivered, and the student is told to call campus security if it keeps failing.

**Still missing (needed before real use)**

- A real SMS or email gateway and the registrar's SIS API (the directory lives in `server/directory.mjs`).
- TLS in front of the server, a database instead of a JSON file, encryption at rest, and an audit log of who viewed or acknowledged each alert.
- A privacy notice and consent screen for disability and location data (Data Privacy Act of 2012).
- The mock directory is still bundled in the app (it is only used in demo mode); remove it from production builds.

---

## Connecting the school database

The prototype deliberately isolates the directory lookup in [`mobile/src/data/directory.ts`](./mobile/src/data/directory.ts):

```ts
// Production replacement:
// POST https://registrar.example.edu/students/verify
// body: { idNumber: "2023-10482" }
// response: DirectoryPerson
```

Replace `findPersonBySchoolId` with a fetch to the registrar/SIS endpoint and keep returning the same shape (`idNumber`, `name`, `role`, `programCode`, `disability`, `contact`, admin fields). Everything else — login routing, program scoping, admin permissions — already depends only on that shape.

Recommended production follow-ups:

- Verify the ID on the server, not in the app, and return a short-lived session token.
- Never store disability or contact data longer than needed.
- Put the SIS API behind HTTPS and a campus VPN or API gateway.
- Add audit logging for every admin who views or acknowledges an alert.

---

## Project structure

```
.
├── mobile/                     Expo SDK 58 app
│   ├── src/app/                Expo Router routes
│   │   ├── _layout.tsx         Providers, splash, root stack
│   │   ├── index.tsx           Auth-aware entry redirect
│   │   ├── login.tsx           ID-number login
│   │   ├── (student)/          Student routes and tab shell
│   │   ├── (admin)/            Admin routes and tab shell
│   │   └── +not-found.tsx
│   ├── src/components/         UI system, SOS countdown, map, emergency overlay
│   ├── src/context/            AppContext (auth, session) + hooks: useAlertActions, useBroadcasts,
│   │                           useLiveSync, useToast; helpers and shared types
│   ├── src/data/               Programs, mock registrar directory, seed data
│   ├── src/hooks/              Shake-to-SOS, Voice SOS, notification tap routing hooks
│   ├── src/lib/                API client, push registration, storage, geolocation, haptics,
│   │                           formatting, voiceSos/shakeDetector (pure, tested), network helpers
│   ├── src/screens/            Student, admin, and shared profile screens
│   │   └── student/home/       Home-screen pieces: SosButton, ProtectionCard, SilentSosCard, …
│   ├── tests/                  Unit tests (node:test + tsx)
│   ├── app.json                Native plugins and permission strings
│   └── eas.json                Cloud build profiles (development, preview, production)
├── server/                     Dependency-free sync server
│   ├── index.mjs               Auth, role/program filtering, validation, rate limits, push fan-out
│   ├── directory.mjs           Server-side mock registrar directory
│   ├── seed.mjs                Demo alerts and announcements
│   └── test/server.test.mjs    Integration tests: auth, scoping, validation, rate limits, push stub
├── scripts/generate_icons.py   Generates the custom Luwas icon set
```

Navigation uses Expo Router file-based routes. Both roles share a custom `RoleShell` that renders the tab bar, a visible “Listening for help” strip while Voice SOS is active, the active emergency strip, and the full-screen emergency alert. Shake and voice detection are started from `AppContext`, so they keep working no matter which student tab is open (while the app is in the foreground). A root notification observer opens the matching screen when a push is tapped.

---

## Accessibility choices

- A single large red SOS target with a forgiving 5-second cancel window.
- Silent SOS for users who cannot speak or make noise, triggered by a deliberate three-shake gesture or by saying a help phrase twice within 5 seconds.
- Push notifications for emergencies when the app is closed, with short text that never exposes the student's location or disability.
- Text alternatives and accessibility labels on icons, tabs, dialogs, and status badges.
- High-contrast status colours plus text labels (not colour alone).
- Layouts use the system font scale and scroll rather than clip.
- Emergency instructions are short, numbered by priority, and paired with an explicit acknowledge button.

---

## Limitations and safety notes

- **This is a capstone prototype, not a live emergency service.** It does not replace 911 or campus security.
- Offline demo mode does not send real notifications; the other device sees changes only when live sync is connected. Push needs a signed-in live session and a development/standalone build.
- Web preview cannot read the accelerometer, use the microphone for speech recognition, receive remote push, or vibrate like a phone. Shake, Voice SOS and emergency vibration need a physical device.
- Location falls back to an approximate campus position when permission is denied or the preview has no GPS. If the browser cannot provide any fix (common on laptops), the student can choose a campus building on Home; the alert is then labelled as a manually chosen landmark.
- In Chrome, a quick way to demo a moving GPS without a phone is **DevTools → More tools → Sensors → Custom location** (`10.2974`, `123.8937`).
- The mock directory and demo accounts are not real student records.
- Program scoping is enforced on the sync server. A production deployment must keep it there and add audit logging.
- Expo Go does **not** include expo-notifications remote push or speech recognition on current SDKs. Use `npx eas-cli@latest build --profile development --platform android` or `npx expo run:android` to test push and Voice SOS.
- Voice SOS listens only while the app is open; push works while closed but depends on internet, notification permission, EAS project ID and FCM/APNs credentials. Neither is available in the web preview.

---

## Checks and tests

`npm test` starts the real sync server on a free port with a throwaway data folder and a local Expo Push stub, then checks over HTTP that: every endpoint needs a valid token and tampered tokens fail; login codes are single-use and lock out after repeated wrong guesses; unknown IDs are indistinguishable from known ones; clients cannot forge identity, program or status; a BSIT admin never sees a BSN alert (and gets the same 404 as for a missing alert); students can cancel only their own alert; program admins cannot broadcast outside their program; oversized or malformed bodies are rejected. Push tests cover token auth and validation, the three-token cap, program-only SOS targeting, push failure not failing an SOS, `DeviceNotRegistered` cleanup, and high-priority emergency broadcast payloads. The mobile tests cover shake detection (including false-trigger cases such as walking), which devices get the full-screen emergency, which failed SOS sends are retried, the private-network rule for demo builds, and the voice phrase matcher (including “helper” / “helpful” false positives).

```bash
npm run check          # TypeScript + ESLint + every test
npm test               # 35 server integration tests + 52 mobile unit tests
cd mobile
npx expo-doctor        # dependency/config health
npx expo export --platform web   # verify the web bundle
```

With push configured, the manual acceptance pass is: install the development build, sign in on the phone while the server is reachable, confirm **Profile → Push notifications** reads **On**, force-close Luwas, send an emergency from `CAMPUS-0001`, and confirm the notification arrives and opens the emergency screen when tapped. Then open Voice SOS as a student and say “tulong” twice within 5 seconds; the phone vibrates and shows the same toast as shake-to-SOS.

## Manual acceptance checklist (Groups A–D)

Run these on a physical Android phone with `adb devices` showing `device`. None of the device rows below were executed in this environment — no phone was connected.

**A — emergency type after SOS**
- [ ] Student sends SOS, taps a type chip, sees `Medical · Change` (or the chosen label) and a `Saving…` state; admin's alert list shows the type.
- [ ] With the server stopped, choose a type: it is queued and retried when the server returns; a permanent failure rolls the chip back and shows “Could not save the emergency type. Try again. Status …: …” with the server's reason.
- [ ] A second student and an admin cannot set the type; a resolved alert cannot be changed.

**B — emergency alarm**
- [ ] Campus director sends an emergency: the screen stays on the overlay, a looping siren plays on the **alarm** stream at full volume (audible in silent/vibrate mode), and the phone vibrates 1000 ms on / 200 ms off.
- [ ] With **Raise alarm volume** on (default), the device's alarm volume is at least 80% while the emergency is unacknowledged and returns to its old level after acknowledge, end, or background.
- [ ] Acknowledge, end, or background the app: the siren and vibration stop. A student's own SOS (including Silent SOS) never starts the siren.
- [ ] Accessibility → Emergency siren is on by default; `Test alarm` plays two seconds. Turn it off and confirm the siren stays silent while vibration still works.
- [ ] With Voice announcements on, the emergency is read aloud at max volume, at most three times, ten seconds apart.
- [ ] Reduce Motion stops the screen flash only; the alarm and vibration continue.
- [ ] Push delivery: NOT VERIFIED (FCM credentials are not configured).

**C — layout and readability**
- [ ] Login hint and demo account visibility; compact active SOS header; Protection card hidden while an SOS is active.
- [ ] Three-step tracker is horizontal with text and screen-reader labels; chips collapse to `Medical · Change`; Call security sits above **More tools**.
- [ ] My alerts shows **Alerts | Announcements**, active alerts first with an `Earlier` group, and exactly two text badges; resolved cards hide the location row.
- [ ] Check changed screens at text scale 1.36 in light and dark mode: every target is at least 44 px, and no meaning depends on colour alone.

**D — handoff**
- [x] `server/data.json` backed up to `server/data.json.2026-11-30.bak` (original kept).
- [x] `npm run reset-demo` backs up and clears `data.json` so the next start reseeds; run it only when you want the demo reset.
- [x] `npx expo install --fix`, `npm run check`, and `npm run build:android:local` all pass.
- [x] `/api/health` reports a `build` hash matching the running server's startup `Build:` line.
- [ ] Install `luwas-preview-local.apk` and walk through A–C above.

**E — local server discovery**
- [ ] With the saved server address down, tapping Continue scans the local network and finds the laptop.
- [ ] After confirming the discovered server, the one-time-code login proceeds without typing the address.
- [ ] If the laptop IP changed, the scan finds the new address.
- [ ] With two Luwas servers on the network, the scan stops at the first healthy one.
- [ ] With campus Wi-Fi isolation, the scan does not falsely find the server.
- [ ] Cancelling the scan returns control to the saved/manual/demo flow.
- [ ] With Wi-Fi off, the scan cancels cleanly.

Skipped / not verified here: real-device audio, vibration, TalkBack, text-scale and light/dark visual checks (no connected `adb` device); push delivery (no Expo/FCM credentials); iOS build (no macOS/Xcode); local-network discovery on a physical phone (no connected `adb` device). Android uses the local `modules/alarm-player` native module (bundled WAV, `USAGE_ALARM`, `CONTENT_TYPE_SONIFICATION`, looping, full player volume, exclusive transient focus, optional alarm-volume raise/restore); web/iOS keep the original `expo-audio` loop. The emergency notification channel uses ALARM usage + SONIFICATION content type, MAX importance, long vibration, public lockscreen visibility, and conditional `bypassDnd`.

