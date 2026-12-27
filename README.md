# 📱 ScrollMeter Mobile

> **Privacy-first Android & iOS companion app to track short-form video consumption across YouTube Shorts, Instagram Reels, TikTok, and Facebook Reels — featuring live floating reel overlays, career-goal nudges, and uninstall-proof local storage.**

[![Expo SDK](https://img.shields.io/badge/Expo-SDK%2058-000020?logo=expo&logoColor=white)](https://expo.dev/)
[![CI](https://github.com/Tawhide16/scrollmeter-mobile/actions/workflows/ci.yml/badge.svg)](https://github.com/Tawhide16/scrollmeter-mobile/actions/workflows/ci.yml)
[![React Native](https://img.shields.io/badge/React%20Native-0.88-61DAFB?logo=react&logoColor=black)](https://reactnative.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-6.0-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Android APK](https://img.shields.io/badge/Android-EAS%20Preview%20APK-3DDC84?logo=android&logoColor=white)](https://expo.dev/)
[![License: MIT](https://img.shields.io/badge/License-MIT-72f534.svg)](LICENSE)

---

## 🌟 Overview

**ScrollMeter Mobile** brings the [ScrollMeter](https://github.com/Tawhide16/scrollmeter) digital wellbeing experience to your smartphone. Designed with a sleek **dark-emerald & neon-lime (`#101511` / `#72f534`)** interface, it helps you break mindless endless-scrolling loops and redirect lost minutes toward your real-world career and learning goals.

All data stays **100% local on your device** — zero cloud accounts, zero telemetry, and optional folder-based persistence that survives even if you uninstall the app.

---

## ✨ Key Features

- 🎯 **Career & Micro-Habit Goal Onboarding**:
  - Set your **Career Ambition**, **Skill to Build** (e.g., *Learn English*), and **Quick Micro-Habit** on first launch.
  - Automatically triggers a personalized push notification when scrolling crosses **30m / 40m / 60m**:
    > *"⏱️ 30m Lost Scrolling — Reclaim Your Time! Instead, you can Learn English for 30 minutes right now!"*
- 🟢 **Live Floating Overlay Counter (Instagram, YouTube, TikTok & Facebook)**:
  - Custom native Android Kotlin `AccessibilityService` + `WindowManager` overlay (`plugins/withAndroidUsageTracker.js`).
  - Displays a live `▶` counter pill at the top of your screen while scrolling Reels/Shorts inside **Facebook**, **Facebook Lite**, **Instagram**, **YouTube**, or **TikTok**.
- 💾 **Device Vault (Survives App Uninstall)**:
  - Uses Android's **Storage Access Framework (SAF)** to auto-save `scrollmeter-device-vault.json` into a phone folder of your choice (`Documents` / `Downloads`).
  - Reinstalling the app lets you restore all history, goals, and settings in one tap.
- 📊 **Deep Attention & Burnout Analytics**:
  - **Today / 7-Day / 30-Day** breakdowns with **Hours Lost** & productive equivalents (podcasts, book pages, workouts).
  - **Burnout Risk Assessment** (0–100 score factoring late-night 11PM–5AM doomscrolling & rapid switching).
  - **Platform Parity Ratio**, **Session Pace**, **Creator Diversity Index**, and **24-Hour Doomscrolling Heatmap**.
  - **Time-of-Day Filter Chips** (Morning, Afternoon, Evening, Night) in the chronological Video Log.
- 🎮 **Interactive Feed Simulator**:
  - Built-in vertical short-form simulator for YouTube, Instagram, TikTok, and Facebook with `1x/2x/4x` speed, auto-scroll, and a **+ Add Reel** custom creator modal.
- 🔔 **Scheduled Push Notifications**:
  - Local **Daily Wellbeing Report** (`21:00`) and **Night-Owl Mode** guardrail (`23:00`) via `expo-notifications`.
- 🔄 **In-App Update Checker**:
  - Built-in OTA (`expo-updates`) and GitHub Releases APK update banner so users are notified whenever a new version ships.

---

## 🏗️ Architecture

```mermaid
flowchart TD
    subgraph AndroidNative ["Android Native Layer (Kotlin Config Plugin)"]
        AS[ScrollMeterAccessibilityService] -->|TYPE_VIEW_SCROLLED| OV[Floating Top Pill Overlay]
        AS -->|SharedPreferences| NM[ScrollMeterUsageModule]
        USM[UsageStatsManager] --> NM
    end

    subgraph ReactNativeApp ["React Native + Expo (TypeScript)"]
        NM -->|Native Bridge| UI[5-Tab Mobile UI]
        UI --> AN[Analytics & Burnout Engine]
        UI --> NOTIF[Expo Local Notifications]
        UI --> STORE[AsyncStorage + SAF Device Vault]
        UI --> UPD[OTA & GitHub Release Updater]
    end
```

| Layer | Technology |
|---|---|
| **Framework** | React Native 0.88 + Expo SDK 58 |
| **Language** | TypeScript (Strict Mode) |
| **Local Storage** | `@react-native-async-storage/async-storage` + Android SAF Vault |
| **Native Android** | Custom Kotlin `UsageStatsManager` + `AccessibilityService` + `WindowManager` |
| **Notifications** | `expo-notifications` |
| **Updates** | `expo-updates` + GitHub Releases API |
| **Icons & Graphics** | `lucide-react-native` + `react-native-svg` |

---

## 🚀 Quick Start (Local Development)

```bash
# 1. Clone the repository
git clone https://github.com/Tawhide16/scrollmeter-mobile.git
cd scrollmeter-mobile

# 2. Install dependencies
npm install

# 3. Start Expo Dev Server (scan QR with Expo Go)
npm start

# Or launch Web Preview
npm run web
```

---

## 📦 Building a Standalone Android APK (EAS)

The native **Live Overlay**, **Accessibility Reel Counter**, and **Android OS Usage Access** require a standalone APK or Development Build:

```bash
npm install -g eas-cli
eas login
eas build -p android --profile preview
```

### Enabling Live Tracking on Android
1. Open **ScrollMeter → Settings → Live Overlay & App Tracking (IG/YT/FB)**.
2. Enable **1. Top Overlay** (*Display over other apps*).
3. Enable **2. Reel Counter** (*Accessibility → Installed apps → ScrollMeter*).
   - *Android 13–15 note:* If Accessibility is grayed out (*"Restricted setting"*), open **Phone Settings → Apps → ScrollMeter → ⋮ → Allow restricted settings**, then enable Accessibility.
4. Enable **3. Usage Access** (*Permit usage access*).

---

## 🧪 Testing & Typechecking

```bash
# Run unit tests (analytics, burnout risk, export & schema validation)
npm test

# TypeScript strict check
npm run lint
```

---

## 📄 License

MIT © [Tawhide16](https://github.com/Tawhide16)
