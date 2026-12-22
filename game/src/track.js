// The Sunset Cove circuit: a closed Catmull-Rom spline sampled into a
// centreline with tangents, normals and curvature. All gameplay queries
// (surface, progress, racing line, shortcut) read from these samples.

import { TRACK_WIDTH, clamp, mulberry32 } from "./config.js";

// Control points, counter-clockwise from the start straight (bottom edge,
// sea to the south). The dip at (1620,600) is the Cove S-bend; the shortcut
// chute cuts across it.
const CONTROL = [
  [500, 1480], [1150, 1520], [1800, 1460], [2220, 1180],
  [2320, 760], [2050, 430], [1620, 600], [1280, 330],
  [820, 300], [470, 520], [320, 920], [360, 1280],
];

function catmull(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

export function buildTrack() {
  const raw = [];
  const n = CONTROL.length;
  for (let i = 0; i < n; i++) {
    const p0 = CONTROL[(i - 1 + n) % n], p1 = CONTROL[i];
    const p2 = CONTROL[(i + 1) % n], p3 = CONTROL[(i + 2) % n];
    for (let j = 0; j < 40; j++) raw.push(catmull(p0, p1, p2, p3, j / 40));
  }
  // Resample to roughly even spacing (~14px) and compute frames.
  const samples = [];
  let acc = 0;
  for (let i = 0; i < raw.length; i++) {
    const [x, y] = raw[i];
    const [px, py] = raw[(i - 1 + raw.length) % raw.length];
    acc += Math.hypot(x - px, y - py);
    if (i === 0 || acc >= 14) { samples.push({ x, y }); acc = 0; }
  }
  const m = samples.length;
  let length = 0;
  for (let i = 0; i < m; i++) {
    const a = samples[i], b = samples[(i + 1) % m];
    a.seg = Math.hypot(b.x - a.x, b.y - a.y);
    a.s = length;
    length += a.seg;
  }
  for (let i = 0; i < m; i++) {
    const a = samples[(i - 1 + m) % m], b = samples[(i + 1) % m], c = samples[i];
    const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1;
    c.tx = dx / d; c.ty = dy / d;
    c.nx = -c.ty; c.ny = c.tx;
    c.angle = Math.atan2(c.ty, c.tx);
  }
  // Curvature: heading change over the next ~90px, smoothed.
  for (let i = 0; i < m; i++) {
    let turn = 0;
    for (let k = 0; k < 6; k++) {
      const a = samples[(i + k) % m], b = samples[(i + k + 1) % m];
      let d = b.angle - a.angle;
      while (d > Math.PI) d -= Math.PI * 2;
      while (d < -Math.PI) d += Math.PI * 2;
      turn += d;
    }
    samples[i].curve = turn; // signed, radians over ~84px ahead
  }

  const track = { samples, length, width: TRACK_WIDTH };
  track.startS = nearestSample(track, 780, 1508, -1).s;

  // Item-box rows (fractions of a lap past the start line). The first row is
  // close enough to the grid to read in the cover shot.
  track.itemRows = [0.045, 0.30, 0.55, 0.80].map((f) => ({
    s: wrapS(track, track.startS + f * length),
    lats: [-57, -19, 19, 57],
  }));
  // Boost pads on corner exits.
  track.pads = [
    { f: 0.185, lat: -34 }, { f: 0.46, lat: 30 },
    { f: 0.68, lat: -28 }, { f: 0.93, lat: 34 },
  ].map((p) => ({ s: wrapS(track, track.startS + p.f * length), lat: p.lat, w: 96, h: 48 }));

  // Shortcut chute: a dirt chord cutting the Cove S-bend. Narrow and a
  // little slow, but much shorter than the loop it replaces.
  const a = pointAt(track, wrapS(track, track.startS + 0.445 * length), 0);
  const b = pointAt(track, wrapS(track, track.startS + 0.60 * length), 0);
  track.shortcut = {
    ax: a.x, ay: a.y, bx: b.x, by: b.y,
    sA: wrapS(track, track.startS + 0.445 * length),
    sB: wrapS(track, track.startS + 0.60 * length),
    width: 72,
  };

  track.decor = buildDecor(track);
  return track;
}

export function wrapS(track, s) {
  return ((s % track.length) + track.length) % track.length;
}

// Position + frame at arc length s, offset laterally by `lat`.
export function pointAt(track, s, lat = 0) {
  const samples = track.samples, m = samples.length;
  const target = wrapS(track, s);
  let lo = 0, hi = m - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (samples[mid].s <= target) lo = mid; else hi = mid - 1;
  }
  const a = samples[lo], b = samples[(lo + 1) % m];
  const t = a.seg > 0 ? clamp((target - a.s) / a.seg, 0, 1) : 0;
  const x = a.x + (b.x - a.x) * t, y = a.y + (b.y - a.y) * t;
  return {
    x: x + a.nx * lat, y: y + a.ny * lat,
    tx: a.tx, ty: a.ty, nx: a.nx, ny: a.ny, angle: a.angle,
    curve: a.curve, index: lo,
  };
}

// Nearest centreline sample to (x,y). `hint` is the kart's last sample index:
// search a window around it first (karts move continuously), fall back to a
// full scan. Also reports lateral offset and the shortcut mapping.
export function nearestSample(track, x, y, hint = -1) {
  const samples = track.samples, m = samples.length;
  let best = -1, bestD = Infinity;
  const scan = (from, to) => {
    for (let i = from; i <= to; i++) {
      const idx = ((i % m) + m) % m;
      const dx = x - samples[idx].x, dy = y - samples[idx].y;
      const d = dx * dx + dy * dy;
      if (d < bestD) { bestD = d; best = idx; }
    }
  };
  if (hint >= 0) {
    scan(hint - 26, hint + 26);
    if (bestD > 260 * 260) { best = -1; bestD = Infinity; scan(0, m - 1); }
  } else scan(0, m - 1);
  const c = samples[best];
  const lat = (x - c.x) * c.nx + (y - c.y) * c.ny;
  const along = (x - c.x) * c.tx + (y - c.y) * c.ty;
  let s = wrapS(track, c.s + along);
  let dist = Math.sqrt(bestD);

  // Shortcut: if the kart is on the chute, its progress interpolates
  // between the two ends instead of following the long way round.
  const sc = track.shortcut;
  if (sc) {
    const vx = sc.bx - sc.ax, vy = sc.by - sc.ay;
    const vv = vx * vx + vy * vy;
    const t = clamp(((x - sc.ax) * vx + (y - sc.ay) * vy) / vv, 0, 1);
    const qx = sc.ax + vx * t, qy = sc.ay + vy * t;
    const sd = Math.hypot(x - qx, y - qy);
    if (sd < sc.width / 2 + 10 && sd < dist) {
      let span = sc.sB - sc.sA;
      if (span < 0) span += track.length;
      s = wrapS(track, sc.sA + span * t);
      return { index: best, s, lat, dist: sd, onShortcut: true, sample: c };
    }
  }
  return { index: best, s, lat, dist, onShortcut: false, sample: c };
}

// What is under the kart: asphalt / kerb / shortcut dirt / sand-grass / sea.
export function surfaceAt(track, near, x, y) {
  if (y > 1690) return "sea";
  if (near.onShortcut) return "dirt";
  const half = track.width / 2;
  const d = Math.abs(near.lat);
  if (d <= half) return "asphalt";
  if (d <= half + 26) return "kerb";
  return "rough";
}

// Decor placed deterministically, kept clear of the racing surface.
function buildDecor(track) {
  const rng = mulberry32(20261223);
  const palms = [], rocks = [], flowers = [], umbrellas = [];
  const clear = (x, y, pad) => nearestSample(track, x, y, -1).dist > track.width / 2 + pad;
  let guard = 0;
  while (palms.length < 46 && guard++ < 900) {
    const x = 60 + rng() * 2540, y = 60 + rng() * 1560;
    if (clear(x, y, 46)) palms.push({ x, y, r: 20 + rng() * 16, lean: rng() * Math.PI * 2 });
  }
  guard = 0;
  while (rocks.length < 30 && guard++ < 600) {
    const x = 60 + rng() * 2540, y = 60 + rng() * 1560;
    if (clear(x, y, 30)) rocks.push({ x, y, r: 8 + rng() * 18, a: rng() * Math.PI });
  }
  guard = 0;
  while (flowers.length < 130 && guard++ < 1200) {
    const x = 120 + rng() * 2400, y = 120 + rng() * 1420;
    if (clear(x, y, 16)) flowers.push({ x, y, c: ["#ff8fab", "#ffd23f", "#ffffff", "#ff7a45"][Math.floor(rng() * 4)] });
  }
  for (let i = 0; i < 9; i++) {
    umbrellas.push({ x: 240 + i * 290 + rng() * 90, y: 1615 + rng() * 40, c: ["#ff5a5a", "#37c8d9", "#ffd23f", "#ff8fab"][i % 4] });
  }
  return { palms, rocks, flowers, umbrellas };
}
