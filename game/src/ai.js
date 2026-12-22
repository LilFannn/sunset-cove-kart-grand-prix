// Rival drivers: follow a racing line (apex-seeking lateral offset), brake
// for curvature they can see coming, drift the fast corners, use items, and
// rubber-band gently so the pack stays a race instead of a procession.

import { clamp, angleDiff } from "./config.js";
import { pointAt } from "./track.js";
import { kartSpeed, forwardSpeed } from "./karts.js";

export function aiControl(G, k, dt) {
  const track = G.track;
  const player = G.karts[0];

  // Rubber-banding: behind the player they find a little pace, ahead of the
  // player they ease off. Capped so a clean player lap still wins.
  const gap = player.unwrapped - k.unwrapped;
  k.rubber = clamp(1 + gap / 5200, 0.925, 1.075);

  // Pick a lateral target: apex of the coming bend, plus a personal line
  // that wanders slowly so rivals do not stack into a single file.
  k.aiThinkT -= dt;
  if (k.aiThinkT <= 0) {
    k.aiThinkT = 0.35 + G.rng() * 0.4;
    const ahead = pointAt(track, k.s + 260, 0);
    const apex = clamp(-ahead.curve * 150, -52, 52);
    k.aiLatTarget = clamp(apex + (G.rng() - 0.5) * 44, -58, 58);
    // Sometimes dive for an item row or the shortcut when it is close.
    if (!k.item && k.rouletteT <= 0) {
      for (const row of track.itemRows) {
        let d = row.s - k.s;
        if (d < 0) d += track.length;
        if (d > 60 && d < 420) k.aiLatTarget = row.lats[k.index % row.lats.length];
      }
    }
  }
  k.aiLat += (k.aiLatTarget - k.aiLat) * Math.min(1, dt * 1.6);

  const speed = kartSpeed(k);
  const lookahead = 120 + speed * 0.52;
  const target = pointAt(track, k.s + lookahead, k.aiLat);
  const want = Math.atan2(target.y - k.y, target.x - k.x);
  const diff = angleDiff(want, k.angle);
  const steer = clamp(diff * 2.1, -1, 1);

  // Corner speed from the sharpest curvature in the next stretch.
  let worst = 0;
  for (const d of [90, 170, 260, 360]) {
    worst = Math.max(worst, Math.abs(pointAt(track, k.s + d, 0).curve));
  }
  const cornerSpeed = clamp(452 - worst * 430, 205, 452) * k.skill * k.rubber;
  const vf = forwardSpeed(k);
  let throttle = 1, brake = 0;
  if (vf > cornerSpeed + 26) { throttle = 0.15; brake = clamp((vf - cornerSpeed) / 130, 0, 0.85); }
  else if (vf > cornerSpeed) throttle = 0.45;
  // Spun or facing the wrong way: drive forward and steer back onto the
  // line (reversing toward the target never turns the nose around).
  if (Math.abs(diff) > 0.85 && speed < 130) { throttle = 0.8; brake = 0; }
  if (k.spinT > 0) { throttle = 0; brake = 0; }

  // Drift long fast corners, release on exit for the boost.
  const drifting = worst > 0.23 && vf > 250 && Math.abs(diff) > 0.07 && k.surface !== "rough";
  return { throttle, brake, steer, drift: drifting };
}

// Decide whether an AI kart fires its item this tick.
export function aiWantsItem(G, k, dt) {
  if (!k.item || k.finished || G.phase !== "race") return false;
  k.itemCooldown -= dt;
  if (k.itemCooldown > 0) return false;
  const player = G.karts[0];
  switch (k.item) {
    case "turbo": return Math.abs(pointAt(G.track, k.s + 200, 0).curve) < 0.16;
    case "shield": return G.rng() < dt * 0.5;
    case "peel": return player.unwrapped < k.unwrapped && k.unwrapped - player.unwrapped < 520;
    case "comet": return G.karts.some((o) => o !== k && o.unwrapped > k.unwrapped && o.unwrapped - k.unwrapped < 780);
    default: return false;
  }
}
