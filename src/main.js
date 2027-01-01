import {
  auth,
  db,
  OperationType,
  handleFirestoreError,
  signInWithGoogleSafe,
  signOut,
  onAuthStateChanged,
  doc,
  getDoc,
  setDoc,
  updateDoc,
  addDoc,
  deleteDoc,
  collection,
  query,
  where,
  onSnapshot,
  serverTimestamp
} from "./firebase.js";

/* =========================================
   STATE, ENDLESS QUEST DECK & DEFAULT DATA
========================================= */

// Strict HTML escaping helper to prevent Stored/DOM XSS across all dynamic text
function escapeHTML(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

// 5 Cute Avatars — each with its own signature color theme (Warm White + Dark Mode)
const AVATAR_CATALOG = {
  pulse: {
    id: "pulse",
    name: "Pulse",
    species: "Sprout",
    colorName: "Emerald Mint",
    lightAccent: "#059669",
    darkAccent: "#00e6a8",
    lightSoft: "rgba(5, 150, 105, 0.11)",
    darkSoft: "rgba(0, 230, 168, 0.15)",
    lightGlow: "rgba(5, 150, 105, 0.25)",
    darkGlow: "rgba(0, 230, 168, 0.36)",
    lightBgGlow: "#e3f9f1",
    darkBgGlow: "#0e2a29",
    darkInk: "#041310",
    belly: "#ecfdf5",
    accent2: "#34d399"
  },
  mochi: {
    id: "mochi",
    name: "Mochi",
    species: "Shiba Cat",
    colorName: "Peach Coral",
    lightAccent: "#e1495c",
    darkAccent: "#ff6b7a",
    lightSoft: "rgba(225, 73, 92, 0.11)",
    darkSoft: "rgba(255, 107, 122, 0.15)",
    lightGlow: "rgba(225, 73, 92, 0.24)",
    darkGlow: "rgba(255, 107, 122, 0.36)",
    lightBgGlow: "#ffe9ec",
    darkBgGlow: "#2c121b",
    darkInk: "#1d060b",
    belly: "#fff5f5",
    accent2: "#fda4af"
  },
  pebble: {
    id: "pebble",
    name: "Pebble",
    species: "Tortoise",
    colorName: "Ocean Teal",
    lightAccent: "#0d9488",
    darkAccent: "#2dd4bf",
    lightSoft: "rgba(13, 148, 136, 0.11)",
    darkSoft: "rgba(45, 212, 191, 0.15)",
    lightGlow: "rgba(13, 148, 136, 0.25)",
    darkGlow: "rgba(45, 212, 191, 0.36)",
    lightBgGlow: "#dff7f6",
    darkBgGlow: "#0c2529",
    darkInk: "#041615",
    belly: "#f0fdfa",
    accent2: "#115e59"
  },
  pip: {
    id: "pip",
    name: "Pip",
    species: "Cloud Chick",
    colorName: "Sunny Amber",
    lightAccent: "#d97706",
    darkAccent: "#fbbf24",
    lightSoft: "rgba(217, 119, 6, 0.12)",
    darkSoft: "rgba(251, 191, 36, 0.15)",
    lightGlow: "rgba(217, 119, 6, 0.24)",
    darkGlow: "rgba(251, 191, 36, 0.34)",
    lightBgGlow: "#fef4dc",
    darkBgGlow: "#2b200d",
    darkInk: "#1c1102",
    belly: "#fffbeb",
    accent2: "#f97316"
  },
  boba: {
    id: "boba",
    name: "Boba",
    species: "Panda Cub",
    colorName: "Berry Violet",
    lightAccent: "#7c3aed",
    darkAccent: "#a78bfa",
    lightSoft: "rgba(124, 58, 237, 0.11)",
    darkSoft: "rgba(167, 139, 250, 0.16)",
    lightGlow: "rgba(124, 58, 237, 0.24)",
    darkGlow: "rgba(167, 139, 250, 0.36)",
    lightBgGlow: "#f1eaff",
    darkBgGlow: "#1e1535",
    darkInk: "#140826",
    belly: "#f5f3ff",
    accent2: "#4c1d95"
  }
};
const AVATAR_LIST = Object.values(AVATAR_CATALOG);

function getActiveAvatar(overrideId) {
  const id = overrideId || (state && state.avatarId) || "pulse";
  return AVATAR_CATALOG[id] || AVATAR_CATALOG.pulse;
}

const TASK_VARIANTS = {
  cardio: [
    { name: "Brisk Move (22 min)", sub: "Cardio • Outdoor or brisk walk", heatSub: "Cardio • Indoor mall or AC treadmill walk", anim: "walk", sec: 60 },
    { name: "Easy Cycling / Swim (20 min)", sub: "Cardio • Joint-friendly steady pace", heatSub: "Cardio • Indoor stationary bike or pool swim", anim: "walk", sec: 60 },
    { name: "Stair & Step Burst (15 min)", sub: "Cardio • Light intervals to lift heart rate", heatSub: "Cardio • Air-conditioned indoor stairs or marching", anim: "walk", sec: 45 }
  ],
  strength: [
    { name: "Resistance & Strength", sub: "Strength • 20 min core lifts or bodyweight", anim: "pushup", sec: 45 },
    { name: "Push, Squat & Carry (15 min)", sub: "Strength • 3 easy rounds at home", anim: "squat", sec: 45 },
    { name: "Grip & Posture Circuit (12 min)", sub: "Strength • Bands, dumbbells, or wall push-ups", anim: "hang", sec: 30 }
  ],
  mobility: [
    { name: "Balance & Mobility (5 min)", sub: "Mobility • Single-leg stand & stretch", anim: "balance", sec: 30 },
    { name: "Hip & Spine Unwind (6 min)", sub: "Mobility • Floor sitting-rising & gentle twists", anim: "srt", sec: 45 },
    { name: "Desk Reset Stretch (5 min)", sub: "Mobility • Neck, shoulders, ankles & balance", anim: "stretch", sec: 30 }
  ],
  habits: [
    { name: "Sleep & Protein Check", sub: "Habits • Consistent bedtime & protein hit", anim: "breathe", sec: 45 },
    { name: "Hydration & Wind-Down", sub: "Habits • 2L+ water & screens off 20 min early", anim: "breathe", sec: 45 },
    { name: "Sunlight & Recovery", sub: "Habits • Morning daylight & 7+ hours sleep", anim: "breathe", sec: 45 }
  ]
};

// Endless rotating micro-quest pool for high-momentum / addictive users
const ENDLESS_QUEST_POOL = [
  { title: "15 Clean Push-Ups Blitz", cat: "Strength", xp: 20, heatTitle: "15 Clean Push-Ups Blitz (AC Indoor)", anim: "pushup", sec: 45 },
  { title: "10-Min Brisk Walk (+1,000 Steps)", cat: "Cardio", xp: 20, heatTitle: "10-Min Indoor Mall / Treadmill Walk", anim: "walk", sec: 60 },
  { title: "60-Sec Wall Sit Burn", cat: "Strength", xp: 25, anim: "wallsit", sec: 60 },
  { title: "2-Min Deep Squat & Hip Opener", cat: "Mobility", xp: 15, anim: "squat", sec: 60 },
  { title: "30-Sec Dead Hang or Towel Grip", cat: "Strength", xp: 20, anim: "hang", sec: 30 },
  { title: "45-Sec Plank Hold", cat: "Strength", xp: 20, anim: "plank", sec: 45 },
  { title: "10 Floor Sitting-Rising Reps", cat: "Mobility", xp: 20, anim: "srt", sec: 45 },
  { title: "50 Standing Calf Raises", cat: "Strength", xp: 15, anim: "calf", sec: 45 },
  { title: "250ml Water + 10 Deep Breaths", cat: "Habits", xp: 15, anim: "breathe", sec: 45 },
  { title: "3 Flights of Stairs Power Climb", cat: "Cardio", xp: 25, heatTitle: "3 Indoor Stair Flights Climb", anim: "walk", sec: 45 },
  { title: "20 Bodyweight Air Squats", cat: "Strength", xp: 20, anim: "squat", sec: 45 },
  { title: "20-Sec One-Leg Balance (Each Side)", cat: "Mobility", xp: 20, anim: "balance", sec: 40 },
  { title: "5-Min Post-Meal Walk", cat: "Cardio", xp: 15, heatTitle: "5-Min Indoor Post-Meal Pace", anim: "walk", sec: 60 },
  { title: "30g High-Protein Meal / Snack", cat: "Habits", xp: 20, anim: "breathe", sec: 30 },
  { title: "3-Min Shoulder & Neck Desk Unwind", cat: "Mobility", xp: 15, anim: "stretch", sec: 45 },
  { title: "20 Jumping Jacks or High Knees", cat: "Cardio", xp: 20, anim: "walk", sec: 30 },
  { title: "15 Chair Stand-Ups (Fast Tempo)", cat: "Strength", xp: 20, anim: "squat", sec: 30 },
  { title: "Zero-Sugar Drink Swap", cat: "Habits", xp: 15, anim: "breathe", sec: 30 }
];

const DEFAULT_STATE = {
  userName: "",
  petName: "Pulse",
  avatarId: "pulse",
  auth: {
    signedIn: false,
    method: "", // "google" | "password" | "guest"
    email: "",
    onboarded: false
  },
  xp: 0,
  age: 41,
  streak: 0,
  restShields: 1,
  heatMode: false,
  lightMode: true,
  hideAgeOnShare: true,
  shareFormat: "story",
  welcomeDismissed: false,
  weekHistory: [false, false, false, false, false, false, false],
  tasks: [
    { id: "cardio", variant: 0, pts: 30, done: false },
    { id: "strength", variant: 0, pts: 30, done: false },
    { id: "mobility", variant: 0, pts: 20, done: false },
    { id: "habits", variant: 0, pts: 20, done: false }
  ],
  activeQuestIndices: [0, 1, 2],
  questCursor: 3,
  customTasks: [], // { id, title, cat, xp, count }
  completedBonusLog: [], // { id, title, cat, xp, time }
  bench: {
    sex: "M",
    rhr: 58,
    hang: 50,
    pushups: 24,
    chair: 20,
    srt: 8.5,
    balance: 100,
    modMins: 120,
    vigMins: 30,
    strengthDays: 2,
    wthr: 0.48
  }
};

function cloneDefaultState() {
  return JSON.parse(JSON.stringify(DEFAULT_STATE));
}

let state = cloneDefaultState();
let currentUser = null;
let profileExistsInCloud = false;
let localWelcomeDone = false;
let simulatedCritical = false;
let profileSaveTimer = null;
let unsubProfile = null;
let unsubCustomTasks = null;
let unsubActivityLogs = null;
let activeChallenge = parseChallengeFromURL();
let toastTimer = null;
let activeModalCleanup = null;
let resetConfirmPending = false;
let resetConfirmTimer = null;

function buildProfilePayload(uid, includeCreatedAt = false) {
  const safeAvatar = AVATAR_CATALOG[state.avatarId] ? state.avatarId : "pulse";
  const safeShareFormat = state.shareFormat === "feed" ? "feed" : "story";
  const b = state.bench || DEFAULT_STATE.bench;
  const safeTasks = (Array.isArray(state.tasks) && state.tasks.length === 4 ? state.tasks : DEFAULT_STATE.tasks).map((t, idx) => ({
    id: String(t.id || DEFAULT_STATE.tasks[idx].id).slice(0, 16),
    variant: clamp(Math.round(Number(t.variant) || 0), 0, 2),
    pts: clamp(Math.round(Number(t.pts) || DEFAULT_STATE.tasks[idx].pts), 0, 40),
    done: Boolean(t.done)
  }));
  const safeWeek = (Array.isArray(state.weekHistory) && state.weekHistory.length === 7 ? state.weekHistory : DEFAULT_STATE.weekHistory).map(Boolean);
  const safeQuests = (Array.isArray(state.activeQuestIndices) && state.activeQuestIndices.length === 3 ? state.activeQuestIndices : [0, 1, 2])
    .map((n) => clamp(Math.round(Number(n) || 0), 0, ENDLESS_QUEST_POOL.length - 1));

  const payload = {
    uid,
    displayName: String(state.userName || "").trim().slice(0, 40),
    petName: (String(state.petName || "").trim() || getActiveAvatar(safeAvatar).name).slice(0, 24),
    avatarId: safeAvatar,
    xp: clamp(Math.round(Number(state.xp) || 0), 0, 1000000),
    age: clamp(Math.round(Number(state.age) || 41), 18, 95),
    streak: clamp(Math.round(Number(state.streak) || 0), 0, 10000),
    restShields: clamp(Math.round(Number(state.restShields) || 0), 0, 5),
    heatMode: Boolean(state.heatMode),
    lightMode: Boolean(state.lightMode),
    hideAgeOnShare: Boolean(state.hideAgeOnShare),
    shareFormat: safeShareFormat,
    welcomeDismissed: Boolean(state.welcomeDismissed),
    onboarded: Boolean(state.auth && state.auth.onboarded),
    weekHistory: safeWeek,
    tasks: safeTasks,
    activeQuestIndices: safeQuests,
    questCursor: clamp(Math.round(Number(state.questCursor) || 0), 0, 10000),
    bench: {
      sex: b.sex === "F" ? "F" : "M",
      rhr: clamp(Number(b.rhr) || 58, 35, 130),
      hang: clamp(Number(b.hang) || 50, 0, 300),
      pushups: clamp(Number(b.pushups) || 24, 0, 200),
      chair: clamp(Number(b.chair) || 20, 0, 80),
      srt: clamp(Number(b.srt) || 8.5, 0, 10),
      balance: clamp(Number(b.balance) || 100, 0, 100),
      modMins: clamp(Number(b.modMins) || 120, 0, 1500),
      vigMins: clamp(Number(b.vigMins) || 30, 0, 1000),
      strengthDays: clamp(Math.round(Number(b.strengthDays) || 2), 0, 7),
      wthr: clamp(Number(b.wthr) || 0.48, 0.3, 0.9)
    },
    updatedAt: serverTimestamp()
  };
  if (includeCreatedAt) {
    payload.createdAt = serverTimestamp();
  }
  return payload;
}

async function persistProfileNow() {
  const user = auth.currentUser;
  if (!user) return;
  const path = `profiles/${user.uid}`;
  const ref = doc(db, "profiles", user.uid);
  try {
    if (!profileExistsInCloud) {
      await setDoc(ref, buildProfilePayload(user.uid, true));
      profileExistsInCloud = true;
    } else {
      await updateDoc(ref, buildProfilePayload(user.uid, false));
    }
  } catch (err) {
    handleFirestoreError(err, profileExistsInCloud ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

function saveState(immediate = false) {
  if (!auth.currentUser) return;
  clearTimeout(profileSaveTimer);
  if (immediate) {
    persistProfileNow().catch(() => {
      showToast("Could not sync changes — please try again.");
    });
  } else {
    profileSaveTimer = setTimeout(() => {
      persistProfileNow().catch(() => {
        showToast("Could not sync changes — please try again.");
      });
    }, 280);
  }
}

async function ensureSignedIn(promptText = "Sign in with Google to save your progress") {
  if (auth.currentUser) return auth.currentUser;
  showToast(promptText);
  const res = await signInWithGoogleSafe();
  if (res.redirected) return null;
  if (res.user) {
    return res.user;
  }
  if (res.needsBrowser) {
    openAuthOverlay("creds", "Pop-up sign-in was blocked in this preview. Tap below to open AgeDrop in a browser tab and sign in with Google.", res.standaloneUrl);
  } else if (res.error) {
    openAuthOverlay("creds", "Sign-in was cancelled. Tap Sign in with Google to save your progress.");
  }
  return null;
}

function parseChallengeFromURL() {
  try {
    const params = new URLSearchParams(window.location.search);
    if (params.get("challenge") !== "1") return null;
    const from = (params.get("from") || "A friend").slice(0, 18);
    if (params.has("drop") && !params.has("age")) {
      const drop = clamp(parseInt(params.get("drop"), 10) || -5, -10, 10);
      return { from, age: null, exAge: null, diff: drop };
    }
    const age = clamp(parseInt(params.get("age"), 10) || 40, 18, 95);
    const exAge = clamp(parseInt(params.get("exAge"), 10) || 35, 18, 95);
    return { from, age, exAge, diff: exAge - age };
  } catch (e) {
    return null;
  }
}

function showToast(msg) {
  const el = document.getElementById("toast");
  el.textContent = msg;
  el.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove("show"), 2500);
}

/* =========================================
   HELPERS: CLAMP, LEVELS, ARCHETYPE & RANK
========================================= */
const clamp = (v, min, max) => Math.min(Math.max(v, min), max);

function plural(n, singular, pluralWord = singular + "s") {
  return `${n} ${Math.abs(n) === 1 ? singular : pluralWord}`;
}

function getPetStage(xp) {
  // Scales infinitely for addictive power users!
  const level = Math.max(1, Math.floor(xp / 100) + 1);
  const titles = ["Sprout", "Spark", "Aura", "Luminary", "Titan", "Apex", "Mythic", "Immortal"];
  const title = titles[Math.min(level - 1, titles.length - 1)];
  return { level, title };
}

function getAgeBracketLabel(age) {
  if (age < 30) return "20s";
  if (age < 40) return "30s";
  if (age < 50) return "40s";
  if (age < 60) return "50s";
  if (age < 70) return "60s";
  return "70+";
}

function getPercentileRank(totalScore) {
  if (totalScore >= 92) return 5;
  if (totalScore >= 85) return 10;
  if (totalScore >= 78) return 18;
  if (totalScore >= 70) return 28;
  if (totalScore >= 60) return 40;
  if (totalScore >= 50) return 50;
  return 65;
}

function getVitalityArchetype(benchRes) {
  const p = benchRes.pillars;
  const minPillar = Math.min(p.cardio, p.strength, p.mobility, p.habits);
  if (benchRes.total >= 86 && minPillar >= 75) {
    return { icon: "⚡", title: "Ageless All-Rounder" };
  }
  if (benchRes.total < 50) {
    return { icon: "🌅", title: "Rising Phoenix" };
  }
  const best = Object.entries(p).sort((a, b) => b[1] - a[1])[0][0];
  const map = {
    cardio: { icon: "💓", title: "Cardio Engine" },
    strength: { icon: "🛡️", title: "Iron Shield" },
    mobility: { icon: "⭐", title: "Balance Ninja" },
    habits: { icon: "🌿", title: "Recovery Master" }
  };
  return map[best];
}

function getThemeForScore(score, bonusCount, avatarOverrideId) {
  const av = getActiveAvatar(avatarOverrideId);
  const isLight = !!state.lightMode;
  const baseAccent = isLight ? av.lightAccent : av.darkAccent;
  const baseSoft = isLight ? av.lightSoft : av.darkSoft;
  const baseGlow = isLight ? av.lightGlow : av.darkGlow;
  const baseBgGlow = isLight ? av.lightBgGlow : av.darkBgGlow;
  const baseInk = isLight ? "#ffffff" : av.darkInk;

  if (score >= 100 && bonusCount > 0) {
    return {
      cls: "state-thriving",
      accent: baseAccent,
      soft: baseSoft,
      glow: isLight ? "rgba(245, 158, 11, 0.30)" : baseGlow,
      bgGlow: baseBgGlow,
      ink: baseInk,
      beat: "0.85s",
      label: `OVERDRIVE • ${bonusCount} BONUS DONE ⚡`,
      caption: "Overdrive unlocked! Share your AgeDrop badge & task streak to TikTok, Instagram, or Facebook."
    };
  }
  if (score >= 75) {
    return {
      cls: "state-thriving",
      accent: baseAccent,
      soft: baseSoft,
      glow: baseGlow,
      bgGlow: baseBgGlow,
      ink: baseInk,
      beat: "1.05s",
      label: "THRIVING • ON TRACK",
      caption: "Keep your buddy alive. Drop your exercise age. Crush Unlimited Quests to hit Overdrive!"
    };
  }
  if (score >= 50) {
    return {
      cls: "state-steady",
      accent: baseAccent,
      soft: baseSoft,
      glow: baseGlow,
      bgGlow: baseBgGlow,
      ink: baseInk,
      beat: "1.5s",
      label: "STEADY • KEEP MOVING",
      caption: "Steady progress! Tap one more daily habit to boost your buddy into Thriving mode."
    };
  }
  if (score >= 25) {
    return {
      cls: "state-tired",
      accent: isLight ? "#d97706" : "#f59e0b",
      soft: isLight ? "rgba(217, 119, 6, 0.13)" : "rgba(245, 158, 11, 0.15)",
      glow: isLight ? "rgba(217, 119, 6, 0.24)" : "rgba(245, 158, 11, 0.32)",
      bgGlow: isLight ? "#fef3c7" : "#261a08",
      ink: isLight ? "#ffffff" : "#1c1102",
      beat: "2.2s",
      label: "LOW BATTERY • TIRED",
      caption: "Your buddy is getting sleepy! A quick 5-minute balance check or indoor walk perks them right up."
    };
  }
  if (score === 0 && !simulatedCritical && state.streak === 0 && bonusCount === 0) {
    return {
      cls: "state-steady",
      accent: baseAccent,
      soft: baseSoft,
      glow: baseGlow,
      bgGlow: baseBgGlow,
      ink: baseInk,
      beat: "1.35s",
      label: "DAY 1 • READY TO START",
      caption: "Tap ▶ on any habit below for a 30-second animated demo, or check off Habit #1 to wake up your buddy!"
    };
  }
  return {
    cls: "state-critical",
    accent: isLight ? "#e11d48" : "#ff4d6d",
    soft: isLight ? "rgba(225, 29, 72, 0.12)" : "rgba(255, 77, 109, 0.15)",
    glow: isLight ? "rgba(225, 29, 72, 0.24)" : "rgba(255, 77, 109, 0.34)",
    bgGlow: isLight ? "#ffe4e6" : "#2b0d17",
    ink: isLight ? "#ffffff" : "#1c050a",
    beat: "3.0s",
    label: "CRITICAL • REVIVE NEEDED",
    caption: "Low-battery alert! Tap any single habit below to revive your buddy with an instant energy burst."
  };
}

function launchConfetti() {
  const layer = document.getElementById("confettiLayer");
  layer.innerHTML = "";
  const av = getActiveAvatar();
  const colors = [av.lightAccent, av.darkAccent, "#38bdf8", "#f59e0b", "#ff7aa2", "#ffffff"];
  for (let i = 0; i < 22; i++) {
    const dot = document.createElement("span");
    dot.className = "confetti-dot";
    const angle = (Math.PI * 2 * i) / 22 + (Math.random() * 0.25);
    const dist = 65 + Math.random() * 90;
    dot.style.left = "50%";
    dot.style.top = "45%";
    dot.style.background = colors[i % colors.length];
    dot.style.setProperty("--tx", `${Math.cos(angle) * dist}px`);
    dot.style.setProperty("--ty", `${Math.sin(angle) * dist - 20}px`);
    dot.style.setProperty("--rot", `${Math.round(Math.random() * 360)}deg`);
    layer.appendChild(dot);
  }
  setTimeout(() => { layer.innerHTML = ""; }, 1050);
}

/* =========================================
   5 CUTE ANIMATED COLOR-THEMED BUDDIES SVG
========================================= */
function buildMascotSVG(score, idSuffix, avatarOverrideId) {
  const av = getActiveAvatar(avatarOverrideId);
  const t = getThemeForScore(score, state.completedBonusLog.length, av.id);
  const isDayOneReady = score === 0 && !simulatedCritical && state.streak === 0 && state.completedBonusLog.length === 0;
  const bodyCol = (score >= 50 || isDayOneReady) ? (state.lightMode ? av.lightAccent : av.darkAccent) : t.accent;
  const isThriving = score >= 75;
  const isSteady = (score >= 50 && score < 75) || isDayOneReady;
  const isTired = score >= 25 && score < 50;

  // Eyes (with Boba panda eye patches!)
  const pandaPatches = av.id === "boba"
    ? `<ellipse cx="76" cy="80" rx="14" ry="13" transform="rotate(-12 76 80)" fill="${av.accent2}" opacity="0.42"/>
       <ellipse cx="116" cy="80" rx="14" ry="13" transform="rotate(12 116 80)" fill="${av.accent2}" opacity="0.42"/>`
    : "";

  let eyesMarkup = "";
  if (isThriving || isSteady) {
    eyesMarkup = `
      ${pandaPatches}
      <g class="eyes-open">
        <ellipse cx="77" cy="79" rx="9" ry="10.5" fill="#0c1b29"/>
        <ellipse cx="115" cy="79" rx="9" ry="10.5" fill="#0c1b29"/>
        <circle cx="80" cy="75" r="3.4" fill="#ffffff"/>
        <circle cx="118" cy="75" r="3.4" fill="#ffffff"/>
        <circle cx="74" cy="83" r="1.4" fill="#ffffff" opacity="0.82"/>
        <circle cx="112" cy="83" r="1.4" fill="#ffffff" opacity="0.82"/>
      </g>
    `;
  } else if (isTired) {
    eyesMarkup = `
      ${pandaPatches}
      <g>
        <path d="M68 80 Q77 75 86 80" fill="none" stroke="#1e1b18" stroke-width="4" stroke-linecap="round"/>
        <path d="M106 80 Q115 75 124 80" fill="none" stroke="#1e1b18" stroke-width="4" stroke-linecap="round"/>
        <circle cx="77" cy="83" r="3" fill="#1e1b18"/>
        <circle cx="115" cy="83" r="3" fill="#1e1b18"/>
      </g>
    `;
  } else {
    eyesMarkup = `
      ${pandaPatches}
      <g>
        <path d="M71 74 L83 84 M83 74 L71 84" stroke="#2d0f16" stroke-width="3.6" stroke-linecap="round"/>
        <path d="M109 74 L121 84 M121 74 L109 84" stroke="#2d0f16" stroke-width="3.6" stroke-linecap="round"/>
      </g>
    `;
  }

  // Species-specific mouth / beak / whiskers
  let mouthMarkup = "";
  if (av.id === "pip") {
    mouthMarkup = isThriving
      ? `<path d="M89 89 L96 99 L103 89 Z" fill="#f97316" stroke="#c2410c" stroke-width="1.4" stroke-linejoin="round"/>
         <path d="M92 94 Q96 99 100 94" fill="#fb7185"/>`
      : `<path d="M90 90 L96 96 L102 90 Z" fill="#f97316" stroke="#c2410c" stroke-width="1.4" stroke-linejoin="round"/>`;
  } else if (av.id === "mochi") {
    const whiskers = `
      <path d="M48 86 L61 88 M49 94 L61 93 M144 86 L131 88 M143 94 L131 93" stroke="#0c1b29" stroke-width="2" stroke-linecap="round" opacity="0.45"/>
      <ellipse cx="96" cy="88" rx="4" ry="2.8" fill="#0c1b29"/>
    `;
    mouthMarkup = isThriving
      ? `${whiskers}<path d="M87 95 Q91.5 101 96 94 Q100.5 101 105 95" fill="none" stroke="#0c1b29" stroke-width="3.2" stroke-linecap="round"/>`
      : `${whiskers}<path d="M89 96 Q96 92 103 96" fill="none" stroke="#0c1b29" stroke-width="3" stroke-linecap="round"/>`;
  } else if (isThriving) {
    mouthMarkup = `<path d="M84 94 Q96 107 108 94 Z" fill="#0c1b29"/><path d="M90 99 Q96 104 102 99" fill="#ff8fab"/>`;
  } else if (isSteady) {
    mouthMarkup = `<path d="M87 95 Q96 102 105 95" fill="none" stroke="#0c1b29" stroke-width="3.5" stroke-linecap="round"/>`;
  } else if (isTired) {
    mouthMarkup = `<path d="M88 98 Q96 94 104 98" fill="none" stroke="#1e1b18" stroke-width="3.5" stroke-linecap="round"/>`;
  } else {
    mouthMarkup = `<path d="M87 101 Q96 92 105 101" fill="none" stroke="#2d0f16" stroke-width="3.5" stroke-linecap="round"/>`;
  }

  // Species-specific silhouette accessories (behind & on head)
  let backLayer = "";
  let headTopLayer = "";
  if (av.id === "mochi") {
    // Cute pointy shiba/cat ears!
    headTopLayer = `
      <path d="M56 64 L52 32 L80 48 Z" fill="${bodyCol}" stroke="${bodyCol}" stroke-width="4" stroke-linejoin="round"/>
      <path d="M59 58 L57 40 L73 49 Z" fill="#fecdd3" opacity="0.9"/>
      <path d="M136 64 L140 32 L112 48 Z" fill="${bodyCol}" stroke="${bodyCol}" stroke-width="4" stroke-linejoin="round"/>
      <path d="M133 58 L135 40 L119 49 Z" fill="#fecdd3" opacity="0.9"/>
    `;
  } else if (av.id === "pebble") {
    // Zen baby tortoise shell dome peeking behind shoulders!
    backLayer = `
      <path d="M40 124 C36 74, 62 46, 96 46 C130 46, 156 74, 152 124 C146 144, 126 154, 96 154 C66 154, 46 144, 40 124 Z" fill="${av.accent2}" opacity="0.88"/>
      <path d="M46 116 C48 80, 70 58, 96 58 C122 58, 144 80, 146 116" fill="none" stroke="#99f6e4" stroke-width="2.5" stroke-dasharray="6 6" opacity="0.5"/>
    `;
    headTopLayer = `<circle cx="96" cy="40" r="5" fill="${av.accent2}" opacity="0.35"/>`;
  } else if (av.id === "pip") {
    // Fluffy cloud-chick top feather tuft!
    headTopLayer = `
      <path d="M96 42 C88 22, 78 24, 86 42 Z" fill="${bodyCol}"/>
      <path d="M96 42 C96 18, 108 18, 103 42 Z" fill="${bodyCol}"/>
      <path d="M102 43 C112 27, 120 33, 108 45 Z" fill="${bodyCol}" opacity="0.88"/>
    `;
  } else if (av.id === "boba") {
    // Cozy round panda/bear ears!
    headTopLayer = `
      <circle cx="62" cy="48" r="16" fill="${av.accent2}"/>
      <circle cx="62" cy="48" r="8.5" fill="#ddd6fe" opacity="0.85"/>
      <circle cx="130" cy="48" r="16" fill="${av.accent2}"/>
      <circle cx="130" cy="48" r="8.5" fill="#ddd6fe" opacity="0.85"/>
    `;
  } else {
    // Pulse: cute twin sprout leaves!
    headTopLayer = `
      <path d="M96 42 C90 22, 74 20, 78 36 C82 46, 92 46, 96 44 Z" fill="${bodyCol}" opacity="0.95"/>
      <path d="M96 42 C102 20, 120 22, 112 38 C108 46, 100 46, 96 44 Z" fill="${bodyCol}" opacity="0.78"/>
    `;
  }

  const armRightPath = av.id === "pip"
    ? (isThriving ? "M138 98 C160 76, 166 94, 146 116 Z" : "M138 106 C158 112, 156 128, 138 124 Z")
    : (isThriving
        ? "M130 104 C146 92, 152 78, 146 70 C140 66, 134 74, 128 94"
        : isSteady
          ? "M130 106 C146 108, 150 120, 144 128 C138 132, 130 124, 127 114"
          : "M130 112 C142 122, 142 134, 136 138 C130 140, 126 130, 125 120");

  const armLeftPath = av.id === "pip"
    ? (isThriving ? "M54 98 C32 76, 26 94, 46 116 Z" : "M54 106 C34 112, 36 128, 54 124 Z")
    : (isThriving
        ? "M62 104 C48 98, 44 114, 52 122 C58 126, 65 118, 66 110"
        : "M62 110 C50 118, 48 132, 54 136 C60 138, 66 128, 67 118");

  const sparkleOpacity = isThriving ? 1 : isSteady ? 0.55 : 0;
  const petStage = getPetStage(state.xp);
  const crownMarkup = petStage.level >= 3
    ? `<path d="M80 39 L85 26 L96 34 L107 26 L112 39 Z" fill="#f59e0b" stroke="#fef3c7" stroke-width="1.5" stroke-linejoin="round"/>`
    : "";

  return `
    <svg class="mascot-svg" viewBox="0 0 192 192" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <defs>
        <radialGradient id="bodyGrad_${idSuffix}" cx="38%" cy="28%" r="74%">
          <stop offset="0%" stop-color="#ffffff" stop-opacity="0.68"/>
          <stop offset="30%" stop-color="${bodyCol}"/>
          <stop offset="100%" stop-color="${bodyCol}" stop-opacity="0.72"/>
        </radialGradient>
        <filter id="softGlow_${idSuffix}" x="-30%" y="-30%" width="160%" height="160%">
          <feGaussianBlur stdDeviation="3.5" result="blur"/>
          <feMerge>
            <feMergeNode in="blur"/>
            <feMergeNode in="SourceGraphic"/>
          </feMerge>
        </filter>
      </defs>

      <g class="sparkles" opacity="${sparkleOpacity}" fill="${bodyCol}">
        <path d="M36 56 L39 48 L42 56 L50 59 L42 62 L39 70 L36 62 L28 59 Z" opacity="0.9"/>
        <path d="M156 44 L158 38 L160 44 L166 46 L160 48 L158 54 L156 48 L150 46 Z" opacity="0.85"/>
        <circle cx="158" cy="112" r="3.2" opacity="0.75"/>
        <circle cx="34" cy="120" r="2.6" opacity="0.7"/>
      </g>

      ${backLayer}
      ${headTopLayer}
      ${crownMarkup}

      <ellipse cx="78" cy="158" rx="14" ry="9" fill="${av.id === "pip" ? "#f97316" : bodyCol}" opacity="0.9"/>
      <ellipse cx="114" cy="158" rx="14" ry="9" fill="${av.id === "pip" ? "#f97316" : bodyCol}" opacity="0.9"/>

      <path d="${armLeftPath}" fill="${bodyCol}" opacity="0.94"/>
      <path class="arm-right" d="${armRightPath}" fill="${bodyCol}" opacity="0.94"/>

      <path d="M96 40 C130 40, 146 64, 146 98 C146 136, 130 158, 96 158 C62 158, 46 136, 46 98 C46 64, 62 40, 96 40 Z"
            fill="url(#bodyGrad_${idSuffix})" />

      <ellipse cx="96" cy="126" rx="30" ry="23" fill="${av.belly}" opacity="${av.id === "mochi" || av.id === "boba" ? 0.42 : 0.22}"/>
      <ellipse cx="64" cy="91" rx="8" ry="5" fill="#ff7aa2" opacity="${isThriving || isSteady ? 0.56 : 0.16}"/>
      <ellipse cx="128" cy="91" rx="8" ry="5" fill="#ff7aa2" opacity="${isThriving || isSteady ? 0.56 : 0.16}"/>

      ${eyesMarkup}
      ${mouthMarkup}

      <g class="heart-core" filter="url(#softGlow_${idSuffix})">
        <path d="M96 134 C96 134, 83 125, 83 117 C83 112.5, 87 109.5, 91 109.5 C93.6 109.5, 95.3 111, 96 112.5 C96.7 111, 98.4 109.5, 101 109.5 C105 109.5, 109 112.5, 109 117 C109 125, 96 134, 96 134 Z"
              fill="#ffffff" opacity="0.92"/>
      </g>
    </svg>
  `;
}

/* =========================================
   AGE-FAIR SCORING FORMULA (BENCHMARKS)
========================================= */
function getAgeTargets(age, sex) {
  if (age < 40) return sex === "M" ? { hang: 90, push: 40, chair: 24 } : { hang: 60, push: 25, chair: 23 };
  if (age < 50) return sex === "M" ? { hang: 75, push: 32, chair: 22 } : { hang: 45, push: 20, chair: 21 };
  if (age < 60) return sex === "M" ? { hang: 60, push: 25, chair: 20 } : { hang: 35, push: 16, chair: 19 };
  if (age < 70) return sex === "M" ? { hang: 45, push: 18, chair: 18 } : { hang: 25, push: 12, chair: 17 };
  return sex === "M" ? { hang: 30, push: 12, chair: 16 } : { hang: 18, push: 8, chair: 15 };
}

function calculateBenchmarks() {
  const b = state.bench;
  const age = clamp(parseInt(state.age, 10) || 41, 18, 95);
  const targets = getAgeTargets(age, b.sex);

  const cardio = clamp(100 - ((b.rhr - 50) / 35) * 100, 0, 100);
  const hangPct = clamp((b.hang / targets.hang) * 100, 0, 100);
  const pushPct = clamp((b.pushups / targets.push) * 100, 0, 100);
  const chairPct = clamp((b.chair / targets.chair) * 100, 0, 100);
  const strength = (hangPct + pushPct + chairPct) / 3;

  const srtPts = clamp(b.srt * 10, 0, 100);
  const mobility = 0.6 * srtPts + 0.4 * Number(b.balance);

  const totalEqMins = b.modMins + 2 * b.vigMins;
  const minsPts = clamp((totalEqMins / 150) * 100, 0, 100);
  const strengthDaysPts = b.strengthDays >= 2 ? 100 : b.strengthDays === 1 ? 50 : 0;
  const wthrPts = b.wthr <= 0.49 ? 100 : b.wthr <= 0.54 ? 75 : b.wthr <= 0.59 ? 45 : 15;
  const habits = (minsPts + strengthDaysPts + wthrPts) / 3;

  const total = Math.round(0.30 * cardio + 0.30 * strength + 0.20 * mobility + 0.20 * habits);
  const deltaYears = clamp((total - 50) / 5, -10, 10);
  const exerciseAge = Math.round(age - deltaYears);

  const res = {
    total,
    exerciseAge,
    diff: exerciseAge - age,
    targets,
    bracket: getAgeBracketLabel(age),
    topPct: getPercentileRank(total),
    pillars: {
      cardio: Math.round(cardio),
      strength: Math.round(strength),
      mobility: Math.round(mobility),
      habits: Math.round(habits)
    }
  };
  res.archetype = getVitalityArchetype(res);
  return res;
}

function formatGapLabel(diff) {
  if (diff < 0) return `-${Math.abs(diff)} AGEDROP • YOUNGER`;
  if (diff > 0) return `+${diff} ${diff === 1 ? "YEAR" : "YEARS"} OLDER`;
  return "ON TARGET FOR YOUR AGE";
}

function formatShortDrop(diff) {
  if (diff < 0) return `-${Math.abs(diff)} AgeDrop`;
  if (diff > 0) return `+${diff} yrs`;
  return "0 AgeDrop";
}

function makeEmojiBar(pct) {
  const filled = clamp(Math.round(pct / 20), 0, 5);
  return "🟩".repeat(filled) + "⬜".repeat(5 - filled);
}

function getTotalTasksDoneToday() {
  const coreDone = state.tasks.filter(t => t.done).length;
  return coreDone + state.completedBonusLog.length;
}

function buildSocialCaption(platform, benchRes, highlightTask = null) {
  const who = state.userName.trim() ? `${state.userName.trim()} just` : "I just";
  const totalToday = getTotalTasksDoneToday();
  const petStage = getPetStage(state.xp);
  const priv = state.hideAgeOnShare;

  let dropLine;
  if (priv) {
    dropLine = benchRes.diff < 0
      ? `${who} unlocked a -${Math.abs(benchRes.diff)} AgeDrop badge! ⚡ (${plural(Math.abs(benchRes.diff), "year")} younger than my real age)`
      : `${who} scored ${benchRes.total}/100 on AgeDrop! ⚡`;
  } else {
    dropLine = benchRes.diff < 0
      ? `${who} unlocked a -${Math.abs(benchRes.diff)} AgeDrop badge! ⚡ (Age ${state.age} → ${benchRes.exerciseAge})`
      : `${who} checked in on AgeDrop ⚡ (Age ${state.age} → Exercise Age ${benchRes.exerciseAge})`;
  }

  const taskLine = highlightTask
    ? `💥 Just crushed: "${highlightTask}" (${plural(totalToday, "task")} done today • ${state.petName} Lv.${petStage.level})`
    : `🔥 ${plural(totalToday, "task")} crushed today • Streak: Day ${state.streak} • Buddy ${state.petName} Lv.${petStage.level}`;

  const rankLine = priv
    ? `${benchRes.archetype.icon} ${benchRes.archetype.title} • Top ${benchRes.topPct}% in my age group`
    : `${benchRes.archetype.icon} ${benchRes.archetype.title} • Top ${benchRes.topPct}% for ${benchRes.bracket}`;

  const tagsByPlatform = {
    tiktok: "#AgeDrop #AgeDropChallenge #ExerciseAge #Longevity #FitnessTok",
    instagram: "#AgeDrop #ExerciseAge #HealthyAging #DailyHabits #ReelsFitness",
    facebook: "#AgeDrop #ExerciseAge #StayStrong #HealthyAging"
  };

  return [
    dropLine,
    taskLine,
    rankLine,
    `💓 ${makeEmojiBar(benchRes.pillars.cardio)} ${benchRes.pillars.cardio}% Cardio`,
    `🛡️ ${makeEmojiBar(benchRes.pillars.strength)} ${benchRes.pillars.strength}% Strength`,
    `⭐ ${makeEmojiBar(benchRes.pillars.mobility)} ${benchRes.pillars.mobility}% Mobility`,
    `🌿 ${makeEmojiBar(benchRes.pillars.habits)} ${benchRes.pillars.habits}% Habits`,
    `Can you beat my AgeDrop? Any age can win fairly 👇`,
    tagsByPlatform[platform] || tagsByPlatform.tiktok
  ].join("\n");
}

function buildChallengeURL(benchRes) {
  const base = window.location.origin && window.location.origin !== "null"
    ? `${window.location.origin}${window.location.pathname}`
    : "https://agedrop.app/";
  const params = new URLSearchParams({
    challenge: "1",
    from: state.userName.trim() || state.petName || "Friend"
  });
  if (state.hideAgeOnShare) {
    params.set("drop", String(benchRes.diff));
  } else {
    params.set("age", String(state.age));
    params.set("exAge", String(benchRes.exerciseAge));
  }
  return `${base}?${params.toString()}`;
}

/* =========================================
   UNLIMITED QUEST ENGINE ACTIONS
========================================= */
async function completeBonusQuest(title, cat, xp, slotIdx = null, customTaskDocId = null, nextCount = null) {
  const user = await ensureSignedIn("Sign in with Google to save your XP & streak!");
  if (!user) return;
  const safeTitle = String(title || "Daily Quest").trim().slice(0, 80);
  const validCats = ["Cardio", "Strength", "Mobility", "Habits"];
  const safeCat = validCats.includes(cat) ? cat : "Cardio";
  const safeXp = clamp(Math.round(Number(xp) || 20), 5, 100);
  const timeLabel = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }).slice(0, 24);

  state.xp += safeXp;
  if (state.streak === 0) state.streak = 1;
  if (slotIdx !== null) {
    let nextIdx = state.questCursor % ENDLESS_QUEST_POOL.length;
    let guard = 0;
    while (state.activeQuestIndices.includes(nextIdx) && guard < ENDLESS_QUEST_POOL.length) {
      state.questCursor++;
      nextIdx = state.questCursor % ENDLESS_QUEST_POOL.length;
      guard++;
    }
    state.activeQuestIndices[slotIdx] = nextIdx;
    state.questCursor++;
  }

  try {
    await addDoc(collection(db, "activityLogs"), {
      ownerId: user.uid,
      title: safeTitle,
      cat: safeCat,
      xp: safeXp,
      timeLabel,
      createdAt: serverTimestamp()
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, "activityLogs");
  }

  if (customTaskDocId && typeof nextCount === "number") {
    try {
      await updateDoc(doc(db, "customTasks", customTaskDocId), {
        count: clamp(Math.round(nextCount), 0, 10000),
        updatedAt: serverTimestamp()
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `customTasks/${customTaskDocId}`);
    }
  }

  saveState(true);
  renderAll(true);
  launchConfetti();
  showToast(`⚡ +${safeXp} XP! "${safeTitle}" saved`);
}

function rollFreshQuests() {
  const next = [];
  for (let i = 0; i < 3; i++) {
    next.push((state.questCursor + i) % ENDLESS_QUEST_POOL.length);
  }
  state.activeQuestIndices = next;
  state.questCursor = (state.questCursor + 3) % ENDLESS_QUEST_POOL.length;
  saveState();
  renderAll();
  showToast("🎲 Dealt 3 fresh unlimited quests!");
}

async function addCustomTask() {
  const titleIn = document.getElementById("customTaskTitle");
  const title = titleIn.value.trim().slice(0, 60);
  if (!title) {
    showToast("Type a task name first!");
    titleIn.focus();
    return;
  }
  const user = await ensureSignedIn("Sign in with Google to save custom tasks!");
  if (!user) return;

  const validCats = ["Cardio", "Strength", "Mobility", "Habits"];
  const rawCat = document.getElementById("customTaskCat").value;
  const cat = validCats.includes(rawCat) ? rawCat : "Cardio";
  const xp = clamp(parseInt(document.getElementById("customTaskXp").value, 10) || 25, 5, 100);

  try {
    await addDoc(collection(db, "customTasks"), {
      ownerId: user.uid,
      title,
      cat,
      xp,
      count: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    });
    titleIn.value = "";
    showToast(`Saved custom task: "${title}"`);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, "customTasks");
  }
}

/* =========================================
   COACH & MASCOT SPEECH
========================================= */
function getCoachRecommendation(dailyScore, benchRes) {
  const remaining = state.tasks.find(t => !t.done);
  if (remaining) {
    if (remaining.id === "cardio") {
      return {
        icon: state.heatMode ? "❄️" : "🚶",
        title: state.heatMode ? "Beat the Heat: 20-Min Indoor Walk" : "Quick Cardio Boost (20 min)",
        desc: state.heatMode
          ? "UAE Heat Mode is ON — try an air-conditioned mall loop or gentle incline treadmill walk to earn +30 pts."
          : "A brisk 20-minute walk outdoors or on a treadmill earns +30 pts and keeps your heart reserve young."
      };
    }
    if (remaining.id === "strength") {
      return {
        icon: "💪",
        title: "15-Min Joint-Friendly Strength",
        desc: "Do 2 easy sets of chair squats + incline push-ups to lock in +30 pts and drop your exercise age."
      };
    }
    if (remaining.id === "mobility") {
      return {
        icon: "🧘",
        title: "5-Min Balance & Stretch Reset",
        desc: "Practice standing on one leg for 10 seconds while brushing your teeth or brewing coffee for +20 pts."
      };
    }
    return {
      icon: "🌙",
      title: "Lock In Sleep & Protein (+20 pts)",
      desc: "Add a solid protein source to your next meal and dim screens 20 minutes before bed to hit 100% vitality."
    };
  }

  const entries = Object.entries(benchRes.pillars).sort((a, b) => a[1] - b[1]);
  const [weakKey, weakVal] = entries[0];
  const tips = {
    cardio: {
      icon: "💓",
      title: `Focus Area: Cardio (${weakVal}%)`,
      desc: state.heatMode
        ? "Add two 25-min indoor Zone 2 sessions (mall walk, bike, or pool) this week to lower Resting HR."
        : "Add two easy 25-min Zone 2 walks or rides this week to build cardio reserve and drop another year."
    },
    strength: {
      icon: "🛡️",
      title: `Focus Area: Strength (${weakVal}%)`,
      desc: `Work toward your age-${state.age} targets (${benchRes.targets.push} push-ups, ${benchRes.targets.chair} chair stands) with 2 short sessions a week.`
    },
    mobility: {
      icon: "⭐",
      title: `Focus Area: Mobility (${weakVal}%)`,
      desc: "Spend 5 minutes daily on hip openers and barefoot 10-second single-leg holds near a wall."
    },
    habits: {
      icon: "🌿",
      title: `Focus Area: Weekly Habits (${weakVal}%)`,
      desc: "Aim for 150 equivalent cardio minutes and 2 strength days weekly — small consistent blocks add up fast."
    }
  };
  return tips[weakKey];
}

function getMascotSpeech(dailyScore, doneCount, bonusCount) {
  if (dailyScore === 100 && bonusCount > 0) {
    return `OVERDRIVE x${bonusCount}! ${state.petName} is glowing off the charts ⚡`;
  }
  if (dailyScore === 100) return `100% alive! Hit Unlimited Quests below for Overdrive 🎉`;
  if (dailyScore >= 75) return `Glowing strong! Just ${4 - doneCount} quick ${4 - doneCount === 1 ? "habit" : "habits"} left.`;
  if (dailyScore >= 50) return "Halfway charged! One more habit pushes us to Thriving.";
  if (dailyScore >= 25) return "Nice start! Keep rolling — another quick habit boosts my energy!";
  if (doneCount === 0 && bonusCount === 0 && !simulatedCritical && state.streak === 0) {
    return `Hi! Tap ▶ or check off Habit #1 to wake me up for Day 1! 💚`;
  }
  return "Low battery! Tap any single habit below to revive me.";
}

/* =========================================
   RENDER FUNCTIONS
========================================= */
function renderAll(triggerRevive = false, skipAgeInputs = false) {
  const age = clamp(parseInt(state.age, 10) || 41, 18, 95);
  const coreScore = state.tasks.reduce((sum, t) => sum + (t.done ? t.pts : 0), 0);
  const doneCount = state.tasks.filter(t => t.done).length;
  const bonusCount = state.completedBonusLog.length;
  if (doneCount > 0 || bonusCount > 0) simulatedCritical = false;
  const overdrivePct = coreScore + bonusCount * 10;
  const benchRes = calculateBenchmarks();
  const theme = getThemeForScore(coreScore, bonusCount);
  const petStage = getPetStage(state.xp);

  state.weekHistory[6] = coreScore >= 20 || bonusCount > 0;

  document.documentElement.setAttribute("data-theme", state.lightMode ? "light" : "dark");
  const root = document.documentElement;
  root.style.setProperty("--accent", theme.accent);
  root.style.setProperty("--accent-soft", theme.soft);
  root.style.setProperty("--glow", theme.glow);
  root.style.setProperty("--beat", theme.beat);
  root.style.setProperty("--accent-ink", theme.ink);
  root.style.setProperty("--bg-glow", theme.bgGlow);

  if (!skipAgeInputs) {
    const topAge = document.getElementById("topAgeInput");
    const profAge = document.getElementById("profileAgeInput");
    if (document.activeElement !== topAge) topAge.value = age;
    if (document.activeElement !== profAge) profAge.value = age;
  }

  const uIn = document.getElementById("userNameInput");
  if (document.activeElement !== uIn) uIn.value = state.userName;
  const pIn = document.getElementById("petNameInput");
  if (document.activeElement !== pIn) pIn.value = state.petName;

  // Viral Friend Duel Banner
  const duelEl = document.getElementById("duelBanner");
  if (activeChallenge) {
    duelEl.classList.add("active");
    const fGap = activeChallenge.diff;
    const yGap = benchRes.diff;
    const friendHasAge = activeChallenge.age !== null && activeChallenge.exAge !== null;
    document.getElementById("duelTitle").textContent = `⚔️ ${activeChallenge.from} Challenged Your AgeDrop!`;
    document.getElementById("duelFriendName").textContent = friendHasAge
      ? `${activeChallenge.from} (Age ${activeChallenge.age})`
      : activeChallenge.from;
    document.getElementById("duelFriendGap").textContent = formatShortDrop(fGap);
    document.getElementById("duelFriendSub").textContent = friendHasAge
      ? `Ex. Age ${activeChallenge.exAge}`
      : "Age Private 🔒";
    document.getElementById("duelYouName").textContent = state.hideAgeOnShare
      ? (state.userName.trim() || "You")
      : `${state.userName.trim() || "You"} (Age ${age})`;
    document.getElementById("duelYouGap").textContent = formatShortDrop(yGap);
    document.getElementById("duelYouSub").textContent = state.hideAgeOnShare
      ? "Age Private 🔒"
      : `Ex. Age ${benchRes.exerciseAge}`;
    const lead = fGap - yGap;
    document.getElementById("duelVerdict").textContent = lead > 0
      ? `🏆 You win by ${plural(lead, "fair year")}! Send your AgeDrop badge back.`
      : lead < 0
        ? `🔥 ${activeChallenge.from} leads by ${plural(Math.abs(lead), "fair year")} — test your Benchmarks to pass them!`
        : `🤝 Dead even! One small pillar boost breaks the tie.`;
  } else {
    duelEl.classList.remove("active");
  }

  document.getElementById("welcomeBanner").style.display = state.welcomeDismissed ? "none" : "flex";

  // --- Tab 1: Daily ---
  const dailyStage = document.getElementById("dailyStage");
  dailyStage.className = "card stage " + theme.cls;
  document.getElementById("petNameLabel").textContent = state.petName || "Pulse";
  document.getElementById("petLevelLabel").textContent = `• Lv. ${petStage.level} ${petStage.title} (${state.xp} XP)`;
  document.getElementById("topRankChip").textContent = `Top ${benchRes.topPct}% for ${benchRes.bracket}`;
  document.getElementById("statusText").textContent = theme.label;
  document.getElementById("mascotBubble").textContent = getMascotSpeech(coreScore, doneCount, bonusCount);
  document.getElementById("mainMascotSlot").innerHTML = buildMascotSVG(coreScore, "main");
  if (triggerRevive) {
    const svgEl = document.querySelector("#mainMascotSlot .mascot-svg");
    if (svgEl) {
      svgEl.classList.remove("revive-pop");
      void svgEl.offsetWidth;
      svgEl.classList.add("revive-pop");
    }
  }

  document.getElementById("batteryTitleLabel").textContent = overdrivePct > 100 ? "Buddy Overdrive ⚡" : "Buddy Vitality";
  document.getElementById("batteryPctLabel").textContent = `${overdrivePct}%`;
  document.getElementById("batteryFill").style.width = `${clamp(overdrivePct, 0, 100)}%`;
  document.getElementById("metricVitality").textContent = `${overdrivePct}%`;
  document.getElementById("metricVitalityLbl").textContent = overdrivePct > 100 ? "Overdrive Charge" : "Buddy Vitality";
  document.getElementById("metricExAge").textContent = benchRes.exerciseAge;
  document.getElementById("metricStreak").textContent = `Day ${state.streak}`;
  document.getElementById("metricQuestsSub").textContent = `${plural(getTotalTasksDoneToday(), "Task")} Today`;
  document.getElementById("dailyCaption").textContent = theme.caption;
  document.getElementById("tasksDoneCount").textContent = `${doneCount} of 4 done`;

  const dayLabels = ["6d", "5d", "4d", "3d", "2d", "Yest", "Today"];
  document.getElementById("weekStrip").innerHTML = state.weekHistory.map((ok, i) => `
    <div class="week-day ${ok ? "filled" : ""} ${i === 6 ? "today" : ""}">
      <div class="week-dot" aria-label="${dayLabels[i]}: ${ok ? "Active" : "Rest"}">${ok ? "✓" : "·"}</div>
      <span>${dayLabels[i]}</span>
    </div>
  `).join("");

  document.getElementById("shieldStatusTxt").textContent = state.restShields > 0
    ? `${state.restShields} Ready`
    : "Active Today ✓";
  const shieldBtn = document.getElementById("useShieldBtn");
  shieldBtn.disabled = state.restShields <= 0;
  shieldBtn.textContent = state.restShields > 0 ? "Protect Streak" : "Protected";

  // Core 4 Tasks
  const taskListEl = document.getElementById("taskList");
  taskListEl.innerHTML = "";
  state.tasks.forEach((task) => {
    const variants = TASK_VARIANTS[task.id];
    const v = variants[task.variant % variants.length];
    const subText = (task.id === "cardio" && state.heatMode && v.heatSub) ? v.heatSub : v.sub;

    const row = document.createElement("div");
    row.className = "task-row";

    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "task-item" + (task.done ? " done" : "");
    btn.setAttribute("aria-pressed", String(task.done));
    btn.innerHTML = `
      <div class="task-left">
        <div class="task-check" aria-hidden="true">${task.done ? "✓" : ""}</div>
        <div>
          <div class="task-name">${v.name}</div>
          <div class="task-sub">${subText}</div>
        </div>
      </div>
      <div class="task-pts">+${task.pts} pts</div>
    `;
    btn.addEventListener("click", async () => {
      const user = await ensureSignedIn("Sign in with Google to save your daily habits!");
      if (!user) return;
      const prevScore = state.tasks.reduce((s, t) => s + (t.done ? t.pts : 0), 0);
      const wasDone = task.done;
      task.done = !task.done;
      if (!wasDone) {
        state.xp += task.pts;
        if (state.streak === 0) state.streak = 1;
      } else {
        state.xp = Math.max(0, state.xp - task.pts);
      }
      const nextScore = state.tasks.reduce((s, t) => s + (t.done ? t.pts : 0), 0);
      saveState(true);
      renderAll(!wasDone);
      if (!wasDone && nextScore === 100 && prevScore < 100) {
        launchConfetti();
        showToast(`100% Vitality! Now crush Unlimited Overdrive Quests ⚡`);
      } else if (!wasDone) {
        showToast(`+${task.pts} Vitality & XP! Saved`);
      }
    });

    const demoBtn = document.createElement("button");
    demoBtn.type = "button";
    demoBtn.className = "demo-btn";
    demoBtn.title = `Watch animated demo for ${v.name}`;
    demoBtn.setAttribute("aria-label", `Watch animated demo for ${v.name}`);
    demoBtn.textContent = "▶";
    demoBtn.addEventListener("click", () => {
      openExerciseDemoModal(v.name, v.anim || "walk", v.sec || 45, task.done ? null : () => {
        if (!task.done) {
          task.done = true;
          state.xp += task.pts;
          if (state.streak === 0) state.streak = 1;
          saveState();
          renderAll(true);
          launchConfetti();
          showToast(`+${task.pts} Vitality & XP! Completed "${v.name}"`);
        }
      });
    });

    const swapBtn = document.createElement("button");
    swapBtn.type = "button";
    swapBtn.className = "swap-btn";
    swapBtn.title = `Swap ${task.id} habit option`;
    swapBtn.setAttribute("aria-label", `Swap ${v.name} for another option`);
    swapBtn.textContent = "↻";
    swapBtn.addEventListener("click", () => {
      task.variant = (task.variant + 1) % variants.length;
      saveState();
      renderAll();
      showToast(`Swapped to: ${variants[task.variant].name}`);
    });

    row.appendChild(btn);
    row.appendChild(demoBtn);
    row.appendChild(swapBtn);
    taskListEl.appendChild(row);
  });

  // Unlimited Overdrive Quests Deck
  document.getElementById("overdriveComboPill").textContent = `🔥 ${bonusCount} Bonus Done`;
  const deckEl = document.getElementById("questDeck");
  deckEl.innerHTML = "";
  state.activeQuestIndices.forEach((poolIdx, slotIdx) => {
    const q = ENDLESS_QUEST_POOL[poolIdx % ENDLESS_QUEST_POOL.length];
    const qTitle = (state.heatMode && q.heatTitle) ? q.heatTitle : q.title;
    const card = document.createElement("div");
    card.className = "quest-card";
    card.innerHTML = `
      <div class="quest-info">
        <div class="quest-title">${qTitle}</div>
        <div class="quest-meta">
          <span class="quest-cat">${q.cat}</span>
          <span>+${q.xp} XP • +10% Overdrive</span>
        </div>
      </div>
      <div class="quest-actions">
        <button type="button" class="demo-btn" title="Watch animated demo" aria-label="Watch animated demo for ${qTitle}">▶</button>
        <button type="button" class="quest-done-btn">Done ✓</button>
      </div>
    `;
    card.querySelector(".demo-btn").addEventListener("click", () => {
      openExerciseDemoModal(qTitle, q.anim || inferAnimFromTask(qTitle, q.cat), q.sec || 45, () => {
        completeBonusQuest(qTitle, q.cat, q.xp, slotIdx);
      });
    });
    card.querySelector(".quest-done-btn").addEventListener("click", () => {
      completeBonusQuest(qTitle, q.cat, q.xp, slotIdx);
    });
    deckEl.appendChild(card);
  });

  // User's Unlimited Custom Tasks
  const customWrap = document.getElementById("customTaskListWrap");
  const customList = document.getElementById("customTaskList");
  if (state.customTasks.length > 0) {
    customWrap.style.display = "block";
    customList.innerHTML = "";
    state.customTasks.forEach((ct) => {
      const card = document.createElement("div");
      card.className = "quest-card";
      const safeTitle = escapeHTML(ct.title);
      const safeCat = escapeHTML(ct.cat);
      card.innerHTML = `
        <div class="quest-info">
          <div class="quest-title">${safeTitle}</div>
          <div class="quest-meta">
            <span class="quest-cat">${safeCat}</span>
            <span>+${Number(ct.xp) || 25} XP • Logged ${Number(ct.count) || 0}x</span>
          </div>
        </div>
        <div class="quest-actions">
          <button type="button" class="demo-btn" title="Watch animated demo" aria-label="Watch animated demo for ${safeTitle}">▶</button>
          <button type="button" class="quest-done-btn">+1x ✓</button>
          <button type="button" class="tiny-btn" aria-label="Delete custom task">✕</button>
        </div>
      `;
      card.querySelector(".demo-btn").addEventListener("click", () => {
        openExerciseDemoModal(ct.title, inferAnimFromTask(ct.title, ct.cat), 45, () => {
          completeBonusQuest(ct.title, ct.cat, ct.xp, null, ct.id, (ct.count || 0) + 1);
        });
      });
      card.querySelector(".quest-done-btn").addEventListener("click", () => {
        completeBonusQuest(ct.title, ct.cat, ct.xp, null, ct.id, (ct.count || 0) + 1);
      });
      card.querySelector(".tiny-btn").addEventListener("click", async () => {
        const user = await ensureSignedIn("Sign in with Google to manage custom tasks!");
        if (!user) return;
        try {
          await deleteDoc(doc(db, "customTasks", ct.id));
          showToast("Custom task removed");
        } catch (err) {
          handleFirestoreError(err, OperationType.DELETE, `customTasks/${ct.id}`);
        }
      });
      customList.appendChild(card);
    });
  } else {
    customWrap.style.display = "none";
  }

  // Today's Overdrive Completed Feed (shows latest 5 + total XP)
  const feedWrap = document.getElementById("completedFeedWrap");
  const feedEl = document.getElementById("completedFeed");
  if (bonusCount > 0) {
    feedWrap.style.display = "block";
    const bonusXpTotal = state.completedBonusLog.reduce((s, item) => s + item.xp, 0);
    document.getElementById("overdriveXpEarned").textContent = `+${bonusXpTotal} Overdrive XP`;
    feedEl.innerHTML = "";
    state.completedBonusLog.slice(0, 5).forEach((item) => {
      const chip = document.createElement("div");
      chip.className = "completed-chip";
      chip.innerHTML = `
        <span style="min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">✓ ${escapeHTML(item.title)} <span style="color:var(--muted); font-weight:600;">(${escapeHTML(item.time)})</span></span>
        <div class="completed-chip-actions">
          <button type="button" class="tiny-btn">Share 🚀</button>
        </div>
      `;
      chip.querySelector(".tiny-btn").addEventListener("click", () => {
        openSocialShareModal("tiktok", item.title);
      });
      feedEl.appendChild(chip);
    });
  } else {
    feedWrap.style.display = "none";
  }

  // Coach Card + Quick Heat Chip
  const coach = getCoachRecommendation(coreScore, benchRes);
  document.getElementById("coachIcon").textContent = coach.icon;
  document.getElementById("coachTitle").textContent = coach.title;
  document.getElementById("coachDesc").textContent = coach.desc;
  const quickHeatBtn = document.getElementById("quickHeatBtn");
  quickHeatBtn.classList.toggle("active", state.heatMode);
  quickHeatBtn.setAttribute("aria-pressed", String(state.heatMode));
  document.getElementById("quickHeatLabel").textContent = state.heatMode ? "UAE Heat Mode: ON" : "UAE Heat Mode: Off";

  // --- Tab 2: Benchmarks ---
  document.getElementById("benchTotalLabel").textContent = `Score: ${benchRes.total} / 100`;
  document.getElementById("actualAgeGaugeNum").textContent = age;
  document.getElementById("exAgeGaugeNum").textContent = benchRes.exerciseAge;

  const circum = 2 * Math.PI * 48;
  document.getElementById("actualGauge").style.strokeDashoffset = circum * (1 - clamp(age / 90, 0.1, 1));
  document.getElementById("exGauge").style.strokeDashoffset = circum * (1 - clamp(benchRes.total / 100, 0.05, 1));
  document.getElementById("benchDeltaPill").textContent = formatGapLabel(benchRes.diff);
  document.getElementById("benchArchetypeTag").textContent = `${benchRes.archetype.icon} ${benchRes.archetype.title}`;
  document.getElementById("benchRankTag").textContent = `🏆 Top ${benchRes.topPct}% for ${benchRes.bracket}`;

  document.getElementById("trajActualLbl").textContent = `${age} yrs`;
  document.getElementById("trajExLbl").textContent = `${benchRes.exerciseAge} yrs`;
  document.getElementById("trajActualFill").style.width = `${clamp((age / 85) * 100, 12, 100)}%`;
  document.getElementById("trajExFill").style.width = `${clamp((benchRes.exerciseAge / 85) * 100, 12, 100)}%`;

  document.getElementById("pCardioBar").style.width = `${benchRes.pillars.cardio}%`;
  document.getElementById("pCardioVal").textContent = `${benchRes.pillars.cardio}%`;
  document.getElementById("pStrengthBar").style.width = `${benchRes.pillars.strength}%`;
  document.getElementById("pStrengthVal").textContent = `${benchRes.pillars.strength}%`;
  document.getElementById("pMobilityBar").style.width = `${benchRes.pillars.mobility}%`;
  document.getElementById("pMobilityVal").textContent = `${benchRes.pillars.mobility}%`;
  document.getElementById("pHabitsBar").style.width = `${benchRes.pillars.habits}%`;
  document.getElementById("pHabitsVal").textContent = `${benchRes.pillars.habits}%`;

  document.getElementById("targetHangLbl").textContent = `Your age-${age} target: ${benchRes.targets.hang} sec`;
  document.getElementById("targetPushLbl").textContent = `Your age-${age} target: ${benchRes.targets.push} reps`;
  document.getElementById("targetChairLbl").textContent = `Your age-${age} target: ${benchRes.targets.chair} reps`;

  // --- Tab 3: Viral Share & Badges ---
  const badgeStage = document.getElementById("badgeStage");
  badgeStage.className = "card badge-showcase " + theme.cls;
  document.getElementById("badgeMascotSlot").innerHTML = buildMascotSVG(coreScore, "badge");
  document.getElementById("badgeArchetypeBanner").textContent = state.hideAgeOnShare
    ? `${benchRes.archetype.icon} ${benchRes.archetype.title} • Top ${benchRes.topPct}% in my age group`
    : `${benchRes.archetype.icon} ${benchRes.archetype.title} • Top ${benchRes.topPct}% for ${benchRes.bracket}`;

  const sharePrivBtn = document.getElementById("sharePrivacyBtn");
  sharePrivBtn.classList.toggle("active", state.hideAgeOnShare);
  sharePrivBtn.setAttribute("aria-pressed", String(state.hideAgeOnShare));
  document.getElementById("sharePrivacyLabel").textContent = state.hideAgeOnShare
    ? "Age Hidden on Shares: ON"
    : "Age Hidden on Shares: OFF";

  if (state.hideAgeOnShare) {
    document.getElementById("shieldTopLabel").textContent = "AGEDROP BADGE";
    document.getElementById("shieldAgeText").textContent = benchRes.diff < 0
      ? `-${Math.abs(benchRes.diff)}`
      : `${benchRes.total}`;
    document.getElementById("shieldRibbonText").textContent = benchRes.diff < 0
      ? `${Math.abs(benchRes.diff)} ${Math.abs(benchRes.diff) === 1 ? "YEAR" : "YEARS"} YOUNGER`
      : "VITALITY SCORE";
    document.getElementById("shieldActualText").textContent = "AGE PRIVATE 🔒";
  } else {
    document.getElementById("shieldTopLabel").textContent = "EXERCISE AGE";
    document.getElementById("shieldAgeText").textContent = benchRes.exerciseAge;
    document.getElementById("shieldRibbonText").textContent = formatGapLabel(benchRes.diff);
    document.getElementById("shieldActualText").textContent = `ACTUAL AGE: ${age}`;
  }

  document.querySelectorAll(".format-tab").forEach(btn => {
    const isAct = btn.dataset.format === state.shareFormat;
    btn.classList.toggle("active", isAct);
    btn.setAttribute("aria-selected", String(isAct));
  });

  document.getElementById("emojiScorecard").textContent = buildSocialCaption("tiktok", benchRes);

  const checks = [
    ["achCardio", "achCardioSt", benchRes.pillars.cardio >= 70],
    ["achStrength", "achStrengthSt", benchRes.pillars.strength >= 70],
    ["achMobility", "achMobilitySt", benchRes.pillars.mobility >= 70],
    ["achHabits", "achHabitsSt", benchRes.pillars.habits >= 70],
    ["achOverdrive", "achOverdriveSt", bonusCount >= 3],
    ["achStreak", "achStreakSt", state.streak >= 3]
  ];
  let unlockedTotal = 0;
  checks.forEach(([boxId, textId, ok]) => {
    if (ok) unlockedTotal++;
    setBadgeState(boxId, textId, ok);
  });
  document.getElementById("achCount").textContent = `${unlockedTotal} / ${checks.length}`;

  const currentYearsYounger = Math.max(0, age - benchRes.exerciseAge);
  const nextTargetScore = clamp(50 + (currentYearsYounger + 1) * 5, 55, 100);
  const ptsLeft = Math.max(0, nextTargetScore - benchRes.total);
  const modProgress = currentYearsYounger >= 10 ? 100 : clamp(((5 - ptsLeft) / 5) * 100, 10, 100);

  document.getElementById("nextBadgeTitle").textContent = currentYearsYounger >= 10
    ? "Max Badge Unlocked: -10 AgeDrop!"
    : `Next Badge: -${currentYearsYounger + 1} AgeDrop`;
  document.getElementById("nextBadgePts").textContent = currentYearsYounger >= 10
    ? "PEAK"
    : `${plural(ptsLeft, "pt")} to go`;
  document.getElementById("nextBadgeFill").style.width = `${modProgress}%`;

  // --- Tab 4: Profile ---
  const activeAv = getActiveAvatar();
  document.getElementById("profileAvatarColorBadge").textContent = `${activeAv.name} • ${activeAv.colorName}`;
  const signedIn = Boolean(currentUser);
  const acctName = signedIn
    ? (state.userName.trim() || currentUser.displayName || "AgeDrop Member")
    : "Not Signed In";
  document.getElementById("accountInitial").textContent = (acctName[0] || "A").toUpperCase();
  document.getElementById("accountNameLbl").textContent = acctName;
  document.getElementById("accountMethodLbl").textContent = signedIn
    ? (currentUser.email || "Synced with Google Account")
    : "Sign in with Google to save & sync your progress";
  const signOutBtnEl = document.getElementById("signOutBtn");
  signOutBtnEl.textContent = signedIn ? "Sign Out" : "Sign In";
  signOutBtnEl.className = signedIn ? "btn btn-ghost btn-sm" : "btn btn-primary btn-sm";
  const topSignInBtn = document.getElementById("topSignInBtn");
  if (topSignInBtn) {
    topSignInBtn.style.display = signedIn ? "none" : "inline-flex";
  }
  renderAvatarPickerGrid("profileAvatarGrid", "prof");

  const hideAgeToggle = document.getElementById("hideAgeToggle");
  hideAgeToggle.classList.toggle("on", state.hideAgeOnShare);
  hideAgeToggle.setAttribute("aria-checked", String(state.hideAgeOnShare));

  const heatToggle = document.getElementById("heatModeToggle");
  heatToggle.classList.toggle("on", state.heatMode);
  heatToggle.setAttribute("aria-checked", String(state.heatMode));

  const themeToggle = document.getElementById("themeToggle");
  themeToggle.classList.toggle("on", state.lightMode);
  themeToggle.setAttribute("aria-checked", String(state.lightMode));
}

function selectAvatar(avatarId, autoRenameIfDefault = true) {
  if (!AVATAR_CATALOG[avatarId]) return;
  const prevDefaultNames = AVATAR_LIST.map((a) => a.name.toLowerCase());
  const nextAv = AVATAR_CATALOG[avatarId];
  if (autoRenameIfDefault && prevDefaultNames.includes((state.petName || "").trim().toLowerCase())) {
    state.petName = nextAv.name;
  }
  state.avatarId = avatarId;
  saveState();
  renderAll(true);
  syncAuthVisuals();
  showToast(`${nextAv.name} (${nextAv.colorName}) activated!`);
}

function renderAvatarPickerGrid(containerId, idPrefix, onPicked = null) {
  const grid = document.getElementById(containerId);
  if (!grid) return;
  grid.innerHTML = "";
  AVATAR_LIST.forEach((av) => {
    const btn = document.createElement("button");
    btn.type = "button";
    const selected = state.avatarId === av.id;
    btn.className = "avatar-tile" + (selected ? " selected" : "");
    btn.setAttribute("role", "radio");
    btn.setAttribute("aria-checked", String(selected));
    const col = state.lightMode ? av.lightAccent : av.darkAccent;
    const soft = state.lightMode ? av.lightSoft : av.darkSoft;
    btn.style.setProperty("--tile-color", col);
    btn.style.setProperty("--tile-soft", soft);
    btn.innerHTML = `
      <div class="avatar-tile-mini">${buildMascotSVG(90, `${idPrefix}_${av.id}`, av.id)}</div>
      <span class="avatar-tile-name">${escapeHTML(av.name)}</span>
      <span class="avatar-tile-tag">${escapeHTML(av.species)}</span>
      <span class="avatar-swatch" aria-hidden="true"></span>
    `;
    btn.addEventListener("click", () => {
      selectAvatar(av.id, true);
      if (typeof onPicked === "function") onPicked(av);
    });
    grid.appendChild(btn);
  });
}

function openAvatarPickerModal() {
  openModal("🎨 Choose Cute Buddy & Color", (body) => {
    body.innerHTML = `
      <p class="bench-hint">Every cute avatar unlocks its own signature color palette across AgeDrop, your preloader, and your share cards.</p>
      <div class="avatar-grid" id="modalAvatarGrid" role="radiogroup" aria-label="Choose cute avatar"></div>
      <button type="button" class="btn btn-primary" id="doneAvatarModalBtn" style="width:100%;">Done ✓</button>
    `;
    renderAvatarPickerGrid("modalAvatarGrid", "mod", () => {
      renderAvatarPickerGrid("modalAvatarGrid", "mod");
    });
    body.querySelector("#doneAvatarModalBtn").addEventListener("click", closeModal);
  });
}

function setBadgeState(boxId, textId, unlocked) {
  document.getElementById(boxId).classList.toggle("unlocked", unlocked);
  document.getElementById(textId).textContent = unlocked ? "✓ UNLOCKED" : "LOCKED";
}

function syncBenchmarkInputs() {
  const b = state.bench;
  document.getElementById("bSex").value = b.sex;
  document.getElementById("bRhr").value = b.rhr;
  document.getElementById("bHang").value = b.hang;
  document.getElementById("bPushups").value = b.pushups;
  document.getElementById("bChair").value = b.chair;
  document.getElementById("bSrt").value = b.srt;
  document.getElementById("bBalance").value = String(b.balance);
  document.getElementById("bModMins").value = b.modMins;
  document.getElementById("bVigMins").value = b.vigMins;
  document.getElementById("bStrengthDays").value = b.strengthDays;
  document.getElementById("bWthr").value = b.wthr;
}

/* =========================================
   SOCIAL SHARING: FACEBOOK, INSTAGRAM, TIKTOK
========================================= */
function openSocialShareModal(initialPlatform = "tiktok", highlightTask = null) {
  const benchRes = calculateBenchmarks();
  let currentPlatform = initialPlatform;

  const meta = {
    tiktok: {
      title: "🎵 Share to TikTok",
      format: "story",
      cta: "Save 9:16 TikTok Card & Copy Caption",
      openUrl: "https://www.tiktok.com/upload",
      openLbl: "Open TikTok",
      hint: "Saves a crisp 9:16 photo/video card (1080×1920) and copies your viral TikTok caption & hashtags."
    },
    instagram: {
      title: "📸 Share to Instagram Stories / Reels",
      format: "story",
      cta: "Save 9:16 IG Story Card & Copy Caption",
      openUrl: "https://www.instagram.com/",
      openLbl: "Open Instagram",
      hint: "Exports a 9:16 Instagram Story/Reels card and copies your ready-to-paste caption + hashtags."
    },
    facebook: {
      title: "📘 Share to Facebook",
      format: "post",
      cta: "Share on Facebook Now",
      openUrl: null,
      openLbl: "Download 4:5 FB Feed PNG",
      hint: "Opens the Facebook post composer with your AgeDrop challenge link & caption, or saves a 4:5 Feed PNG."
    }
  };

  openModal(meta[currentPlatform].title, (body) => {
    const renderSheet = () => {
      const m = meta[currentPlatform];
      document.getElementById("modalTitle").textContent = m.title;
      const caption = buildSocialCaption(currentPlatform, benchRes, highlightTask);
      body.innerHTML = `
        <div class="social-grid">
          <button type="button" class="social-btn social-tiktok" data-switch="tiktok" style="opacity:${currentPlatform === 'tiktok' ? 1 : 0.6};">TikTok</button>
          <button type="button" class="social-btn social-instagram" data-switch="instagram" style="opacity:${currentPlatform === 'instagram' ? 1 : 0.6};">Instagram</button>
          <button type="button" class="social-btn social-facebook" data-switch="facebook" style="opacity:${currentPlatform === 'facebook' ? 1 : 0.6};">Facebook</button>
        </div>
        <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap;">
          <span class="bench-hint" style="flex:1;">${m.hint}</span>
          <button type="button" class="heat-chip ${state.hideAgeOnShare ? "active" : ""}" id="modalPrivacyToggle">
            <span>🔒</span>
            <span>${state.hideAgeOnShare ? "Age Hidden: ON" : "Age Hidden: OFF"}</span>
          </button>
        </div>
        <div class="emoji-preview" id="socialCaptionBox">${caption}</div>
        <button type="button" class="btn btn-primary" id="socialPrimaryAction" style="width: 100%;">${m.cta}</button>
        <div class="btn-row">
          <button type="button" class="btn btn-ghost btn-sm" id="socialCopyOnlyBtn">📋 Copy Caption</button>
          <button type="button" class="btn btn-ghost btn-sm" id="socialSecondaryBtn">${m.openLbl}</button>
        </div>
      `;

      body.querySelectorAll("[data-switch]").forEach(btn => {
        btn.addEventListener("click", () => {
          currentPlatform = btn.dataset.switch;
          renderSheet();
        });
      });

      body.querySelector("#modalPrivacyToggle").addEventListener("click", () => {
        state.hideAgeOnShare = !state.hideAgeOnShare;
        saveState();
        renderAll();
        renderSheet();
      });

      body.querySelector("#socialCopyOnlyBtn").addEventListener("click", async () => {
        try { await navigator.clipboard.writeText(caption); } catch (e) {}
        showToast(`${currentPlatform.toUpperCase()} caption copied! 📋`);
      });

      body.querySelector("#socialPrimaryAction").addEventListener("click", async () => {
        try { await navigator.clipboard.writeText(caption); } catch (e) {}
        if (currentPlatform === "facebook") {
          const shareUrl = buildChallengeURL(benchRes);
          const fbUrl = `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(shareUrl)}&quote=${encodeURIComponent(caption)}`;
          window.open(fbUrl, "_blank", "noopener,noreferrer");
          showToast("Opened Facebook share & copied caption! 📘");
          return;
        }
        await shareOrDownloadCard(m.format, caption, highlightTask, currentPlatform);
      });

      body.querySelector("#socialSecondaryBtn").addEventListener("click", async () => {
        if (currentPlatform === "facebook") {
          await shareOrDownloadCard("post", caption, highlightTask, "facebook");
        } else {
          try { await navigator.clipboard.writeText(caption); } catch (e) {}
          window.open(m.openUrl, "_blank", "noopener,noreferrer");
          showToast(`Caption copied — paste in ${currentPlatform === "tiktok" ? "TikTok" : "Instagram"}!`);
        }
      });
    };

    renderSheet();
  });
}

/* =========================================
   MODAL SYSTEM: GUIDED TESTS, DUEL & HELP
========================================= */
function openModal(title, renderFn) {
  closeModal();
  document.getElementById("modalTitle").textContent = title;
  const body = document.getElementById("modalBody");
  body.innerHTML = "";
  activeModalCleanup = renderFn(body) || null;
  document.getElementById("modalBackdrop").classList.add("open");
}

function closeModal() {
  if (typeof activeModalCleanup === "function") {
    activeModalCleanup();
    activeModalCleanup = null;
  }
  document.getElementById("modalBackdrop").classList.remove("open");
}

function openHelpGuide() {
  openModal("How AgeDrop Works", (body) => {
    body.innerHTML = `
      <div class="guide-step">
        <div class="guide-num">1</div>
        <div><strong>Keep your buddy alive</strong><br><span style="color: var(--muted);">Complete your 4 Core Habits to reach 100%, then keep going with Unlimited Overdrive Quests &amp; your own custom tasks to level up infinitely.</span></div>
      </div>
      <div class="guide-step">
        <div class="guide-num">2</div>
        <div><strong>Drop your exercise age (privately!)</strong><br><span style="color: var(--muted);">Targets scale fairly to your age. Your real age stays 100% private on shares by default — friends only see your AgeDrop (like -6 yrs)!</span></div>
      </div>
      <div class="guide-step">
        <div class="guide-num">3</div>
        <div><strong>Share to TikTok, Instagram &amp; Facebook</strong><br><span style="color: var(--muted);">Export 9:16 Story Cards, 4:5 Feed Cards, viral captions, or 1v1 AgeDrop Challenge links in 1 tap!</span></div>
      </div>
      <button type="button" class="btn btn-primary" id="gotItBtn" style="width: 100%;">Got It, Let's Go</button>
    `;
    body.querySelector("#gotItBtn").addEventListener("click", closeModal);
  });
}

function openChallengeModal() {
  const benchRes = calculateBenchmarks();
  const buildInviteMsg = () => {
    const u = buildChallengeURL(benchRes);
    if (state.hideAgeOnShare) {
      const badgeLine = benchRes.diff < 0
        ? `just unlocked a -${Math.abs(benchRes.diff)} AgeDrop badge (${plural(Math.abs(benchRes.diff), "year")} younger than my real age)`
        : `just scored ${benchRes.total}/100 on AgeDrop`;
      return `⚔️ AgeDrop 1v1 Challenge!\nI ${badgeLine} • ${plural(getTotalTasksDoneToday(), "task")} crushed today • ${benchRes.archetype.title}!\nCan you beat my AgeDrop? Your age stays private 🔒:\n${u}`;
    }
    const badgeLine = benchRes.diff < 0
      ? `just unlocked a -${Math.abs(benchRes.diff)} AgeDrop badge`
      : `scored Exercise Age ${benchRes.exerciseAge} on AgeDrop`;
    return `⚔️ AgeDrop 1v1 Challenge!\nI'm ${state.age} and ${badgeLine} (Exercise Age ${benchRes.exerciseAge} • ${plural(getTotalTasksDoneToday(), "task")} crushed today)!\nCan you beat my AgeDrop? Any age can win fairly:\n${u}`;
  };

  openModal("⚔️ Challenge a Friend Fairly", (body) => {
    body.innerHTML = `
      <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap;">
        <p class="bench-hint" style="flex:1;">Compares <strong>years dropped</strong> only — so any age can compete fairly without revealing real age!</p>
        <button type="button" class="heat-chip ${state.hideAgeOnShare ? "active" : ""}" id="challengePrivacyBtn">
          <span>🔒</span>
          <span id="challengePrivacyLbl">${state.hideAgeOnShare ? "Age Hidden: ON" : "Age Hidden: OFF"}</span>
        </button>
      </div>
      <div class="field">
        <label for="challengeFromName">Your Name on the Invite</label>
        <input id="challengeFromName" type="text" maxlength="18" placeholder="e.g. Omar, Sara, Alex" value="${state.userName.replace(/"/g, "&quot;")}" />
      </div>
      <div class="emoji-preview" id="challengeInvitePreview">${buildInviteMsg()}</div>
      <div class="btn-row">
        <button type="button" class="btn btn-primary" id="copyInviteBtn">📋 Copy Invite</button>
        <button type="button" class="btn btn-ghost" id="nativeInviteBtn">🚀 Share Now</button>
      </div>
    `;
    const nameIn = body.querySelector("#challengeFromName");
    const prev = body.querySelector("#challengeInvitePreview");
    const privBtn = body.querySelector("#challengePrivacyBtn");
    const privLbl = body.querySelector("#challengePrivacyLbl");

    privBtn.addEventListener("click", () => {
      state.hideAgeOnShare = !state.hideAgeOnShare;
      saveState();
      privBtn.classList.toggle("active", state.hideAgeOnShare);
      privLbl.textContent = state.hideAgeOnShare ? "Age Hidden: ON" : "Age Hidden: OFF";
      prev.textContent = buildInviteMsg();
      renderAll();
    });

    nameIn.addEventListener("input", () => {
      state.userName = nameIn.value.trim().slice(0, 18);
      saveState();
      prev.textContent = buildInviteMsg();
      renderAll();
    });

    body.querySelector("#copyInviteBtn").addEventListener("click", async () => {
      const msg = buildInviteMsg();
      try { await navigator.clipboard.writeText(msg); } catch (e) {}
      showToast("AgeDrop invite copied! Paste in WhatsApp, FB, or chat.");
      closeModal();
    });

    body.querySelector("#nativeInviteBtn").addEventListener("click", async () => {
      const msg = buildInviteMsg();
      if (navigator.share) {
        try {
          await navigator.share({ title: "AgeDrop 1v1 Challenge", text: msg });
          closeModal();
          return;
        } catch (e) { /* fallback */ }
      }
      try { await navigator.clipboard.writeText(msg); } catch (e) {}
      showToast("Challenge invite copied to clipboard!");
      closeModal();
    });
  });
}

function openRenamePetModal() {
  openModal("Name Your Buddy", (body) => {
    body.innerHTML = `
      <p class="bench-hint">Give your buddy a name — keep them alive and level them up with unlimited daily quests!</p>
      <div class="field">
        <label for="modalPetName">Buddy Name</label>
        <input id="modalPetName" type="text" maxlength="16" value="${(state.petName || "Pulse").replace(/"/g, "&quot;")}" />
      </div>
      <div class="preset-btns">
        <button type="button" class="btn btn-ghost btn-sm" data-pet="Pulse">Pulse</button>
        <button type="button" class="btn btn-ghost btn-sm" data-pet="Vibe">Vibe</button>
        <button type="button" class="btn btn-ghost btn-sm" data-pet="Spark">Spark</button>
        <button type="button" class="btn btn-ghost btn-sm" data-pet="Zest">Zest</button>
      </div>
      <button type="button" class="btn btn-primary" id="savePetBtn" style="width: 100%;">Save Name</button>
    `;
    const inp = body.querySelector("#modalPetName");
    body.querySelectorAll("[data-pet]").forEach(b => {
      b.addEventListener("click", () => { inp.value = b.dataset.pet; });
    });
    body.querySelector("#savePetBtn").addEventListener("click", () => {
      state.petName = inp.value.trim().slice(0, 16) || "Pulse";
      saveState();
      renderAll(true);
      closeModal();
      showToast(`Say hi to ${state.petName}! 💚`);
    });
  });
}

/* =========================================
   ACCURATE KINEMATIC EXERCISE DEMO ENGINE
========================================= */
const EXERCISE_DEMOS = {
  pushup: {
    tempo: "2s Lower • 1s Press",
    cycleSec: 2.8,
    mode: "reps",
    hasEasy: true,
    easyLabel: "Knee Mod",
    muscles: ["Chest", "Triceps", "Core"],
    cheers: ["Straight line! 💪", "Chest proud!", "Smooth press! 🔥", "Elbows at 45°!"],
    cues: [
      "Keep head, shoulders, hips, and ankles locked in one straight line.",
      "Hands planted directly under shoulders; bend elbows at ~45° as chest lowers.",
      "Exhale strongly as you press back up without sagging your lower back."
    ],
    mod: "Toggle 'Knee Mod' above to see joint-friendly knee push-ups — or do incline push-ups against a sturdy kitchen counter."
  },
  squat: {
    tempo: "Sit Hips Back • Drive Through Heels",
    cycleSec: 2.8,
    mode: "reps",
    hasEasy: true,
    easyLabel: "Chair Tap",
    muscles: ["Quads", "Glutes", "Core"],
    cheers: ["Hips back! 🔥", "Heels planted!", "Strong drive up! 💪", "Thighs parallel!"],
    cues: [
      "Keep your feet planted flat at shoulder-width (heels stay glued to the floor).",
      "Push your hips back first like sitting into a chair; reach arms forward for balance.",
      "Drive firmly through your heels to stand tall and squeeze glutes at the top."
    ],
    mod: "Toggle 'Chair Tap' above to lightly tap a sturdy chair on every rep — perfect for safe depth and knee comfort."
  },
  srt: {
    tempo: "Cross Legs • Lower Smoothly • Stand Tall",
    cycleSec: 4.4,
    mode: "reps",
    hasEasy: true,
    easyLabel: "1-Hand Assist",
    muscles: ["Hips", "Core", "Balance", "Legs"],
    cheers: ["Smooth descent! ✨", "No hands? 10/10! 🏆", "Core engaged!", "Rise tall! 💪"],
    cues: [
      "Stand barefoot on a flat mat and gently cross one foot in front of the other.",
      "Lower steadily into a cross-legged seat using leg & core control — try not to plop.",
      "Lean slightly forward and push through the outer edges of your feet to rise smoothly."
    ],
    mod: "Toggle '1-Hand Assist' above if you need light hand support — each hand/knee used is just -1 pt and keeps joints safe."
  },
  walk: {
    tempo: "Brisk Stride • Bent Arms Pumping",
    cycleSec: 1.05,
    mode: "steps",
    hasEasy: true,
    easyLabel: "Indoor Pace",
    muscles: ["Heart", "Legs", "Stamina"],
    cheers: ["Great cadence! 👟", "Arms pumping! ⚡", "Heart getting younger!", "Keep that rhythm! 🔥"],
    cues: [
      "Stand tall with eyes forward, shoulders relaxed, and core lightly braced.",
      "Bend elbows ~90° and swing arms naturally opposite your legs to drive speed.",
      "Land smoothly heel-to-toe at a brisk, warm, conversational pace."
    ],
    mod: "UAE Heat Tip: Toggle 'Indoor Pace' for AC mall loops, hallway power walks, or an incline treadmill."
  },
  wallsit: {
    tempo: "90° Knee Angle • Steady Breathing",
    cycleSec: 3.6,
    mode: "hold",
    hasEasy: true,
    easyLabel: "Half 45°",
    muscles: ["Quads", "Glutes", "Mental Grit"],
    cheers: ["Feel that burn! 🔥", "Back flat on wall!", "Keep breathing! 💨", "Rock solid legs! 💪"],
    cues: [
      "Press your upper back, shoulder blades, and lower back flat against the wall.",
      "Slide down until thighs are parallel to the floor and knees sit directly over ankles (90°).",
      "Rest hands lightly by your sides or hips — never hold your breath!"
    ],
    mod: "Toggle 'Half 45°' above for a gentler knee angle that still builds serious lower-body endurance."
  },
  plank: {
    tempo: "Isometric Hold • Brace Abs & Glutes",
    cycleSec: 3.6,
    mode: "hold",
    hasEasy: true,
    easyLabel: "Knee Plank",
    muscles: ["Deep Core", "Shoulders", "Glutes"],
    cheers: ["Core steel! 🛡️", "No hip sag!", "Steady breaths! 💨", "Holding strong! 🔥"],
    cues: [
      "Stack elbows directly beneath your shoulders and press forearms actively into the floor.",
      "Squeeze glutes and gently tuck ribs so ear, shoulder, hip, and ankle form one straight line.",
      "Take calm, rhythmic breaths — stop if your lower back starts to arch."
    ],
    mod: "Toggle 'Knee Plank' above to drop knees to the mat while keeping the exact same straight torso alignment."
  },
  balance: {
    tempo: "Soft Standing Knee • Eyes Locked Ahead",
    cycleSec: 3.2,
    mode: "hold",
    hasEasy: true,
    easyLabel: "Chair Assist",
    muscles: ["Ankles", "Glute Med", "Neuro-Balance"],
    cheers: ["Eyes on the spot! 🎯", "Statue steady! 🦩", "Great ankle control!", "Switch sides soon!"],
    cues: [
      "Root your standing foot firmly (big toe, pinky toe, and heel) with a micro-soft knee.",
      "Lift the other knee cleanly to hip height and extend arms lightly for balance.",
      "Fix your gaze on one non-moving spot at eye level to quiet wobbles."
    ],
    mod: "Toggle 'Chair Assist' above to keep fingertips hovering over a sturdy chair back for safe practice."
  },
  hang: {
    tempo: "Full Grip • Gentle Scapula Pull",
    cycleSec: 3.2,
    mode: "hold",
    hasEasy: true,
    easyLabel: "Toe Assist",
    muscles: ["Grip", "Forearms", "Lats", "Spine"],
    cheers: ["Iron grip! 🦍", "Shoulders away from ears!", "Spine decompressing! ✨", "Hold steady! 💪"],
    cues: [
      "Wrap thumbs around the bar just outside shoulder width and keep arms straight.",
      "Gently draw shoulders down away from your ears (active hang) while letting spine lengthen.",
      "Breathe steadily through your ribs and step down softly with control."
    ],
    mod: "Toggle 'Toe Assist' above to rest toes lightly on a step/box — or squeeze a rolled towel tightly for 30s if you have no bar."
  },
  calf: {
    tempo: "Rise High • 1s Peak Squeeze • Slow Lower",
    cycleSec: 2.4,
    mode: "reps",
    hasEasy: true,
    easyLabel: "Wall Support",
    muscles: ["Calves", "Achilles", "Ankles"],
    cheers: ["High on toes! ⬆️", "Squeeze at the top!", "Smooth slow lower!", "Springy ankles! ⚡"],
    cues: [
      "Keep the balls of both feet planted firmly as you drive straight up onto tiptoes.",
      "Pause for 1 full second at peak height to fire up your calves and ankle stabilizers.",
      "Lower your heels all the way back to the floor slowly — don't bounce."
    ],
    mod: "Toggle 'Wall Support' above to rest fingertips on a wall for extra balance, or try single-leg reps to level up."
  },
  stretch: {
    tempo: "Slow Overhead Reach • Deep Exhale",
    cycleSec: 4.2,
    mode: "flow",
    hasEasy: false,
    muscles: ["Thoracic Spine", "Lats", "Obliques"],
    cheers: ["Open those ribs! 🌊", "Exhale deeper!", "Bye desk stiffness! ✨", "Smooth & tall!"],
    cues: [
      "Plant feet slightly wider than hip-width and reach both arms tall overhead.",
      "Gently arc to one side while keeping both feet grounded — feel a clean side-body stretch.",
      "Exhale smoothly at each side, then sweep tall through center to the opposite side."
    ],
    mod: "Works equally well seated in a chair during office breaks — move only into a comfortable, pain-free stretch."
  },
  breathe: {
    tempo: "4s Inhale • 2s Hold • 4s Exhale • 2s Rest",
    cycleSec: 12.0,
    mode: "breath",
    hasEasy: false,
    muscles: ["Heart Rate", "Nervous System", "Recovery"],
    cheers: ["Slow & calm... 🫧", "Drop your shoulders", "HRV rising! 💚", "Deep reset ✨"],
    cues: [
      "Follow the glowing orb: inhale slowly through your nose for 4 seconds as it expands.",
      "Pause gently for 2 seconds at the top while relaxing your jaw and shoulders.",
      "Exhale smoothly for 4 seconds to lower heart rate and accelerate overnight recovery."
    ],
    mod: "Pair 4 calm breath cycles with a glass of water (250ml) or right before lights-out for deeper sleep."
  }
};

function inferAnimFromTask(title, cat = "") {
  const s = `${title} ${cat}`.toLowerCase();
  if (s.includes("sitting-rising") || s.includes("sit-rise") || s.includes("floor sit") || s.includes("srt")) return "srt";
  if (s.includes("push")) return "pushup";
  if (s.includes("wall sit") || s.includes("wallsit")) return "wallsit";
  if (s.includes("plank")) return "plank";
  if (s.includes("hang") || s.includes("grip") || s.includes("pull")) return "hang";
  if (s.includes("calf") || s.includes("tiptoe")) return "calf";
  if (s.includes("balance") || s.includes("one-leg") || s.includes("one leg") || s.includes("single-leg") || s.includes("single leg")) return "balance";
  if (s.includes("squat") || s.includes("chair") || s.includes("lunge") || s.includes("sit")) return "squat";
  if (s.includes("stretch") || s.includes("unwind") || s.includes("yoga") || s.includes("desk")) return "stretch";
  if (s.includes("walk") || s.includes("run") || s.includes("stair") || s.includes("step") || s.includes("cycle") || s.includes("swim") || s.includes("padel") || s.includes("jump") || s.includes("cardio")) return "walk";
  if (s.includes("water") || s.includes("sleep") || s.includes("protein") || s.includes("breath") || s.includes("sugar") || s.includes("habit")) return "breathe";
  const c = String(cat).toLowerCase();
  if (c === "strength") return "squat";
  if (c === "mobility") return "stretch";
  if (c === "habits") return "breathe";
  return "walk";
}

const lerp = (a, b, t) => a + (b - a) * t;
const smooth01 = (t) => t * t * (3 - 2 * t);
const fmt = (n) => n.toFixed(1);

// Exact 2-bone inverse kinematics so hands and feet stay 100% pinned to floor/bar/wall
function solve2BoneIK(p1, p2, L1, L2, bendDir = 1) {
  const dx = p2.x - p1.x;
  const dy = p2.y - p1.y;
  const dist = Math.hypot(dx, dy) || 0.001;
  const d = clamp(dist, Math.abs(L1 - L2) + 0.5, L1 + L2 - 0.5);
  const a = (L1 * L1 - L2 * L2 + d * d) / (2 * d);
  const h = Math.sqrt(Math.max(0, L1 * L1 - a * a));
  const mx = p1.x + (a * dx) / dist;
  const my = p1.y + (a * dy) / dist;
  return {
    x: mx + (bendDir * h * (-dy)) / dist,
    y: my + (bendDir * h * dx) / dist
  };
}

function drawHead(cx, cy, faceDir = 1) {
  const eyeX = cx + faceDir * 4.2;
  return `
    <circle cx="${fmt(cx)}" cy="${fmt(cy)}" r="12" class="fig-head"/>
    <path d="M${fmt(cx - 10.5)} ${fmt(cy - 4.5)} Q${fmt(cx)} ${fmt(cy - 8)} ${fmt(cx + 10.5)} ${fmt(cy - 4.5)}" class="fig-head-band"/>
    <circle cx="${fmt(eyeX)}" cy="${fmt(cy + 1)}" r="1.8" fill="var(--text)"/>
  `;
}

function drawJoint(p, r = 3.2) {
  return `<circle cx="${fmt(p.x)}" cy="${fmt(p.y)}" r="${r}" class="fig-joint"/>`;
}

// Computes biomechanically accurate SVG frame + live phase label at normalized cycle progress u in [0, 1)
function computeExerciseFrame(animKey, u, easyMode = false) {
  const floorY = 156;

  if (animKey === "pushup") {
    // 0..0.55 smooth lower, 0.55..0.68 bottom pause, 0.68..1.0 strong press up
    let depth = 0;
    let phase = "⬇ LOWER SLOWLY";
    if (u < 0.55) {
      depth = smooth01(u / 0.55);
      phase = "⬇ LOWER (2s)";
    } else if (u < 0.68) {
      depth = 1;
      phase = "⏸ CHEST NEAR MAT";
    } else {
      depth = 1 - smooth01((u - 0.68) / 0.32);
      phase = "⬆ EXHALE & PRESS!";
    }

    const hand = { x: 86, y: 150 };
    const anchor = easyMode ? { x: 178, y: 150 } : { x: 214, y: 150 };
    const bodyLen = easyMode ? 96 : 132;
    const angle = lerp(easyMode ? 0.50 : 0.39, 0.14, depth);
    const shoulder = {
      x: anchor.x - bodyLen * Math.cos(angle),
      y: anchor.y - bodyLen * Math.sin(angle)
    };
    const hip = {
      x: lerp(shoulder.x, anchor.x, 0.55),
      y: lerp(shoulder.y, anchor.y, 0.55)
    };
    const head = {
      x: shoulder.x - 19 * Math.cos(angle),
      y: shoulder.y - 19 * Math.sin(angle) - 2
    };
    // Elbow bends cleanly backward toward torso (never through the floor!)
    const elbow = solve2BoneIK(shoulder, hand, 27, 27, -1);
    const backHand = { x: hand.x + 8, y: 148 };
    const backElbow = solve2BoneIK({ x: shoulder.x + 6, y: shoulder.y - 2 }, backHand, 27, 27, -1);
    const glowR = 11 + depth * 9;

    const extraEasy = easyMode
      ? `<line x1="${fmt(anchor.x)}" y1="${fmt(anchor.y)}" x2="${fmt(anchor.x + 30)}" y2="${fmt(anchor.y - 14)}" class="fig-stroke"/>
         <circle cx="${fmt(anchor.x)}" cy="${fmt(anchor.y)}" r="4.5" class="fig-anchor"/>`
      : `<circle cx="${fmt(anchor.x)}" cy="${fmt(anchor.y)}" r="4" class="fig-anchor"/>`;

    const svg = `
      <line x1="22" y1="${floorY}" x2="250" y2="${floorY}" class="fig-prop"/>
      <rect x="46" y="${floorY - 4}" width="186" height="5" rx="2.5" fill="var(--accent)" opacity="0.22"/>
      <line x1="${fmt(head.x)}" y1="${fmt(head.y - 14)}" x2="${fmt(anchor.x)}" y2="${fmt(anchor.y - 14)}" class="fig-guide"/>
      <text x="${fmt((head.x + anchor.x) / 2)}" y="${fmt((head.y + anchor.y) / 2 - 22)}" text-anchor="middle" class="fig-label">
        ${easyMode ? "✓ STRAIGHT KNEE PLANK" : "✓ STRAIGHT LINE"}
      </text>
      <circle cx="${fmt(shoulder.x + 6)}" cy="${fmt(shoulder.y + 8)}" r="${fmt(glowR)}" fill="var(--accent)" opacity="${fmt(0.14 + depth * 0.25)}"/>
      <polyline points="${fmt(shoulder.x + 6)},${fmt(shoulder.y - 2)} ${fmt(backElbow.x)},${fmt(backElbow.y)} ${fmt(backHand.x)},${fmt(backHand.y)}" class="fig-limb-back"/>
      ${extraEasy}
      <line x1="${fmt(shoulder.x)}" y1="${fmt(shoulder.y)}" x2="${fmt(anchor.x)}" y2="${fmt(anchor.y)}" class="fig-torso"/>
      <polyline points="${fmt(shoulder.x)},${fmt(shoulder.y)} ${fmt(elbow.x)},${fmt(elbow.y)} ${fmt(hand.x)},${fmt(hand.y)}" class="fig-limb-front"/>
      ${drawJoint(shoulder)}${drawJoint(elbow)}${drawJoint(hip)}
      <circle cx="${fmt(hand.x)}" cy="${fmt(hand.y)}" r="4" class="fig-anchor"/>
      ${drawHead(head.x, head.y, -1)}
    `;
    return { svg, phase };
  }

  if (animKey === "squat") {
    let depth = 0;
    let phase = "⬇ HIPS BACK";
    if (u < 0.48) {
      depth = smooth01(u / 0.48);
      phase = easyMode ? "⬇ TAP THE CHAIR" : "⬇ SIT HIPS BACK";
    } else if (u < 0.62) {
      depth = 1;
      phase = easyMode ? "🪑 LIGHT TAP!" : "⏸ THIGHS PARALLEL";
    } else {
      depth = 1 - smooth01((u - 0.62) / 0.38);
      phase = "⬆ DRIVE THROUGH HEELS!";
    }

    const ankle = { x: 140, y: 150 };
    const backAnkle = { x: 132, y: 148 };
    const hip = { x: lerp(134, 92, depth), y: lerp(93, 117, depth) };
    const knee = solve2BoneIK(hip, ankle, 32, 32, -1);
    const backKnee = solve2BoneIK({ x: hip.x - 4, y: hip.y - 1 }, backAnkle, 32, 32, -1);
    const shoulder = { x: hip.x + lerp(2, 16, depth), y: hip.y - lerp(39, 34, depth) };
    const head = { x: shoulder.x + lerp(1, 5, depth), y: shoulder.y - 18 };
    const hand = { x: shoulder.x + lerp(8, 38, depth), y: shoulder.y + lerp(32, 3, depth) };
    const elbow = solve2BoneIK(shoulder, hand, 19, 19, 1);

    const chairOpacity = easyMode ? 0.92 : 0.25;
    const chairMarkup = `
      <g opacity="${chairOpacity}">
        <rect x="52" y="114" width="44" height="7" rx="3" class="fig-prop-fill"/>
        <line x1="56" y1="68" x2="56" y2="${floorY}" class="fig-prop"/>
        <line x1="92" y1="121" x2="92" y2="${floorY}" class="fig-prop"/>
      </g>
    `;

    const svg = `
      <line x1="26" y1="${floorY}" x2="246" y2="${floorY}" class="fig-prop"/>
      ${chairMarkup}
      ${depth > 0.72 ? `<line x1="${fmt(hip.x)}" y1="${fmt(hip.y)}" x2="${fmt(knee.x + 12)}" y2="${fmt(hip.y)}" class="fig-guide"/>
      <text x="${fmt(knee.x + 16)}" y="${fmt(hip.y + 3)}" class="fig-label">PARALLEL ✓</text>` : ""}
      <circle cx="${fmt((hip.x + knee.x) / 2)}" cy="${fmt((hip.y + knee.y) / 2)}" r="${fmt(10 + depth * 8)}" fill="var(--accent)" opacity="${fmt(0.12 + depth * 0.24)}"/>
      <polyline points="${fmt(hip.x - 4)},${fmt(hip.y - 1)} ${fmt(backKnee.x)},${fmt(backKnee.y)} ${fmt(backAnkle.x)},${fmt(backAnkle.y)} ${fmt(backAnkle.x + 14)},${fmt(backAnkle.y + 2)}" class="fig-limb-back"/>
      <line x1="${fmt(hip.x)}" y1="${fmt(hip.y)}" x2="${fmt(shoulder.x)}" y2="${fmt(shoulder.y)}" class="fig-torso"/>
      <polyline points="${fmt(hip.x)},${fmt(hip.y)} ${fmt(knee.x)},${fmt(knee.y)} ${fmt(ankle.x)},${fmt(ankle.y)} ${fmt(ankle.x + 16)},${fmt(ankle.y + 2)}" class="fig-limb-front"/>
      <polyline points="${fmt(shoulder.x)},${fmt(shoulder.y)} ${fmt(elbow.x)},${fmt(elbow.y)} ${fmt(hand.x)},${fmt(hand.y)}" class="fig-limb-front"/>
      ${drawJoint(hip)}${drawJoint(knee)}${drawJoint(shoulder)}
      <circle cx="${fmt(ankle.x)}" cy="${fmt(ankle.y + 2)}" r="3.5" class="fig-anchor"/>
      ${drawHead(head.x, head.y, 1)}
      <text x="148" y="${floorY + 14}" text-anchor="middle" class="fig-muted-label">HEELS PLANTED</text>
    `;
    return { svg, phase };
  }

  if (animKey === "srt") {
    // Dedicated Sitting-Rising Floor Mobility Animation
    let depth = 0;
    let phase = "⬇ CROSS & LOWER";
    if (u < 0.42) {
      depth = smooth01(u / 0.42);
      phase = "⬇ CROSS LEGS & LOWER";
    } else if (u < 0.60) {
      depth = 1;
      phase = easyMode ? "✋ 1-HAND SUPPORT" : "🏆 SEATED — NO HANDS!";
    } else {
      depth = 1 - smooth01((u - 0.60) / 0.40);
      phase = "⬆ LEAN & RISE TALL!";
    }

    const cx = 132;
    const hip = { x: cx, y: lerp(94, 145, depth) };
    const shoulder = { x: cx, y: hip.y - lerp(38, 34, depth) };
    const head = { x: cx, y: shoulder.y - 18 };

    // Left & right feet cross smoothly into lotus/cross-legged seat on the mat
    const lFoot = { x: lerp(cx - 14, cx + 16, depth), y: lerp(152, 150, depth) };
    const rFoot = { x: lerp(cx + 14, cx - 16, depth), y: lerp(152, 152, depth) };
    const lKnee = { x: lerp(cx - 16, cx - 32, depth), y: lerp(124, 144, depth) };
    const rKnee = { x: lerp(cx + 16, cx + 32, depth), y: lerp(124, 144, depth) };

    // Arms out for balance (or 1 hand touching mat in easyMode)
    const lHand = { x: lerp(cx - 26, cx - 42, depth), y: lerp(shoulder.y + 24, shoulder.y + 6, depth) };
    const rHand = easyMode
      ? { x: lerp(cx + 26, cx + 36, depth), y: lerp(shoulder.y + 24, 150, depth) }
      : { x: lerp(cx + 26, cx + 42, depth), y: lerp(shoulder.y + 24, shoulder.y + 6, depth) };

    const svg = `
      <line x1="26" y1="${floorY}" x2="242" y2="${floorY}" class="fig-prop"/>
      <rect x="64" y="${floorY - 4}" width="136" height="5" rx="2.5" fill="var(--accent)" opacity="0.25"/>
      <text x="${cx}" y="22" text-anchor="middle" class="fig-label">
        ${easyMode ? "SAFE MOD: 1-HAND ASSIST (-1 PT)" : (depth > 0.7 ? "✓ NO HANDS USED (10/10!)" : "CONTROLLED CROSS-LEG")}
      </text>
      <polyline points="${fmt(hip.x)},${fmt(hip.y)} ${fmt(lKnee.x)},${fmt(lKnee.y)} ${fmt(lFoot.x)},${fmt(lFoot.y)}" class="fig-limb-back"/>
      <polyline points="${fmt(hip.x)},${fmt(hip.y)} ${fmt(rKnee.x)},${fmt(rKnee.y)} ${fmt(rFoot.x)},${fmt(rFoot.y)}" class="fig-limb-front"/>
      <line x1="${fmt(hip.x)}" y1="${fmt(hip.y)}" x2="${fmt(shoulder.x)}" y2="${fmt(shoulder.y)}" class="fig-torso"/>
      <line x1="${fmt(shoulder.x)}" y1="${fmt(shoulder.y)}" x2="${fmt(lHand.x)}" y2="${fmt(lHand.y)}" class="fig-limb-front"/>
      <line x1="${fmt(shoulder.x)}" y1="${fmt(shoulder.y)}" x2="${fmt(rHand.x)}" y2="${fmt(rHand.y)}" class="${easyMode ? "fig-stroke" : "fig-limb-front"}"/>
      ${drawJoint(hip)}${drawJoint(lKnee)}${drawJoint(rKnee)}
      ${easyMode && depth > 0.65 ? `<circle cx="${fmt(rHand.x)}" cy="${fmt(rHand.y)}" r="5" class="fig-anchor"/>` : ""}
      ${drawHead(head.x, head.y, 1)}
    `;
    return { svg, phase };
  }

  if (animKey === "wallsit") {
    // Gentle entry settle + isometric quad hold & breath rhythm
    const breath = Math.sin(u * Math.PI * 2);
    const phase = breath > 0 ? "💨 INHALE CALMLY" : "🔥 HOLD & BRACE QUADS";
    const wallX = 82;
    const hip = easyMode ? { x: 96, y: 98 } : { x: 96, y: 118 };
    const knee = easyMode ? { x: 136, y: 112 } : { x: 144, y: 118 };
    const ankle = easyMode ? { x: 142, y: 152 } : { x: 144, y: 152 };
    const shoulder = { x: 96, y: hip.y - 40 - breath * 1.4 };
    const head = { x: 99, y: shoulder.y - 18 };

    const angleGuide = easyMode
      ? `<text x="150" y="108" class="fig-label">45° KNEE-FRIENDLY</text>`
      : `<polyline points="${fmt(knee.x - 14)},${fmt(knee.y)} ${fmt(knee.x - 14)},${fmt(knee.y + 14)} ${fmt(knee.x)},${fmt(knee.y + 14)}" class="fig-guide"/>
         <text x="${fmt(knee.x + 12)}" y="${fmt(knee.y + 4)}" class="fig-label">90° PERFECT</text>`;

    const svg = `
      <rect x="64" y="18" width="18" height="${floorY - 18}" rx="4" class="fig-prop-fill"/>
      <line x1="42" y1="${floorY}" x2="246" y2="${floorY}" class="fig-prop"/>
      <line x1="${wallX + 6}" y1="${fmt(shoulder.y)}" x2="${wallX + 6}" y2="${fmt(hip.y)}" class="fig-guide"/>
      ${angleGuide}
      <ellipse cx="${fmt((hip.x + knee.x) / 2)}" cy="${fmt((hip.y + knee.y) / 2)}" rx="${fmt(16 + (breath + 1) * 4)}" ry="${fmt(9 + (breath + 1) * 2.5)}" fill="var(--accent)" opacity="${fmt(0.18 + (breath + 1) * 0.12)}"/>
      <polyline points="${fmt(hip.x - 4)},${fmt(hip.y - 2)} ${fmt(knee.x - 5)},${fmt(knee.y - 2)} ${fmt(ankle.x - 5)},${fmt(ankle.y)} ${fmt(ankle.x + 10)},${fmt(ankle.y + 2)}" class="fig-limb-back"/>
      <line x1="${fmt(hip.x)}" y1="${fmt(hip.y)}" x2="${fmt(shoulder.x)}" y2="${fmt(shoulder.y)}" class="fig-torso"/>
      <polyline points="${fmt(shoulder.x)},${fmt(shoulder.y + 4)} ${fmt(shoulder.x + 10)},${fmt(shoulder.y + 24)} ${fmt(shoulder.x + 30)},${fmt(shoulder.y + 28)}" class="fig-stroke"/>
      <polyline points="${fmt(hip.x)},${fmt(hip.y)} ${fmt(knee.x)},${fmt(knee.y)} ${fmt(ankle.x)},${fmt(ankle.y)} ${fmt(ankle.x + 16)},${fmt(ankle.y + 2)}" class="fig-limb-front"/>
      ${drawJoint(hip)}${drawJoint(knee)}${drawJoint(shoulder)}
      <circle cx="${fmt(ankle.x)}" cy="${fmt(ankle.y + 2)}" r="3.5" class="fig-anchor"/>
      ${drawHead(head.x, head.y, 1)}
      <text x="150" y="${floorY + 14}" text-anchor="middle" class="fig-muted-label">BACK FLAT AGAINST WALL</text>
    `;
    return { svg, phase };
  }

  if (animKey === "plank") {
    const pulse = (Math.sin(u * Math.PI * 2) + 1) / 2;
    const phase = pulse > 0.5 ? "🛡️ BRACE CORE TIGHT" : "💨 STEADY BREATHING";
    const elbow = { x: 88, y: 150 };
    const hand = { x: 60, y: 150 };
    const shoulder = { x: 88, y: 112 - pulse * 1.6 };
    const anchor = easyMode ? { x: 182, y: 150 } : { x: 218, y: 150 };
    const hip = { x: lerp(shoulder.x, anchor.x, 0.52), y: lerp(shoulder.y, anchor.y, 0.52) };
    const head = { x: shoulder.x - 22, y: shoulder.y - 7 };

    const legExtra = easyMode
      ? `<line x1="${fmt(anchor.x)}" y1="${fmt(anchor.y)}" x2="${fmt(anchor.x + 28)}" y2="${fmt(anchor.y - 12)}" class="fig-stroke"/>`
      : "";

    const svg = `
      <line x1="22" y1="${floorY}" x2="250" y2="${floorY}" class="fig-prop"/>
      <rect x="44" y="${floorY - 4}" width="188" height="5" rx="2.5" fill="var(--accent)" opacity="0.22"/>
      <line x1="${fmt(head.x)}" y1="${fmt(head.y - 16)}" x2="${fmt(anchor.x)}" y2="${fmt(anchor.y - 16)}" class="fig-guide"/>
      <text x="${fmt((head.x + anchor.x) / 2)}" y="${fmt((head.y + anchor.y) / 2 - 24)}" text-anchor="middle" class="fig-label">
        ${easyMode ? "✓ STRAIGHT KNEE PLANK" : "✓ ZERO LOWER-BACK SAG"}
      </text>
      <ellipse cx="${fmt(hip.x - 10)}" cy="${fmt(hip.y + 4)}" rx="${fmt(18 + pulse * 8)}" ry="${fmt(9 + pulse * 4)}" fill="var(--accent)" opacity="${fmt(0.18 + pulse * 0.22)}"/>
      ${legExtra}
      <line x1="${fmt(shoulder.x)}" y1="${fmt(shoulder.y)}" x2="${fmt(anchor.x)}" y2="${fmt(anchor.y)}" class="fig-torso"/>
      <polyline points="${fmt(shoulder.x)},${fmt(shoulder.y)} ${fmt(elbow.x)},${fmt(elbow.y)} ${fmt(hand.x)},${fmt(hand.y)}" class="fig-limb-front"/>
      ${drawJoint(shoulder)}${drawJoint(hip)}${drawJoint(elbow)}
      <circle cx="${fmt(anchor.x)}" cy="${fmt(anchor.y)}" r="4" class="fig-anchor"/>
      ${drawHead(head.x, head.y, -1)}
    `;
    return { svg, phase };
  }

  if (animKey === "balance") {
    const sway = Math.sin(u * Math.PI * 2) * (easyMode ? 1.0 : 2.2);
    const phase = Math.abs(sway) < 1.2 ? "🎯 LOCKED & STEADY!" : "⚖️ MICRO-ADJUSTING";
    const foot = { x: 132, y: 152 };
    const rad = (sway * Math.PI) / 180;
    const rot = (dx, dy) => ({
      x: foot.x + dx * Math.cos(rad) - dy * Math.sin(rad),
      y: foot.y + dx * Math.sin(rad) + dy * Math.cos(rad)
    });
    const hip = rot(0, -60);
    const kneeStand = rot(2, -30);
    const shoulder = rot(0, -100);
    const head = rot(0, -118);
    const liftKnee = rot(26, -54);
    const liftFoot = rot(22, -26);
    const lHand = easyMode ? { x: 82, y: 84 } : rot(-38, -86 + sway * 1.5);
    const rHand = rot(38, -86 - sway * 1.5);

    const chairAssist = easyMode
      ? `<g opacity="0.88">
           <line x1="80" y1="84" x2="80" y2="${floorY}" class="fig-prop"/>
           <line x1="56" y1="118" x2="80" y2="118" class="fig-prop"/>
           <line x1="56" y1="118" x2="56" y2="${floorY}" class="fig-prop"/>
         </g>`
      : "";

    const svg = `
      <line x1="30" y1="${floorY}" x2="246" y2="${floorY}" class="fig-prop"/>
      ${chairAssist}
      <line x1="${fmt(head.x + 14)}" y1="${fmt(head.y)}" x2="218" y2="${fmt(head.y)}" class="fig-guide"/>
      <circle cx="222" cy="${fmt(head.y)}" r="6" fill="none" stroke="var(--accent)" stroke-width="2"/>
      <circle cx="222" cy="${fmt(head.y)}" r="2" fill="var(--accent)"/>
      <text x="222" y="${fmt(head.y + 17)}" text-anchor="middle" class="fig-label">FOCUS SPOT</text>
      <polyline points="${fmt(hip.x)},${fmt(hip.y)} ${fmt(kneeStand.x)},${fmt(kneeStand.y)} ${fmt(foot.x)},${fmt(foot.y)} ${fmt(foot.x + 13)},${fmt(foot.y + 2)}" class="fig-stroke"/>
      <polyline points="${fmt(hip.x)},${fmt(hip.y)} ${fmt(liftKnee.x)},${fmt(liftKnee.y)} ${fmt(liftFoot.x)},${fmt(liftFoot.y)}" class="fig-limb-front"/>
      <line x1="${fmt(hip.x)}" y1="${fmt(hip.y)}" x2="${fmt(shoulder.x)}" y2="${fmt(shoulder.y)}" class="fig-torso"/>
      <line x1="${fmt(shoulder.x)}" y1="${fmt(shoulder.y)}" x2="${fmt(lHand.x)}" y2="${fmt(lHand.y)}" class="fig-limb-front"/>
      <line x1="${fmt(shoulder.x)}" y1="${fmt(shoulder.y)}" x2="${fmt(rHand.x)}" y2="${fmt(rHand.y)}" class="fig-limb-front"/>
      ${drawJoint(hip)}${drawJoint(liftKnee)}
      <circle cx="${fmt(foot.x)}" cy="${fmt(foot.y + 2)}" r="4" class="fig-anchor"/>
      ${drawHead(head.x, head.y, 1)}
    `;
    return { svg, phase };
  }

  if (animKey === "hang") {
    // Hands 100% locked onto the bar while shoulders perform smooth active-scapula engagement!
    const engage = (Math.sin(u * Math.PI * 2 - Math.PI / 2) + 1) / 2;
    const sway = Math.sin(u * Math.PI * 2) * 3.5;
    const phase = engage > 0.55 ? "💪 ACTIVE SHOULDERS DOWN" : "✨ LENGTHEN & BREATHE";
    const barY = 24;
    const lHand = { x: 108, y: barY };
    const rHand = { x: 156, y: barY };
    const shoulderY = lerp(62, 54, engage);
    const lShoulder = { x: 118, y: shoulderY };
    const rShoulder = { x: 146, y: shoulderY };
    const midShoulder = { x: 132, y: shoulderY };
    const head = { x: 132, y: shoulderY - 9 };
    const hip = { x: 132 + sway * 0.6, y: shoulderY + 42 };
    const lFoot = { x: 124 + sway, y: easyMode ? 140 : hip.y + 42 };
    const rFoot = { x: 140 + sway, y: easyMode ? 140 : hip.y + 42 };

    const boxMarkup = easyMode
      ? `<rect x="104" y="140" width="56" height="16" rx="4" class="fig-prop-fill"/>
         <text x="132" y="170" text-anchor="middle" class="fig-label">TOE-ASSISTED MOD</text>`
      : `<text x="132" y="168" text-anchor="middle" class="fig-muted-label">HANDS LOCKED • RELAX NECK</text>`;

    const svg = `
      <line x1="54" y1="${barY}" x2="210" y2="${barY}" class="fig-prop" style="stroke-width: 6.5;"/>
      <circle cx="${fmt(lHand.x)}" cy="${barY}" r="${fmt(7 + engage * 4)}" fill="var(--accent)" opacity="0.24"/>
      <circle cx="${fmt(rHand.x)}" cy="${barY}" r="${fmt(7 + engage * 4)}" fill="var(--accent)" opacity="0.24"/>
      <line x1="${fmt(lHand.x)}" y1="${barY}" x2="${fmt(lShoulder.x)}" y2="${fmt(lShoulder.y)}" class="fig-limb-front"/>
      <line x1="${fmt(rHand.x)}" y1="${barY}" x2="${fmt(rShoulder.x)}" y2="${fmt(rShoulder.y)}" class="fig-limb-front"/>
      <line x1="${fmt(lShoulder.x)}" y1="${fmt(lShoulder.y)}" x2="${fmt(rShoulder.x)}" y2="${fmt(rShoulder.y)}" class="fig-torso"/>
      <line x1="${fmt(midShoulder.x)}" y1="${fmt(midShoulder.y)}" x2="${fmt(hip.x)}" y2="${fmt(hip.y)}" class="fig-torso"/>
      <line x1="${fmt(hip.x - 5)}" y1="${fmt(hip.y)}" x2="${fmt(lFoot.x)}" y2="${fmt(lFoot.y)}" class="fig-stroke"/>
      <line x1="${fmt(hip.x + 5)}" y1="${fmt(hip.y)}" x2="${fmt(rFoot.x)}" y2="${fmt(rFoot.y)}" class="fig-stroke"/>
      <circle cx="${fmt(lHand.x)}" cy="${barY}" r="4.5" class="fig-anchor"/>
      <circle cx="${fmt(rHand.x)}" cy="${barY}" r="4.5" class="fig-anchor"/>
      ${drawHead(head.x, head.y, 1)}
      ${boxMarkup}
    `;
    return { svg, phase };
  }

  if (animKey === "calf") {
    // Balls of feet stay 100% pinned to floor while heels lift high & pause!
    let lift = 0;
    let phase = "⬆ RISE ONTO TOES";
    if (u < 0.38) {
      lift = smooth01(u / 0.38);
      phase = "⬆ DRIVE UP HIGH";
    } else if (u < 0.62) {
      lift = 1;
      phase = "⏸ 1s CALF SQUEEZE!";
    } else {
      lift = 1 - smooth01((u - 0.62) / 0.38);
      phase = "⬇ LOWER SLOWLY";
    }

    const risePx = lift * 17;
    const toe = { x: 146, y: 154 }; // PINNED TO FLOOR!
    const ankle = { x: 128 + lift * 4, y: 150 - risePx };
    const heel = { x: 120 + lift * 5, y: 154 - risePx };
    const knee = { x: 130, y: 118 - risePx };
    const hip = { x: 128, y: 86 - risePx };
    const shoulder = { x: 128, y: 48 - risePx };
    const head = { x: 129, y: 30 - risePx };

    const wallMarkup = easyMode
      ? `<rect x="172" y="24" width="14" height="${floorY - 24}" rx="3" class="fig-prop-fill"/>
         <line x1="${fmt(shoulder.x)}" y1="${fmt(shoulder.y + 4)}" x2="172" y2="${fmt(shoulder.y + 8)}" class="fig-stroke"/>`
      : `<line x1="${fmt(shoulder.x)}" y1="${fmt(shoulder.y + 4)}" x2="${fmt(shoulder.x + 4)}" y2="${fmt(shoulder.y + 34)}" class="fig-stroke"/>`;

    const svg = `
      <line x1="30" y1="${floorY}" x2="246" y2="${floorY}" class="fig-prop"/>
      ${lift > 0.2 ? `<line x1="108" y1="${floorY - 2}" x2="108" y2="${fmt(heel.y)}" class="fig-guide"/>
      <text x="98" y="${fmt((floorY + heel.y) / 2 + 3)}" text-anchor="end" class="fig-label">+${Math.round(risePx)}mm</text>` : ""}
      <ellipse cx="${fmt(ankle.x - 4)}" cy="${fmt((knee.y + ankle.y) / 2)}" rx="${fmt(7 + lift * 6)}" ry="${fmt(14 + lift * 4)}" fill="var(--accent)" opacity="${fmt(0.14 + lift * 0.28)}"/>
      <line x1="${fmt(hip.x)}" y1="${fmt(hip.y)}" x2="${fmt(shoulder.x)}" y2="${fmt(shoulder.y)}" class="fig-torso"/>
      <polyline points="${fmt(hip.x)},${fmt(hip.y)} ${fmt(knee.x)},${fmt(knee.y)} ${fmt(ankle.x)},${fmt(ankle.y)}" class="fig-limb-front"/>
      <polyline points="${fmt(heel.x)},${fmt(heel.y)} ${fmt(ankle.x)},${fmt(ankle.y)} ${fmt(toe.x)},${fmt(toe.y)}" class="fig-limb-front"/>
      ${wallMarkup}
      ${drawJoint(ankle)}${drawJoint(knee)}
      <circle cx="${fmt(toe.x)}" cy="${fmt(toe.y)}" r="4" class="fig-anchor"/>
      ${drawHead(head.x, head.y, 1)}
      <text x="136" y="${floorY + 14}" text-anchor="middle" class="fig-muted-label">TOES PINNED • HEELS LIFT</text>
    `;
    return { svg, phase };
  }

  if (animKey === "stretch") {
    // Flowing side-bend overhead spine reach with grounded feet
    const lean = Math.sin(u * Math.PI * 2); // -1 left, +1 right
    const phase = lean > 0.25 ? "🌊 REACH RIGHT & EXHALE" : lean < -0.25 ? "🌊 REACH LEFT & EXHALE" : "✨ TALL CENTER REACH";
    const hip = { x: 132, y: 102 };
    const angle = lean * 0.34;
    const shoulder = { x: hip.x + Math.sin(angle) * 40, y: hip.y - Math.cos(angle) * 40 };
    const head = { x: shoulder.x + Math.sin(angle) * 18, y: shoulder.y - Math.cos(angle) * 18 };
    const handTop = { x: shoulder.x + Math.sin(angle * 1.45) * 44, y: shoulder.y - Math.cos(angle * 1.45) * 44 };
    const lElbow = { x: (shoulder.x + handTop.x) / 2 - 14 * Math.cos(angle), y: (shoulder.y + handTop.y) / 2 - 6 };
    const rElbow = { x: (shoulder.x + handTop.x) / 2 + 14 * Math.cos(angle), y: (shoulder.y + handTop.y) / 2 - 6 };

    const svg = `
      <line x1="30" y1="${floorY}" x2="246" y2="${floorY}" class="fig-prop"/>
      <path d="M84 36 Q132 10 180 36" class="fig-guide"/>
      <line x1="${fmt(hip.x)}" y1="${fmt(hip.y)}" x2="108" y2="152" class="fig-stroke"/>
      <line x1="${fmt(hip.x)}" y1="${fmt(hip.y)}" x2="156" y2="152" class="fig-stroke"/>
      <line x1="${fmt(hip.x)}" y1="${fmt(hip.y)}" x2="${fmt(shoulder.x)}" y2="${fmt(shoulder.y)}" class="fig-torso"/>
      <polyline points="${fmt(shoulder.x)},${fmt(shoulder.y)} ${fmt(lElbow.x)},${fmt(lElbow.y)} ${fmt(handTop.x)},${fmt(handTop.y)}" class="fig-limb-front"/>
      <polyline points="${fmt(shoulder.x)},${fmt(shoulder.y)} ${fmt(rElbow.x)},${fmt(rElbow.y)} ${fmt(handTop.x)},${fmt(handTop.y)}" class="fig-limb-front"/>
      ${drawJoint(hip)}${drawJoint(shoulder)}
      <circle cx="108" cy="152" r="3.5" class="fig-anchor"/>
      <circle cx="156" cy="152" r="3.5" class="fig-anchor"/>
      ${drawHead(head.x, head.y, lean >= 0 ? 1 : -1)}
    `;
    return { svg, phase };
  }

  if (animKey === "breathe") {
    // 12s Box Breathing: 0-4s inhale, 4-6s hold, 6-10s exhale, 10-12s rest
    const sec = u * 12;
    let scale = 0.55;
    let phase = "🌬️ INHALE";
    let countNum = 1;
    if (sec < 4) {
      scale = lerp(0.52, 1.0, smooth01(sec / 4));
      countNum = Math.min(4, Math.floor(sec) + 1);
      phase = `🌬️ INHALE (${countNum}/4s)`;
    } else if (sec < 6) {
      scale = 1.0;
      countNum = Math.min(2, Math.floor(sec - 4) + 1);
      phase = `⏸ HOLD CALMLY (${countNum}/2s)`;
    } else if (sec < 10) {
      scale = lerp(1.0, 0.52, smooth01((sec - 6) / 4));
      countNum = Math.min(4, Math.floor(sec - 6) + 1);
      phase = `😮‍💨 EXHALE SLOWLY (${countNum}/4s)`;
    } else {
      scale = 0.52;
      countNum = Math.min(2, Math.floor(sec - 10) + 1);
      phase = `🫧 REST & SOFTEN (${countNum}/2s)`;
    }
    const cx = 132;
    const cy = 88;
    const rOuter = 26 + scale * 40;
    const rMid = 18 + scale * 27;

    const svg = `
      <circle cx="${cx}" cy="${cy}" r="${fmt(rOuter)}" fill="var(--accent)" opacity="${fmt(0.10 + scale * 0.14)}"/>
      <circle cx="${cx}" cy="${cy}" r="${fmt(rMid)}" fill="none" stroke="var(--accent)" stroke-width="4" opacity="${fmt(0.45 + scale * 0.55)}"/>
      <circle cx="${cx}" cy="${cy}" r="${fmt(14 + scale * 8)}" fill="var(--accent)" opacity="0.92"/>
      <text x="${cx}" y="${cy + 6}" text-anchor="middle" fill="#061018" font-size="16" font-weight="900">${countNum}</text>
      <text x="${cx}" y="164" text-anchor="middle" class="fig-label">${phase}</text>
    `;
    return { svg, phase };
  }

  // Default: Articulated Brisk Walk / Cardio Stride with true knee bend & bent-elbow arm swing!
  const theta = u * Math.PI * 2;
  const strideAmp = easyMode ? 0.42 : 0.62;
  const bob = -Math.abs(Math.sin(theta)) * (easyMode ? 3 : 5.5);
  const hip = { x: 132, y: 92 + bob };
  const shoulder = { x: 135, y: 52 + bob };
  const head = { x: 137, y: 34 + bob };

  const makeLeg = (ph) => {
    const thighAng = Math.sin(ph) * strideAmp;
    const kneeBend = Math.max(0, -Math.cos(ph)) * (easyMode ? 0.52 : 0.78) + 0.08;
    const knee = { x: hip.x + Math.sin(thighAng) * 30, y: hip.y + Math.cos(thighAng) * 30 };
    const shinAng = thighAng - kneeBend;
    const ankle = { x: knee.x + Math.sin(shinAng) * 30, y: Math.min(153, knee.y + Math.cos(shinAng) * 30) };
    return { knee, ankle };
  };

  const makeArm = (ph) => {
    const upperAng = Math.sin(ph) * (strideAmp * 0.9);
    const elbow = { x: shoulder.x + Math.sin(upperAng) * 20, y: shoulder.y + Math.cos(upperAng) * 20 };
    const foreAng = upperAng + 0.85;
    const hand = { x: elbow.x + Math.sin(foreAng) * 19, y: elbow.y + Math.cos(foreAng) * 19 };
    return { elbow, hand };
  };

  const frontLeg = makeLeg(theta);
  const backLeg = makeLeg(theta + Math.PI);
  const frontArm = makeArm(theta + Math.PI);
  const backArm = makeArm(theta);
  const dashOffset = -(u * 48) % 24;
  const phase = easyMode ? "❄️ INDOOR BRISK PACE" : (Math.sin(theta) >= 0 ? "👟 LEFT STRIDE • PUMP!" : "👟 RIGHT STRIDE • PUMP!");

  const svg = `
    <line x1="22" y1="${floorY}" x2="246" y2="${floorY}" class="fig-prop" stroke-dasharray="12 12" stroke-dashoffset="${fmt(dashOffset)}"/>
    ${!easyMode ? `<line x1="48" y1="54" x2="76" y2="54" class="fig-guide"/><line x1="36" y1="74" x2="68" y2="74" class="fig-guide"/>` : ""}
    <polyline points="${fmt(shoulder.x)},${fmt(shoulder.y)} ${fmt(backArm.elbow.x)},${fmt(backArm.elbow.y)} ${fmt(backArm.hand.x)},${fmt(backArm.hand.y)}" class="fig-limb-back"/>
    <polyline points="${fmt(hip.x)},${fmt(hip.y)} ${fmt(backLeg.knee.x)},${fmt(backLeg.knee.y)} ${fmt(backLeg.ankle.x)},${fmt(backLeg.ankle.y)}" class="fig-limb-back"/>
    <line x1="${fmt(hip.x)}" y1="${fmt(hip.y)}" x2="${fmt(shoulder.x)}" y2="${fmt(shoulder.y)}" class="fig-torso"/>
    <polyline points="${fmt(hip.x)},${fmt(hip.y)} ${fmt(frontLeg.knee.x)},${fmt(frontLeg.knee.y)} ${fmt(frontLeg.ankle.x)},${fmt(frontLeg.ankle.y)} ${fmt(frontLeg.ankle.x + 11)},${fmt(frontLeg.ankle.y + 1)}" class="fig-limb-front"/>
    <polyline points="${fmt(shoulder.x)},${fmt(shoulder.y)} ${fmt(frontArm.elbow.x)},${fmt(frontArm.elbow.y)} ${fmt(frontArm.hand.x)},${fmt(frontArm.hand.y)}" class="fig-limb-front"/>
    ${drawJoint(hip)}${drawJoint(frontLeg.knee)}${drawJoint(shoulder)}
    ${drawHead(head.x, head.y, 1)}
  `;
  return { svg, phase };
}

function buildExerciseDemoSVG(animKey, easyMode = false) {
  const frame = computeExerciseFrame(animKey, 0.25, easyMode);
  return `<svg class="demo-svg" viewBox="0 0 310 182" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">${frame.svg}</svg>`;
}

// Gentle built-in Web Audio chime cues (zero external files)
let demoAudioCtx = null;
function playDemoTone(freq = 540, dur = 0.08, type = "sine", vol = 0.06) {
  try {
    const AudioC = window.AudioContext || window.webkitAudioContext;
    if (!AudioC) return;
    if (!demoAudioCtx) demoAudioCtx = new AudioC();
    if (demoAudioCtx.state === "suspended") demoAudioCtx.resume();
    const osc = demoAudioCtx.createOscillator();
    const gain = demoAudioCtx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, demoAudioCtx.currentTime);
    gain.gain.setValueAtTime(vol, demoAudioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, demoAudioCtx.currentTime + dur);
    osc.connect(gain);
    gain.connect(demoAudioCtx.destination);
    osc.start();
    osc.stop(demoAudioCtx.currentTime + dur);
  } catch (e) { /* ignore blocked audio */ }
}

function openExerciseDemoModal(title, animKey, durationSec = 45, onComplete = null) {
  const info = EXERCISE_DEMOS[animKey] || EXERCISE_DEMOS.walk;
  let left = durationSec;
  let running = false;
  let timerId = null;
  let rafId = null;
  let speed = 1.0;
  let easyMode = false;
  let soundOn = true;
  let reps = 0;
  let animTime = 0;
  let lastFrameTs = null;
  let lastCycleIdx = 0;
  let lastPhaseText = "";

  openModal(`▶ ${title}`, (body) => {
    const petLabel = (state.petName || "Pulse").trim();
    const scoreNow = state.tasks.reduce((sum, t) => sum + (t.done ? t.pts : 0), 0);

    body.innerHTML = `
      <div class="demo-stage">
        <div class="demo-stage-top">
          <span class="demo-phase-pill" id="demoPhasePill">${info.tempo}</span>
          <span class="demo-rep-pill" id="demoRepPill">${info.mode === "hold" ? "⏱️ Hold Ready" : info.mode === "breath" ? "🫧 Cycle 1" : "🔥 Rep 0"}</span>
        </div>

        <div class="demo-canvas-wrap">
          <div id="demoKinHost" style="width:100%; display:flex; justify-content:center;"></div>
          <div class="demo-buddy-coach">
            <div class="demo-buddy-msg" id="demoBuddyMsg">${escapeHTML(petLabel)}: Mirror my form! 💚</div>
            <div class="demo-buddy-mini" id="demoBuddyMini">${buildMascotSVG(Math.max(80, scoreNow), "coach")}</div>
          </div>
        </div>

        <div class="demo-controls-bar">
          <div class="demo-pill-group" role="group" aria-label="Animation pace">
            <button type="button" class="demo-chip-btn" data-speed="0.75">0.75×</button>
            <button type="button" class="demo-chip-btn active" data-speed="1">1×</button>
            <button type="button" class="demo-chip-btn" data-speed="1.25">1.25×</button>
          </div>
          <div class="demo-pill-group">
            ${info.hasEasy ? `<button type="button" class="demo-chip-btn" id="demoEasyBtn">✨ ${info.easyLabel}</button>` : ""}
            <button type="button" class="demo-chip-btn active" id="demoSoundBtn" aria-label="Toggle sound cues">🔊</button>
          </div>
        </div>
      </div>

      <div class="demo-muscles">
        <span style="font-size:0.71rem; font-weight:800; color:var(--muted);">TARGETS:</span>
        ${info.muscles.map((m) => `<span class="demo-muscle-tag">🎯 ${m}</span>`).join("")}
      </div>

      <div class="demo-timer-bar">
        <div class="demo-timer-top">
          <div>
            <div style="font-size:0.72rem; font-weight:700; color:var(--muted); text-transform:uppercase;">Follow-Along Timer</div>
            <div class="demo-timer-num" id="demoTimerVal">${left}s</div>
          </div>
          <div style="display:flex; gap:6px;">
            <button type="button" class="btn btn-primary btn-sm" id="demoStartBtn">▶ Start</button>
            <button type="button" class="btn btn-ghost btn-sm" id="demoResetBtn">Reset</button>
          </div>
        </div>
        <div class="demo-timer-track"><div class="demo-timer-fill" id="demoTimerFill"></div></div>
      </div>

      <div class="demo-cue-list">
        ${info.cues.map((c, i) => `<div class="demo-cue"><strong style="color:var(--accent);">${i + 1}.</strong><span>${c}</span></div>`).join("")}
      </div>

      <div class="demo-mod">💡 ${info.mod}</div>

      ${onComplete
        ? `<button type="button" class="btn btn-primary" id="demoCompleteTaskBtn" style="width:100%;">Complete Task &amp; Claim XP ✓</button>`
        : `<button type="button" class="btn btn-ghost" id="demoCloseBtn" style="width:100%;">Got It, Ready to Test</button>`}
    `;

    const svgHost = body.querySelector("#demoKinHost");
    const phasePill = body.querySelector("#demoPhasePill");
    const repPill = body.querySelector("#demoRepPill");
    const buddyMsg = body.querySelector("#demoBuddyMsg");
    const buddyMini = body.querySelector("#demoBuddyMini");
    const timerVal = body.querySelector("#demoTimerVal");
    const timerFill = body.querySelector("#demoTimerFill");
    const startBtn = body.querySelector("#demoStartBtn");

    const drawFrame = (u) => {
      const frame = computeExerciseFrame(animKey, u, easyMode);
      svgHost.innerHTML = `<svg class="demo-svg" viewBox="0 0 310 182" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">${frame.svg}</svg>`;
      if (frame.phase !== lastPhaseText) {
        lastPhaseText = frame.phase;
        phasePill.textContent = frame.phase;
        phasePill.classList.remove("pop");
        void phasePill.offsetWidth;
        phasePill.classList.add("pop");
        setTimeout(() => phasePill.classList.remove("pop"), 160);
      }
    };

    const hopBuddy = (msg) => {
      if (msg) buddyMsg.textContent = `${petLabel}: ${msg}`;
      buddyMini.classList.remove("hop");
      void buddyMini.offsetWidth;
      buddyMini.classList.add("hop");
      setTimeout(() => buddyMini.classList.remove("hop"), 220);
    };

    const updateRepBadge = () => {
      if (info.mode === "hold") {
        repPill.textContent = running ? `🔥 Holding ${durationSec - left}s` : "⏱️ Hold Ready";
      } else if (info.mode === "breath") {
        repPill.textContent = `🫧 Cycle ${reps + 1}`;
      } else if (info.mode === "steps") {
        repPill.textContent = `👟 ${reps * 2} Steps`;
      } else {
        repPill.textContent = `🔥 Rep ${reps}`;
      }
    };

    // Render initial frame synchronously so modal opens immediately populated
    drawFrame(0);

    // 60fps kinematic animation loop
    const tickAnimation = (ts) => {
      if (lastFrameTs === null) lastFrameTs = ts;
      const dt = Math.min(0.08, (ts - lastFrameTs) / 1000);
      lastFrameTs = ts;
      animTime += dt * speed;

      const cycleLen = info.cycleSec || 2.8;
      const cycleIdx = Math.floor(animTime / cycleLen);
      const u = (animTime % cycleLen) / cycleLen;

      drawFrame(u);

      if (cycleIdx > lastCycleIdx) {
        lastCycleIdx = cycleIdx;
        if (running || info.mode === "reps" || info.mode === "steps" || info.mode === "breath") {
          reps++;
          updateRepBadge();
          const cheer = info.cheers[(reps - 1) % info.cheers.length];
          hopBuddy(cheer);
          if (running && soundOn) playDemoTone(info.mode === "breath" ? 440 : 620, 0.07, "triangle", 0.05);
        }
      }

      rafId = requestAnimationFrame(tickAnimation);
    };
    rafId = requestAnimationFrame(tickAnimation);

    // Speed selector
    body.querySelectorAll("[data-speed]").forEach((btn) => {
      btn.addEventListener("click", () => {
        speed = parseFloat(btn.dataset.speed) || 1;
        body.querySelectorAll("[data-speed]").forEach((b) => b.classList.toggle("active", b === btn));
        hopBuddy(speed < 1 ? "Nice chill pace! 🐢" : speed > 1 ? "Turbo mode! ⚡" : "Perfect tempo! 💚");
      });
    });

    // Easy Form live switcher
    const easyBtn = body.querySelector("#demoEasyBtn");
    if (easyBtn) {
      easyBtn.addEventListener("click", () => {
        easyMode = !easyMode;
        easyBtn.classList.toggle("active", easyMode);
        hopBuddy(easyMode ? `${info.easyLabel} active! 🌿` : "Standard form active! 💪");
        if (soundOn) playDemoTone(easyMode ? 480 : 580, 0.06, "sine", 0.04);
      });
    }

    // Sound toggle
    const soundBtn = body.querySelector("#demoSoundBtn");
    soundBtn.addEventListener("click", () => {
      soundOn = !soundOn;
      soundBtn.classList.toggle("active", soundOn);
      soundBtn.textContent = soundOn ? "🔊" : "🔇";
      if (soundOn) playDemoTone(660, 0.06, "sine", 0.04);
    });

    const stop = () => {
      clearInterval(timerId);
      timerId = null;
      running = false;
      startBtn.textContent = left > 0 ? "▶ Start" : "Done ✓";
    };

    startBtn.addEventListener("click", () => {
      if (!running) {
        if (left <= 0) {
          left = durationSec;
          timerFill.style.width = "0%";
        }
        running = true;
        reps = 0;
        updateRepBadge();
        startBtn.textContent = "⏸ Pause";
        timerVal.textContent = `${left}s`;
        hopBuddy("Let's go! Follow me! 🚀");
        if (soundOn) playDemoTone(523, 0.08, "triangle", 0.06);

        timerId = setInterval(() => {
          left--;
          const pct = clamp(((durationSec - left) / durationSec) * 100, 0, 100);
          timerFill.style.width = `${pct}%`;
          timerVal.textContent = left > 0 ? `${left}s` : "Done ✓";
          if (info.mode === "hold") updateRepBadge();

          if (left === Math.floor(durationSec / 2) && left > 5) {
            hopBuddy("Halfway there! 🔥");
            if (soundOn) playDemoTone(660, 0.09, "triangle", 0.06);
          } else if (left > 0 && left <= 3) {
            hopBuddy(`${left}... finish strong! 💥`);
            if (soundOn) playDemoTone(740, 0.06, "sine", 0.05);
          }

          if (left <= 0) {
            stop();
            hopBuddy("BOOM! Crushed it! 🎉");
            if (soundOn) {
              playDemoTone(523, 0.1, "triangle", 0.07);
              setTimeout(() => playDemoTone(659, 0.1, "triangle", 0.07), 90);
              setTimeout(() => playDemoTone(784, 0.2, "triangle", 0.08), 180);
            }
            launchConfetti();
            showToast("Follow-along round complete! 🎉");
          }
        }, 1000);
      } else {
        stop();
        hopBuddy("Paused — catch your breath!");
      }
    });

    body.querySelector("#demoResetBtn").addEventListener("click", () => {
      stop();
      left = durationSec;
      reps = 0;
      timerVal.textContent = `${left}s`;
      timerFill.style.width = "0%";
      startBtn.textContent = "▶ Start";
      updateRepBadge();
      hopBuddy("Fresh round ready! 💚");
    });

    const completeBtn = body.querySelector("#demoCompleteTaskBtn");
    if (completeBtn) {
      completeBtn.addEventListener("click", () => {
        stop();
        closeModal();
        onComplete();
      });
    }
    const closeBtn = body.querySelector("#demoCloseBtn");
    if (closeBtn) closeBtn.addEventListener("click", closeModal);

    return () => {
      clearInterval(timerId);
      if (rafId !== null) cancelAnimationFrame(rafId);
    };
  });
}

function openGuidedTest(type) {
  if (type === "rhr") {
    openModal("Tap-to-Measure Resting HR", (body) => {
      let taps = [];
      let bpm = state.bench.rhr;
      body.innerHTML = `
        <p class="bench-hint">Place two fingers on your wrist or neck. Tap the button below each time you feel a heartbeat (at least 4 taps).</p>
        <div class="big-readout" id="rhrReadout">-- bpm</div>
        <button type="button" class="tap-pad" id="pulseTapBtn">💓 Tap With Your Pulse</button>
        <div class="btn-row">
          <button type="button" class="btn btn-ghost" id="rhrResetBtn">Reset</button>
          <button type="button" class="btn btn-primary" id="rhrSaveBtn" disabled>Save BPM</button>
        </div>
      `;
      const readout = body.querySelector("#rhrReadout");
      const saveBtn = body.querySelector("#rhrSaveBtn");

      body.querySelector("#pulseTapBtn").addEventListener("click", () => {
        const now = Date.now();
        if (taps.length > 0 && now - taps[taps.length - 1] > 2500) taps = [];
        taps.push(now);
        if (taps.length > 10) taps.shift();
        if (taps.length >= 2) {
          const avgMs = (taps[taps.length - 1] - taps[0]) / (taps.length - 1);
          bpm = clamp(Math.round(60000 / avgMs), 40, 115);
          readout.textContent = `${bpm} bpm`;
          saveBtn.disabled = taps.length < 4;
          saveBtn.textContent = taps.length < 4 ? `Keep tapping (${taps.length}/4)` : `Save ${bpm} bpm`;
        } else {
          readout.textContent = "Keep tapping...";
        }
      });

      body.querySelector("#rhrResetBtn").addEventListener("click", () => {
        taps = [];
        readout.textContent = "-- bpm";
        saveBtn.disabled = true;
        saveBtn.textContent = "Save BPM";
      });

      saveBtn.addEventListener("click", () => {
        state.bench.rhr = bpm;
        state.xp += 15;
        saveState();
        syncBenchmarkInputs();
        renderAll();
        closeModal();
        showToast(`Resting HR saved: ${bpm} bpm (+15 XP)`);
      });
    });
  } else if (type === "hang") {
    openModal("Dead Hang Stopwatch", (body) => {
      let running = false;
      let startTs = 0;
      let elapsed = 0;
      let timerId = null;

      body.innerHTML = `
        <p class="bench-hint">Tap Start just before you grip the bar, then Stop when you let go.</p>
        <div class="big-readout" id="hangReadout">0.0s</div>
        <div class="btn-row">
          <button type="button" class="btn btn-primary" id="hangToggleBtn">Start</button>
          <button type="button" class="btn btn-ghost" id="hangResetBtn">Reset</button>
        </div>
        <button type="button" class="btn btn-ghost" id="hangSaveBtn" style="width: 100%;">Save to Benchmarks</button>
      `;

      const readout = body.querySelector("#hangReadout");
      const toggleBtn = body.querySelector("#hangToggleBtn");

      const stopTimer = () => {
        clearInterval(timerId);
        timerId = null;
        running = false;
        toggleBtn.textContent = "Start";
      };

      toggleBtn.addEventListener("click", () => {
        if (!running) {
          running = true;
          startTs = Date.now() - elapsed * 1000;
          toggleBtn.textContent = "Stop";
          timerId = setInterval(() => {
            elapsed = (Date.now() - startTs) / 1000;
            readout.textContent = `${elapsed.toFixed(1)}s`;
          }, 100);
        } else {
          stopTimer();
        }
      });

      body.querySelector("#hangResetBtn").addEventListener("click", () => {
        stopTimer();
        elapsed = 0;
        readout.textContent = "0.0s";
      });

      body.querySelector("#hangSaveBtn").addEventListener("click", () => {
        stopTimer();
        const secs = Math.round(elapsed);
        state.bench.hang = secs;
        state.xp += 15;
        saveState();
        syncBenchmarkInputs();
        renderAll();
        closeModal();
        showToast(`Dead Hang saved: ${secs} sec (+15 XP)`);
      });

      return () => clearInterval(timerId);
    });
  } else if (type === "chair") {
    openModal("30-Sec Chair Stand Test", (body) => {
      let reps = 0;
      let left = 30;
      let timerId = null;

      body.innerHTML = `
        <p class="bench-hint">Start the 30-second countdown, then tap the big pad each time you stand fully up from your chair.</p>
        <div style="display:flex; justify-content:space-around; align-items:center;">
          <div><div class="gauge-sub" style="text-align:center;">Time Left</div><div class="big-readout" id="chairTime">30s</div></div>
          <div><div class="gauge-sub" style="text-align:center;">Reps</div><div class="big-readout" id="chairReps">0</div></div>
        </div>
        <button type="button" class="tap-pad" id="chairTapBtn">+1 Stand Up</button>
        <div class="btn-row">
          <button type="button" class="btn btn-ghost" id="chairStartBtn">Start 30s Timer</button>
          <button type="button" class="btn btn-primary" id="chairSaveBtn">Save 0 Reps</button>
        </div>
      `;

      const timeEl = body.querySelector("#chairTime");
      const repsEl = body.querySelector("#chairReps");
      const saveBtn = body.querySelector("#chairSaveBtn");
      const startBtn = body.querySelector("#chairStartBtn");

      const startCountdown = () => {
        clearInterval(timerId);
        left = 30;
        timeEl.textContent = "30s";
        startBtn.textContent = "Restart 30s";
        timerId = setInterval(() => {
          left--;
          timeEl.textContent = `${Math.max(0, left)}s`;
          if (left <= 0) {
            clearInterval(timerId);
            timerId = null;
            showToast("Time's up! Save your reps.");
          }
        }, 1000);
      };

      startBtn.addEventListener("click", startCountdown);

      body.querySelector("#chairTapBtn").addEventListener("click", () => {
        if (!timerId && left === 30) startCountdown();
        if (left > 0) {
          reps++;
          repsEl.textContent = String(reps);
          saveBtn.textContent = `Save ${reps} Reps`;
        }
      });

      saveBtn.addEventListener("click", () => {
        clearInterval(timerId);
        state.bench.chair = reps;
        state.xp += 15;
        saveState();
        syncBenchmarkInputs();
        renderAll();
        closeModal();
        showToast(`Chair Stand saved: ${reps} reps (+15 XP)`);
      });

      return () => clearInterval(timerId);
    });
  } else if (type === "srt") {
    openModal("Sitting-Rising Score Helper", (body) => {
      const items = [
        { label: "Used a hand to sit down", pen: 1 },
        { label: "Used a knee / shin to sit down", pen: 1 },
        { label: "Wobbled while sitting down", pen: 0.5 },
        { label: "Used a hand to stand back up", pen: 1 },
        { label: "Used a knee / shin to stand up", pen: 1 },
        { label: "Used a forearm / elbow for support", pen: 1 },
        { label: "Wobbled while standing back up", pen: 0.5 }
      ];
      const selected = new Set();

      body.innerHTML = `
        <p class="bench-hint">Try sitting cross-legged on the floor and standing back up. Tap any support you needed:</p>
        <div class="big-readout" id="srtScorePreview">10.0 / 10</div>
        <div class="check-chip-list" id="srtChips"></div>
        <button type="button" class="btn btn-primary" id="srtSaveBtn" style="width: 100%;">Save 10.0 Score</button>
      `;

      const preview = body.querySelector("#srtScorePreview");
      const saveBtn = body.querySelector("#srtSaveBtn");
      const list = body.querySelector("#srtChips");

      const recalc = () => {
        let score = 10;
        selected.forEach(idx => { score -= items[idx].pen; });
        score = clamp(score, 0, 10);
        preview.textContent = `${score.toFixed(1)} / 10`;
        saveBtn.textContent = `Save ${score.toFixed(1)} Score`;
        return score;
      };

      items.forEach((it, idx) => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "check-chip";
        btn.innerHTML = `<span>${it.label}</span><span>-${it.pen}</span>`;
        btn.addEventListener("click", () => {
          if (selected.has(idx)) selected.delete(idx);
          else selected.add(idx);
          btn.classList.toggle("selected", selected.has(idx));
          recalc();
        });
        list.appendChild(btn);
      });

      saveBtn.addEventListener("click", () => {
        const score = recalc();
        state.bench.srt = score;
        state.xp += 15;
        saveState();
        syncBenchmarkInputs();
        renderAll();
        closeModal();
        showToast(`Sitting-Rising saved: ${score.toFixed(1)} (+15 XP)`);
      });
    });
  } else if (type === "balance") {
    openModal("10-Sec One-Leg Balance Test", (body) => {
      let leftSec = 10;
      let timerId = null;

      body.innerHTML = `
        <p class="bench-hint">Stand barefoot near a wall or chair for safety. Lift one foot and run the 10-second timer on each side.</p>
        <div class="big-readout" id="balReadout">10s</div>
        <button type="button" class="btn btn-ghost" id="balStartBtn" style="width: 100%;">Start 10s Countdown</button>
        <div class="section-title" style="margin-top: 4px;">Record your result:</div>
        <div class="check-chip-list">
          <button type="button" class="btn btn-primary" data-bal="100">✓ Held 10s on BOTH legs</button>
          <button type="button" class="btn btn-ghost" data-bal="60">Held 10s on ONE leg only</button>
          <button type="button" class="btn btn-ghost" data-bal="25">Under 10s on both legs</button>
        </div>
      `;

      const readout = body.querySelector("#balReadout");
      body.querySelector("#balStartBtn").addEventListener("click", () => {
        clearInterval(timerId);
        leftSec = 10;
        readout.textContent = "10s";
        timerId = setInterval(() => {
          leftSec--;
          readout.textContent = leftSec > 0 ? `${leftSec}s` : "Done ✓";
          if (leftSec <= 0) {
            clearInterval(timerId);
            timerId = null;
          }
        }, 1000);
      });

      body.querySelectorAll("[data-bal]").forEach(btn => {
        btn.addEventListener("click", () => {
          clearInterval(timerId);
          state.bench.balance = Number(btn.dataset.bal);
          state.xp += 15;
          saveState();
          syncBenchmarkInputs();
          renderAll();
          closeModal();
          showToast("One-Leg Balance updated! (+15 XP)");
        });
      });

      return () => clearInterval(timerId);
    });
  } else if (type === "wthr") {
    openModal("Waist-to-Height Calculator", (body) => {
      body.innerHTML = `
        <p class="bench-hint">Enter your waist (at belly button) and height in the same unit (cm or inches). Aim for under 0.50.</p>
        <div class="form-grid-2">
          <div class="field">
            <label for="calcWaist">Waist (cm or in)</label>
            <input id="calcWaist" type="number" inputmode="decimal" value="84" />
          </div>
          <div class="field">
            <label for="calcHeight">Height (same unit)</label>
            <input id="calcHeight" type="number" inputmode="decimal" value="175" />
          </div>
        </div>
        <div class="big-readout" id="wthrPreview">0.48</div>
        <p class="footnote" id="wthrNote">Optimal range (≤ 0.49 = 100 pts)</p>
        <button type="button" class="btn btn-primary" id="wthrSaveBtn" style="width: 100%;">Use 0.48 Ratio</button>
      `;

      const wIn = body.querySelector("#calcWaist");
      const hIn = body.querySelector("#calcHeight");
      const prev = body.querySelector("#wthrPreview");
      const note = body.querySelector("#wthrNote");
      const saveBtn = body.querySelector("#wthrSaveBtn");

      const calc = () => {
        const w = parseFloat(wIn.value) || 0;
        const h = parseFloat(hIn.value) || 1;
        const ratio = clamp(Number((w / h).toFixed(2)), 0.3, 0.8);
        prev.textContent = ratio.toFixed(2);
        saveBtn.textContent = `Use ${ratio.toFixed(2)} Ratio`;
        note.textContent = ratio <= 0.49
          ? "Optimal range (≤ 0.49 = 100 pts)"
          : ratio <= 0.54
            ? "Healthy range (0.50–0.54 = 75 pts)"
            : "Focus area — small daily walks help bring this under 0.50";
        return ratio;
      };

      wIn.addEventListener("input", calc);
      hIn.addEventListener("input", calc);
      calc();

      saveBtn.addEventListener("click", () => {
        const ratio = calc();
        state.bench.wthr = ratio;
        saveState();
        syncBenchmarkInputs();
        renderAll();
        closeModal();
        showToast(`Waist-to-Height saved: ${ratio.toFixed(2)}`);
      });
    });
  }
}

/* =========================================
   VIRAL 9:16 TIKTOK/IG & 4:5 FB PNG EXPORTER
========================================= */
function drawRoundedRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function renderViralCardToCanvas(format, highlightTask = null) {
  const canvas = document.getElementById("exportCanvas");
  const isStory = format === "story";
  const W = 1080;
  const H = isStory ? 1920 : 1350;
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");

  const age = clamp(parseInt(state.age, 10) || 41, 18, 95);
  const benchRes = calculateBenchmarks();
  const coreScore = state.tasks.reduce((s, t) => s + (t.done ? t.pts : 0), 0);
  const totalToday = getTotalTasksDoneToday();
  const petStage = getPetStage(state.xp);
  const accent = coreScore >= 75 ? "#00e6a8" : coreScore >= 50 ? "#38bdf8" : coreScore >= 25 ? "#f59e0b" : "#ff4d6d";
  const glow = coreScore >= 75 ? "rgba(0,230,168,0.34)" : coreScore >= 50 ? "rgba(56,189,248,0.34)" : coreScore >= 25 ? "rgba(245,158,11,0.3)" : "rgba(255,77,109,0.32)";

  const bgGrad = ctx.createLinearGradient(0, 0, 0, H);
  bgGrad.addColorStop(0, "#10203a");
  bgGrad.addColorStop(0.55, "#070b14");
  bgGrad.addColorStop(1, "#05080f");
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, W, H);

  const glowY = isStory ? 740 : 530;
  const glowGrad = ctx.createRadialGradient(W / 2, glowY, 60, W / 2, glowY, 470);
  glowGrad.addColorStop(0, glow);
  glowGrad.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = glowGrad;
  ctx.fillRect(0, 0, W, H);

  drawRoundedRect(ctx, 48, 48, W - 96, H - 96, 48);
  ctx.strokeStyle = "rgba(255,255,255,0.14)";
  ctx.lineWidth = 4;
  ctx.stroke();

  ctx.textAlign = "center";
  ctx.fillStyle = accent;
  ctx.font = "900 44px Inter, sans-serif";
  ctx.fillText("AGEDROP", W / 2, isStory ? 170 : 138);

  ctx.fillStyle = "#93a4bd";
  ctx.font = "700 24px Inter, sans-serif";
  ctx.fillText("KEEP YOUR BUDDY ALIVE • DROP YOUR EXERCISE AGE", W / 2, isStory ? 222 : 182);

  const priv = state.hideAgeOnShare;
  const ownerPrefix = state.userName.trim() ? `${state.userName.trim()} unlocked` : "I just unlocked";
  let hookLine;
  if (priv) {
    hookLine = benchRes.diff < 0
      ? `${ownerPrefix} a -${Math.abs(benchRes.diff)} AgeDrop badge!`
      : `Testing Strong • Vitality Score ${benchRes.total}/100`;
  } else {
    hookLine = benchRes.diff < 0
      ? `${ownerPrefix} a -${Math.abs(benchRes.diff)} AgeDrop badge!`
      : `Age ${age} • Testing Strong at ${benchRes.exerciseAge}`;
  }
  ctx.fillStyle = "#f3f6fc";
  ctx.font = "900 42px Inter, sans-serif";
  ctx.fillText(hookLine, W / 2, isStory ? 320 : 256);

  // Unlimited Tasks & Buddy Overdrive Flex Sub-banner
  const flexLine = highlightTask
    ? `CRUSHED: ${highlightTask.slice(0, 34).toUpperCase()}  •  ${totalToday} TASKS TODAY`
    : `${totalToday} TASKS CRUSHED TODAY  •  ${state.petName.toUpperCase()} LV.${petStage.level} ${petStage.title.toUpperCase()}`;
  ctx.fillStyle = "#f59e0b";
  ctx.font = "800 24px Inter, sans-serif";
  ctx.fillText(flexLine, W / 2, isStory ? 372 : 300);

  // Shield emblem
  const sy = isStory ? 415 : 332;
  ctx.beginPath();
  ctx.moveTo(W / 2, sy);
  ctx.lineTo(W / 2 + 255, sy + 94);
  ctx.lineTo(W / 2 + 228, sy + 362);
  ctx.quadraticCurveTo(W / 2 + 206, sy + 485, W / 2, sy + 565);
  ctx.quadraticCurveTo(W / 2 - 206, sy + 485, W / 2 - 228, sy + 362);
  ctx.lineTo(W / 2 - 255, sy + 94);
  ctx.closePath();
  ctx.fillStyle = "#0f172a";
  ctx.fill();
  ctx.lineWidth = 14;
  ctx.strokeStyle = accent;
  ctx.stroke();

  ctx.fillStyle = "#cbd5e1";
  ctx.font = "800 26px Inter, sans-serif";
  ctx.fillText(priv ? "AGEDROP BADGE" : "EXERCISE AGE", W / 2, sy + 146);

  ctx.fillStyle = accent;
  ctx.font = "900 196px Inter, sans-serif";
  const bigCenterText = priv
    ? (benchRes.diff < 0 ? `-${Math.abs(benchRes.diff)}` : String(benchRes.total))
    : String(benchRes.exerciseAge);
  ctx.fillText(bigCenterText, W / 2, sy + 338);

  drawRoundedRect(ctx, W / 2 - 245, sy + 375, 490, 72, 18);
  ctx.fillStyle = accent;
  ctx.fill();
  ctx.fillStyle = "#041310";
  ctx.font = "900 32px Inter, sans-serif";
  const ribbonLabel = priv
    ? (benchRes.diff < 0
        ? `${Math.abs(benchRes.diff)} ${Math.abs(benchRes.diff) === 1 ? "YEAR" : "YEARS"} YOUNGER`
        : "VITALITY SCORE")
    : formatGapLabel(benchRes.diff);
  ctx.fillText(ribbonLabel, W / 2, sy + 423);

  // Archetype + Rank Pill
  const pillY = isStory ? 1045 : 938;
  drawRoundedRect(ctx, W / 2 - 390, pillY, 780, 72, 36);
  ctx.fillStyle = "rgba(255,255,255,0.08)";
  ctx.fill();
  ctx.strokeStyle = "rgba(255,255,255,0.16)";
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = "#f3f6fc";
  ctx.font = "800 28px Inter, sans-serif";
  const pillText = priv
    ? `${benchRes.archetype.title.toUpperCase()}  •  TOP ${benchRes.topPct}% IN MY AGE GROUP`
    : `${benchRes.archetype.title.toUpperCase()}  •  TOP ${benchRes.topPct}% FOR ${benchRes.bracket}`;
  ctx.fillText(pillText, W / 2, pillY + 46);

  // 4 Pillar Progress Bars
  const barStartY = isStory ? 1195 : 1052;
  const barGap = isStory ? 95 : 54;
  const pillars = [
    ["CARDIO", benchRes.pillars.cardio],
    ["STRENGTH", benchRes.pillars.strength],
    ["MOBILITY", benchRes.pillars.mobility],
    ["HABITS", benchRes.pillars.habits]
  ];
  pillars.forEach(([lbl, val], idx) => {
    const y = barStartY + idx * barGap;
    ctx.textAlign = "left";
    ctx.fillStyle = "#cbd5e1";
    ctx.font = "800 26px Inter, sans-serif";
    ctx.fillText(lbl, 140, y);

    ctx.textAlign = "right";
    ctx.fillStyle = accent;
    ctx.fillText(`${val}%`, W - 140, y);

    drawRoundedRect(ctx, 140, y + 16, W - 280, 18, 9);
    ctx.fillStyle = "rgba(255,255,255,0.1)";
    ctx.fill();

    const fw = Math.max(24, ((W - 280) * val) / 100);
    drawRoundedRect(ctx, 140, y + 16, fw, 18, 9);
    ctx.fillStyle = accent;
    ctx.fill();
  });

  ctx.textAlign = "center";
  ctx.fillStyle = "#e2e8f0";
  ctx.font = "800 32px Inter, sans-serif";
  const footerLine = priv
    ? "Age Private 🔒  •  Can you beat my AgeDrop?"
    : `Actual Age: ${age}  •  Can you beat my AgeDrop?`;
  ctx.fillText(footerLine, W / 2, H - (isStory ? 195 : 102));

  ctx.fillStyle = accent;
  ctx.font = "800 26px Inter, sans-serif";
  ctx.fillText(`Streak: Day ${state.streak}  •  #AgeDrop  •  agedrop.app`, W / 2, H - (isStory ? 135 : 64));

  return { canvas, benchRes };
}

async function shareOrDownloadCard(formatOverride = null, captionOverride = null, highlightTask = null, platformTag = null) {
  const fmt = formatOverride || state.shareFormat;
  const { canvas, benchRes } = renderViralCardToCanvas(fmt, highlightTask);
  const caption = captionOverride || buildSocialCaption(platformTag || "tiktok", benchRes, highlightTask);
  const suffix = state.hideAgeOnShare
    ? (benchRes.diff < 0 ? `drop-${Math.abs(benchRes.diff)}` : `score-${benchRes.total}`)
    : `age-${benchRes.exerciseAge}`;
  const filename = `agedrop-${platformTag || fmt}-${suffix}.png`;

  if (navigator.canShare && navigator.share && canvas.toBlob) {
    try {
      const blob = await new Promise(resolve => canvas.toBlob(resolve, "image/png"));
      const file = new File([blob], filename, { type: "image/png" });
      if (navigator.canShare({ files: [file] })) {
        await navigator.share({
          title: "My AgeDrop Badge",
          text: caption,
          files: [file]
        });
        showToast("Shared your AgeDrop card! 🚀");
        return;
      }
    } catch (e) {
      /* fall through to download */
    }
  }

  const link = document.createElement("a");
  link.download = filename;
  link.href = canvas.toDataURL("image/png");
  link.click();
  try { await navigator.clipboard.writeText(caption); } catch (e) {}
  showToast(fmt === "story" ? "9:16 Card saved & caption copied! 📱" : "4:5 Feed Card saved & caption copied! 🖼️");
}

async function copyShareSummary() {
  const benchRes = calculateBenchmarks();
  const text = buildSocialCaption("tiktok", benchRes);
  try {
    await navigator.clipboard.writeText(text);
    showToast("Scorecard & hashtags copied! 📋");
  } catch (e) {
    showToast("Scorecard ready to share!");
  }
}

/* =========================================
   TAB SWITCHING & INPUT HANDLING
========================================= */
function switchTab(target) {
  document.querySelectorAll(".nav-btn").forEach(b => b.classList.toggle("active", b.dataset.tab === target));
  document.querySelectorAll(".tab-view").forEach(v => v.classList.toggle("active", v.id === `tab-${target}`));
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function adjustAge(delta) {
  state.age = clamp((parseInt(state.age, 10) || 41) + delta, 18, 95);
  saveState();
  renderAll();
}

function bindAgeInput(id) {
  const input = document.getElementById(id);
  input.addEventListener("input", (e) => {
    const val = parseInt(e.target.value, 10);
    if (!Number.isNaN(val) && val >= 18 && val <= 95) {
      state.age = val;
      saveState();
      renderAll(false, true);
    }
  });
  input.addEventListener("blur", (e) => {
    const val = parseInt(e.target.value, 10);
    state.age = clamp(Number.isNaN(val) ? 41 : val, 18, 95);
    saveState();
    renderAll(false, false);
  });
}

function bindSwitch(id, onToggle) {
  const el = document.getElementById(id);
  el.addEventListener("click", onToggle);
  el.addEventListener("keydown", (e) => {
    if (e.key === " " || e.key === "Enter") {
      e.preventDefault();
      onToggle();
    }
  });
}

/* =========================================
   EVENT LISTENERS
========================================= */
document.querySelectorAll(".nav-btn").forEach((btn) => {
  btn.addEventListener("click", () => switchTab(btn.dataset.tab));
});

document.getElementById("jumpBenchBtn").addEventListener("click", () => switchTab("benchmarks"));

// Social platform buttons (Daily & Share tab)
document.querySelectorAll("[data-social]").forEach((btn) => {
  btn.addEventListener("click", () => openSocialShareModal(btn.dataset.social));
});

// Unlimited Overdrive Quest controls
document.getElementById("shuffleQuestsBtn").addEventListener("click", rollFreshQuests);
document.getElementById("toggleCustomFormBtn").addEventListener("click", () => {
  const form = document.getElementById("customTaskForm");
  const open = form.style.display === "none";
  form.style.display = open ? "flex" : "none";
  if (open) document.getElementById("customTaskTitle").focus();
});
document.getElementById("saveCustomTaskBtn").addEventListener("click", addCustomTask);
document.getElementById("customTaskTitle").addEventListener("keydown", (e) => {
  if (e.key === "Enter") {
    e.preventDefault();
    addCustomTask();
  }
});

bindAgeInput("topAgeInput");
bindAgeInput("profileAgeInput");
document.getElementById("ageDecBtn").addEventListener("click", () => adjustAge(-1));
document.getElementById("ageIncBtn").addEventListener("click", () => adjustAge(1));
document.getElementById("profileAgeDecBtn").addEventListener("click", () => adjustAge(-1));
document.getElementById("profileAgeIncBtn").addEventListener("click", () => adjustAge(1));

document.getElementById("dismissWelcomeBtn").addEventListener("click", () => {
  state.welcomeDismissed = true;
  saveState();
  renderAll();
});
document.getElementById("helpBtn").addEventListener("click", openHelpGuide);
document.getElementById("openGuideFromProfileBtn").addEventListener("click", openHelpGuide);
document.getElementById("renamePetBtn").addEventListener("click", openRenamePetModal);

document.getElementById("closeDuelBtn").addEventListener("click", () => {
  activeChallenge = null;
  renderAll();
});
document.getElementById("previewDuelBtn").addEventListener("click", () => {
  activeChallenge = { from: "Alex", age: null, exAge: null, diff: -5 };
  renderAll();
  window.scrollTo({ top: 0, behavior: "smooth" });
  showToast("Previewing 1v1 Private AgeDrop Friend Duel!");
});

document.getElementById("useShieldBtn").addEventListener("click", () => {
  if (state.restShields <= 0) return;
  state.restShields = 0;
  state.streak = Math.max(1, state.streak);
  state.weekHistory[6] = true;
  saveState();
  renderAll(true);
  showToast("Rest-Day Shield active! Your streak is protected today 🛡️");
});

const mascotQuotes = [
  "Keep your buddy alive. Drop your exercise age!",
  "Ready for an Unlimited Overdrive Quest? ⚡",
  "Consistency is your superpower 💚",
  "Share your badge on TikTok, IG & Facebook!"
];
let quoteIdx = 0;
const pokeMascot = () => {
  const svgEl = document.querySelector("#mainMascotSlot .mascot-svg");
  if (svgEl) {
    svgEl.classList.remove("revive-pop");
    void svgEl.offsetWidth;
    svgEl.classList.add("revive-pop");
  }
  document.getElementById("mascotBubble").textContent = mascotQuotes[quoteIdx % mascotQuotes.length];
  quoteIdx++;
};
document.getElementById("mainMascotWrap").addEventListener("click", pokeMascot);
document.getElementById("mainMascotWrap").addEventListener("keydown", (e) => {
  if (e.key === " " || e.key === "Enter") {
    e.preventDefault();
    pokeMascot();
  }
});

document.getElementById("userNameInput").addEventListener("input", (e) => {
  state.userName = e.target.value.slice(0, 18);
  saveState();
  renderAll(false, true);
});
document.getElementById("petNameInput").addEventListener("input", (e) => {
  state.petName = e.target.value.slice(0, 16) || "Pulse";
  saveState();
  renderAll(false, true);
});

const benchMap = {
  bSex: ["sex", "str"],
  bRhr: ["rhr", "num"],
  bHang: ["hang", "num"],
  bPushups: ["pushups", "num"],
  bChair: ["chair", "num"],
  bSrt: ["srt", "num"],
  bBalance: ["balance", "num"],
  bModMins: ["modMins", "num"],
  bVigMins: ["vigMins", "num"],
  bStrengthDays: ["strengthDays", "num"],
  bWthr: ["wthr", "num"]
};

Object.entries(benchMap).forEach(([id, [key, type]]) => {
  document.getElementById(id).addEventListener("input", (e) => {
    if (type === "str") {
      state.bench[key] = e.target.value;
    } else {
      const parsed = parseFloat(e.target.value);
      if (!Number.isNaN(parsed)) state.bench[key] = parsed;
    }
    saveState();
    renderAll();
  });
});

const PRESETS = {
  starter: { rhr: 74, hang: 20, pushups: 8, chair: 13, srt: 6.5, balance: 60, modMins: 60, vigMins: 0, strengthDays: 1, wthr: 0.55 },
  moderate: { rhr: 60, hang: 50, pushups: 22, chair: 19, srt: 8.5, balance: 100, modMins: 120, vigMins: 25, strengthDays: 2, wthr: 0.49 },
  strong: { rhr: 52, hang: 75, pushups: 34, chair: 24, srt: 9.5, balance: 100, modMins: 160, vigMins: 60, strengthDays: 3, wthr: 0.45 }
};

document.querySelectorAll("[data-preset]").forEach((btn) => {
  btn.addEventListener("click", () => {
    state.bench = { ...state.bench, ...PRESETS[btn.dataset.preset] };
    saveState();
    syncBenchmarkInputs();
    renderAll();
    showToast(`Loaded "${btn.textContent}" starting estimate!`);
  });
});

document.querySelectorAll("[data-test]").forEach((btn) => {
  btn.addEventListener("click", () => openGuidedTest(btn.dataset.test));
});

document.querySelectorAll("[data-demo]").forEach((btn) => {
  btn.addEventListener("click", () => {
    openExerciseDemoModal(btn.dataset.demoTitle || "Exercise Demo", btn.dataset.demo, 30, null);
  });
});

document.querySelectorAll(".mini-badge").forEach((badge) => {
  badge.addEventListener("click", () => {
    const isUnlocked = badge.classList.contains("unlocked");
    const name = badge.querySelector(".mini-badge-name").textContent;
    showToast(isUnlocked ? `${name} unlocked! 🎉` : `To unlock ${name}: ${badge.dataset.tip}`);
  });
});

document.querySelectorAll(".format-tab").forEach((btn) => {
  btn.addEventListener("click", () => {
    state.shareFormat = btn.dataset.format;
    saveState();
    renderAll();
  });
});

function setDemoTasks(flags, streakVal, msg, isCritical = false) {
  simulatedCritical = isCritical;
  state.tasks.forEach((t, i) => { t.done = flags[i]; });
  state.streak = streakVal;
  saveState();
  switchTab("daily");
  renderAll(true);
  showToast(msg);
}
document.getElementById("demoCriticalBtn").addEventListener("click", () => setDemoTasks([false, false, false, false], 0, "Previewing Critical state (0%)", true));
document.getElementById("demoTiredBtn").addEventListener("click", () => setDemoTasks([true, false, false, false], 1, "Previewing Tired state (30%)", false));
document.getElementById("demoSteadyBtn").addEventListener("click", () => setDemoTasks([true, true, false, false], 2, "Previewing Steady state (60%)", false));
document.getElementById("demoThrivingBtn").addEventListener("click", () => {
  setDemoTasks([true, true, true, true], Math.max(4, state.streak), "Previewing Thriving state (100%)", false);
  launchConfetti();
});
document.getElementById("skipDemoBtn").addEventListener("click", () => {
  state.completedBonusLog = [];
  setDemoTasks([false, false, false, false], 0, "Simulated 3 missed days — Revive needed!", true);
});

const toggleHideAge = () => {
  state.hideAgeOnShare = !state.hideAgeOnShare;
  saveState();
  renderAll();
  showToast(state.hideAgeOnShare ? "🔒 Age hidden on all shares & cards" : "Showing Exercise & Actual Age on shares");
};
document.getElementById("sharePrivacyBtn").addEventListener("click", toggleHideAge);
bindSwitch("hideAgeToggle", toggleHideAge);

const toggleHeatMode = () => {
  state.heatMode = !state.heatMode;
  saveState();
  renderAll();
  showToast(state.heatMode ? "UAE Heat Mode ON — Indoor swaps active" : "UAE Heat Mode OFF");
};
document.getElementById("quickHeatBtn").addEventListener("click", toggleHeatMode);
bindSwitch("heatModeToggle", toggleHeatMode);

bindSwitch("themeToggle", () => {
  state.lightMode = !state.lightMode;
  saveState();
  renderAll();
  showToast(state.lightMode ? "Light Mode ON" : "Dark Mode ON");
});

const resetBtn = document.getElementById("resetDataBtn");
resetBtn.addEventListener("click", () => {
  if (!resetConfirmPending) {
    resetConfirmPending = true;
    resetBtn.textContent = "Tap Again to Confirm";
    clearTimeout(resetConfirmTimer);
    resetConfirmTimer = setTimeout(() => {
      resetConfirmPending = false;
      resetBtn.textContent = "Reset";
    }, 3500);
    return;
  }
  resetConfirmPending = false;
  clearTimeout(resetConfirmTimer);
  resetBtn.textContent = "Reset";
  state = JSON.parse(JSON.stringify(DEFAULT_STATE));
  activeChallenge = null;
  saveState();
  syncBenchmarkInputs();
  renderAll(true);
  showToast("All data restored to defaults!");
});

document.getElementById("shareNativeCardBtn").addEventListener("click", () => shareOrDownloadCard());
document.getElementById("downloadPngBtn").addEventListener("click", () => shareOrDownloadCard());
document.getElementById("challengeFriendBtn").addEventListener("click", openChallengeModal);
document.getElementById("copyShareTextBtn").addEventListener("click", copyShareSummary);

document.getElementById("closeModalBtn").addEventListener("click", closeModal);
document.getElementById("modalBackdrop").addEventListener("click", (e) => {
  if (e.target.id === "modalBackdrop") closeModal();
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") closeModal();
});

/* =========================================
   CUTE AVATAR PRELOADER & GOOGLE AUTH / SYNC
========================================= */
function syncAuthVisuals() {
  const av = getActiveAvatar();
  const authSlot = document.getElementById("authMascotSlot");
  const onboardSlot = document.getElementById("onboardMascotSlot");
  const splashSlot = document.getElementById("splashMascotSlot");
  if (authSlot) authSlot.innerHTML = buildMascotSVG(95, "auth_hero", av.id);
  if (onboardSlot) onboardSlot.innerHTML = buildMascotSVG(95, "onboard_hero", av.id);
  if (splashSlot) splashSlot.innerHTML = buildMascotSVG(95, "splash_hero", av.id);

  const dotsWrap = document.getElementById("authAvatarDots");
  if (dotsWrap) {
    dotsWrap.innerHTML = "";
    AVATAR_LIST.forEach((item) => {
      const d = document.createElement("button");
      d.type = "button";
      d.className = "color-dot-btn" + (state.avatarId === item.id ? " active" : "");
      d.style.background = state.lightMode ? item.lightAccent : item.darkAccent;
      d.title = `${item.name} — ${item.colorName}`;
      d.setAttribute("aria-label", `Preview ${item.name} (${item.colorName})`);
      d.addEventListener("click", () => selectAvatar(item.id, true));
      dotsWrap.appendChild(d);
    });
  }

  renderAvatarPickerGrid("onboardAvatarGrid", "onb", (picked) => {
    const petIn = document.getElementById("onboardPetName");
    if (petIn) petIn.value = state.petName || picked.name;
  });
}

function setAuthError(msg, browserUrl = null) {
  const box = document.getElementById("authErrorBox");
  const browserWrap = document.getElementById("openInBrowserAuthWrap");
  const browserLink = document.getElementById("openInBrowserAuthLink");
  if (!msg) {
    box.textContent = "";
    box.classList.remove("show");
  } else {
    box.textContent = msg;
    box.classList.add("show");
  }
  if (browserUrl || window.self !== window.top) {
    browserWrap.style.display = "block";
    browserLink.href = browserUrl || window.location.href;
  } else {
    browserWrap.style.display = "none";
  }
}

function openAuthOverlay(step = "creds", errorMsg = "", browserUrl = null) {
  syncAuthVisuals();
  setAuthError(errorMsg, browserUrl);
  document.getElementById("authStepCreds").style.display = step === "creds" ? "flex" : "none";
  document.getElementById("authStepOnboard").style.display = step === "onboard" ? "flex" : "none";
  if (step === "onboard") {
    document.getElementById("onboardPetName").value = state.petName || getActiveAvatar().name;
    document.getElementById("onboardAgeInput").value = state.age;
    document.getElementById("onboardSexInput").value = state.bench.sex;
  }
  document.getElementById("authOverlay").classList.add("open");
}

function closeAuthOverlay() {
  document.getElementById("authOverlay").classList.remove("open");
}

function runSplashPreloader(showWelcomeForNewVisitor = true) {
  const splash = document.getElementById("splashScreen");
  const fill = document.getElementById("splashFill");
  const status = document.getElementById("splashStatus");
  const av = getActiveAvatar();
  const petLabel = (state.petName || av.name).trim();

  syncAuthVisuals();
  splash.classList.remove("hidden");
  fill.style.width = "18%";
  status.textContent = `Waking up ${petLabel}…`;

  setTimeout(() => {
    fill.style.width = "68%";
    status.textContent = "Loading age-fair benchmarks…";
  }, 260);

  setTimeout(() => {
    fill.style.width = "100%";
    status.textContent = `${petLabel} is ready!`;
  }, 680);

  setTimeout(() => {
    splash.classList.add("hidden");
    // Finch/Duolingo flow: let new visitors pick their cute buddy & private age FIRST (no login wall!)
    if (showWelcomeForNewVisitor && !currentUser && !localWelcomeDone) {
      openAuthOverlay("onboard");
    }
  }, 980);
}

function applyProfileSnapshot(data) {
  if (!data) return;
  if (typeof data.displayName === "string") state.userName = data.displayName.slice(0, 40);
  if (typeof data.petName === "string" && data.petName.trim()) state.petName = data.petName.slice(0, 24);
  if (typeof data.avatarId === "string" && AVATAR_CATALOG[data.avatarId]) state.avatarId = data.avatarId;
  if (typeof data.xp === "number") state.xp = clamp(Math.round(data.xp), 0, 1000000);
  if (typeof data.age === "number") state.age = clamp(Math.round(data.age), 18, 95);
  if (typeof data.streak === "number") state.streak = clamp(Math.round(data.streak), 0, 10000);
  if (typeof data.restShields === "number") state.restShields = clamp(Math.round(data.restShields), 0, 5);
  if (typeof data.heatMode === "boolean") state.heatMode = data.heatMode;
  if (typeof data.lightMode === "boolean") state.lightMode = data.lightMode;
  if (typeof data.hideAgeOnShare === "boolean") state.hideAgeOnShare = data.hideAgeOnShare;
  if (data.shareFormat === "story" || data.shareFormat === "feed") state.shareFormat = data.shareFormat;
  if (typeof data.welcomeDismissed === "boolean") state.welcomeDismissed = data.welcomeDismissed;
  if (typeof data.onboarded === "boolean") state.auth.onboarded = data.onboarded;
  if (Array.isArray(data.weekHistory) && data.weekHistory.length === 7) state.weekHistory = data.weekHistory.map(Boolean);
  if (Array.isArray(data.tasks) && data.tasks.length === 4) {
    state.tasks = data.tasks.map((t, i) => ({
      id: DEFAULT_STATE.tasks[i].id,
      variant: clamp(Math.round(Number(t.variant) || 0), 0, 2),
      pts: DEFAULT_STATE.tasks[i].pts,
      done: Boolean(t.done)
    }));
  }
  if (Array.isArray(data.activeQuestIndices) && data.activeQuestIndices.length === 3) {
    state.activeQuestIndices = data.activeQuestIndices.map((n) => clamp(Math.round(Number(n) || 0), 0, ENDLESS_QUEST_POOL.length - 1));
  }
  if (typeof data.questCursor === "number") state.questCursor = clamp(Math.round(data.questCursor), 0, 10000);
  if (data.bench && typeof data.bench === "object") {
    state.bench = { ...DEFAULT_STATE.bench, ...data.bench };
  }
}

function detachRealtimeListeners() {
  if (typeof unsubProfile === "function") unsubProfile();
  if (typeof unsubCustomTasks === "function") unsubCustomTasks();
  if (typeof unsubActivityLogs === "function") unsubActivityLogs();
  unsubProfile = null;
  unsubCustomTasks = null;
  unsubActivityLogs = null;
}

onAuthStateChanged(auth, async (user) => {
  detachRealtimeListeners();
  clearTimeout(profileSaveTimer);
  const wasSignedIn = Boolean(currentUser);
  currentUser = user || null;

  if (!user) {
    profileExistsInCloud = false;
    simulatedCritical = false;
    // Preserve pre-login buddy choice if user hasn't signed out from a previous session
    if (wasSignedIn) {
      state = cloneDefaultState();
      localWelcomeDone = false;
    }
    syncBenchmarkInputs();
    renderAll();
    syncAuthVisuals();
    return;
  }

  state.auth = {
    signedIn: true,
    method: "google",
    email: user.email || "",
    onboarded: Boolean(state.auth.onboarded || localWelcomeDone)
  };
  if (!state.userName && user.displayName) {
    state.userName = user.displayName.slice(0, 40);
  }

  const profilePath = `profiles/${user.uid}`;
  const profileRef = doc(db, "profiles", user.uid);

  try {
    const snap = await getDoc(profileRef);
    if (!snap.exists()) {
      // Save the cute buddy, color & private age the player picked during Welcome (or clean Day-1 defaults)
      await setDoc(profileRef, buildProfilePayload(user.uid, true));
      profileExistsInCloud = true;
      if (localWelcomeDone) {
        closeAuthOverlay();
      } else {
        openAuthOverlay("onboard");
      }
    } else {
      profileExistsInCloud = true;
      localWelcomeDone = true;
      applyProfileSnapshot(snap.data());
      if (!snap.data().onboarded) {
        openAuthOverlay("onboard");
      } else {
        closeAuthOverlay();
      }
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, profilePath);
  }

  // Real-time Profile listener
  unsubProfile = onSnapshot(
    profileRef,
    (docSnap) => {
      if (docSnap.exists()) {
        profileExistsInCloud = true;
        applyProfileSnapshot(docSnap.data());
        syncBenchmarkInputs();
        renderAll();
        syncAuthVisuals();
      }
    },
    (err) => handleFirestoreError(err, OperationType.GET, profilePath)
  );

  // Real-time Custom Tasks listener (scoped to ownerId == user.uid)
  const tasksQuery = query(collection(db, "customTasks"), where("ownerId", "==", user.uid));
  unsubCustomTasks = onSnapshot(
    tasksQuery,
    (snap) => {
      const items = snap.docs.map((d) => {
        const v = d.data();
        return {
          id: d.id,
          title: v.title || "",
          cat: v.cat || "Cardio",
          xp: Number(v.xp) || 25,
          count: Number(v.count) || 0,
          createdMs: v.createdAt && typeof v.createdAt.toMillis === "function" ? v.createdAt.toMillis() : 0
        };
      });
      items.sort((a, b) => b.createdMs - a.createdMs);
      state.customTasks = items;
      renderAll();
    },
    (err) => handleFirestoreError(err, OperationType.LIST, "customTasks")
  );

  // Real-time Activity Logs listener (scoped to ownerId == user.uid)
  const logsQuery = query(collection(db, "activityLogs"), where("ownerId", "==", user.uid));
  unsubActivityLogs = onSnapshot(
    logsQuery,
    (snap) => {
      const logs = snap.docs.map((d) => {
        const v = d.data();
        return {
          id: d.id,
          title: v.title || "",
          cat: v.cat || "Cardio",
          xp: Number(v.xp) || 20,
          time: v.timeLabel || "",
          createdMs: v.createdAt && typeof v.createdAt.toMillis === "function" ? v.createdAt.toMillis() : 0
        };
      });
      logs.sort((a, b) => b.createdMs - a.createdMs);
      state.completedBonusLog = logs;
      renderAll();
    },
    (err) => handleFirestoreError(err, OperationType.LIST, "activityLogs")
  );

  syncBenchmarkInputs();
  renderAll(true);
  syncAuthVisuals();
});

// Google Sign-In button inside Auth Overlay
document.getElementById("googleSignInBtn").addEventListener("click", async () => {
  setAuthError("");
  const res = await signInWithGoogleSafe();
  if (res.redirected) return;
  if (res.user) {
    showToast(`Signed in as ${res.user.displayName || "Member"} ✓`);
  } else if (res.needsBrowser) {
    setAuthError(
      "Pop-up sign-in was blocked or opened in an embedded frame. Tap below to open in a browser tab.",
      res.standaloneUrl
    );
  } else if (res.error) {
    setAuthError("Sign-in could not complete. Please try again.");
  }
});

// Returning user shortcut directly on Welcome onboarding card
document.getElementById("switchToSignInBtn").addEventListener("click", async () => {
  const res = await signInWithGoogleSafe();
  if (res.redirected) return;
  if (res.user) {
    showToast(`Welcome back, ${res.user.displayName || "Member"} ✓`);
  } else if (res.needsBrowser) {
    openAuthOverlay(
      "creds",
      "Pop-up sign-in was blocked in this preview. Tap below to open in a browser tab and sign in with Google.",
      res.standaloneUrl
    );
  } else if (res.error) {
    openAuthOverlay("creds", "Tap Sign in with Google to restore your saved buddy.");
  }
});

document.getElementById("dismissAuthBtn").addEventListener("click", closeAuthOverlay);
document.getElementById("topSignInBtn").addEventListener("click", () => openAuthOverlay("creds"));

document.getElementById("finishOnboardBtn").addEventListener("click", async () => {
  const petVal = document.getElementById("onboardPetName").value.trim().slice(0, 24);
  const ageVal = clamp(parseInt(document.getElementById("onboardAgeInput").value, 10) || 41, 18, 95);
  const sexVal = document.getElementById("onboardSexInput").value === "F" ? "F" : "M";
  state.petName = petVal || getActiveAvatar().name;
  state.age = ageVal;
  state.bench.sex = sexVal;
  state.auth.onboarded = true;
  localWelcomeDone = true;
  if (auth.currentUser) {
    await persistProfileNow();
  }
  syncBenchmarkInputs();
  renderAll(true);
  closeAuthOverlay();
  launchConfetti();
  showToast(`Welcome Day 1 with ${state.petName}! Tap Habit #1 or ▶ to start 🚀`);
});

// Quick Avatar Switcher on Daily Home + Account controls in Profile
document.getElementById("quickAvatarBtn").addEventListener("click", openAvatarPickerModal);
document.getElementById("replaySplashBtn").addEventListener("click", () => runSplashPreloader(false));
document.getElementById("signOutBtn").addEventListener("click", async () => {
  if (!auth.currentUser) {
    openAuthOverlay("creds");
    return;
  }
  try {
    await signOut(auth);
    showToast("Signed out cleanly");
  } catch (err) {
    showToast("Could not sign out — please try again.");
  }
});

// Normalize 127.0.0.1 -> localhost on load so Google Sign-In works locally
if (window.location.hostname === "127.0.0.1") {
  const u = new URL(window.location.href);
  u.hostname = "localhost";
  window.location.replace(u.toString());
}

syncBenchmarkInputs();
renderAll();
runSplashPreloader(true);
