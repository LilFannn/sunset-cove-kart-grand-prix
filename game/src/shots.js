// Deterministic staged scenes for screenshots (?shot=cover|title|race|result).
// These pose the real game state; nothing is composited or faked in an editor.

import { pointAt, wrapS } from "./track.js";
import { placeOnGrid, updatePositions } from "./karts.js";

export function placeAt(G, k, relS, lat, speed) {
  const track = G.track;
  const s = wrapS(track, track.startS + relS);
  const p = pointAt(track, s, lat);
  k.x = p.x; k.y = p.y; k.angle = p.angle;
  k.vx = p.tx * speed; k.vy = p.ty * speed;
  k.s = s; k.lat = lat; k.sampleHint = p.index;
  k.unwrapped = track.startS + relS;
  k.lap = Math.max(1, Math.floor(relS / track.length) + 1);
}

export function stageShot(G, name) {
  const track = G.track;
  G.time = 2.35;
  G.particles = [];
  G.comets = [];
  G.peels = [];
  G.banner = null;

  if (name === "title") {
    G.phase = "title";
    placeOnGrid(track, G.karts);
    updatePositions(G.karts);
    return;
  }

  if (name === "cover") {
    // The whole story in one frame: grid, gantry + finish line, item boxes
    // up the road, LAP/POS HUD, grandstand and sea.
    placeOnGrid(track, G.karts);
    G.phase = "race";
    G.raceTime = 0;
    G.standings = updatePositions(G.karts);
    const start = pointAt(track, track.startS, 0);
    G.camera.x = start.x + 150;
    G.camera.y = start.y - 118;
    G.camera.zoom = 0.68;
    return;
  }

  if (name === "race") {
    // Mid-race at the Cove S-bend: player mid-drift with orange sparks,
    // a comet in flight, a peel dropped, boost flames ahead.
    const L = track.length;
    const base = L + 0.475 * L; // lap 2, entering the S-bend
    const spots = [
      { rel: base, lat: -30, speed: 392 },          // player, 2nd
      { rel: base + 210, lat: 26, speed: 405 },     // leader
      { rel: base - 150, lat: 34, speed: 388 },
      { rel: base - 260, lat: -44, speed: 380 },
      { rel: base - 60, lat: -52, speed: 384 },
      { rel: base - 420, lat: 8, speed: 372 },
      { rel: base - 560, lat: -24, speed: 366 },
      { rel: base - 610, lat: 18, speed: 358 },
    ];
    // spots are ordered by kart index; make kart 1 the leader.
    const order = [0, 1, 2, 3, 4, 5, 6, 7];
    order.forEach((kartIdx, i) => {
      const s = spots[i];
      placeAt(G, G.karts[kartIdx], s.rel, s.lat, s.speed);
    });
    const player = G.karts[0];
    player.drifting = true;
    player.driftCharge = 1.95; // orange tier
    player.driftDir = -1;
    player.steerVis = -0.9;
    player.angle -= 0.34; // sliding through the bend
    player.item = "turbo";
    player.bestLap = 17.8;
    G.karts[1].boostT = 0.9;
    G.karts[4].shieldT = 6;
    // Comet chasing the leader, peel behind the player.
    const leader = G.karts[1];
    G.comets.push({
      x: leader.x - Math.cos(leader.angle) * 150,
      y: leader.y - Math.sin(leader.angle) * 150,
      angle: leader.angle, speed: 560, owner: 0, target: leader, life: 4, trailT: 0,
    });
    G.peels.push({
      x: player.x - Math.cos(player.angle) * 105 - Math.sin(player.angle) * 34,
      y: player.y - Math.sin(player.angle) * 105 + Math.cos(player.angle) * 34,
      owner: 2, age: 2, armT: 0,
    });
    // Drift sparks + boost trail particles.
    for (let i = 0; i < 80; i++) {
      const back = 16 + G.rng() * 130;
      G.particles.push({
        x: player.x - Math.cos(player.angle) * back + (G.rng() - 0.5) * 34,
        y: player.y - Math.sin(player.angle) * back + (G.rng() - 0.5) * 34,
        vx: -Math.cos(player.angle) * 120, vy: -Math.sin(player.angle) * 120,
        life: 0.3 + G.rng() * 0.25, maxLife: 0.55,
        size: 5, color: i % 3 === 0 ? "#ffd23f" : "#ffb03a", kind: "spark",
      });
    }
    G.phase = "race";
    G.raceTime = 31.4;
    G.standings = updatePositions(G.karts);
    G.camera.x = player.x + 40;
    G.camera.y = player.y - 30;
    G.camera.zoom = 0.92;
    return;
  }

  if (name === "result") {
    placeOnGrid(track, G.karts);
    const times = [52.3, 53.1, 54.0, 54.8, 55.6, 56.9, 58.2, 59.5];
    const order = [0, 1, 2, 4, 3, 5, 6, 7];
    G.finalStandings = order.map((kartIdx, i) => {
      const k = G.karts[kartIdx];
      k.finished = true;
      k.finishTime = times[i];
      k.displayTime = times[i];
      k.position = i + 1;
      k.lap = 3;
      return k;
    });
    G.karts[0].bestLap = 16.9;
    G.standings = G.finalStandings;
    G.phase = "results";
    G.raceTime = 52.3;
    const start = pointAt(track, track.startS, 0);
    G.camera.x = start.x + 160;
    G.camera.y = start.y - 170;
    G.camera.zoom = 0.66;
    const colors = ["#ffd23f", "#ff5a5a", "#37c8d9", "#57d977", "#ff8fab"];
    for (let i = 0; i < 90; i++) {
      G.particles.push({
        x: G.camera.x + (G.rng() - 0.5) * 1500,
        y: G.camera.y + (G.rng() - 0.5) * 800,
        vx: (G.rng() - 0.5) * 60, vy: 40 + G.rng() * 70,
        life: 2.4, maxLife: 2.4, size: 9 + G.rng() * 7,
        color: colors[i % colors.length], kind: "confetti", rot: G.rng() * Math.PI,
      });
    }
  }
}
