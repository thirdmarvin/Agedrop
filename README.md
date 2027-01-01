# AgeDrop

**Keep your buddy alive. Drop your exercise age.**

Live app: **https://agedrop-app.cloud.run**

## Features
- **5 Cute Color-Themed Buddies:** Pulse (*Emerald Mint*), Mochi (*Peach Coral*), Pebble (*Ocean Teal*), Pip (*Sunny Amber*), and Boba (*Berry Violet*), each with live vitality mood animations (*Day-1 Ready, Thriving, Steady, Tired, Critical*).
- **60fps Articulated Exercise Demos:** 11 real-time inverse-kinematics follow-along animations with live form cues, pace controls (`0.75×` / `1×` / `1.25×`), joint-friendly Easy-Mod switching, Buddy Coach cheers, and optional sound cues.
- **Age-Fair Benchmarks & Exercise Age:** Calculates Exercise Age fairly against your age bracket across Cardio, Strength, Mobility & Balance, and Habits.
- **Unlimited Overdrive Quests & Custom Tasks:** Infinite rotating micro-quests plus repeatable custom workouts with XP progression.
- **Privacy-First Viral Sharing:** Age Privacy Mode is **ON by default** (`🔒`), sharing your relative AgeDrop (`-6 AgeDrop`) as 9:16 Story or 4:5 Feed PNG cards and 1v1 Friend Challenge links for TikTok, Instagram, and Facebook without exposing your real age.
- **Google Sign-In & Real-Time Cloud Sync:** Powered by Firebase Authentication (Google Sign-In) and Firestore Enterprise (`agedrop-db`) with least-privilege owner-only security rules (`firestore.rules`).

## Project Structure
- `index.html` — Warm White (default) / Dark theme UI, splash preloader, onboarding, and tabs
- `src/main.js` — App state, 5 animated SVG buddies, 60fps kinematic demo engine, viral card canvas exporter, and Firestore sync
- `src/firebase.js` — Firebase Web SDK initialization, Google Sign-In popup + fallback guard, and structured error handling
- `server.js` — Lightweight Express static server for local & Google Cloud Run deployment
- `firestore.rules` & `firebase-blueprint.json` — Least-privilege Firestore security rules and data schema

## Run Locally
```bash
npm install
npm run build
npm start
```
Then open `http://localhost:8080`.
