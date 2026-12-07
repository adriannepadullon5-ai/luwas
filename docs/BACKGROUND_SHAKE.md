# Background Silent SOS (Android)

This feature is **opt-in** (default OFF). It lets a signed-in student trigger the existing silent SOS by shaking the phone while the screen is off, the phone is locked, or the app is not open.

## What it uses

- **Foreground service** (`ShakeGuardService`, type `location`) with a persistent low-importance notification: “Luwas Silent SOS is on”. Required so Android keeps the process alive while listening for shakes. The notification has a “Turn off” action and opens the app when tapped.
- **Accelerometer** via `SensorManager`. Prefers `TYPE_ACCELEROMETER_WAKEUP` with batching (`registerListener` maxReportLatency) so the CPU can sleep between batches; falls back to the normal accelerometer when wake-up is unavailable.
- **Shake detection** is a Kotlin port of `mobile/src/lib/shakeDetector.ts` (`ShakeDetector.kt`) with the same base parameters (1.15g excess, 850ms window, 5s cooldown) but a stricter screen-off threshold of **4 spikes** (vs 3 in-app) to reduce false alarms.
- **Safety countdown**: on detection the service vibrates a distinct pattern and posts a high-priority notification “Silent SOS will be sent in 5 seconds” with a **Cancel** action. If not cancelled, it triggers the headless JS task.
- **Headless JS task** (`luwasBackgroundSilentSos`, `mobile/src/tasks/backgroundSilentSos.ts`) which reads the stored session, checks for an existing active SOS, then sends the same silent alert shape through the existing server API (`kind: "silent"`). If there is no valid signed-in session it posts “Sign in to Luwas to use Silent SOS” and does nothing.

## Permissions / manifest (why)

Declared in `mobile/android/app/src/main/AndroidManifest.xml`:

- `FOREGROUND_SERVICE` + `FOREGROUND_SERVICE_LOCATION` – required to run the shake guard as a foreground service (location type because the alert captures/sends location).
- `POST_NOTIFICATIONS` – required on Android 13+ to show the foreground/countdown notifications.
- `ACCESS_BACKGROUND_LOCATION` – required to obtain location when the app is not in the foreground; the setting screen walks the user through granting it.
- `RECEIVE_BOOT_COMPLETED` – used by `ShakeGuardReceiver` to restart the service after reboot **only** when the feature was enabled (stored in `luwas_shake_guard` shared prefs) and a session exists.
- Existing `ACCESS_FINE_LOCATION` / `ACCESS_COARSE_LOCATION` remain for location capture.

## Settings / onboarding

Accessibility screen (Android only): “Silent SOS when the screen is off” (default OFF). Turning it on walks through notification permission and background location permission, and provides a button to open battery optimization settings. The screen shows actual status (`Running`, `Needs permission`, `Stopped by the phone`) and a “Fix / check again” action. The switch is hidden on web/iOS.

## Manual test plan (requires a real Android phone)

Do not claim these pass without running them on a device.

1. **Enable flow**: turn the setting on; accept notification permission; accept location then “Allow all the time”; confirm the persistent “Luwas Silent SOS is on” notification appears.
2. **Screen off**: with screen off, shake firmly (4 sharp shakes). Expect vibration + high-priority “Silent SOS will be sent in 5 seconds” notification; confirm Cancel works from lock screen. Without cancel, confirm an active silent SOS appears for the signed-in student.
3. **Locked**: repeat while locked. Confirm Cancel action works on lock screen.
4. **App swiped away**: force-stop/swipe away the app, then shake. Confirm the countdown notification appears and (if not cancelled) the SOS is sent / or sign-in notification shown when no session.
5. **Battery saver on**: enable battery saver and repeat screen-off shake.
6. **Doze**: `adb shell dumpsys deviceidle force-idle` then wait and shake; then `adb shell dumpsys deviceidle unforce`. Observe whether the sensor wakes and countdown fires.
7. **After reboot**: reboot with the feature enabled and signed in; confirm the foreground notification returns and shake works. Reboot with feature disabled; confirm it does not start.
8. **No Wi-Fi / offline**: trigger while offline; confirm the SOS send fails gracefully (notification) and that opening the app can retry per normal pending-alert behavior (note: headless path currently reports failure; in-app queue handles retries when app is open).
9. **Battery drain (1 hour)**: record baseline with feature off, then with feature on (screen off, idle). Use `adb shell dumpsys batterystats --charged com.luwas.capstone` / Battery Historian. Compare %/h.
10. **False triggers**: carry phone while walking/running/in a bag and during a drop; confirm no countdown.

## Detector sample results (from test vectors)

Test vectors: `mobile/modules/shake-guard/test-vectors/detector-samples.json` (and mirrored in `ShakeDetectorTest.kt`).

- three_deliberate_shakes: **triggered** (expected)
- walking: not triggered
- running: not triggered
- phone_in_bag: not triggered
- drop: not triggered

**False-trigger rate on these recorded-style samples: 0/4 = 0%.** This is only a small synthetic vector set; real-world false-trigger rate must be measured on physical devices.

## Known limits / phone brands

This cannot be fully verified without a real phone. Aggressive OEM background killers may stop the foreground service or sensor delivery, especially when the app is swiped away:

- **Xiaomi / Redmi / POCO (MIUI/HyperOS)**: may kill background services; users often must enable “Autostart” and set Battery saver to “No restrictions”.
- **Huawei / Honor (EMUI/MagicOS)**: aggressive power management; may require manual “App launch” management.
- **Samsung (One UI)**: “Sleeping apps” / “Deep sleeping apps” can stop the service.
- **Oppo / Realme / OnePlus (ColorOS/OxygenOS)**: background restrictions may block restart.
- **Vivo**: similar background auto-start restrictions.

The status line reports “Stopped by the phone” when the service is not running but permissions are granted, and gives a Fix/check action plus battery-settings shortcut. Even with permissions, delivery is **best-effort** on restrictive OEMs.
