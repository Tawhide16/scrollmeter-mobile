# ScrollMeter Mobile — Engineering & Testing Learnings

This document records verified technical lessons, pitfalls, and architecture patterns discovered while building, testing, and shipping **ScrollMeter Mobile** (`scrollmeter-mobile`), so future updates can be built faster and more reliably.

---

## 1. Expo Config Plugins & Native Android Modules

- **Register every custom `ReactPackage` in `MainApplication.kt`:**
  - Writing `ScrollMeterUsageModule.kt` / `ScrollMeterUsagePackage.kt` via `withDangerousMod` is **not enough**. You must also use `withMainApplication` from `@expo/config-plugins` to inject `add(ScrollMeterUsagePackage())` and `add(GoalAlarmPackage())` inside `PackageList(this).packages.apply { ... }`.
  - *Symptom if missed:* `NativeModules.ScrollMeterUsage` is `undefined` even inside a standalone EAS `.apk`, causing permission buttons to silently fail or show the "Build an Android APK" fallback message.
- **Always run a local prebuild check before EAS cloud builds:**
  - Run `EXPO_NO_TELEMETRY=1 npx expo prebuild --platform android --no-install --clean` to catch Babel/syntax errors in `plugins/*.js` (e.g. stray backticks in Kotlin template strings) and verify `AndroidManifest.xml` + `MainApplication.kt` locally in ~15 seconds instead of waiting 5+ minutes for an EAS build to fail.
  - Delete the generated `android/` directory afterward if using Expo CNG (Continuous Native Generation) so EAS builds cleanly from `app.json` + `plugins/`.

---

## 2. Exact Alarms, Lock-Screen Call UI & Boot Persistence

- **Incoming Call Screen on Locked vs Unlocked Phones:**
  - Use `AlarmManager.setExactAndAllowWhileIdle` for `Important` tasks.
  - Post a `Notification.CATEGORY_CALL` notification with `setFullScreenIntent(fullScreenPendingIntent, true)` plus `Receive` and `Cut` `BroadcastReceiver` action buttons:
    - **When locked:** Android automatically launches `GoalCallActivity` (`android:showWhenLocked="true"`, `android:turnScreenOn="true"`, `android:launchMode="singleInstance"`).
    - **When unlocked:** Android shows a heads-up call notification at the top with **Receive** and **Cut** buttons.
- **Shared Audio Lifecycle (`GoalCallAudioPlayer`):**
  - Keep ringtone, vibrator, `MediaPlayer` (custom voice), and `TextToSpeech` (default offline voice) in a single Kotlin singleton (`GoalCallAudioPlayer`) so pressing **Cut** or **Receive** from either the notification action or the full-screen Activity cleanly stops the ringtone without overlap.
- **Reboot Survival (`GoalBootReceiver`):**
  - Android clears all `AlarmManager` alarms on device reboot. Persist pending alarms in `Context.MODE_PRIVATE` `SharedPreferences` (`scrollmeter_goal_alarms`) and reschedule future alarms in `GoalBootReceiver` (`BOOT_COMPLETED`, `LOCKED_BOOT_COMPLETED`, `MY_PACKAGE_REPLACED`).
- **OEM Restrictions (Xiaomi / Oppo / Vivo / Realme) & Force Stop:**
  - Even with `SCHEDULE_EXACT_ALARM` and `USE_FULL_SCREEN_INTENT`, Chinese OEM battery savers can block background alarms unless Battery Optimization is set to **No restrictions** and **Autostart** is enabled.
  - If a user manually taps **Force stop** in Android Settings, Android blocks all broadcasts/alarms until the user opens the app again. Always surface this clearly in the in-app guide.

---

## 3. Data Privacy & Storage Boundaries

- **App-Private Goal & Voice Storage:**
  - Store `GoalTask` records in `AsyncStorage` and copy recorded/picked audio files into `FileSystem.documentDirectory + 'goal_voices/'`. Clean up old audio files whenever a task's voice is replaced or the task is deleted.
- **Disable Google Cloud Backup:**
  - Set `android:allowBackup="false"`, `android:fullBackupContent="false"`, and `tools:replace="android:allowBackup"` in `AndroidManifest.xml` so private tasks and voice recordings are never uploaded to Google Backup and are cleanly wiped on uninstall.
- **Opt-In Uninstall-Proof Vault:**
  - Keep ScrollMeter's optional `Device Vault` (`device-vault.ts` via Android `StorageAccessFramework`) strictly opt-in and separate from app-private Goal/Voice data.

---

## 4. Testing, TypeScript & Metro Bundling

- **Keep Node-testable utilities free of `react-native` imports:**
  - `tsx --test` uses `esbuild`, which fails on `react-native/index.js` due to Flow `import typeof` syntax.
  - *Pattern:* Extract pure logic (like `computeGoalTriggerTime` and `formatTimeDisplay` in `src/utils/goal-time.ts`, `analytics.ts`, `export-helpers.ts`) into standalone files with zero `react-native` / `expo-*` imports so unit tests run in <1s in Node and GitHub Actions CI.
- **TypeScript Config (`tsconfig.json`):**
  - Include `"types": ["node"]` (for `node:test` / `node:assert/strict`) and `"exclude": ["node_modules", "dist", "plugins"]` to avoid TypeScript stack overflows on generated Metro bundles.
- **Sandbox & Telemetry:**
  - On Windows/restricted environments, set `EXPO_NO_TELEMETRY=1` before running `npx expo export` or `npx expo prebuild` so Expo CLI doesn't fail writing to `%USERPROFILE%\.expo\state.json`.
- **Previewing Changes Fast:**
  - Test UI, layouts, goals, and analytics in seconds with `npm run web` or **Expo Go** (`npm start`). Only rebuild an `.apk` with `eas build -p android --profile preview` when changing native Kotlin code (`plugins/*.js`) or `app.json` permissions.
