// Heads-up display and screens: big lap/position/speed readouts, minimap,
// standings, title, countdown lights, pause and the results podium.

import { VIEW_W, VIEW_H, TOTAL_LAPS, ITEMS, clamp, fmtTime, ordinal } from "./config.js";
import { trackPath, drawKart } from "./render.js";
import { kartSpeed } from "./karts.js";

function panel(ctx, x, y, w, h, r = 16, fill = "rgba(16,22,38,0.78)") {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = "rgba(255,210,110,0.55)";
  ctx.lineWidth = 2;
  ctx.stroke();
}

function text(ctx, str, x, y, size, color = "#ffffff", align = "left", weight = 800) {
  ctx.font = `${weight} ${size}px system-ui, sans-serif`;
  ctx.textAlign = align;
  ctx.textBaseline = "middle";
  ctx.fillStyle = "rgba(10,10,18,0.55)";
  ctx.fillText(str, x + 2, y + 2);
  ctx.fillStyle = color;
  ctx.fillText(str, x, y);
}

export function drawButton(G, ctx, x, y, w, h, label, action, primary = true) {
  const hover = G.input.mouse.x >= x && G.input.mouse.x <= x + w &&
                G.input.mouse.y >= y && G.input.mouse.y <= y + h;
  G.buttons.push({ x, y, w, h, action });
  panel(ctx, x, y, w, h, 16, primary ? (hover ? "#ffb03a" : "#ff8a3d") : (hover ? "rgba(50,64,96,0.95)" : "rgba(16,22,38,0.85)"));
  text(ctx, label, x + w / 2, y + h / 2 + 1, 26, primary ? "#3a1c02" : "#ffffff", "center", 900);
  return hover;
}

function drawMinimap(G, ctx, x, y, w, h) {
  panel(ctx, x, y, w, h, 14, "rgba(16,22,38,0.66)");
  const sx = (w - 28) / 2700, sy = (h - 24) / 1750;
  const s = Math.min(sx, sy);
  ctx.save();
  ctx.translate(x + w / 2 - 1330 * s, y + h / 2 - 880 * s);
  ctx.scale(s, s);
  trackPath(ctx, G.track, 3);
  ctx.strokeStyle = "rgba(255,255,255,0.9)";
  ctx.lineWidth = 46;
  ctx.lineJoin = "round";
  ctx.stroke();
  trackPath(ctx, G.track, 3);
  ctx.strokeStyle = "#3d4a63";
  ctx.lineWidth = 30;
  ctx.stroke();
  // Shortcut chute + item rows on the minimap.
  const sc = G.track.shortcut;
  ctx.strokeStyle = "#d29a55";
  ctx.lineWidth = 20;
  ctx.setLineDash([36, 26]);
  ctx.beginPath(); ctx.moveTo(sc.ax, sc.ay); ctx.lineTo(sc.bx, sc.by); ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = "#ffb03a";
  for (const row of G.track.itemRows) {
    const p = G.track.samples.reduce((a, b) =>
      Math.abs(b.s - row.s) < Math.abs(a.s - row.s) ? b : a);
    ctx.beginPath(); ctx.arc(p.x, p.y, 22, 0, Math.PI * 2); ctx.fill();
  }
  // Start tick.
  const st = G.track.samples.reduce((a, b) =>
    Math.abs(b.s - G.track.startS) < Math.abs(a.s - G.track.startS) ? b : a);
  ctx.fillStyle = "#ffd23f";
  ctx.beginPath(); ctx.arc(st.x, st.y, 30, 0, Math.PI * 2); ctx.fill();
  for (const k of G.karts) {
    ctx.fillStyle = k.body;
    ctx.strokeStyle = k.isPlayer ? "#ffffff" : "rgba(0,0,0,0.5)";
    ctx.lineWidth = k.isPlayer ? 12 : 6;
    ctx.beginPath();
    ctx.arc(k.x, k.y, k.isPlayer ? 40 : 30, 0, Math.PI * 2);
    ctx.fill(); ctx.stroke();
  }
  ctx.restore();
}

function drawItemSlot(G, ctx) {
  const player = G.karts[0];
  const x = 26, y = VIEW_H - 128, w = 196, h = 102;
  panel(ctx, x, y, w, h, 18);
  text(ctx, "ITEM  [E]", x + 16, y + 22, 16, "#ffd98a", "left", 800);
  const shown = player.rouletteT > 0 ? player.rouletteShown : player.item;
  if (shown && ITEMS[shown]) {
    const item = ITEMS[shown];
    ctx.save();
    ctx.translate(x + 48, y + 64);
    ctx.fillStyle = item.color;
    ctx.beginPath(); ctx.arc(0, 0, 27, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 3;
    ctx.stroke();
    drawItemIcon(ctx, shown, 0, 0, 30);
    ctx.restore();
    text(ctx, item.label, x + 86, y + 56, 19, "#ffffff", "left", 900);
    text(ctx, player.rouletteT > 0 ? "rolling..." : "press E to use", x + 86, y + 80, 15, "#c9d4ea", "left", 700);
  } else {
    text(ctx, "— empty —", x + w / 2, y + 62, 20, "#8fa0bd", "center", 800);
    text(ctx, "grab a ? box", x + w / 2, y + 86, 15, "#8fa0bd", "center", 700);
  }
  if (player.shieldT > 0) {
    text(ctx, `shield ${Math.ceil(player.shieldT)}s`, x + w - 14, y + 22, 15, "#8fe9ff", "right", 800);
  }
}

export function drawItemIcon(ctx, key, x, y, size) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = "#ffffff";
  ctx.strokeStyle = "#ffffff";
  if (key === "turbo") {
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const r = i % 2 === 0 ? size * 0.62 : size * 0.27;
      const a = -Math.PI / 2 + (i * Math.PI) / 5;
      const px = Math.cos(a) * r, py = Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath(); ctx.fill();
  } else if (key === "comet") {
    ctx.beginPath(); ctx.arc(size * 0.18, size * 0.18, size * 0.34, 0, Math.PI * 2); ctx.fill();
    ctx.lineWidth = size * 0.16;
    ctx.lineCap = "round";
    for (const off of [-0.28, 0, 0.28]) {
      ctx.beginPath();
      ctx.moveTo(-size * 0.05, -size * 0.05 + off * size * 0.4);
      ctx.lineTo(-size * 0.62, -size * 0.62 + off * size);
      ctx.stroke();
    }
  } else if (key === "shield") {
    ctx.lineWidth = size * 0.14;
    ctx.beginPath(); ctx.arc(0, 0, size * 0.5, 0, Math.PI * 2); ctx.stroke();
    ctx.globalAlpha = 0.55;
    ctx.beginPath(); ctx.ellipse(-size * 0.18, -size * 0.22, size * 0.18, size * 0.1, -0.7, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 1;
  } else if (key === "peel") {
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = size * 0.2;
    ctx.lineCap = "round";
    for (const a of [-0.9, 0, 0.9]) {
      ctx.beginPath();
      ctx.moveTo(0, size * 0.25);
      ctx.quadraticCurveTo(Math.sin(a) * size * 0.4, -size * 0.1, Math.sin(a) * size * 0.55, -size * 0.42);
      ctx.stroke();
    }
  }
  ctx.restore();
}

export function drawHUD(G, ctx) {
  const player = G.karts[0];
  // Position + lap, top-left, big enough to read at a glance.
  panel(ctx, 22, 20, 252, 128, 18);
  text(ctx, ordinal(player.position), 44, 66, 62, player.position === 1 ? "#ffd23f" : "#ffffff", "left", 900);
  text(ctx, `/ ${G.karts.length}`, 44 + ctx.measureText(ordinal(player.position)).width + 8, 82, 24, "#c9d4ea", "left", 800);
  text(ctx, `LAP ${Math.min(player.lap, TOTAL_LAPS)}/${TOTAL_LAPS}`, 44, 122, 34, "#ffd98a", "left", 900);

  // Standings ticker.
  panel(ctx, 22, 162, 196, 8 * 27 + 20, 14, "rgba(16,22,38,0.62)");
  G.standings.forEach((k, i) => {
    const y = 188 + i * 27;
    ctx.fillStyle = k.body;
    ctx.beginPath(); ctx.arc(48, y, 9, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = "rgba(0,0,0,0.5)"; ctx.lineWidth = 2; ctx.stroke();
    text(ctx, `${i + 1}  ${k.name}`, 66, y, 17, k.isPlayer ? "#ffd23f" : "#e8eefb", "left", k.isPlayer ? 900 : 700);
    if (k.finished) text(ctx, "FIN", 202, y, 14, "#8fe9a8", "right", 900);
  });

  // Minimap top-centre.
  drawMinimap(G, ctx, VIEW_W / 2 - 150, 18, 300, 168);

  // Race clock top-right.
  panel(ctx, VIEW_W - 274, 20, 252, 128, 18);
  text(ctx, "TIME", VIEW_W - 248, 48, 17, "#ffd98a", "left", 800);
  text(ctx, fmtTime(G.raceTime), VIEW_W - 248, 84, 44, "#ffffff", "left", 900);
  const best = player.bestLap === Infinity ? "--:--.-" : fmtTime(player.bestLap);
  text(ctx, `BEST LAP  ${best}`, VIEW_W - 248, 124, 19, "#c9d4ea", "left", 800);

  drawItemSlot(G, ctx);

  // Speedometer bottom-right.
  const kmh = Math.round(kartSpeed(player) * 0.29);
  panel(ctx, VIEW_W - 262, VIEW_H - 128, 236, 102, 18);
  text(ctx, String(kmh), VIEW_W - 128, VIEW_H - 84, 58, player.boostT > 0 ? "#ffb03a" : "#ffffff", "right", 900);
  text(ctx, "km/h", VIEW_W - 116, VIEW_H - 68, 20, "#c9d4ea", "left", 800);
  const ratio = clamp(kartSpeed(player) / 580, 0, 1);
  ctx.fillStyle = "rgba(255,255,255,0.18)";
  ctx.fillRect(VIEW_W - 238, VIEW_H - 46, 188, 12);
  ctx.fillStyle = player.boostT > 0 ? "#ffb03a" : "#57d977";
  ctx.fillRect(VIEW_W - 238, VIEW_H - 46, 188 * ratio, 12);

  // Drift charge meter above the speedometer.
  if (player.drifting || player.driftCharge > 0) {
    const tierColors = ["#57b6ff", "#ffb03a", "#d97bff"];
    const tier = player.driftCharge >= 2.4 ? 2 : player.driftCharge >= 1.3 ? 1 : player.driftCharge >= 0.5 ? 0 : -1;
    panel(ctx, VIEW_W - 262, VIEW_H - 176, 236, 40, 12, "rgba(16,22,38,0.66)");
    text(ctx, "DRIFT", VIEW_W - 246, VIEW_H - 155, 16, "#ffd98a", "left", 900);
    ctx.fillStyle = "rgba(255,255,255,0.18)";
    ctx.fillRect(VIEW_W - 186, VIEW_H - 163, 140, 14);
    ctx.fillStyle = tier >= 0 ? tierColors[tier] : "#cfe8ff";
    ctx.fillRect(VIEW_W - 186, VIEW_H - 163, 140 * clamp(player.driftCharge / 2.4, 0, 1), 14);
  }

  // Centre banners.
  if (G.banner && G.time < G.banner.until) {
    const alpha = clamp((G.banner.until - G.time) / 0.4, 0, 1);
    ctx.globalAlpha = alpha;
    text(ctx, G.banner.text, VIEW_W / 2, 238, 54, G.banner.color || "#ffd23f", "center", 900);
    if (G.banner.sub) text(ctx, G.banner.sub, VIEW_W / 2, 282, 24, "#ffffff", "center", 800);
    ctx.globalAlpha = 1;
  }
  if (player.wrongWayT > 0.7 && G.phase === "race") {
    const blink = Math.sin(G.time * 10) > 0;
    if (blink) text(ctx, "⚠ WRONG WAY!", VIEW_W / 2, 320, 46, "#ff5a5a", "center", 900);
  }
  if (player.surface === "rough" || player.surface === "sea") {
    text(ctx, player.surface === "sea" ? "IN THE SEA - get back on track!" : "OFF TRACK - sand is slow!",
      VIEW_W / 2, VIEW_H - 42, 22, "#ffe1a8", "center", 800);
  }
  if (G.sfx.muted) text(ctx, "MUTED [M]", VIEW_W - 36, 168, 16, "#c9d4ea", "right", 800);
}

export function drawCountdown(G, ctx) {
  const t = G.countdownT; // 3.4 -> 0, then GO flash handled by banner
  const stage = t > 2.4 ? 0 : t > 1.4 ? 1 : t > 0.4 ? 2 : 3;
  const cx = VIEW_W / 2, cy = 300;
  panel(ctx, cx - 150, cy - 64, 300, 128, 22, "rgba(16,22,38,0.82)");
  for (let i = 0; i < 3; i++) {
    const lit = stage > i;
    ctx.fillStyle = lit ? "#ff4040" : "#3a2430";
    ctx.strokeStyle = "rgba(255,255,255,0.7)";
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(cx - 72 + i * 72, cy - 22, 27, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    if (lit) {
      ctx.fillStyle = "rgba(255,120,120,0.35)";
      ctx.beginPath(); ctx.arc(cx - 72 + i * 72, cy - 22, 38, 0, Math.PI * 2); ctx.fill();
    }
  }
  text(ctx, stage === 3 ? "GO!" : String(3 - stage), cx, cy + 38, 40, stage === 3 ? "#57d977" : "#ffffff", "center", 900);
}

export function drawTitle(G, ctx) {
  // Sunset sky, sun, sea.
  const sky = ctx.createLinearGradient(0, 0, 0, VIEW_H);
  sky.addColorStop(0, "#2b2a5e");
  sky.addColorStop(0.42, "#b83a5e");
  sky.addColorStop(0.68, "#ff7a45");
  sky.addColorStop(0.82, "#ffb03a");
  sky.addColorStop(1, "#1668a8");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  const sun = ctx.createRadialGradient(640, 520, 10, 640, 520, 230);
  sun.addColorStop(0, "rgba(255,240,190,1)");
  sun.addColorStop(0.35, "rgba(255,190,90,0.95)");
  sun.addColorStop(1, "rgba(255,140,60,0)");
  ctx.fillStyle = sun;
  ctx.beginPath(); ctx.arc(640, 520, 230, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#ffe9b0";
  ctx.beginPath(); ctx.arc(640, 520, 86, 0, Math.PI * 2); ctx.fill();
  // Sea sparkle.
  ctx.fillStyle = "rgba(255,255,255,0.5)";
  for (let i = 0; i < 70; i++) {
    const x = (i * 173) % VIEW_W, y = 596 + ((i * 97) % 110);
    ctx.fillRect(x, y, 26 + (i % 4) * 9, 3);
  }
  // Palm silhouettes.
  ctx.strokeStyle = "rgba(24,18,44,0.9)";
  ctx.lineCap = "round";
  for (const [px, py, s] of [[90, 640, 1.2], [1180, 650, 1.35], [210, 676, 0.85], [1070, 684, 0.8]]) {
    ctx.lineWidth = 11 * s;
    ctx.beginPath();
    ctx.moveTo(px, py + 90 * s);
    ctx.quadraticCurveTo(px + 16 * s, py + 20 * s, px + 34 * s, py - 26 * s);
    ctx.stroke();
    ctx.lineWidth = 8 * s;
    for (let i = 0; i < 7; i++) {
      const a = -0.25 - (i / 6) * Math.PI * 0.95;
      ctx.beginPath();
      ctx.moveTo(px + 34 * s, py - 26 * s);
      ctx.quadraticCurveTo(
        px + 34 * s + Math.cos(a) * 62 * s, py - 26 * s + Math.sin(a) * 40 * s - 16 * s,
        px + 34 * s + Math.cos(a) * 104 * s, py - 26 * s + Math.sin(a) * 62 * s + 18 * s);
      ctx.stroke();
    }
  }

  text(ctx, "SUNSET COVE", VIEW_W / 2, 108, 92, "#ffffff", "center", 900);
  text(ctx, "KART GRAND PRIX", VIEW_W / 2, 182, 58, "#ffd23f", "center", 900);
  text(ctx, "8 racers  ·  3 laps  ·  drift boosts  ·  item boxes  ·  one sneaky shortcut",
    VIEW_W / 2, 232, 23, "#ffe9d2", "center", 700);

  // The field, lined up.
  G.karts.forEach((k, i) => {
    const ghost = { ...k, x: 268 + i * 106, y: 330 + (i % 2) * 26, angle: -0.12, boostT: 0, shieldT: 0, steerVis: 0 };
    drawKart(ctx, ghost, G.time, { scale: 1.25, nameTag: true });
  });

  panel(ctx, 282, 428, 716, 118, 18, "rgba(16,22,38,0.78)");
  text(ctx, "Drive  ↑↓←→ / WASD      Drift  SHIFT (hold in corners, release to boost)", VIEW_W / 2, 458, 20, "#ffffff", "center", 800);
  text(ctx, "Item  E      Pause  P      Restart  R      Mute  M", VIEW_W / 2, 492, 20, "#ffffff", "center", 800);
  text(ctx, "Grab ? boxes: Turbo Star · Comet · Bubble Shield · Banana Peel", VIEW_W / 2, 524, 19, "#ffd98a", "center", 700);

  drawButton(G, ctx, VIEW_W / 2 - 170, 570, 340, 66, "🏁  START RACE", "start");
  text(ctx, "or press ENTER", VIEW_W / 2, 662, 17, "#ffe9d2", "center", 700);
}

export function drawPause(G, ctx) {
  ctx.fillStyle = "rgba(10,14,28,0.62)";
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  panel(ctx, VIEW_W / 2 - 230, 208, 460, 300, 22);
  text(ctx, "PAUSED", VIEW_W / 2, 268, 52, "#ffffff", "center", 900);
  drawButton(G, ctx, VIEW_W / 2 - 150, 318, 300, 58, "RESUME", "resume");
  drawButton(G, ctx, VIEW_W / 2 - 150, 392, 300, 58, "RESTART RACE", "restart", false);
}

export function drawResults(G, ctx) {
  ctx.fillStyle = "rgba(10,14,28,0.55)";
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  const standings = G.finalStandings || G.standings;
  const winner = standings[0];
  panel(ctx, 190, 36, 900, 648, 24, "rgba(16,22,38,0.92)");
  text(ctx, winner.isPlayer ? "🏆 YOU WIN THE SUNSET COVE GP!" : `${winner.name} WINS THE SUNSET COVE GP`,
    VIEW_W / 2, 84, 40, "#ffd23f", "center", 900);

  // Podium 2-1-3.
  const podium = [
    { kart: standings[1], x: 430, h: 92, label: "2" },
    { kart: standings[0], x: 640, h: 138, label: "1" },
    { kart: standings[2], x: 850, h: 64, label: "3" },
  ];
  const baseY = 358;
  for (const p of podium) {
    if (!p.kart) continue;
    ctx.fillStyle = p.label === "1" ? "#c9971f" : p.label === "2" ? "#8d99ae" : "#b06a35";
    ctx.fillRect(p.x - 82, baseY - p.h, 164, p.h);
    ctx.fillStyle = "rgba(255,255,255,0.22)";
    ctx.fillRect(p.x - 82, baseY - p.h, 164, 12);
    text(ctx, p.label, p.x, baseY - p.h / 2 + 6, 52, "#ffffff", "center", 900);
    const ghost = { ...p.kart, x: p.x, y: baseY - p.h - 42, angle: -Math.PI / 2 + 0.35, boostT: 0, shieldT: 0, steerVis: 0 };
    drawKart(ctx, ghost, G.time, { scale: 1.3, nameTag: true });
  }

  // Full table.
  standings.forEach((k, i) => {
    const y = 396 + i * 26;
    if (k.isPlayer) {
      ctx.fillStyle = "rgba(255,190,40,0.20)";
      ctx.fillRect(300, y - 13, 680, 26);
    }
    ctx.fillStyle = k.body;
    ctx.beginPath(); ctx.arc(336, y, 9, 0, Math.PI * 2); ctx.fill();
    text(ctx, `${i + 1}.  ${k.name}`, 356, y, 19, k.isPlayer ? "#ffd23f" : "#e8eefb", "left", k.isPlayer ? 900 : 700);
    const t = k.displayTime ?? k.finishTime;
    text(ctx, fmtTime(t), 800, y, 19, "#ffffff", "right", 800);
    const gap = i === 0 ? "—" : `+${(t - (standings[0].displayTime ?? standings[0].finishTime)).toFixed(1)}s`;
    text(ctx, gap, 950, y, 18, "#c9d4ea", "right", 700);
  });
  const player = G.karts[0];
  text(ctx, `Your best lap: ${player.bestLap === Infinity ? "--:--.-" : fmtTime(player.bestLap)}   ·   press R or click to race again`,
    VIEW_W / 2, 606, 19, "#ffd98a", "center", 800);
  drawButton(G, ctx, VIEW_W / 2 - 160, 624, 320, 50, "RACE AGAIN", "restart");
}
