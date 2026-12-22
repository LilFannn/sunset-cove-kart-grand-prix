// Sunset Cove Kart Grand Prix - game state machine and main loop.
// Phases: title -> countdown -> race -> results (pause overlays race).

import { VIEW_W, VIEW_H, TOTAL_LAPS, clamp, mulberry32, ordinal } from "./config.js";
import { buildTrack, pointAt } from "./track.js";
import { makeKarts, placeOnGrid, updateKart, collideKarts, updatePositions, kartSpeed } from "./karts.js";
import { aiControl, aiWantsItem } from "./ai.js";
import { makeItemBoxes, updateItems, useItem } from "./items.js";
import { createInput } from "./input.js";
import { Sfx } from "./audio.js";
import { drawWorld, driftSparkColor } from "./render.js";
import { drawHUD, drawCountdown, drawTitle, drawPause, drawResults } from "./hud.js";
import { stageShot } from "./shots.js";

const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");
const params = new URLSearchParams(location.search);
const seed = Number(params.get("seed") || 20261223);
const shot = params.get("shot");

const G = {
  track: buildTrack(),
  karts: null,
  boxes: [],
  comets: [],
  peels: [],
  particles: [],
  rng: mulberry32(seed),
  input: createInput(canvas, VIEW_W, VIEW_H),
  sfx: new Sfx(),
  phase: "title",
  phaseBeforePause: "race",
  time: 0,
  raceTime: 0,
  countdownT: 0,
  countdownStage: -1,
  finishDelayT: 0,
  banner: null,
  buttons: [],
  standings: [],
  finalStandings: null,
  camera: { x: 900, y: 1300, zoom: 0.8 },
  frozen: Boolean(shot),
};
G.karts = makeKarts(G.track);
G.boxes = makeItemBoxes(G.track);
placeOnGrid(G.track, G.karts);
G.standings = updatePositions(G.karts);
G.input.attach();

function banner(text, sub = "", color = "#ffd23f", dur = 2.2) {
  G.banner = { text, sub, color, until: G.time + dur };
}

function resetRace() {
  G.rng = mulberry32(seed + Math.floor(G.time * 10));
  placeOnGrid(G.track, G.karts);
  G.boxes = makeItemBoxes(G.track);
  G.comets = [];
  G.peels = [];
  G.particles = [];
  G.finalStandings = null;
  G.raceTime = 0;
  G.countdownT = 3.4;
  G.countdownStage = -1;
  G.phase = "countdown";
  G.standings = updatePositions(G.karts);
  const start = pointAt(G.track, G.track.startS, 0);
  G.camera.x = start.x - 60;
  G.camera.y = start.y - 60;
  G.camera.zoom = 0.78;
  banner("SUNSET COVE GP", `${TOTAL_LAPS} laps - good luck!`, "#ffffff", 2.6);
}

function finishRace() {
  // Anyone still out gets a projected time from their remaining distance,
  // so the table is complete the moment the player crosses the line.
  const total = G.track.startS + TOTAL_LAPS * G.track.length;
  for (const k of G.karts) {
    if (k.finished) {
      k.displayTime = k.finishTime;
    } else {
      const remaining = Math.max(0, total - k.unwrapped);
      k.displayTime = G.raceTime + remaining / 330;
    }
  }
  G.finalStandings = [...G.karts].sort((a, b) => a.displayTime - b.displayTime);
  G.finalStandings.forEach((k, i) => { k.position = i + 1; });
  G.standings = G.finalStandings;
  G.phase = "results";
  G.sfx.fanfare();
  const player = G.karts[0];
  const colors = ["#ffd23f", "#ff5a5a", "#37c8d9", "#57d977", "#ff8fab"];
  for (let i = 0; i < 110; i++) {
    G.particles.push({
      x: player.x + (G.rng() - 0.5) * 520,
      y: player.y - 160 + (G.rng() - 0.5) * 260,
      vx: (G.rng() - 0.5) * 130, vy: 30 + G.rng() * 90,
      life: 2.6, maxLife: 2.6, size: 8 + G.rng() * 7,
      color: colors[i % colors.length], kind: "confetti", rot: G.rng() * Math.PI,
    });
  }
}

function handleEvents(events) {
  const player = G.karts[0];
  for (const e of events) {
    const mine = e.kart === player;
    switch (e.type) {
      case "pickup":
        burst(e.x, e.y, "#ffd23f", 12, "glow");
        if (mine) G.sfx.pickup();
        break;
      case "itemReady":
        if (mine) G.sfx.itemReady();
        break;
      case "useItem":
        if (mine && e.item === "turbo") G.sfx.boost();
        if (mine && e.item === "comet") G.sfx.boost();
        break;
      case "driftTier":
        if (mine) G.sfx.tierUp(e.tier);
        break;
      case "driftBoost":
        if (mine) G.sfx.boost();
        break;
      case "pad":
        if (mine) G.sfx.boost();
        break;
      case "spin":
        burst(e.kart.x, e.kart.y, "#ffe066", 18, "glow");
        if (mine) {
          G.sfx.hit();
          banner("SPUN OUT!", e.cause === "comet" ? "hit by a comet" : "banana peel!", "#ff5a5a", 1.6);
        }
        break;
      case "shieldBlock":
        burst(e.kart.x, e.kart.y, "#8fe9ff", 16, "glow");
        if (mine) {
          G.sfx.shieldBlock();
          banner("SHIELD BLOCKED IT!", "", "#8fe9ff", 1.5);
        }
        break;
      case "cometHit":
        burst(e.x, e.y, "#ffb03a", 22, "glow");
        break;
      case "peelHit":
        burst(e.x, e.y, "#ffe066", 14, "glow");
        break;
      case "bump":
        if (mine || e.other === player) G.sfx.bump();
        break;
      case "lap":
        if (mine) {
          const final = e.lap === TOTAL_LAPS;
          G.sfx.lap(final);
          banner(final ? "FINAL LAP!" : `LAP ${e.lap}/${TOTAL_LAPS}`,
            `you are ${ordinal(player.position)}`, final ? "#ff8a3d" : "#ffd23f", 2.2);
        }
        break;
      case "finish":
        if (mine) {
          banner("FINISH!", `you crossed ${ordinal(player.position)}`, "#57d977", 2.4);
          G.finishDelayT = 1.7;
        }
        break;
    }
  }
}

function burst(x, y, color, count, kind) {
  for (let i = 0; i < count; i++) {
    const a = G.rng() * Math.PI * 2;
    const sp = 50 + G.rng() * 170;
    G.particles.push({
      x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
      life: 0.45 + G.rng() * 0.3, maxLife: 0.75,
      size: 4 + G.rng() * 5, color, kind,
    });
  }
}

function emitKartParticles(dt) {
  for (const k of G.karts) {
    const speed = kartSpeed(k);
    if (k.drifting && speed > 160) {
      for (let i = 0; i < 2; i++) {
        const side = i === 0 ? -16 : 16;
        const bx = k.x - Math.cos(k.angle) * 20 - Math.sin(k.angle) * side;
        const by = k.y - Math.sin(k.angle) * 20 + Math.cos(k.angle) * side;
        G.particles.push({
          x: bx, y: by,
          vx: -k.vx * 0.35 + (G.rng() - 0.5) * 90,
          vy: -k.vy * 0.35 + (G.rng() - 0.5) * 90,
          life: 0.32, maxLife: 0.32, size: 4,
          color: driftSparkColor(k), kind: "spark",
        });
      }
    }
    if ((k.surface === "rough" || k.surface === "dirt") && speed > 130 && G.rng() < dt * 26) {
      G.particles.push({
        x: k.x - Math.cos(k.angle) * 22, y: k.y - Math.sin(k.angle) * 22,
        vx: -k.vx * 0.25 + (G.rng() - 0.5) * 70,
        vy: -k.vy * 0.25 + (G.rng() - 0.5) * 70,
        life: 0.6, maxLife: 0.6, size: 9 + G.rng() * 8,
        color: k.surface === "dirt" ? "#c98d4e" : "#e0aa68", kind: "dust", alpha: 0.5,
      });
    }
    if (k.boostT > 0 && G.rng() < dt * 40) {
      G.particles.push({
        x: k.x - Math.cos(k.angle) * 30, y: k.y - Math.sin(k.angle) * 30,
        vx: -k.vx * 0.4, vy: -k.vy * 0.4,
        life: 0.3, maxLife: 0.3, size: 8,
        color: "#ffb03a", kind: "glow", alpha: 0.7,
      });
    }
  }
}

function updateParticles(dt) {
  for (let i = G.particles.length - 1; i >= 0; i--) {
    const p = G.particles[i];
    p.life -= dt;
    if (p.life <= 0) { G.particles.splice(i, 1); continue; }
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    if (p.kind === "confetti") {
      p.vy += 60 * dt;
      p.rot = (p.rot ?? 0) + dt * 5;
    } else {
      p.vx *= Math.exp(-2.2 * dt);
      p.vy *= Math.exp(-2.2 * dt);
    }
  }
}

function stepRace(dt) {
  const events = [];
  const player = G.karts[0];
  for (const k of G.karts) {
    const control = k.isPlayer ? G.input.driveControl() : aiControl(G, k, dt);
    updateKart(G, k, control, dt, events);
    if (!k.isPlayer && aiWantsItem(G, k, dt)) useItem(G, k, events);
  }
  collideKarts(G.karts, events);
  updateItems(G, dt, events);
  G.standings = updatePositions(G.karts);
  emitKartParticles(dt);
  handleEvents(events);
  if (player.finished && G.finishDelayT > 0) {
    G.finishDelayT -= dt;
    if (G.finishDelayT <= 0 && G.phase === "race") finishRace();
  }
}

function updateCamera(dt) {
  const player = G.karts[0];
  let tx, ty, tz;
  if (G.phase === "countdown") {
    const start = pointAt(G.track, G.track.startS, 0);
    tx = start.x - 40; ty = start.y - 90; tz = 0.78;
  } else if (G.phase === "results") {
    tx = player.x; ty = player.y - 60; tz = 0.8;
  } else {
    tx = player.x + player.vx * 0.34;
    ty = player.y + player.vy * 0.34;
    tz = 0.95;
  }
  const t = Math.min(1, dt * 3.4);
  G.camera.x += (tx - G.camera.x) * t;
  G.camera.y += (ty - G.camera.y) * t;
  G.camera.zoom += (tz - G.camera.zoom) * Math.min(1, dt * 2.2);
}

function handleActions() {
  const pressed = G.input.drainPressed();
  for (const code of pressed) {
    G.sfx.ensure();
    if (code === "KeyM") G.sfx.setMuted(!G.sfx.muted);
    if (G.phase === "title" && (code === "Enter" || code === "Space")) resetRace();
    else if (G.phase === "results" && (code === "Enter" || code === "KeyR")) resetRace();
    else if ((G.phase === "race" || G.phase === "countdown") && (code === "KeyP" || code === "Escape")) {
      G.phaseBeforePause = G.phase;
      G.phase = "pause";
    } else if (G.phase === "pause" && (code === "KeyP" || code === "Escape" || code === "Enter")) {
      G.phase = G.phaseBeforePause;
    } else if (G.phase === "pause" && code === "KeyR") resetRace();
    else if (G.phase === "race" && code === "KeyR") resetRace();
    else if (G.phase === "race" && (code === "KeyE" || code === "ControlLeft" || code === "ControlRight")) {
      const events = [];
      useItem(G, G.karts[0], events);
      handleEvents(events);
    }
  }
  if (G.input.mouse.clicked) {
    G.input.mouse.clicked = false;
    G.sfx.ensure();
    const { x, y } = G.input.mouse;
    const hit = G.buttons.find((b) => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h);
    if (hit) {
      if (hit.action === "start" || hit.action === "restart") resetRace();
      else if (hit.action === "resume") G.phase = G.phaseBeforePause;
    } else if (G.phase === "race") {
      const events = [];
      useItem(G, G.karts[0], events);
      handleEvents(events);
    }
  }
}

function update(dt) {
  G.time += dt;
  handleActions();
  if (G.phase === "countdown") {
    G.countdownT -= dt;
    const stage = G.countdownT > 2.4 ? 0 : G.countdownT > 1.4 ? 1 : G.countdownT > 0.4 ? 2 : 3;
    if (stage !== G.countdownStage) {
      G.countdownStage = stage;
      G.sfx.beep(stage === 3);
    }
    const events = [];
    for (const k of G.karts) updateKart(G, k, { throttle: 0, brake: 0, steer: 0, drift: false }, dt, events);
    if (G.countdownT <= 0) {
      G.phase = "race";
      G.raceTime = 0;
      for (const k of G.karts) k.lapStart = 0;
      banner("GO!", "", "#57d977", 1.1);
    }
  } else if (G.phase === "race") {
    G.raceTime += dt;
    const sub = 2;
    for (let i = 0; i < sub; i++) stepRace(dt / sub);
  } else if (G.phase === "results") {
    // Karts coast to a stop behind the panel.
    const events = [];
    for (const k of G.karts) updateKart(G, k, { throttle: 0, brake: 0.4, steer: 0, drift: false }, dt, events);
  }
  updateParticles(dt);
  if (G.phase !== "title" && G.phase !== "pause") updateCamera(dt);
  const player = G.karts[0];
  const revving = G.phase === "countdown" && G.input.has("ArrowUp", "KeyW");
  G.sfx.engine(clamp(kartSpeed(player) / 560, 0, 1) + (revving ? 0.35 : 0),
    G.phase === "race" || G.phase === "countdown");
}

function render() {
  G.buttons = [];
  if (G.phase === "title") {
    drawTitle(G, ctx);
    return;
  }
  drawWorld(G, ctx);
  drawHUD(G, ctx);
  if (G.phase === "countdown") drawCountdown(G, ctx);
  if (G.phase === "pause") drawPause(G, ctx);
  if (G.phase === "results") drawResults(G, ctx);
}

if (shot) {
  stageShot(G, shot);
  render();
} else {
  let last = performance.now();
  const frame = (now) => {
    const dt = clamp((now - last) / 1000, 0, 0.05);
    last = now;
    update(dt);
    render();
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}
