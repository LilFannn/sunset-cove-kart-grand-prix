// Kart state and arcade physics: velocity-vector model with lateral grip,
// so drifting is a real slide you steer through, not a canned animation.

import { RACERS, TOTAL_LAPS, clamp, driftTier, DRIFT_TIERS } from "./config.js";
import { nearestSample, pointAt, surfaceAt, wrapS } from "./track.js";

export function makeKarts(track) {
  return RACERS.map((r, i) => ({
    index: i,
    name: r.name, driver: r.driver, body: r.body, trim: r.trim, helmet: r.helmet,
    isPlayer: i === 0,
    x: 0, y: 0, angle: 0, vx: 0, vy: 0,
    sampleHint: -1, s: 0, lat: 0, surface: "asphalt", onShortcut: false,
    unwrapped: 0, // continuous progress in px, start line = track.startS
    lap: 1, lapStart: 0, lapTimes: [], bestLap: Infinity,
    finished: false, finishTime: Infinity, position: i + 1,
    skill: i === 0 ? 1 : 0.93 + ((i * 37) % 10) / 100, // 0.93..1.02 spread
    aggression: 0.4 + ((i * 53) % 10) / 16,
    item: null, rouletteT: 0, rouletteShown: null,
    boostT: 0, shieldT: 0, spinT: 0, spinDir: 1,
    drifting: false, driftCharge: 0, driftDir: 0,
    wrongWayT: 0, offTrackT: 0, itemCooldown: 2 + i,
    steerVis: 0, wheelSpin: 0, aiLat: 0, aiLatTarget: 0, aiThinkT: 0,
  }));
}

// Staggered two-wide grid behind the start line. Player starts 4th so the
// first corner is a fight, not a parade.
export function placeOnGrid(track, karts) {
  const order = [1, 2, 3, 0, 4, 5, 6, 7]; // grid slots, front to back
  order.forEach((kartIdx, slot) => {
    const row = Math.floor(slot / 2);
    const lat = slot % 2 === 0 ? -42 : 42;
    const back = 64 + row * 74 + (slot % 2) * 12;
    const s = wrapS(track, track.startS - back);
    const p = pointAt(track, s, lat);
    const k = karts[kartIdx];
    k.x = p.x; k.y = p.y; k.angle = p.angle;
    k.vx = 0; k.vy = 0; k.s = s; k.lat = lat;
    k.sampleHint = p.index;
    k.unwrapped = track.startS - back;
    k.lap = 1; k.lapTimes = []; k.bestLap = Infinity; k.lapStart = 0;
    k.finished = false; k.finishTime = Infinity;
    k.item = null; k.rouletteT = 0; k.boostT = 0; k.shieldT = 0; k.spinT = 0;
    k.drifting = false; k.driftCharge = 0; k.wrongWayT = 0;
  });
}

export function kartSpeed(k) {
  return Math.hypot(k.vx, k.vy);
}

export function forwardSpeed(k) {
  return k.vx * Math.cos(k.angle) + k.vy * Math.sin(k.angle);
}

const SURFACE = {
  asphalt: { max: 438, grip: 9.0, drag: 0.25 },
  kerb:    { max: 420, grip: 8.0, drag: 0.45 },
  dirt:    { max: 372, grip: 6.5, drag: 0.7 },
  rough:   { max: 196, grip: 5.0, drag: 1.9 },
  sea:     { max: 120, grip: 4.0, drag: 2.6 },
};

// control: { throttle 0..1, brake 0..1, steer -1..1, drift bool }
// events: array the caller drains for sound/particles ("boost", "tier", ...)
export function updateKart(G, k, control, dt, events) {
  const track = G.track;
  const near = nearestSample(track, k.x, k.y, k.sampleHint);
  k.sampleHint = near.index;
  k.lat = near.lat;
  k.onShortcut = near.onShortcut;
  k.surface = surfaceAt(track, near, k.x, k.y);
  const surf = SURFACE[k.surface];
  const speed = kartSpeed(k);
  const fwd = forwardSpeed(k);
  const fx = Math.cos(k.angle), fy = Math.sin(k.angle);
  const rx = -fy, ry = fx;
  let vf = fwd;
  let vl = k.vx * rx + k.vy * ry;

  const locked = G.phase !== "race" || k.finished;
  const throttle = locked ? 0 : control.throttle;
  const brake = locked ? (vf > 30 ? 0.7 : 0) : control.brake;
  const steer = locked ? 0 : clamp(control.steer, -1, 1);
  k.steerVis += (steer - k.steerVis) * Math.min(1, dt * 10);

  if (k.spinT > 0) {
    k.spinT -= dt;
    k.angle += k.spinDir * 9.5 * dt * Math.min(1, k.spinT + 0.25);
    vf *= Math.exp(-2.6 * dt);
    vl *= Math.exp(-2.6 * dt);
    k.drifting = false; k.driftCharge = 0;
  } else {
    // --- drift state -------------------------------------------------
    const wantDrift = !locked && control.drift && Math.abs(steer) > 0.12 && vf > 185;
    if (wantDrift && !k.drifting) {
      k.drifting = true;
      k.driftDir = Math.sign(steer);
      k.driftCharge = 0;
      events.push({ type: "driftStart", kart: k });
    }
    if (k.drifting) {
      if (!control.drift || vf < 120) {
        // Release: cash the charge in for a boost.
        const tier = driftTier(k.driftCharge);
        if (tier >= 0) {
          k.boostT = Math.max(k.boostT, DRIFT_TIERS[tier].boost);
          events.push({ type: "driftBoost", kart: k, tier });
        }
        k.drifting = false; k.driftCharge = 0;
      } else {
        const before = driftTier(k.driftCharge);
        k.driftCharge += dt * (0.75 + Math.abs(vl) / 260);
        const after = driftTier(k.driftCharge);
        if (after > before) events.push({ type: "driftTier", kart: k, tier: after });
      }
    }

    // --- steering ----------------------------------------------------
    let speedFactor = clamp(Math.abs(vf) / 150, 0, 1) * (vf < 0 ? -1 : 1);
    // Low-speed steering assist so a spun kart can always turn back around.
    if (Math.abs(vf) < 70 && (throttle > 0 || brake > 0)) {
      speedFactor = (vf < 0 ? -1 : 1) * Math.max(Math.abs(speedFactor), 0.38);
    }
    const turnRate = k.drifting ? 3.35 : 2.55;
    k.angle += steer * turnRate * speedFactor * dt * (k.drifting ? 1 : 1 - clamp(Math.abs(vf) / 900, 0, 0.32));

    // --- engine / brake ----------------------------------------------
    const boosting = k.boostT > 0;
    const maxSpeed = (surf.max + (boosting ? 138 : 0)) * (k.isPlayer ? 1 : k.skill * (k.rubber ?? 1));
    if (throttle > 0 && vf < maxSpeed) {
      vf += (boosting ? 520 : 315) * throttle * dt * (1 - clamp(vf / (maxSpeed * 1.25), 0, 0.72));
    }
    if (boosting && vf < maxSpeed) vf += 300 * dt;
    if (brake > 0) {
      if (vf > 24) vf -= 560 * brake * dt;
      else vf = Math.max(vf - 190 * brake * dt, -118); // reverse
    }
    vf -= vf * surf.drag * dt * 0.32;
    if (vf > maxSpeed) vf -= (vf - maxSpeed) * Math.min(1, dt * 1.7);
  }
  if (k.boostT > 0) k.boostT -= dt;
  if (k.shieldT > 0) k.shieldT -= dt;

  // Lateral grip: low while drifting so the kart slides, high otherwise.
  const grip = k.drifting ? 2.1 : surf.grip;
  vl *= Math.exp(-grip * dt);

  const nfx = Math.cos(k.angle), nfy = Math.sin(k.angle);
  k.vx = nfx * vf + -nfy * vl;
  k.vy = nfy * vf + nfx * vl;
  k.x += k.vx * dt;
  k.y += k.vy * dt;
  k.wheelSpin += vf * dt * 0.09;

  // --- progress / laps (continuous, jump-clamped: no infield teleports) --
  const near2 = nearestSample(track, k.x, k.y, k.sampleHint);
  k.sampleHint = near2.index;
  let delta = near2.s - k.s;
  if (delta > track.length / 2) delta -= track.length;
  if (delta < -track.length / 2) delta += track.length;
  const maxStep = Math.max(14, speed * dt * 1.7 + 4);
  delta = clamp(delta, -maxStep, maxStep);
  k.s = near2.s;
  k.lat = near2.lat;
  const prevLap = k.lap;
  k.unwrapped += delta;
  const rel = k.unwrapped - track.startS;
  k.lap = clamp(Math.floor(rel / track.length) + 1, 1, TOTAL_LAPS + 1);
  if (G.phase === "race" && k.lap > prevLap && !k.finished) {
    const lapTime = G.raceTime - k.lapStart;
    if (prevLap >= 1 && k.lapStart > 0 || prevLap === 1) {
      k.lapTimes.push(lapTime);
      if (lapTime > 4) k.bestLap = Math.min(k.bestLap, lapTime);
    }
    k.lapStart = G.raceTime;
    if (k.lap > TOTAL_LAPS) {
      k.finished = true;
      k.finishTime = G.raceTime;
      events.push({ type: "finish", kart: k });
    } else {
      events.push({ type: "lap", kart: k, lap: k.lap });
    }
  }

  // Wrong-way detection for the player HUD.
  const tangentDot = k.vx * near2.sample.tx + k.vy * near2.sample.ty;
  if (G.phase === "race" && tangentDot < -70 && !near2.onShortcut) k.wrongWayT += dt;
  else k.wrongWayT = Math.max(0, k.wrongWayT - dt * 2);
  k.offTrackT = (k.surface === "rough" || k.surface === "sea") ? k.offTrackT + dt : 0;
}

// Kart-to-kart bumps: soft circle separation with a little speed trade.
export function collideKarts(karts, events) {
  for (let i = 0; i < karts.length; i++) {
    for (let j = i + 1; j < karts.length; j++) {
      const a = karts[i], b = karts[j];
      const dx = b.x - a.x, dy = b.y - a.y;
      const d2 = dx * dx + dy * dy;
      const min = 44;
      if (d2 > min * min || d2 === 0) continue;
      const d = Math.sqrt(d2), push = (min - d) / 2;
      const ux = dx / d, uy = dy / d;
      a.x -= ux * push; a.y -= uy * push;
      b.x += ux * push; b.y += uy * push;
      const rel = (b.vx - a.vx) * ux + (b.vy - a.vy) * uy;
      if (rel < 0) {
        const impulse = -rel * 0.42;
        a.vx -= ux * impulse; a.vy -= uy * impulse;
        b.vx += ux * impulse; b.vy += uy * impulse;
        if (Math.abs(rel) > 90) events.push({ type: "bump", kart: a, other: b });
      }
    }
  }
}

// Rank by continuous progress; finished karts by finish time first.
export function updatePositions(karts) {
  const sorted = [...karts].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.unwrapped - a.unwrapped;
  });
  sorted.forEach((k, i) => { k.position = i + 1; });
  return sorted;
}
