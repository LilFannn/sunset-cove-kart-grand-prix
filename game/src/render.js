// Canvas 2D rendering: sunset coastal circuit, karts, items, particles.
// All art is drawn from primitives - no images anywhere.

import { VIEW_W, VIEW_H, clamp, driftTier, DRIFT_TIERS } from "./config.js";
import { pointAt } from "./track.js";

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function trackPath(ctx, track, step = 2) {
  const s = track.samples;
  ctx.beginPath();
  ctx.moveTo(s[0].x, s[0].y);
  for (let i = step; i < s.length; i += step) ctx.lineTo(s[i].x, s[i].y);
  ctx.closePath();
}

function edgePath(ctx, track, lat) {
  const s = track.samples;
  ctx.beginPath();
  for (let i = 0; i < s.length; i += 2) {
    const x = s[i].x + s[i].nx * lat, y = s[i].y + s[i].ny * lat;
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

function drawGround(G, ctx) {
  const { track } = G;
  // Sand base (screen-space gradient, warm sunset light).
  const grad = ctx.createLinearGradient(0, 0, 0, VIEW_H);
  grad.addColorStop(0, "#f4c47e");
  grad.addColorStop(1, "#e8a45c");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);

  ctx.save();
  applyCamera(G, ctx);

  // Sea to the south with animated foam lines.
  const sea = ctx.createLinearGradient(0, 1690, 0, 2350);
  sea.addColorStop(0, "#2fb3c9");
  sea.addColorStop(1, "#1668a8");
  ctx.fillStyle = sea;
  ctx.fillRect(-900, 1690, 4400, 800);
  ctx.strokeStyle = "rgba(255,255,255,0.75)";
  ctx.lineWidth = 5;
  for (let row = 0; row < 4; row++) {
    ctx.beginPath();
    for (let x = -800; x <= 3400; x += 60) {
      const y = 1706 + row * 52 + Math.sin(x * 0.012 + G.time * 1.6 + row * 1.7) * 7;
      if (x === -800) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.globalAlpha = 0.75 - row * 0.15;
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  // Wet-sand shoreline.
  ctx.fillStyle = "rgba(214,150,84,0.85)";
  ctx.fillRect(-900, 1658, 4400, 34);

  // Grass infield inside the circuit loop, with mowing stripes.
  trackPath(ctx, track);
  ctx.fillStyle = "#6cab57";
  ctx.fill();
  ctx.save();
  trackPath(ctx, track);
  ctx.clip();
  ctx.fillStyle = "rgba(255,255,255,0.07)";
  for (let x = -200; x < 2800; x += 170) ctx.fillRect(x, -100, 85, 1900);
  ctx.fillStyle = "rgba(38,90,40,0.16)";
  for (const f of track.decor.flowers) {
    ctx.beginPath(); ctx.arc(f.x, f.y, 26, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
  for (const f of track.decor.flowers) {
    ctx.fillStyle = f.c;
    ctx.beginPath(); ctx.arc(f.x, f.y, 3.4, 0, Math.PI * 2); ctx.fill();
  }

  drawShortcut(G, ctx);
  drawAsphalt(G, ctx);
  drawStartLine(G, ctx);
  drawBoostPads(G, ctx);
  drawGrandstand(G, ctx);
  drawLighthouse(G, ctx);
  for (const u of track.decor.umbrellas) drawUmbrella(ctx, u);
  for (const r of track.decor.rocks) drawRock(ctx, r);
  for (const p of track.decor.palms) drawPalm(ctx, p, G.time);
  ctx.restore();
}

function drawShortcut(G, ctx) {
  const sc = G.track.shortcut;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(sc.ax, sc.ay);
  ctx.lineTo(sc.bx, sc.by);
  ctx.strokeStyle = "#b57a3e";
  ctx.lineWidth = sc.width + 16;
  ctx.stroke();
  ctx.strokeStyle = "#d29a55";
  ctx.lineWidth = sc.width;
  ctx.stroke();
  // Tire ruts down the chute.
  ctx.strokeStyle = "rgba(120,72,30,0.5)";
  ctx.lineWidth = 7;
  ctx.setLineDash([26, 20]);
  for (const off of [-15, 15]) {
    const dx = sc.bx - sc.ax, dy = sc.by - sc.ay, d = Math.hypot(dx, dy);
    const nx = -dy / d * off, ny = dx / d * off;
    ctx.beginPath();
    ctx.moveTo(sc.ax + nx, sc.ay + ny);
    ctx.lineTo(sc.bx + nx, sc.by + ny);
    ctx.stroke();
  }
  ctx.setLineDash([]);
  // Signage so the chute reads as a deliberate shortcut, not a dirt patch.
  const ang = Math.atan2(sc.by - sc.ay, sc.bx - sc.ax);
  const signX = sc.ax - Math.cos(ang) * 26 - Math.sin(ang) * 74;
  const signY = sc.ay - Math.sin(ang) * 26 + Math.cos(ang) * 74;
  ctx.save();
  ctx.translate(signX, signY);
  ctx.rotate(ang);
  ctx.fillStyle = "#7a4a21";
  ctx.fillRect(-4, -4, 8, 30);
  ctx.fillStyle = "#173a5e";
  roundRect(ctx, -58, -46, 116, 42, 9);
  ctx.fill();
  ctx.strokeStyle = "#ffd23f";
  ctx.lineWidth = 3.5;
  ctx.stroke();
  ctx.fillStyle = "#ffd23f";
  ctx.font = "900 19px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("SHORTCUT >>", 0, -24);
  ctx.restore();
  // Chevron boards along the chute edges.
  for (const t of [0.18, 0.5, 0.82]) {
    const cx = sc.ax + (sc.bx - sc.ax) * t;
    const cy = sc.ay + (sc.by - sc.ay) * t;
    ctx.save();
    ctx.translate(cx - Math.sin(ang) * (sc.width / 2 + 16), cy + Math.cos(ang) * (sc.width / 2 + 16));
    ctx.rotate(ang);
    ctx.fillStyle = "#d93b3b";
    roundRect(ctx, -20, -13, 40, 26, 5);
    ctx.fill();
    ctx.fillStyle = "#ffffff";
    for (const ox of [-9, 3]) {
      ctx.beginPath();
      ctx.moveTo(ox, -8); ctx.lineTo(ox + 9, 0); ctx.lineTo(ox, 8); ctx.lineTo(ox + 4, 0);
      ctx.closePath(); ctx.fill();
    }
    ctx.restore();
  }
}

function drawAsphalt(G, ctx) {
  const { track } = G;
  const w = track.width;
  ctx.lineJoin = "round";
  // Drop shadow, then red/white kerbs, then asphalt.
  trackPath(ctx, track);
  ctx.strokeStyle = "rgba(90,50,20,0.35)";
  ctx.lineWidth = w + 44;
  ctx.stroke();
  trackPath(ctx, track);
  ctx.strokeStyle = "#f6f1e7";
  ctx.lineWidth = w + 26;
  ctx.stroke();
  trackPath(ctx, track);
  ctx.strokeStyle = "#d93b3b";
  ctx.lineWidth = w + 26;
  ctx.setLineDash([52, 52]);
  ctx.stroke();
  ctx.setLineDash([]);
  trackPath(ctx, track);
  ctx.strokeStyle = "#4c4c58";
  ctx.lineWidth = w;
  ctx.stroke();
  // Worn racing surface sheen + faint tyre lines.
  trackPath(ctx, track);
  ctx.strokeStyle = "rgba(255,214,160,0.10)";
  ctx.lineWidth = w - 26;
  ctx.stroke();
  for (const lat of [-34, 34]) {
    edgePath(ctx, track, lat);
    ctx.strokeStyle = "rgba(20,20,28,0.20)";
    ctx.lineWidth = 13;
    ctx.stroke();
  }
  // Crisp white edge lines.
  for (const lat of [-w / 2 + 6, w / 2 - 6]) {
    edgePath(ctx, track, lat);
    ctx.strokeStyle = "rgba(255,255,255,0.92)";
    ctx.lineWidth = 5;
    ctx.stroke();
  }
  // Centre dashes.
  trackPath(ctx, track);
  ctx.strokeStyle = "rgba(255,255,255,0.34)";
  ctx.lineWidth = 5;
  ctx.setLineDash([34, 46]);
  ctx.stroke();
  ctx.setLineDash([]);
}

function drawStartLine(G, ctx) {
  const { track } = G;
  const p = pointAt(track, track.startS, 0);
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(p.angle);
  const half = track.width / 2;
  const cell = 22;
  for (let row = 0; row < 2; row++) {
    for (let i = 0; i < Math.floor(track.width / cell); i++) {
      ctx.fillStyle = (i + row) % 2 === 0 ? "#15151c" : "#ffffff";
      ctx.fillRect(-cell / 2 + row * cell - cell / 2, -half + i * cell, cell, cell);
    }
  }
  // Grid slot outlines behind the line.
  ctx.strokeStyle = "rgba(255,255,255,0.75)";
  ctx.lineWidth = 3.5;
  for (let slot = 0; slot < 8; slot++) {
    const row = Math.floor(slot / 2);
    const lat = slot % 2 === 0 ? -42 : 42;
    ctx.strokeRect(-64 - row * 74 - 27, lat - 21, 54, 42);
  }
  ctx.restore();
}

function drawGantry(G, ctx) {
  const { track } = G;
  const p = pointAt(track, track.startS, 0);
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(p.angle);
  const half = track.width / 2 + 30;
  // Posts.
  for (const side of [-1, 1]) {
    ctx.fillStyle = "#7a4a21";
    ctx.fillRect(-7, side * half - 7, 14, 14);
    ctx.fillStyle = "#a5672f";
    ctx.beginPath(); ctx.arc(0, side * half, 11, 0, Math.PI * 2); ctx.fill();
  }
  // Checkered banner across the track.
  const bw = 46;
  for (let i = 0; i < 16; i++) {
    for (let row = 0; row < 2; row++) {
      ctx.fillStyle = (i + row) % 2 === 0 ? "#15151c" : "#ffffff";
      ctx.fillRect(-bw / 2 + row * (bw / 2), -half + (i * half * 2) / 16, bw / 2, (half * 2) / 16);
    }
  }
  // Name board in the middle.
  ctx.fillStyle = "#173a5e";
  roundRect(ctx, -30, -108, 60, 216, 10);
  ctx.fill();
  ctx.strokeStyle = "#ffd23f";
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.fillStyle = "#ffd23f";
  ctx.font = "900 30px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.save();
  ctx.rotate(-Math.PI / 2);
  ctx.fillText("SUNSET COVE", 0, 2);
  ctx.restore();
  ctx.restore();
}

function drawBoostPads(G, ctx) {
  for (const pad of G.track.pads) {
    const p = pointAt(G.track, pad.s, pad.lat);
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.angle);
    const pulse = 0.75 + Math.sin(G.time * 6) * 0.25;
    ctx.fillStyle = `rgba(255,140,40,${0.32 * pulse})`;
    roundRect(ctx, -pad.w / 2, -pad.h / 2, pad.w, pad.h, 10);
    ctx.fill();
    ctx.strokeStyle = "#ffb03a";
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.fillStyle = "#ffd23f";
    for (let i = 0; i < 3; i++) {
      const x = -30 + i * 28;
      ctx.beginPath();
      ctx.moveTo(x, -15);
      ctx.lineTo(x + 17, 0);
      ctx.lineTo(x, 15);
      ctx.lineTo(x + 7, 0);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }
}

function drawGrandstand(G, ctx) {
  // North of the start straight, inside the loop.
  const x = 560, y = 1296, w = 520, h = 92;
  ctx.fillStyle = "rgba(90,50,20,0.3)";
  roundRect(ctx, x + 8, y + 10, w, h, 12); ctx.fill();
  ctx.fillStyle = "#8a5a33";
  roundRect(ctx, x, y, w, h, 12); ctx.fill();
  for (let row = 0; row < 4; row++) {
    ctx.fillStyle = ["#c96f4a", "#d98a5a", "#c96f4a", "#d98a5a"][row];
    ctx.fillRect(x + 10, y + 12 + row * 19, w - 20, 15);
    for (let i = 0; i < 34; i++) {
      const cx = x + 24 + i * 14.6 + ((row * 7 + i * 13) % 5);
      const cy = y + 19 + row * 19 + Math.sin(G.time * 5 + i * 1.3 + row) * 1.6;
      ctx.fillStyle = ["#ffd23f", "#ff5a5a", "#37c8d9", "#ffffff", "#57d977"][(i + row * 2) % 5];
      ctx.beginPath(); ctx.arc(cx, cy, 4.6, 0, Math.PI * 2); ctx.fill();
    }
  }
  ctx.fillStyle = "#173a5e";
  roundRect(ctx, x + 90, y - 34, w - 180, 30, 8); ctx.fill();
  ctx.fillStyle = "#ffffff";
  ctx.font = "800 19px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("SUNSET COVE GRAND PRIX", x + w / 2, y - 18);
}

function drawLighthouse(G, ctx) {
  const x = 150, y = 300;
  ctx.fillStyle = "rgba(90,50,20,0.3)";
  ctx.beginPath(); ctx.ellipse(x + 10, y + 14, 52, 40, 0, 0, Math.PI * 2); ctx.fill();
  for (let i = 0; i < 4; i++) {
    ctx.fillStyle = i % 2 === 0 ? "#f6f1e7" : "#d93b3b";
    ctx.beginPath();
    ctx.arc(x, y, 46 - i * 8, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = "#173a5e";
  ctx.beginPath(); ctx.arc(x, y, 15, 0, Math.PI * 2); ctx.fill();
  const glow = 0.5 + Math.sin(G.time * 2.2) * 0.3;
  ctx.fillStyle = `rgba(255,220,120,${glow})`;
  ctx.beginPath(); ctx.arc(x, y, 9, 0, Math.PI * 2); ctx.fill();
}

function drawUmbrella(ctx, u) {
  ctx.fillStyle = "rgba(90,50,20,0.25)";
  ctx.beginPath(); ctx.ellipse(u.x + 7, u.y + 8, 34, 26, 0, 0, Math.PI * 2); ctx.fill();
  for (let i = 0; i < 8; i++) {
    ctx.fillStyle = i % 2 === 0 ? u.c : "#ffffff";
    ctx.beginPath();
    ctx.moveTo(u.x, u.y);
    ctx.arc(u.x, u.y, 34, (i * Math.PI) / 4, ((i + 1) * Math.PI) / 4);
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillStyle = "#7a4a21";
  ctx.beginPath(); ctx.arc(u.x, u.y, 4, 0, Math.PI * 2); ctx.fill();
}

function drawRock(ctx, r) {
  ctx.save();
  ctx.translate(r.x, r.y);
  ctx.rotate(r.a);
  ctx.fillStyle = "rgba(90,50,20,0.25)";
  ctx.beginPath(); ctx.ellipse(5, 6, r.r, r.r * 0.7, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#9a8d7d";
  ctx.beginPath();
  ctx.moveTo(-r.r, r.r * 0.4);
  ctx.lineTo(-r.r * 0.4, -r.r * 0.7);
  ctx.lineTo(r.r * 0.6, -r.r * 0.5);
  ctx.lineTo(r.r, r.r * 0.4);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,0.25)";
  ctx.beginPath();
  ctx.moveTo(-r.r * 0.4, -r.r * 0.7);
  ctx.lineTo(r.r * 0.6, -r.r * 0.5);
  ctx.lineTo(r.r * 0.1, 0);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawPalm(ctx, p, time) {
  ctx.fillStyle = "rgba(70,45,18,0.30)";
  ctx.beginPath(); ctx.ellipse(p.x + 14, p.y + 12, p.r * 1.05, p.r * 0.72, 0.5, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = "#8a5a33";
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(p.x, p.y + 8);
  ctx.quadraticCurveTo(p.x + Math.cos(p.lean) * 8, p.y, p.x + Math.cos(p.lean) * 14, p.y - 6);
  ctx.stroke();
  const cx = p.x + Math.cos(p.lean) * 14, cy = p.y - 6;
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2 + Math.sin(time * 0.9 + p.x) * 0.05;
    ctx.strokeStyle = i % 2 === 0 ? "#2e8b47" : "#3aa655";
    ctx.lineWidth = 6.5;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.quadraticCurveTo(
      cx + Math.cos(a) * p.r * 0.75, cy + Math.sin(a) * p.r * 0.75 - 4,
      cx + Math.cos(a) * p.r * 1.25, cy + Math.sin(a) * p.r * 1.25 + 7);
    ctx.stroke();
  }
  ctx.fillStyle = "#6b4423";
  ctx.beginPath(); ctx.arc(cx, cy, 5.5, 0, Math.PI * 2); ctx.fill();
}

export function applyCamera(G, ctx) {
  ctx.translate(VIEW_W / 2, VIEW_H / 2);
  ctx.scale(G.camera.zoom, G.camera.zoom);
  ctx.translate(-G.camera.x, -G.camera.y);
}

function drawItemBox(G, ctx, box) {
  const bob = Math.sin(G.time * 3.2 + box.phase) * 4;
  ctx.save();
  ctx.translate(box.x, box.y + bob);
  ctx.rotate(Math.sin(G.time * 2 + box.phase) * 0.22);
  ctx.fillStyle = "rgba(90,50,20,0.35)";
  roundRect(ctx, -17, -13, 36, 36, 9); ctx.fill();
  const grad = ctx.createLinearGradient(-18, -18, 18, 18);
  grad.addColorStop(0, "#ffd23f");
  grad.addColorStop(0.55, "#ff8a3d");
  grad.addColorStop(1, "#ff5a8a");
  ctx.fillStyle = grad;
  roundRect(ctx, -19, -19, 38, 38, 10); ctx.fill();
  ctx.strokeStyle = "#ffffff";
  ctx.lineWidth = 3.5;
  ctx.stroke();
  ctx.fillStyle = "#ffffff";
  ctx.font = "900 27px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("?", 0, 2);
  ctx.restore();
}

function drawPeel(ctx, peel) {
  ctx.save();
  ctx.translate(peel.x, peel.y);
  ctx.fillStyle = "rgba(90,50,20,0.3)";
  ctx.beginPath(); ctx.ellipse(3, 5, 17, 11, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = "#f7c948";
  ctx.lineWidth = 8;
  ctx.lineCap = "round";
  for (const a of [-0.9, 0, 0.9]) {
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(Math.sin(a) * 14, -Math.cos(a) * 8 - 4, Math.sin(a) * 19, -Math.cos(a) * 15);
    ctx.stroke();
  }
  ctx.fillStyle = "#8a6d1f";
  ctx.beginPath(); ctx.arc(0, 1, 5, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

export function drawKart(ctx, k, time, opts = {}) {
  const scale = opts.scale ?? 1;
  ctx.save();
  ctx.translate(k.x, k.y);
  ctx.scale(scale, scale);
  // Shadow.
  ctx.fillStyle = "rgba(40,25,10,0.38)";
  ctx.beginPath(); ctx.ellipse(4, 7, 30, 19, 0, 0, Math.PI * 2); ctx.fill();
  ctx.rotate(k.angle);
  // Boost flames.
  if (k.boostT > 0) {
    const flick = 0.8 + Math.sin(time * 42 + k.index * 3) * 0.35;
    for (const side of [-9, 9]) {
      const grad = ctx.createLinearGradient(-24, side, -24 - 44 * flick, side);
      grad.addColorStop(0, "rgba(255,240,170,0.95)");
      grad.addColorStop(0.45, "rgba(255,150,50,0.85)");
      grad.addColorStop(1, "rgba(255,80,40,0)");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(-23, side - 6);
      ctx.lineTo(-24 - 46 * flick, side);
      ctx.lineTo(-23, side + 6);
      ctx.closePath();
      ctx.fill();
    }
  }
  // Wheels.
  ctx.fillStyle = "#191922";
  const wheel = (x, y, steer) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(steer);
    roundRect(ctx, -9, -5.5, 18, 11, 4);
    ctx.fill();
    ctx.fillStyle = "#4a4a58";
    ctx.beginPath(); ctx.arc(0, 0, 3.4, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#191922";
    ctx.restore();
  };
  wheel(16, -17, k.steerVis * 0.42);
  wheel(16, 17, k.steerVis * 0.42);
  wheel(-16, -18, 0);
  wheel(-16, 18, 0);
  // Body: nose, tub, side pods.
  ctx.fillStyle = k.body;
  ctx.beginPath();
  ctx.moveTo(30, 0);
  ctx.quadraticCurveTo(28, -13, 12, -15);
  ctx.lineTo(-14, -16);
  ctx.quadraticCurveTo(-26, -15, -26, -6);
  ctx.lineTo(-26, 6);
  ctx.quadraticCurveTo(-26, 15, -14, 16);
  ctx.lineTo(12, 15);
  ctx.quadraticCurveTo(28, 13, 30, 0);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = "rgba(20,16,10,0.45)";
  ctx.lineWidth = 2;
  ctx.stroke();
  // Racing stripe + nose tip.
  ctx.fillStyle = k.trim;
  ctx.beginPath();
  ctx.moveTo(30, 0);
  ctx.quadraticCurveTo(24, -6, 10, -6.5);
  ctx.lineTo(-24, -6.5);
  ctx.lineTo(-24, 6.5);
  ctx.lineTo(10, 6.5);
  ctx.quadraticCurveTo(24, 6, 30, 0);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,0.28)";
  ctx.beginPath();
  ctx.ellipse(8, -9, 15, 4.5, -0.12, 0, Math.PI * 2);
  ctx.fill();
  // Seat + driver.
  ctx.fillStyle = "#26262f";
  roundRect(ctx, -18, -10, 19, 20, 6); ctx.fill();
  ctx.fillStyle = k.trim;
  ctx.beginPath(); ctx.arc(-4, 0, 9.5, 0, Math.PI * 2); ctx.fill(); // shoulders
  ctx.fillStyle = k.helmet;
  ctx.beginPath(); ctx.arc(-4, 0, 8.2, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = k.body;
  ctx.beginPath(); ctx.arc(-4, 0, 8.2, -0.65, 0.65); ctx.fill(); // visor band
  ctx.fillStyle = "#1c2733";
  ctx.beginPath(); ctx.arc(-1.5, 0, 4.6, -0.8, 0.8); ctx.fill();
  // Steering wheel.
  ctx.strokeStyle = "#191922";
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(8, 0, 6, 0, Math.PI * 2); ctx.stroke();
  // Rear spoiler.
  ctx.fillStyle = k.trim;
  roundRect(ctx, -31, -19, 8, 38, 3); ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,0.85)";
  ctx.font = "900 11px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.save();
  ctx.translate(-27, 0);
  ctx.rotate(Math.PI / 2);
  ctx.fillText(String(k.index + 1), 0, 0);
  ctx.restore();
  ctx.restore();

  // Shield bubble + name tag (unrotated).
  if (k.shieldT > 0) {
    ctx.save();
    ctx.translate(k.x, k.y);
    ctx.scale(scale, scale);
    const pulse = 1 + Math.sin(time * 5 + k.index) * 0.05;
    ctx.fillStyle = "rgba(110,231,255,0.20)";
    ctx.strokeStyle = "rgba(160,240,255,0.9)";
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(0, 0, 40 * pulse, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = "rgba(255,255,255,0.55)";
    ctx.beginPath(); ctx.ellipse(-15, -19, 11, 6, -0.7, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
  if (opts.nameTag) {
    ctx.save();
    ctx.translate(k.x, k.y - 44 * scale);
    ctx.font = "800 14px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const w = ctx.measureText(k.name).width + 16;
    ctx.fillStyle = k.isPlayer ? "rgba(255,190,40,0.92)" : "rgba(18,24,38,0.72)";
    roundRect(ctx, -w / 2, -11, w, 22, 11); ctx.fill();
    ctx.fillStyle = k.isPlayer ? "#3a2403" : "#ffffff";
    ctx.fillText(k.name, 0, 1);
    ctx.restore();
  }
  if (k.isPlayer && opts.marker) {
    const bob = Math.sin(time * 5) * 5;
    ctx.save();
    ctx.translate(k.x, k.y - 66 + bob);
    ctx.fillStyle = "#ffd23f";
    ctx.strokeStyle = "#7a4a00";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, 13);
    ctx.lineTo(-11, -6);
    ctx.lineTo(11, -6);
    ctx.closePath();
    ctx.fill(); ctx.stroke();
    ctx.restore();
  }
}

function drawParticles(G, ctx) {
  for (const p of G.particles) {
    const t = clamp(p.life / p.maxLife, 0, 1);
    ctx.globalAlpha = t * (p.alpha ?? 0.9);
    ctx.fillStyle = p.color;
    if (p.kind === "spark") {
      ctx.strokeStyle = p.color;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(p.x - p.vx * 0.035, p.y - p.vy * 0.035);
      ctx.stroke();
    } else if (p.kind === "confetti") {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot ?? 0);
      ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
      ctx.restore();
    } else {
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * (p.kind === "dust" ? 1.6 - t * 0.6 : 1), 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
}

export function drawWorld(G, ctx) {
  drawGround(G, ctx);
  ctx.save();
  applyCamera(G, ctx);
  for (const peel of G.peels) drawPeel(ctx, peel);
  for (const box of G.boxes) if (box.active) drawItemBox(G, ctx, box);
  drawParticles(G, ctx);
  const sorted = [...G.karts].sort((a, b) => a.y - b.y);
  for (const k of sorted) {
    drawKart(ctx, k, G.time, { nameTag: true, marker: G.phase === "race" || G.phase === "countdown" });
  }
  // Comets above karts.
  for (const c of G.comets) {
    const grad = ctx.createRadialGradient(c.x, c.y, 2, c.x, c.y, 26);
    grad.addColorStop(0, "rgba(255,246,200,1)");
    grad.addColorStop(0.4, "rgba(255,160,60,0.9)");
    grad.addColorStop(1, "rgba(255,90,40,0)");
    ctx.fillStyle = grad;
    ctx.beginPath(); ctx.arc(c.x, c.y, 26, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#fff6c8";
    ctx.beginPath(); ctx.arc(c.x, c.y, 9, 0, Math.PI * 2); ctx.fill();
  }
  drawGantry(G, ctx);
  ctx.restore();

  // Warm sunset vignette.
  const vig = ctx.createRadialGradient(VIEW_W / 2, VIEW_H / 2, VIEW_H * 0.42, VIEW_W / 2, VIEW_H / 2, VIEW_H * 0.95);
  vig.addColorStop(0, "rgba(255,140,60,0)");
  vig.addColorStop(1, "rgba(120,40,60,0.20)");
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
}

// Drift spark colour for the current charge (used by particle emission).
export function driftSparkColor(k) {
  const tier = driftTier(k.driftCharge);
  return tier >= 0 ? DRIFT_TIERS[tier].color : "#cfe8ff";
}
