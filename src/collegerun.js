// College Run — a pixel hallway dash for PixelUni.
// Three lanes, three lives, two minutes of dodging to make it to class.
// Survive the full two minutes without a single hit and the nurse's Medical
// Letter is yours: 15 seconds of automatic dodging.
import { fullscreenOn, requestFullscreen, toggleFullscreen } from "./fullscreen.js";
import { drawSprite, defaultLook } from "./pixels.js";

const $ = (id) => document.getElementById(id);

const W = 420;
const H = 300;
const HORIZON = 104;
const GROUND = 250;
const LANE_W = 58;
const RUN_SECONDS = 120;
const LETTER_SECONDS = 15;
const BEST_KEY = "pixeluni-college-run-best";

let R = null;
let raf = 0;
let last = 0;
let bannerTimer = 0;
let onCloseCb = null;
let ui = { look: null, name: "You" };

/* ------------------------------------------------------------------ helpers */
const rect = (ctx, x, y, w, h, c) => {
  if (w <= 0 || h <= 0) return;
  ctx.fillStyle = c;
  ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
};

function proj(d, lane) {
  const s = 0.24 / (0.24 + Math.max(d, -0.35) * 1.15);
  return { s, x: W / 2 + lane * LANE_W * s, y: HORIZON + (GROUND - HORIZON) * s };
}

function edgeAt(y) {
  const k = Math.max(0, (y - HORIZON) / (H - HORIZON));
  return 40 + 170 * k;
}

function format(sec) {
  const s = Math.max(0, Math.ceil(sec));
  return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");
}

function loadBest() {
  try {
    return Number(localStorage.getItem(BEST_KEY)) || 0;
  } catch {
    return 0;
  }
}

function saveBest(v) {
  try {
    localStorage.setItem(BEST_KEY, String(v));
  } catch {
    /* private mode */
  }
}

/* ------------------------------------------------------------------- hallway */
function drawHall(ctx) {
  const scroll = R.scroll;

  // back wall and the lit doorway at the end of the corridor
  rect(ctx, 0, 0, W, H, "#e9eff1");
  rect(ctx, W / 2 - 48, HORIZON - 78, 96, 82, "#cfdde3");
  rect(ctx, W / 2 - 36, HORIZON - 64, 72, 68, "#f7f9f0");
  rect(ctx, W / 2 - 27, HORIZON - 55, 54, 59, "#a9d3e2");
  rect(ctx, W / 2 - 9, HORIZON - 26, 18, 30, "#7fb6cb");
  rect(ctx, W / 2 - 34, HORIZON - 64, 68, 5, "#dee6d8");

  // ceiling
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(W, 0);
  ctx.lineTo(W / 2 + 40, HORIZON);
  ctx.lineTo(W / 2 - 40, HORIZON);
  ctx.closePath();
  ctx.fillStyle = "#f6f9f7";
  ctx.fill();

  // long ceiling trim strips converging at the vanishing point
  for (const lane of [-0.72, 0.72]) {
    const near = { x: W / 2 + lane * 120, y: 0 };
    const far = proj(1, lane * 0.28);
    ctx.beginPath();
    ctx.moveTo(near.x - 7, near.y);
    ctx.lineTo(near.x + 7, near.y);
    ctx.lineTo(far.x + 2, far.y - 62);
    ctx.lineTo(far.x - 2, far.y - 62);
    ctx.closePath();
    ctx.fillStyle = "#e2ebeb";
    ctx.fill();
  }

  // ceiling lights sliding towards the runner
  const lightStep = 0.15;
  const lightOff = (scroll * lightStep) % lightStep;
  for (let i = 11; i >= 0; i--) {
    const d = i * lightStep - lightOff;
    if (d < -0.02) continue;
    const s = proj(d, 0).s;
    if (s < 0.12) continue;
    const w = 70 * s;
    const h = 7 * s;
    rect(ctx, W / 2 - w / 2, HORIZON - 98 * s, w, h, "#fff7cc");
    rect(ctx, W / 2 - w / 2, HORIZON - 98 * s + h, w, 2 * s, "#d6e0e4");
  }

  // floor
  ctx.beginPath();
  ctx.moveTo(W / 2 - 40, HORIZON);
  ctx.lineTo(W / 2 + 40, HORIZON);
  ctx.lineTo(W / 2 + edgeAt(H), H);
  ctx.lineTo(W / 2 - edgeAt(H), H);
  ctx.closePath();
  ctx.fillStyle = "#c8c4b7";
  ctx.fill();

  ctx.save();
  ctx.clip();

  // tiles rushing at the player
  const span = 0.075;
  const off = (scroll * span) % span;
  for (let i = 0; i < 22; i++) {
    const d1 = i * span - off;
    const yTop = proj(d1 + span, 0).y;
    const yBot = proj(d1, 0).y;
    rect(ctx, 0, yTop, W, yBot - yTop + 1, i % 2 ? "#d6d1c2" : "#c9c5b7");
  }

  // lane divider dashes
  ctx.fillStyle = "#f6f1de";
  for (const lane of [-0.5, 0.5]) {
    for (let i = 0; i < 13; i++) {
      const d = i * 0.18 - ((scroll * 0.18) % 0.18);
      if (d < -0.12) continue;
      const a = proj(d, lane);
      const b = proj(d + 0.08, lane);
      const wa = 4 * a.s;
      const wb = 4 * b.s;
      ctx.beginPath();
      ctx.moveTo(a.x - wa, a.y);
      ctx.lineTo(a.x + wa, a.y);
      ctx.lineTo(b.x + wb, b.y);
      ctx.lineTo(b.x - wb, b.y);
      ctx.closePath();
      ctx.fill();
    }
  }
  ctx.restore();

  // side walls
  for (const side of [-1, 1]) {
    ctx.beginPath();
    if (side < 0) {
      ctx.moveTo(0, 0);
      ctx.lineTo(W / 2 - 40, HORIZON);
      ctx.lineTo(W / 2 - edgeAt(H), H);
      ctx.lineTo(0, H);
    } else {
      ctx.moveTo(W, 0);
      ctx.lineTo(W / 2 + 40, HORIZON);
      ctx.lineTo(W / 2 + edgeAt(H), H);
      ctx.lineTo(W, H);
    }
    ctx.closePath();
    ctx.fillStyle = side < 0 ? "#dde7e1" : "#e4ebe2";
    ctx.fill();
    rect(ctx, side < 0 ? 0 : W - 3, 0, 3, H, "#b9c6c1");
  }

  // shadow under the walls where they meet the floor
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(W / 2 + side * 40, HORIZON);
    ctx.lineTo(W / 2 + side * edgeAt(H), H);
    ctx.lineTo(W / 2 + side * (edgeAt(H) + 12), H);
    ctx.lineTo(W / 2 + side * 44, HORIZON);
    ctx.closePath();
    ctx.fillStyle = "rgba(40,55,60,.12)";
    ctx.fill();
  }

  // lockers (left) and classroom doors (right)
  const step = 0.1;
  const slide = (scroll * step) % step;
  for (let i = 16; i >= 0; i--) {
    const d = i * step - slide;
    if (d < -0.04 || d > 1.12) continue;
    wallItem(ctx, d, d + 0.082, -1, i);
    wallItem(ctx, d, d + 0.082, 1, i);
  }
}

function wallItem(ctx, dNear, dFar, side, i) {
  const a = proj(dNear, 0);
  const b = proj(dFar, 0);
  if (a.s < 0.12) return;
  const xa = W / 2 + side * (edgeAt(a.y) - 3);
  const xb = W / 2 + side * (edgeAt(b.y) - 3);
  if (Math.abs(xa - xb) < 0.4) return;

  const hA = 118 * a.s;
  const hB = 118 * b.s;
  const rightish = i % 4 === 2;

  ctx.beginPath();
  ctx.moveTo(xa, a.y);
  ctx.lineTo(xb, b.y);
  ctx.lineTo(xb, b.y - hB);
  ctx.lineTo(xa, a.y - hA);
  ctx.closePath();
  ctx.fillStyle = side < 0 ? (i % 2 ? "#8fb3b8" : "#9dbdc0") : rightish ? "#f0e2c2" : "#e7dcc0";
  ctx.fill();

  // baseboard along the bottom of the wall
  ctx.beginPath();
  ctx.moveTo(xa, a.y);
  ctx.lineTo(xb, b.y);
  ctx.lineTo(xb, b.y - 7 * b.s);
  ctx.lineTo(xa, a.y - 7 * a.s);
  ctx.closePath();
  ctx.fillStyle = side < 0 ? "#6d8f92" : "#b6a888";
  ctx.fill();

  // panel seam and handle
  const midX = (xa + xb) / 2;
  const midY = (a.y + b.y) / 2;
  const hM = 118 * ((a.s + b.s) / 2);
  rect(ctx, midX - 0.5, midY - hM, 1.5, hM, "rgba(40,60,70,.28)");
  rect(ctx, midX + side * 5 * a.s, midY - hM * 0.52, 2.5 * a.s, 5 * a.s, "#f1d27a");

  // notice board on every other right-hand door
  if (side > 0 && i % 6 === 3) {
    rect(ctx, midX - 9 * a.s, midY - hM * 0.82, 18 * a.s, 13 * a.s, "#c9744f");
    rect(ctx, midX - 7 * a.s, midY - hM * 0.8, 14 * a.s, 9 * a.s, "#f7f3dc");
  }
}

/* ----------------------------------------------------------------- obstacles */
function drawBooks(ctx, x, y, s) {
  const u = s;
  rect(ctx, x - 17 * u, y - 7 * u, 34 * u, 7 * u, "#26324f");
  rect(ctx, x - 15 * u, y - 13 * u, 30 * u, 6 * u, "#e84a5f");
  rect(ctx, x - 13 * u, y - 19 * u, 27 * u, 6 * u, "#4a7cf6");
  rect(ctx, x - 16 * u, y - 25 * u, 31 * u, 6 * u, "#ffd23f");
  rect(ctx, x - 11 * u, y - 30 * u, 23 * u, 5 * u, "#3ec46d");
  rect(ctx, x - 8 * u, y - 11 * u, 3 * u, 3 * u, "#fff8e8");
}

function drawCart(ctx, x, y, s) {
  const u = s;
  rect(ctx, x - 20 * u, y - 8 * u, 40 * u, 7 * u, "#8a94a3");
  rect(ctx, x - 22 * u, y - 20 * u, 44 * u, 6 * u, "#b9c3cd");
  rect(ctx, x - 22 * u, y - 32 * u, 44 * u, 6 * u, "#b9c3cd");
  rect(ctx, x - 20 * u, y - 40 * u, 40 * u, 8 * u, "#d9e1e8");
  rect(ctx, x - 20 * u, y - 32 * u, 3 * u, 24 * u, "#76808c");
  rect(ctx, x + 17 * u, y - 32 * u, 3 * u, 24 * u, "#76808c");
  rect(ctx, x - 6 * u, y - 40 * u, 5 * u, 8 * u, "#e84a5f");
  rect(ctx, x + 2 * u, y - 40 * u, 5 * u, 8 * u, "#3ec46d");
  rect(ctx, x - 22 * u, y - 2 * u, 5 * u, 4 * u, "#3b4552");
  rect(ctx, x + 17 * u, y - 2 * u, 5 * u, 4 * u, "#3b4552");
}

function drawBucket(ctx, x, y, s) {
  const u = s;
  rect(ctx, x - 12 * u, y - 15 * u, 24 * u, 15 * u, "#ffcf4a");
  rect(ctx, x - 14 * u, y - 18 * u, 28 * u, 4 * u, "#e8a92e");
  rect(ctx, x - 12 * u, y - 9 * u, 24 * u, 2 * u, "#f3dc8a");
  rect(ctx, x + 3 * u, y - 42 * u, 3 * u, 27 * u, "#8a5a3c");
  rect(ctx, x + 1 * u, y - 45 * u, 7 * u, 4 * u, "#d9d2bb");
  rect(ctx, x - 4 * u, y - 35 * u, 7 * u, 3 * u, "#b9b2a0");
}

function drawBench(ctx, x, y, s) {
  const u = s;
  rect(ctx, x - 24 * u, y - 16 * u, 48 * u, 5 * u, "#c78b57");
  rect(ctx, x - 24 * u, y - 10 * u, 48 * u, 5 * u, "#b07a4a");
  rect(ctx, x - 24 * u, y - 4 * u, 48 * u, 4 * u, "#9a6639");
  rect(ctx, x - 20 * u, y - 16 * u, 4 * u, 14 * u, "#7d532f");
  rect(ctx, x + 16 * u, y - 16 * u, 4 * u, 14 * u, "#7d532f");
}

function drawCrowd(ctx, x, y, s) {
  const u = s;
  const people = [
    [-16, "#4a7cf6", "#f5c79a"],
    [0, "#e84a5f", "#d9a06c"],
    [16, "#3ec46d", "#ffe0c2"],
  ];
  for (const [dx, shirt, skin] of people) {
    rect(ctx, x + dx * u - 6 * u, y - 22 * u, 12 * u, 22 * u, shirt);
    rect(ctx, x + dx * u - 5 * u, y - 30 * u, 10 * u, 9 * u, skin);
    rect(ctx, x + dx * u - 6 * u, y - 32 * u, 12 * u, 4 * u, "#2b2140");
  }
}

function drawBin(ctx, x, y, s) {
  const u = s;
  rect(ctx, x - 11 * u, y - 28 * u, 22 * u, 28 * u, "#4a7cf6");
  rect(ctx, x - 13 * u, y - 33 * u, 26 * u, 5 * u, "#2c5cc9");
  rect(ctx, x - 9 * u, y - 22 * u, 18 * u, 2 * u, "#6f9cff");
  rect(ctx, x - 9 * u, y - 12 * u, 18 * u, 2 * u, "#6f9cff");
}

function drawPaper(ctx, x, y, s) {
  const u = s;
  rect(ctx, x - 18 * u, y - 4 * u, 36 * u, 4 * u, "#fffdf2");
  rect(ctx, x - 14 * u, y - 8 * u, 28 * u, 4 * u, "#f2eeda");
  rect(ctx, x - 20 * u, y - 11 * u, 14 * u, 3 * u, "#fffdf2");
  rect(ctx, x - 6 * u, y - 13 * u, 16 * u, 3 * u, "#efe9d4");
}

const TYPES = [
  { id: "books", draw: drawBooks },
  { id: "cart", draw: drawCart },
  { id: "bucket", draw: drawBucket },
  { id: "bench", draw: drawBench },
  { id: "crowd", draw: drawCrowd },
  { id: "bin", draw: drawBin },
  { id: "paper", draw: drawPaper },
];

let lastType = -1;

function makeObstacle(lane, d) {
  let t = Math.floor(Math.random() * TYPES.length);
  if (t === lastType && Math.random() < 0.7) t = (t + 1 + Math.floor(Math.random() * (TYPES.length - 1))) % TYPES.length;
  lastType = t;
  return { lanes: [lane], d, type: t, dead: false, seed: Math.random() };
}

function spawnPattern() {
  const hard = Math.min(1, R.t / RUN_SECONDS);
  // obstacles already in the air (this wave and the one behind it)
  const nearby = () =>
    R.obstacles.filter((o) => !o.dead && o.d > 0.6 && o.d < 1.7).map((o) => o.lanes[0]);

  // Never wall off all three lanes at the same moment: reroll until a lane
  // stays free alongside the obstacles that are already arriving.
  let blocked = null;
  for (let attempt = 0; attempt < 8 && !blocked; attempt++) {
    const free = Math.floor(Math.random() * 3);
    const rest = [0, 1, 2].filter((l) => l !== free);
    const blockTwo = Math.random() < 0.22 + 0.2 * hard;
    const pick = blockTwo ? rest : [rest[Math.floor(Math.random() * 2)]];
    if (new Set([...nearby(), ...pick]).size < 3) blocked = pick;
  }
  if (!blocked) return;
  for (const lane of blocked) R.obstacles.push(makeObstacle(lane, 1.02 + Math.random() * 0.05));

  // now and then a second wave further down the hall in a still-open lane
  if (Math.random() < 0.22) {
    const taken = [...nearby(), ...blocked];
    const open = [0, 1, 2].filter((l) => !taken.includes(l));
    if (open.length) {
      const lane = open[Math.floor(Math.random() * open.length)];
      R.obstacles.push(makeObstacle(lane, 1.34));
    }
  }
}

function drawObstacle(ctx, o) {
  const p = proj(o.d, o.lanes[0] - 1);
  if (p.s < 0.1) return;
  const u = p.s;
  ctx.fillStyle = "rgba(30,40,55,.16)";
  ctx.beginPath();
  ctx.ellipse(p.x, p.y + 1, 20 * u, 5 * u, 0, 0, Math.PI * 2);
  ctx.fill();
  TYPES[o.type].draw(ctx, p.x, p.y, u);
}

/* -------------------------------------------------------------------- player */
function drawPlayer(ctx) {
  const lane = R.laneX - 1;
  const p = proj(0, lane);
  const z = 3.6;
  const bob = Math.sin(R.scroll * 34) * 1.8;
  const blink = R.invuln > 0 && Math.floor(R.invuln * 14) % 2 === 0;

  // shadow
  ctx.fillStyle = "rgba(30,40,55,.2)";
  ctx.beginPath();
  ctx.ellipse(p.x, GROUND + 2, 20, 6, 0, 0, Math.PI * 2);
  ctx.fill();

  if (!blink) {
    ctx.save();
    ctx.translate(Math.round(p.x - 8 * z), Math.round(GROUND - 18 * z + bob));
    drawSprite(ctx, ui.look, z, false);
    ctx.restore();
  }

  if (R.letter > 0) {
    const pulse = 1 + Math.sin(R.t * 9) * 0.12;
    ctx.strokeStyle = "#ffd23f";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(p.x, GROUND + 2, 26 * pulse, 9 * pulse, 0, 0, Math.PI * 2);
    ctx.stroke();
    // the medical letter itself, floating above
    const lx = p.x;
    const ly = GROUND - 76 + Math.sin(R.t * 4) * 3;
    rect(ctx, lx - 12, ly, 24, 16, "#fffdf2");
    rect(ctx, lx - 12, ly, 24, 2, "#e0dccb");
    rect(ctx, lx - 2, ly + 5, 4, 8, "#e84a5f");
    rect(ctx, lx - 5, ly + 7, 10, 3, "#e84a5f");
  }

  // dust puffs behind the feet
  if (Math.floor(R.t * 12) % 3 === 0) {
    R.particles.push({
      x: p.x + (Math.random() - 0.5) * 16,
      y: GROUND - Math.random() * 4,
      vx: (Math.random() - 0.5) * 20,
      vy: -20 - Math.random() * 20,
      life: 0.24,
      max: 0.24,
      col: "#efe9da",
      size: 2 + Math.random() * 2,
    });
  }
}

function drawParticles(ctx) {
  for (const p of R.particles) {
    const a = Math.max(0, p.life / p.max);
    ctx.globalAlpha = a;
    rect(ctx, p.x, p.y, p.size, p.size, p.col);
  }
  ctx.globalAlpha = 1;
}

/* ------------------------------------------------------------------- gameplay */
function startRun() {
  R = {
    phase: "run",
    t: 0,
    timeLeft: RUN_SECONDS,
    lives: 3,
    lane: 1,
    laneX: 1,
    obstacles: [],
    particles: [],
    scroll: 0,
    spawnIn: 1.1,
    invuln: 1,
    shake: 0,
    flash: 0,
    letter: 0,
    dodging: 0,
    ended: false,
    won: false,
    gotLetter: false,
    best: loadBest(),
  };
  $("runMenu").classList.add("hide");
  $("runGame").classList.remove("hide");
  $("runEnd").classList.add("hide");
  $("runBanner").classList.add("hide");
  paintHud();
  cancelAnimationFrame(raf);
  last = performance.now();
  raf = requestAnimationFrame(loop);
}

function loop(ts) {
  if (!R) return;
  const dt = Math.min(0.05, Math.max(0, (ts - last) / 1000));
  last = ts;
  if (R.phase === "end") {
    draw();
    raf = 0;
    return;
  }
  update(dt);
  draw();
  raf = requestAnimationFrame(loop);
}

function update(dt) {
  R.t += dt;
  R.shake = Math.max(0, R.shake - dt * 2.4);
  R.flash = Math.max(0, R.flash - dt * 4);
  R.invuln = Math.max(0, R.invuln - dt);

  const speed = 0.44 + 0.24 * Math.min(1, R.t / RUN_SECONDS);
  R.scroll += speed * dt;
  R.speed = speed;

  R.laneX += (R.lane - R.laneX) * Math.min(1, dt * 14);

  if (R.t > 1.4) {
    R.spawnIn -= dt;
    if (R.spawnIn <= 0) {
      spawnPattern();
      R.spawnIn = (1.5 - 0.5 * Math.min(1, R.t / RUN_SECONDS)) * (0.9 + Math.random() * 0.25);
    }
  }

  for (const o of R.obstacles) o.d -= speed * dt;
  R.obstacles = R.obstacles.filter((o) => o.d > -0.3);

  if (R.letter > 0) {
    R.dodging = Math.max(0, R.dodging - dt);
    if (R.dodging === 0) autoDodge();
  }

  collide();

  for (const p of R.particles) {
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += 380 * dt;
    p.life -= dt;
  }
  R.particles = R.particles.filter((p) => p.life > 0);

  if (R.phase === "run") {
    R.timeLeft = Math.max(0, R.timeLeft - dt);
    if (R.timeLeft === 0) {
      if (R.lives === 3) startLetter();
      else finish(true, false);
    }
  } else if (R.phase === "letter") {
    R.letter = Math.max(0, R.letter - dt);
    if (R.letter === 0) finish(true, true);
  }

  paintHud();
}

function collide() {
  if (R.phase === "end") return;
  for (const o of R.obstacles) {
    if (o.dead) continue;
    // once an obstacle is level with the runner it counts as dodged
    if (o.d > 0.12 || o.d < 0) continue;
    // collide on where the runner actually is, so a half-finished lane change
    // that clears the obstacle counts as a clean dodge
    if (Math.abs(R.laneX - o.lanes[0]) >= 0.5) continue;
    if (R.letter > 0) {
      o.dead = true;
      burst(o, "#ffe066", 10);
      continue;
    }
    if (R.invuln > 0) continue;
    o.dead = true;
    burst(o, "#ffd23f", 12);
    hit();
    return;
  }
  R.obstacles = R.obstacles.filter((o) => !o.dead);
}

function hit() {
  R.lives -= 1;
  R.invuln = 1.8;
  R.shake = 0.5;
  R.flash = 0.32;
  showBanner("OUCH! −1 life", 900);
  if (R.lives <= 0) finish(false, false);
}

function startLetter() {
  R.phase = "letter";
  R.letter = LETTER_SECONDS;
  R.gotLetter = true;
  R.shake = 0.25;
  showBanner("🏥 MEDICAL LETTER! 15s of auto-dodge", 2800);
  for (let i = 0; i < 24; i++) {
    R.particles.push({
      x: W / 2 + (Math.random() - 0.5) * 220,
      y: 90 + Math.random() * 120,
      vx: (Math.random() - 0.5) * 90,
      vy: -40 - Math.random() * 90,
      life: 1.4,
      max: 1.4,
      col: ["#ffd23f", "#fff8e8", "#ff8fb1"][i % 3],
      size: 3,
    });
  }
}

function autoDodge() {
  const lane = Math.round(R.laneX);
  const inLane = (l) => R.obstacles.some((o) => !o.dead && o.d < 0.62 && o.d > -0.1 && o.lanes.includes(l));
  if (!inLane(lane)) return;
  const safe = [0, 1, 2].filter((l) => !inLane(l));
  if (!safe.length) return;
  safe.sort((a, b) => Math.abs(a - lane) - Math.abs(b - lane));
  R.lane = safe[0];
  R.dodging = 0.24;
  for (let i = 0; i < 6; i++) {
    R.particles.push({
      x: W / 2 + (R.laneX - 1) * LANE_W + (Math.random() - 0.5) * 40,
      y: GROUND - 40 - Math.random() * 40,
      vx: (Math.random() - 0.5) * 50,
      vy: -50 - Math.random() * 40,
      life: 0.4,
      max: 0.4,
      col: "#ffe066",
      size: 3,
    });
  }
}

function burst(o, color, n) {
  const p = proj(o.d, o.lanes[0] - 1);
  for (let i = 0; i < n; i++) {
    R.particles.push({
      x: p.x + (Math.random() - 0.5) * 24 * p.s,
      y: p.y - Math.random() * 26 * p.s,
      vx: (Math.random() - 0.5) * 130,
      vy: -60 - Math.random() * 90,
      life: 0.5,
      max: 0.5,
      col: color,
      size: 2 + Math.random() * 2,
    });
  }
}

/* --------------------------------------------------------------------- render */
function draw() {
  if (!R) return;
  const ctx = $("runCv").getContext("2d");
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, W, H);
  ctx.imageSmoothingEnabled = false;
  ctx.save();
  if (R.shake > 0) {
    ctx.translate((Math.random() - 0.5) * R.shake * 12, (Math.random() - 0.5) * R.shake * 9);
  }
  drawHall(ctx);
  const sorted = [...R.obstacles].sort((a, b) => b.d - a.d);
  for (const o of sorted) drawObstacle(ctx, o);
  drawPlayer(ctx);
  drawParticles(ctx);
  if (R.flash > 0) {
    ctx.fillStyle = "rgba(232,74,95," + R.flash.toFixed(3) + ")";
    ctx.fillRect(0, 0, W, H);
  }
  ctx.restore();
}

/* ------------------------------------------------------------------------ HUD */
function paintHud() {
  if (!R) return;
  $("runLives").textContent = "❤".repeat(Math.max(0, R.lives)) + "♡".repeat(Math.max(0, 3 - R.lives));
  const fill = $("runTimeFill");
  if (R.phase === "letter") {
    $("runClock").textContent = "LETTER " + R.letter.toFixed(1) + "s";
    fill.style.width = (R.letter / LETTER_SECONDS) * 100 + "%";
    fill.classList.add("gold");
  } else {
    $("runClock").textContent = format(R.timeLeft);
    fill.style.width = (R.timeLeft / RUN_SECONDS) * 100 + "%";
    fill.classList.remove("gold");
  }
}

function showBanner(text, ms) {
  const el = $("runBanner");
  el.textContent = text;
  el.classList.remove("hide");
  clearTimeout(bannerTimer);
  bannerTimer = setTimeout(() => el.classList.add("hide"), ms);
}

function finish(won, withLetter) {
  if (!R || R.phase === "end") return;
  R.phase = "end";
  R.won = won;
  R.gotLetter = withLetter || R.gotLetter;

  const dist = Math.round(R.t * 4);
  const best = loadBest();
  const record = dist > best;
  if (record) saveBest(dist);

  const title = won ? (withLetter ? "🏫 YOU MADE IT TO CLASS!" : "🏫 Made it — but no letter") : "😵 THE HALLWAY WON";
  const note = won
    ? withLetter
      ? "Clean run: 2 minutes, zero hits. The Medical Letter is yours — 15 seconds of automatic dodging."
      : "You reached the lecture hall, but you took a hit, so the nurse kept the letter."
    : "You ran out of lives before the bell. The hallway chaos wins this round.";

  $("runEnd").innerHTML = `
    <div class="run-modal">
      <h2>${title}</h2>
      <p>${note}</p>
      <div class="run-stats">
        <span><b>${format(Math.ceil(R.t))}</b> survived</span>
        <span><b>${dist} m</b> run</span>
        <span><b>${R.lives}</b> ${R.lives === 1 ? "life" : "lives"} left</span>
        <span><b>${Math.max(best, dist)} m</b> best</span>
      </div>
      <p class="run-record ${record ? "" : "hide"}">New record!</p>
      <button class="run-start" id="runAgain">RUN AGAIN</button>
      <button class="run-link" id="runBack">back to campus</button>
    </div>`;
  $("runEnd").classList.remove("hide");
  $("runAgain").onclick = startRun;
  $("runBack").onclick = () => close();
}

/* ----------------------------------------------------------------- input + UI */
function move(dir) {
  if (!R || R.phase === "end") return;
  R.lane = Math.max(0, Math.min(2, R.lane + dir));
}

function onKey(e) {
  if (!R || $("runOverlay").classList.contains("hide")) return;
  if (e.target && (e.target.tagName === "INPUT" || e.target.tagName === "TEXTAREA")) return;
  const k = e.key;
  if (k === "ArrowLeft" || k === "a" || k === "A") {
    move(-1);
    e.preventDefault();
  } else if (k === "ArrowRight" || k === "d" || k === "D") {
    move(1);
    e.preventDefault();
  } else if (k === "Escape") {
    e.preventDefault();
    close();
  }
}

function buildDom() {
  $("runHost").innerHTML = `
    <div id="runOverlay" class="overlay hide">
      <div class="run-shell">
        <section id="runMenu" class="run-pane">
          <h2 class="run-title">College Run</h2>
          <p class="run-tag">The 9 AM lecture starts in two minutes. Run.</p>
          <div class="run-rules">
            <p><b>Dodge</b> the hallway chaos — book piles, trolleys, benches, buckets, groups of seniors. One lane is always free.</p>
            <p><b>Three lives.</b> Every hit costs one. The clock gives you <b>2:00</b> to reach class.</p>
            <p><b>Clean run?</b> Survive the full two minutes without losing a single life and the nurse hands you the <b>Medical Letter</b>: 15 seconds where every obstacle is dodged for you.</p>
            <p><b>Controls:</b> ← → or A / D to switch lanes, swipe on a phone.</p>
          </div>
          <p class="run-best" id="runBest"></p>
          <button class="run-start" id="runStart">START RUN</button>
          <button class="run-link" id="runCancel">back to campus</button>
        </section>

        <section id="runGame" class="run-pane hide">
          <div class="run-hud">
            <span class="run-lives" id="runLives">❤❤❤</span>
            <div class="run-timewrap">
              <div class="run-timebar"><i id="runTimeFill"></i></div>
              <b id="runClock">2:00</b>
            </div>
            <button class="run-mini" id="runFs" aria-label="Toggle fullscreen" title="Toggle fullscreen">⛶</button>
            <button class="run-mini" id="runLeave">leave</button>
          </div>
          <div class="run-stage">
            <canvas id="runCv" width="${W}" height="${H}" aria-label="College hallway runner"></canvas>
            <div id="runBanner" class="run-banner hide"></div>
            <div id="runEnd" class="run-ov hide"></div>
          </div>
          <div class="run-ctl">
            <button id="runLeft" aria-label="Move left">◀</button>
            <span class="run-tip">dodge the hallway</span>
            <button id="runRight" aria-label="Move right">▶</button>
          </div>
        </section>
      </div>
    </div>`;
}

function bind() {
  $("runStart").onclick = () => {
    if (document.body.classList.contains("mobile-ui") && !fullscreenOn()) requestFullscreen();
    startRun();
  };
  $("runCancel").onclick = () => close();
  $("runLeave").onclick = () => close();
  $("runFs").onclick = () => toggleFullscreen();

  $("runLeft").onclick = () => move(-1);
  $("runRight").onclick = () => move(1);

  const cv = $("runCv");
  let sx = 0;
  let sy = 0;
  cv.addEventListener("pointerdown", (e) => {
    sx = e.clientX;
    sy = e.clientY;
  });
  cv.addEventListener("pointerup", (e) => {
    const dx = e.clientX - sx;
    const dy = e.clientY - sy;
    if (Math.abs(dx) > 26 && Math.abs(dx) > Math.abs(dy)) move(dx > 0 ? 1 : -1);
  });

  window.addEventListener("keydown", onKey);
}

function showMenu() {
  $("runMenu").classList.remove("hide");
  $("runGame").classList.add("hide");
  $("runEnd").classList.add("hide");
  const best = loadBest();
  $("runBest").textContent = best ? "Best run: " + best + " m" : "No runs yet — set the record.";
}

function close() {
  cancelAnimationFrame(raf);
  raf = 0;
  R = null;
  clearTimeout(bannerTimer);
  $("runOverlay").classList.add("hide");
  onCloseCb && onCloseCb();
}

/* ------------------------------------------------------------------ public */
export function initCollegeRun({ onOpen, onClose } = {}) {
  onCloseCb = onClose;
  buildDom();
  bind();

  function open(person) {
    ui.name = (person && person.name) || "You";
    ui.look = (person && person.look) || defaultLook("any");
    R = null;
    cancelAnimationFrame(raf);
    raf = 0;
    $("runOverlay").classList.remove("hide");
    showMenu();
    onOpen && onOpen();
  }

  return { open, close, get playing() { return Boolean(R) && !$("runOverlay").classList.contains("hide"); } };
}
