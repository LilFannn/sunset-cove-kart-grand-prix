// Sunset Cove Kart Grand Prix - shared constants and small helpers.
// Everything in this game is original: names, art, sounds and track layout
// were made for this entry. No libraries, no assets, no network.

export const VIEW_W = 1280;
export const VIEW_H = 720;
export const TOTAL_LAPS = 3;
export const RACER_COUNT = 8;
export const TRACK_WIDTH = 176; // asphalt width in world pixels

export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const TAU = Math.PI * 2;

// Shortest signed difference between two angles, in (-PI, PI].
export function angleDiff(a, b) {
  let d = (a - b) % TAU;
  if (d > Math.PI) d -= TAU;
  if (d < -Math.PI) d += TAU;
  return d;
}

// Deterministic RNG so staged screenshots and decor are stable per seed.
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function fmtTime(sec) {
  if (!Number.isFinite(sec) || sec < 0) return "--:--.-";
  const m = Math.floor(sec / 60);
  const s = sec - m * 60;
  return `${m}:${s.toFixed(1).padStart(4, "0")}`;
}

export function ordinal(n) {
  return ["1st", "2nd", "3rd", "4th", "5th", "6th", "7th", "8th"][n - 1] || `${n}th`;
}

// The eight racers. Index 0 is the player. Colours are chosen to stay
// readable against dark asphalt at a glance.
export const RACERS = [
  { name: "YOU",    driver: "You",    body: "#ffcf3f", trim: "#b3540e", helmet: "#fff3d6" },
  { name: "MARINA", driver: "Marina", body: "#ff5a5a", trim: "#8f1d2c", helmet: "#ffe3e3" },
  { name: "COCO",   driver: "Coco",   body: "#37c8d9", trim: "#0e5a6e", helmet: "#e0fbff" },
  { name: "PIERRE", driver: "Pierre", body: "#7c5cff", trim: "#37237d", helmet: "#ece6ff" },
  { name: "WREN",   driver: "Wren",   body: "#57d977", trim: "#1d6b34", helmet: "#e6ffe9" },
  { name: "SOL",    driver: "Sol",    body: "#ff8a3d", trim: "#8a3d08", helmet: "#fff0dd" },
  { name: "PEARL",  driver: "Pearl",  body: "#f2f2f7", trim: "#5a5a72", helmet: "#ffffff" },
  { name: "DUSK",   driver: "Dusk",   body: "#2e3a67", trim: "#10162e", helmet: "#cfd8ff" },
];

// Pickup items. `weight(pos)` biases the roulette: racers near the back get
// the comeback tools, the leader mostly gets defence.
export const ITEMS = {
  turbo:  { label: "Turbo Star",   icon: "★", color: "#ffd23f", weight: (p) => (p <= 2 ? 2 : 5) },
  comet:  { label: "Comet",        icon: "☄", color: "#ff7a45", weight: (p) => (p === 1 ? 0 : p <= 4 ? 3 : 6) },
  shield: { label: "Bubble Shield", icon: "◯", color: "#6ee7ff", weight: (p) => (p <= 3 ? 5 : 2) },
  peel:   { label: "Banana Peel",  icon: "🍌", color: "#ffe066", weight: (p) => (p <= 3 ? 4 : 2) },
};
export const ITEM_KEYS = Object.keys(ITEMS);

export function rollItem(rng, position) {
  let total = 0;
  for (const k of ITEM_KEYS) total += ITEMS[k].weight(position);
  let r = rng() * total;
  for (const k of ITEM_KEYS) {
    r -= ITEMS[k].weight(position);
    if (r <= 0) return k;
  }
  return "turbo";
}

// Drift boost tiers: charge seconds needed, boost seconds granted, spark colour.
export const DRIFT_TIERS = [
  { charge: 0.5, boost: 0.55, color: "#57b6ff", name: "blue" },
  { charge: 1.3, boost: 0.95, color: "#ffb03a", name: "orange" },
  { charge: 2.4,  boost: 1.45, color: "#d97bff", name: "violet" },
];

export function driftTier(charge) {
  let tier = -1;
  for (let i = 0; i < DRIFT_TIERS.length; i++) {
    if (charge >= DRIFT_TIERS[i].charge) tier = i;
  }
  return tier;
}
