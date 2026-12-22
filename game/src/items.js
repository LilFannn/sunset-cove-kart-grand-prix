// Item boxes and their effects: Turbo Star, homing Comet, Bubble Shield
// and the dropped Banana Peel. Projectiles and hazards live here too.

import { rollItem, clamp } from "./config.js";
import { pointAt } from "./track.js";
import { kartSpeed } from "./karts.js";

export function makeItemBoxes(track) {
  const boxes = [];
  for (const row of track.itemRows) {
    for (const lat of row.lats) {
      const p = pointAt(track, row.s, lat);
      boxes.push({ x: p.x, y: p.y, s: row.s, lat, active: true, respawnT: 0, phase: boxes.length * 0.7 });
    }
  }
  return boxes;
}

export function spinOut(G, victim, events, cause) {
  if (victim.shieldT > 0) {
    victim.shieldT = 0;
    events.push({ type: "shieldBlock", kart: victim, cause });
    return false;
  }
  if (victim.spinT > 0 || victim.finished) return false;
  victim.spinT = 1.15;
  victim.spinDir = G.rng() < 0.5 ? -1 : 1;
  victim.boostT = 0;
  events.push({ type: "spin", kart: victim, cause });
  return true;
}

export function useItem(G, k, events) {
  if (!k.item || k.rouletteT > 0 || k.spinT > 0 || k.finished) return;
  const item = k.item;
  k.item = null;
  k.itemCooldown = 3 + G.rng() * 4;
  events.push({ type: "useItem", kart: k, item });
  if (item === "turbo") {
    k.boostT = Math.max(k.boostT, 1.5);
  } else if (item === "shield") {
    k.shieldT = 9;
  } else if (item === "peel") {
    const bx = k.x - Math.cos(k.angle) * 40, by = k.y - Math.sin(k.angle) * 40;
    G.peels.push({ x: bx, y: by, owner: k.index, age: 0, armT: 0.8 });
  } else if (item === "comet") {
    // Target the nearest racer ahead; the comet homes but can be outrun
    // around a bend or blocked by a shield.
    let target = null, bestGap = Infinity;
    for (const o of G.karts) {
      if (o === k || o.finished) continue;
      const gap = o.unwrapped - k.unwrapped;
      if (gap > 30 && gap < bestGap) { bestGap = gap; target = o; }
    }
    G.comets.push({
      x: k.x + Math.cos(k.angle) * 34, y: k.y + Math.sin(k.angle) * 34,
      angle: k.angle, speed: Math.max(430, kartSpeed(k) + 130),
      owner: k.index, target, life: 5.5, trailT: 0,
    });
  }
}

export function updateItems(G, dt, events) {
  // Item boxes: pickup starts the roulette.
  for (const box of G.boxes) {
    if (!box.active) {
      box.respawnT -= dt;
      if (box.respawnT <= 0) box.active = true;
      continue;
    }
    for (const k of G.karts) {
      if (k.item || k.rouletteT > 0 || k.finished) continue;
      const dx = k.x - box.x, dy = k.y - box.y;
      if (dx * dx + dy * dy < 40 * 40) {
        box.active = false;
        box.respawnT = 6;
        k.rouletteT = 0.85;
        k.rouletteShown = rollItem(G.rng, k.position);
        events.push({ type: "pickup", kart: k, x: box.x, y: box.y });
        break;
      }
    }
  }
  // Roulette settle.
  for (const k of G.karts) {
    if (k.rouletteT > 0) {
      k.rouletteT -= dt;
      if (Math.floor(k.rouletteT * 14) !== Math.floor((k.rouletteT + dt) * 14)) {
        k.rouletteShown = rollItem(G.rng, k.position);
      }
      if (k.rouletteT <= 0) {
        k.item = rollItem(G.rng, k.position);
        k.rouletteShown = null;
        events.push({ type: "itemReady", kart: k, item: k.item });
      }
    }
  }
  // Boost pads.
  for (const pad of G.track.pads) {
    const p = pointAt(G.track, pad.s, pad.lat);
    for (const k of G.karts) {
      if (k.finished) continue;
      const dx = k.x - p.x, dy = k.y - p.y;
      const along = dx * p.tx + dy * p.ty;
      const side = dx * p.nx + dy * p.ny;
      if (Math.abs(along) < pad.w / 2 && Math.abs(side) < pad.h / 2 && k.boostT < 0.55) {
        k.boostT = Math.max(k.boostT, 0.8);
        events.push({ type: "pad", kart: k });
      }
    }
  }
  // Comets home in.
  for (let i = G.comets.length - 1; i >= 0; i--) {
    const c = G.comets[i];
    c.life -= dt;
    c.speed = Math.min(c.speed + 260 * dt, 660);
    if (c.target && !c.target.finished) {
      const want = Math.atan2(c.target.y - c.y, c.target.x - c.x);
      let d = want - c.angle;
      while (d > Math.PI) d -= Math.PI * 2;
      while (d < -Math.PI) d += Math.PI * 2;
      c.angle += clamp(d, -2.5 * dt, 2.5 * dt);
    }
    c.x += Math.cos(c.angle) * c.speed * dt;
    c.y += Math.sin(c.angle) * c.speed * dt;
    c.trailT -= dt;
    if (c.trailT <= 0) {
      c.trailT = 0.02;
      G.particles.push({
        x: c.x, y: c.y, vx: (G.rng() - 0.5) * 40, vy: (G.rng() - 0.5) * 40,
        life: 0.4, maxLife: 0.4, size: 7 + G.rng() * 7,
        color: G.rng() < 0.5 ? "#ffb03a" : "#ff7a45", kind: "glow",
      });
    }
    let dead = c.life <= 0;
    for (const k of G.karts) {
      if (k.index === c.owner || k.finished) continue;
      const dx = k.x - c.x, dy = k.y - c.y;
      if (dx * dx + dy * dy < 34 * 34) {
        spinOut(G, k, events, "comet");
        events.push({ type: "cometHit", kart: k, x: c.x, y: c.y });
        dead = true;
        break;
      }
    }
    if (dead) G.comets.splice(i, 1);
  }
  // Peels wait.
  for (let i = G.peels.length - 1; i >= 0; i--) {
    const peel = G.peels[i];
    peel.age += dt;
    if (peel.armT > 0) peel.armT -= dt;
    if (peel.age > 45) { G.peels.splice(i, 1); continue; }
    for (const k of G.karts) {
      if (k.finished || (k.index === peel.owner && peel.armT > 0)) continue;
      const dx = k.x - peel.x, dy = k.y - peel.y;
      if (dx * dx + dy * dy < 30 * 30) {
        if (spinOut(G, k, events, "peel")) {
          G.peels.splice(i, 1);
          events.push({ type: "peelHit", kart: k, x: peel.x, y: peel.y });
        }
        break;
      }
    }
  }
}
