# 📱 ScrollMeter Mobile (React Native + Expo)

Privacy-conscious mobile companion and short-form video tracker built with **React Native**, **Expo**, and **TypeScript**, faithfully porting the **ScrollMeter** dark-emerald & neon-lime design system (`#101511`, `#172219`, `#72f534`).

## ✨ Features

- **Overview Dashboard**: Daily Shorts/Reels count, active platform grid, 7-day trend bar chart, top creators preview, recent activity, Mindful Streaks & Milestones, and Daily Report toggle.
- **Attention & History**:
  - **Analytics**: Today / 7 Days / 30 Days breakdown, Hours Lost & Equivalent Productive Activities, **Burnout Risk Assessment**, **Session Velocity**, **Platform Parity Ratio**, and **24h Doomscrolling Heatmap**.
  - **Video Log**: Search, platform filter chips, **Time-of-Day filter chips** (Morning, Afternoon, Evening, Night), grouped daily log with delete & clear-all controls.
- **Interactive Feed Simulator**: Vertical short-form simulator for YouTube Shorts, Instagram Reels, TikTok, and Facebook Reels with playback speed (`1x/2x/4x`), auto-scroll, threshold detection, and **+ Add Reel** custom creator modal.
- **Creators Leaderboard**: Creator Diversity Index score + searchable creator rankings.
- **Local-First Settings & Backups**: `AsyncStorage` persistence (zero cloud sync), Night-Owl Mode guardrail, retention policy, native Share-sheet export (JSON, CSV, Markdown), and schema-validated JSON import.

## 🚀 Running on Your Mobile Phone

1. Install **Expo Go** from the Google Play Store (Android) or Apple App Store (iOS).
2. Start the Expo dev server:
   ```bash
   cd scrollmeter-mobile
   npm start
   ```
3. Scan the QR code in your terminal with **Expo Go** (Android) or the **Camera app** (iOS).

## 🌐 Web Preview

```bash
npm run web
```

## 📦 Building a Standalone Android APK / iOS App

1. Install EAS CLI: `npm install -g eas-cli`
2. Log in: `eas login`
3. Build Android APK: `eas build -p android --profile preview`
