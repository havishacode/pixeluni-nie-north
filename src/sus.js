// Station Sus — a small social deduction game for PixelUni.
// Walk the station, finish tasks, and find the impostor before the crew is gone.
// Bots fill the empty seats; every rule is simulated on this client.
import { fullscreenOn, requestFullscreen, toggleFullscreen } from "./fullscreen.js";
import { drawSprite, defaultLook } from "./pixels.js";

const $ = (id) => document.getElementById(id);

const W = 720;
const H = 432;
const ZOOM = 2;
const VW = 240;
const VH = 144;

const COLORS = ["#e84a5f", "#4a7cf6", "#3ec46d", "#ff8fb1", "#ff9f43", "#ffd23f", "#41d3e0", "#9b6dff"];
const CNAMES = ["Red", "Blue", "Green", "Pink", "Orange", "Yellow", "Cyan", "Violet"];

// rooms, corridor nodes, walkable rectangles (station map)
// Rooms (named areas) and corridors (walkable passages) that form the labyrinth.
const ROOM_RECT = [
  [30, 30, 90, 60],   // 0 Reactor
  [290, 30, 120, 60], // 1 Cafeteria
  [590, 30, 100, 60], // 2 Navigation
  [30, 170, 90, 60],  // 3 Storage
  [290, 170, 120, 70],// 4 Medbay
  [590, 170, 100, 60],// 5 Communications
  [30, 320, 90, 60],  // 6 Electrical
  [590, 320, 100, 60],// 7 Engine
];
const ROOMS = ["Reactor", "Cafeteria", "Navigation", "Storage", "Medbay", "Communications", "Electrical", "Engine"];
const CORRIDORS = [
  // horizontal bands
  [30, 55, 660, 30],   // top band
  [30, 195, 200, 30],  // mid-left
  [280, 195, 120, 30], // mid-center
  [460, 195, 230, 30], // mid-right
  [30, 345, 660, 30],  // bottom band
  // vertical bands (left + right full height, middle ones are broken -> maze)
  [65, 55, 30, 370],   // left full
  [225, 55, 30, 100],  // mid-left upper stub
  [225, 255, 30, 115], // mid-left lower stub
  [385, 55, 30, 100],  // mid-center upper stub
  [385, 255, 30, 115], // mid-center lower stub
  [545, 55, 30, 100],  // mid-right upper stub
  [545, 255, 30, 115], // mid-right lower stub
  [625, 55, 30, 370],  // right full
  // extra winding connectors
  [130, 110, 30, 85],
  [470, 110, 30, 85],
  [130, 255, 30, 90],
  [470, 255, 30, 90],
  [210, 140, 175, 30],
  [410, 140, 135, 30],
  [210, 280, 175, 30],
  [410, 280, 135, 30],
];
const RECT = [...ROOM_RECT, ...CORRIDORS];
// 15 navigation nodes: 5 columns x 3 rows (intersections of the corridor grid).
const NODES = [
  [80, 70], [240, 70], [400, 70], [560, 70], [640, 70],
  [80, 210], [240, 210], [400, 210], [560, 210], [640, 210],
  [80, 360], [240, 360], [400, 360], [560, 360], [640, 360],
];
const EDGES = [
  // horizontal rows
  [0, 1], [1, 2], [2, 3], [3, 4],
  [5, 6], [6, 7], [7, 8], [8, 9],
  [10, 11], [11, 12], [12, 13], [13, 14],
  // vertical full-height sides
  [0, 5], [5, 10], [4, 9], [9, 14],
];
// Candidate task spots around the station. Every shift a random subset is used and
// each spot is given a random mini-game, so no two rounds play the same.
const TASK_SPOTS = [
  { n: "Reactor", x: 60, y: 50, nd: 0 },
  { n: "Reactor", x: 95, y: 75, nd: 0 },
  { n: "Cafeteria", x: 300, y: 45, nd: 2 },
  { n: "Cafeteria", x: 360, y: 75, nd: 2 },
  { n: "Navigation", x: 610, y: 50, nd: 4 },
  { n: "Navigation", x: 640, y: 75, nd: 4 },
  { n: "Storage", x: 60, y: 195, nd: 5 },
  { n: "Storage", x: 95, y: 215, nd: 5 },
  { n: "Medbay", x: 320, y: 195, nd: 7 },
  { n: "Medbay", x: 360, y: 225, nd: 7 },
  { n: "Communications", x: 610, y: 195, nd: 9 },
  { n: "Communications", x: 640, y: 215, nd: 9 },
  { n: "Electrical", x: 60, y: 340, nd: 10 },
  { n: "Electrical", x: 95, y: 365, nd: 10 },
  { n: "Engine", x: 610, y: 340, nd: 14 },
  { n: "Engine", x: 640, y: 365, nd: 14 },
  { n: "corridor", x: 240, y: 70, nd: 1 },
  { n: "corridor", x: 400, y: 210, nd: 7 },
  { n: "corridor", x: 240, y: 360, nd: 11 },
  { n: "corridor", x: 560, y: 210, nd: 8 },
];

const TASK_TYPES = [
  { id: "wires", label: "Fix the wires", tint: "#41d3e0" },
  { id: "code", label: "Enter the code", tint: "#ffe066" },
  { id: "hold", label: "Calibrate the panel", tint: "#ff8fb1" },
  { id: "switches", label: "Reset the breakers", tint: "#ffd23f" },
  { id: "seq", label: "Match the signal", tint: "#9b6dff" },
  { id: "order", label: "Sort the coolant", tint: "#3ec46d" },
  { id: "meter", label: "Align the antenna", tint: "#ff9f43" },
  { id: "riddle", label: "Answer the riddle", tint: "#ff6fae" },
  { id: "math", label: "Solve the equation", tint: "#a78bfa" },
];
const TYPE = Object.fromEntries(TASK_TYPES.map((t) => [t.id, t]));

const RIDDLES = [
  { q: "What has hands but cannot clap?", a: ["clock"] },
  { q: "What gets wetter the more it dries?", a: ["towel"] },
  { q: "What has to be broken before you can use it?", a: ["egg"] },
  { q: "What has a neck but no head?", a: ["bottle"] },
  { q: "What has one eye but cannot see?", a: ["needle"] },
  { q: "What goes up but never comes down?", a: ["age", "your age"] },
  { q: "What has many teeth but cannot bite?", a: ["comb"] },
  { q: "What kind of room has no doors or windows?", a: ["mushroom"] },
  { q: "What has four legs but cannot walk?", a: ["table"] },
  { q: "What can you catch but not throw?", a: ["cold", "a cold"] },
  { q: "What comes down but never goes up?", a: ["rain"] },
  { q: "What has words but never speaks?", a: ["book"] },
  { q: "What has a thumb and four fingers but is not alive?", a: ["glove"] },
  { q: "What runs but never walks?", a: ["water"] },
  { q: "What has ears but cannot hear?", a: ["corn"] },
  { q: "What has lots of keys but can't open a lock?", a: ["piano"] },
  { q: "I have cities but no houses, forests but no trees, rivers but no water. What am I?", a: ["map"] },
  { q: "I speak without a mouth and hear without ears. What am I?", a: ["echo"] },
  { q: "What disappears as soon as you say its name?", a: ["silence"] },
  { q: "What comes at the end of everything?", a: ["g", "the letter g"] },
  { q: "The more you take, the more you leave behind. What are they?", a: ["footsteps"] },
  { q: "I have keys but no locks, space but no room. What am I?", a: ["keyboard"] },
  { q: "Forward I am heavy, but backward I am not. What am I?", a: ["ton"] },
  { q: "I'm not alive but I grow; I need air. What am I?", a: ["fire"] },
  { q: "You see me once in June, twice in November, not at all in May. What am I?", a: ["e", "the letter e"] },
  { q: "What is black when clean and white when dirty?", a: ["chalkboard"] },
  { q: "What gets bigger the more you take away?", a: ["hole"] },
  { q: "I'm light as a feather but the strongest person can't hold me. What am I?", a: ["breath"] },
];

function generateTasks() {
  const spots = shuffle(TASK_SPOTS).slice(0, 10);
  const types = shuffle(TASK_TYPES.map((t) => t.id));
  return spots.map((spot, i) => ({
    id: i, room: spot.n, x: spot.x, y: spot.y, nd: spot.nd, type: types[i % types.length],
  }));
}

const ADJ = NODES.map(() => []);
EDGES.forEach((e) => {
  ADJ[e[0]].push(e[1]);
  ADJ[e[1]].push(e[0]);
});

const pick = (a) => a[Math.floor(Math.random() * a.length)];
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

function shuffle(a) {
  const out = a.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

function shade(hex) {
  const n = parseInt(hex.slice(1), 16);
  return `rgb(${(n >> 16) * 0.68 | 0},${(n >> 8 & 255) * 0.68 | 0},${(n & 255) * 0.68 | 0})`;
}

const walkable = (x, y) => RECT.some((r) => x >= r[0] && x <= r[0] + r[2] && y >= r[1] && y <= r[1] + r[3]);
const canStand = (x, y) => walkable(x - 4, y + 5) && walkable(x + 4, y + 5) && walkable(x - 4, y + 1) && walkable(x + 4, y + 1);
const roomAt = (x, y) => {
  for (let i = 0; i < ROOMS.length; i++) {
    const r = RECT[i];
    if (x >= r[0] && x <= r[0] + r[2] && y >= r[1] && y <= r[1] + r[3]) return ROOMS[i];
  }
  return "the hallway";
};

function pathTo(from, to) {
  const seen = { [from]: true };
  const queue = [[from]];
  while (queue.length) {
    const route = queue.shift();
    const last = route[route.length - 1];
    if (last === to) return route.slice(1);
    for (const next of ADJ[last]) {
      if (seen[next]) continue;
      seen[next] = true;
      queue.push(route.concat(next));
    }
  }
  return [];
}

/* ------------------------------------------------------------------ engine */
let G = null;
const keys = {};

function newGame({ size, impostors, role, me }) {
  const seats = shuffle(COLORS.map((c, i) => i)).slice(0, size);
  const players = seats.map((ci, i) => ({
    i,
    name: i === 0 ? me.name : CNAMES[ci] + " bot",
    col: COLORS[ci],
    look: i === 0 ? me.look || defaultLook("any") : defaultLook(["any", "girl", "boy"][ci % 3]),
    imp: false,
    bot: i > 0,
    alive: true,
    tasks: [],
    x: 0,
    y: 0,
    node: 2,
    mode: "idle",
    path: [],
    t: 1,
    cd: 12 + Math.random() * 10,
    face: 1,
    step: 0,
    tg: null,
    vote: -1,
  }));

  const wantsImp = role === "imp" || (role === "rand" && Math.random() < 0.3);
  const pool = shuffle(players.slice(1).map((p) => p.i));
  if (wantsImp) {
    players[0].imp = true;
    pool.slice(0, Math.max(0, impostors - 1)).forEach((i) => { players[i].imp = true; });
  } else {
    pool.slice(0, impostors).forEach((i) => { players[i].imp = true; });
  }
  players[0].cd = 8;

  G = { phase: "play", players, bodies: [], meet: null, used: false, win: null, taskBar: 0, tasks: generateTasks() };

  // Deal each crewmate their own random hand from this shift's task list.
  const per = size >= 7 ? 5 : 4;
  const spots = G.tasks.map((_, i) => i);
  players.forEach((p) => {
    if (p.imp) return;
    p.tasks = shuffle(spots).slice(0, Math.min(per, spots.length)).map((s) => ({ s, done: false }));
  });
  gather();
  return G;
}

function gather() {
  G.players.forEach((p, i) => {
    const a = (i / G.players.length) * Math.PI * 2;
    p.x = 360 + Math.cos(a) * 36;
    p.y = 210 + Math.sin(a) * 34;
    p.node = 7;
    p.mode = "idle";
    p.path = [];
    p.t = 1 + Math.random() * 2;
  });
}

function progress() {
  let done = 0;
  let total = 0;
  G.players.forEach((p) => {
    if (p.imp) return;
    p.tasks.forEach((t) => {
      if (t.done) { done++; total++; } else if (p.alive) total++;
    });
  });
  return total ? done / total : 1;
}

function checkWin() {
  const imps = G.players.filter((p) => p.alive && p.imp).length;
  const crew = G.players.filter((p) => p.alive && !p.imp).length;
  if (imps === 0) return endGame("crew");
  if (imps >= crew) return endGame("imp");
  if (progress() >= 1) return endGame("crew");
  return null;
}

function endGame(who) {
  G.phase = "end";
  G.win = who;
  return who;
}

function kill(killer, victim, witnesses) {
  victim.alive = false;
  G.bodies.push({ x: victim.x, y: victim.y, of: victim, by: killer, age: 0, wit: witnesses.filter((p) => !p.imp && p.bot) });
  killer.cd = 20;
  checkWin();
}

function botStep(bot, dt) {
  if (bot.imp) bot.cd -= dt;

  if (bot.mode === "walk") {
    const next = bot.path[0];
    if (next === undefined) {
      bot.mode = bot.tg !== null && bot.tg !== undefined ? "work" : "idle";
      bot.t = bot.tg !== null && bot.tg !== undefined ? 2.5 + Math.random() * 2 : 0.4 + Math.random() * 1.6;
      return;
    }
    const tx = NODES[next][0];
    const ty = NODES[next][1];
    const d = Math.hypot(tx - bot.x, ty - bot.y);
    const s = 60 * dt;
    if (d <= s) {
      bot.x = tx;
      bot.y = ty;
      bot.node = next;
      bot.path.shift();
    } else {
      bot.x += ((tx - bot.x) / d) * s;
      bot.y += ((ty - bot.y) / d) * s;
      bot.face = tx > bot.x ? 1 : -1;
      bot.step += dt * 8;
    }
    return;
  }

  bot.t -= dt;
  if (bot.t > 0) return;

  if (bot.mode === "work") {
    const task = bot.tasks.find((t) => t.s === bot.tg && !t.done);
    if (task) task.done = true;
    bot.tg = null;
  }

  const left = bot.tasks.filter((t) => !t.done);
  let goal;
  if (!bot.imp && left.length && Math.random() < 0.85) {
    const task = pick(left);
    bot.tg = task.s;
    goal = G.tasks[task.s].nd;
  } else {
    bot.tg = null;
    goal = Math.floor(Math.random() * NODES.length);
  }
  bot.path = pathTo(bot.node, goal);
  bot.mode = "walk";

  if (bot.imp && bot.cd <= 0) {
    const target = G.players.filter((p) => p.alive && !p.imp && dist(p, bot) < 20)[0];
    if (target) {
      const seen = G.players.filter((p) => p.alive && !p.imp && p !== target && dist(p, bot) < 75);
      if (!seen.length) kill(bot, target, seen);
    }
  }
}

function step(dt) {
  if (!G) return;
  const me = G.players[0];

  if (G.phase === "play") {
    if (me.alive) {
      const vx = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
      const vy = (keys.down ? 1 : 0) - (keys.up ? 1 : 0);
      if (vx || vy) {
        const m = Math.hypot(vx, vy);
        const s = 75 * dt;
        if (vx) me.face = vx > 0 ? 1 : -1;
        const nx = me.x + (vx / m) * s;
        const ny = me.y + (vy / m) * s;
        if (canStand(nx, me.y)) me.x = nx;
        if (canStand(me.x, ny)) me.y = ny;
        me.step += dt * 8;
      }
      if (me.imp && me.cd > 0) me.cd -= dt;
    }

    G.players.forEach((p) => {
      if (p.bot && p.alive) botStep(p, dt);
    });

    G.bodies.forEach((b) => { b.age += dt; });

    // a bot that finds a body calls a meeting
    for (const body of G.bodies) {
      const finder = G.players.filter((p) => p.bot && p.alive && !p.imp && dist(p, body) < 45)[0];
      if (finder) { openMeeting(finder, body); return; }
      if (body.age > 30) {
        const late = G.players.filter((p) => p.bot && p.alive && !p.imp);
        if (late.length) { openMeeting(pick(late), body); return; }
      }
    }

    if (progress() >= 1) checkWin();
  } else if (G.phase === "meet") {
    G.meet.left -= dt;
    if (G.meet.left <= 0) closeMeeting();
  }
}

/* ------------------------------------------------------------------ meeting */
function openMeeting(caller, body) {
  if (!G || G.phase === "meet" || G.phase === "end") return;
  G.phase = "meet";
  $("susMeet").dataset.key = "";
  $("susMeet").classList.remove("hide");
  G.bodies = [];
  const alive = G.players.filter((p) => p.alive);
  const room = body ? roomAt(body.x, body.y) : "";
  const head = body
    ? `💀 ${caller.name} found ${body.of.name} in ${room}!`
    : `🚨 ${caller.name} called an emergency meeting!`;

  const bots = shuffle(alive.filter((p) => p.bot));
  const lines = bots.map((bot) => {
    const others = alive.filter((p) => p !== bot && !(bot.imp && p.imp));
    let target = null;
    const witnessed = body && body.wit.includes(bot);
    if (bot.imp) target = body || Math.random() < 0.4 ? pick(others) : null;
    else if (witnessed && body && body.by) target = body.by;
    else if (body && Math.random() < 0.7) target = others.slice().sort((a, b) => dist(a, body) - dist(b, body))[0];
    else if (!body && Math.random() < 0.2) target = pick(others);
    bot.vote = target ? target.i : -1;

    let text;
    if (target) {
      if (bot.imp) text = `${target.name} was acting weird around ${room || "the halls"}!`;
      else if (witnessed) text = `I SAW ${target.name} do it!`;
      else text = `${target.name} was closest to the body. Sus.`;
    } else {
      text = `I was doing tasks in ${roomAt(bot.x, bot.y)}. Not me!`;
    }
    return { bot, text };
  });

  G.meet = { head, caller, lines, left: 22, voted: false, vote: -1, result: null, timer: 0 };
}

function closeMeeting() {
  const meet = G.meet;
  if (!meet || meet.result) return;
  const alive = G.players.filter((p) => p.alive);
  const counts = {};
  let skip = 0;
  alive.forEach((p) => {
    const v = p.i === 0 ? meet.vote : p.vote;
    if (v === null || v === undefined || v < 0) skip++;
    else counts[v] = (counts[v] || 0) + 1;
  });
  const ids = Object.keys(counts).sort((a, b) => counts[b] - counts[a]);
  const top = ids.length ? counts[ids[0]] : 0;
  const tie = ids.length > 1 && counts[ids[1]] === top;
  const ejected = ids.length && top > skip && !tie ? G.players[+ids[0]] : null;

  meet.result = {
    counts: ids.map((i) => ({ name: G.players[+i].name, n: counts[i] })),
    skip,
    ejected: ejected ? { name: ejected.name, imp: ejected.imp } : null,
  };
  if (ejected) ejected.alive = false;
  G.players.forEach((p) => { if (p.imp) p.cd = Math.max(p.cd, 10); });
  checkWin();
  renderMeeting();
}

function continueAfterMeeting() {
  if (!G) return;
  $("susMeet").classList.add("hide");
  $("susMeet").dataset.key = "";
  if (G.win) return finish();
  G.meet = null;
  G.phase = "play";
  gather();
  G.players[0].x = 360;
  G.players[0].y = 210;
  renderTasks();
}

/* ------------------------------------------------------------------ tasks */
let taskCleanup = [];

function runCleanup() {
  taskCleanup.forEach((fn) => { try { fn(); } catch (e) { /* noop */ } });
  taskCleanup = [];
}

const shake = (body) => {
  body.classList.remove("shake");
  void body.offsetWidth;
  body.classList.add("shake");
};

// Seven mini-games. Each takes the task body element and a done callback.
const TASK_UI = {
  wires(body, done) {
    const palette = ["#e84a5f", "#4a7cf6", "#ffd23f", "#3ec46d"];
    const left = shuffle([0, 1, 2, 3]);
    const right = shuffle([0, 1, 2, 3]);
    let selected = null;
    let fixed = 0;
    body.innerHTML = `<p>Connect each wire on the left to the same colour on the right.</p>
      <div class="sus-wires"><div>${left.map((i) => `<button class="sus-wire" data-l="${i}" style="background:${palette[i]}"></button>`).join("")}</div>
      <div>${right.map((i) => `<button class="sus-wire" data-r="${i}" style="background:${palette[i]}"></button>`).join("")}</div></div>
      <p class="sus-hint">4 wires to fix</p>`;
    const hint = body.querySelector(".sus-hint");
    body.onclick = (e) => {
      const btn = e.target.closest("button");
      if (!btn || btn.disabled) return;
      if (btn.dataset.l !== undefined) {
        selected = +btn.dataset.l;
        body.querySelectorAll("[data-l]").forEach((x) => x.classList.toggle("sel", x === btn));
      } else if (selected !== null && +btn.dataset.r === selected) {
        body.querySelector(`[data-l="${selected}"]`).disabled = true;
        btn.disabled = true;
        btn.classList.add("ok");
        selected = null;
        fixed++;
        if (fixed === left.length) return done();
        if (hint) hint.textContent = `${left.length - fixed} wires to fix`;
      } else {
        selected = null;
        body.querySelectorAll("[data-l]").forEach((x) => x.classList.remove("sel"));
        shake(body);
      }
    };
  },

  code(body, done) {
    const code = String(1000 + Math.floor(Math.random() * 9000));
    let typed = "";
    body.innerHTML = `<p>Memorise the code — it fades in 4 seconds.</p>
      <p class="sus-code" id="susCode">${code}</p>
      <div class="sus-disp" id="susDisp">----</div>
      <div class="sus-keypad">${[1, 2, 3, 4, 5, 6, 7, 8, 9, "C", 0].map((k) => `<button data-k="${k}">${k}</button>`).join("")}</div>`;
    const codeEl = $("susCode");
    taskCleanup.push(setTimeout(() => { if (codeEl) codeEl.textContent = "· · · ·"; }, 4000));
    body.onclick = (e) => {
      const btn = e.target.closest("button");
      if (!btn) return;
      const v = btn.dataset.k;
      if (v === "C") typed = "";
      else if (typed.length < 4) typed += v;
      $("susDisp").textContent = (typed + "----").slice(0, 4);
      if (typed.length === 4) {
        if (typed === code) done();
        else {
          typed = "";
          $("susDisp").textContent = "WRONG";
          taskCleanup.push(setTimeout(() => { const d = $("susDisp"); if (d) d.textContent = "----"; }, 700));
        }
      }
    };
  },

  hold(body, done) {
    body.innerHTML = `<p>Press and hold until the bar is full — don't let go early!</p>
      <div class="sus-hold"><i id="susHoldFill"></i></div>
      <button class="go sus-big" id="susHold">HOLD</button>`;
    let amount = 0;
    let timer = null;
    const fill = $("susHoldFill");
    const stop = () => {
      clearInterval(timer);
      timer = null;
      amount = 0;
      if (fill) fill.style.width = "0";
    };
    taskCleanup.push(stop);
    const button = $("susHold");
    button.onpointerdown = () => {
      if (timer) return;
      timer = setInterval(() => {
        amount += 45;
        if (fill) fill.style.width = Math.min(100, amount / 30) + "%";
        if (amount >= 3000) {
          clearInterval(timer);
          timer = null;
          if (fill) fill.style.width = "100%";
          done();
        }
      }, 50);
    };
    ["pointerup", "pointerleave", "pointercancel"].forEach((ev) => button.addEventListener(ev, stop));
  },

  switches(body, done) {
    const n = 6;
    const on = Array.from({ length: n }, () => Math.random() < 0.5);
    on[n - 1] = false;
    body.innerHTML = `<p>Flip every breaker to ONLINE.</p>
      <div class="sus-switches">${on.map((v, i) => `<button class="sus-sw ${v ? "on" : ""}" data-s="${i}">${v ? "ON" : "OFF"}</button>`).join("")}</div>
      <p class="sus-hint">Tap a breaker to flip it</p>`;
    body.onclick = (e) => {
      const b = e.target.closest("[data-s]");
      if (!b) return;
      const i = +b.dataset.s;
      on[i] = !on[i];
      b.classList.toggle("on", on[i]);
      b.textContent = on[i] ? "ON" : "OFF";
      if (on.every(Boolean)) done();
    };
  },

  seq(body, done) {
    const cols = ["#e84a5f", "#4a7cf6", "#3ec46d", "#ffd23f"];
    const seq = Array.from({ length: 4 }, () => Math.floor(Math.random() * 4));
    let input = [];
    let locked = true;
    body.innerHTML = `<p>Watch the four signals, then tap them back in the same order.</p>
      <div class="sus-seq">${cols.map((c, i) => `<button class="sus-seqbtn" data-p="${i}" style="--c:${c}"></button>`).join("")}</div>
      <p class="sus-hint" id="susSeqMsg">Watch…</p>`;
    const msg = $("susSeqMsg");
    const flash = (i) => {
      const b = body.querySelector(`[data-p="${i}"]`);
      if (!b) return;
      b.classList.add("lit");
      setTimeout(() => b.classList.remove("lit"), 280);
    };
    const play = () => {
      locked = true;
      input = [];
      if (msg) msg.textContent = "Watch…";
      seq.forEach((i, k) => taskCleanup.push(setTimeout(() => flash(i), 500 + k * 620)));
      taskCleanup.push(setTimeout(() => { locked = false; if (msg) msg.textContent = "Your turn"; }, 500 + seq.length * 620));
    };
    play();
    body.onclick = (e) => {
      const b = e.target.closest("[data-p]");
      if (!b || locked) return;
      const i = +b.dataset.p;
      flash(i);
      input.push(i);
      if (input[input.length - 1] !== seq[input.length - 1]) {
        shake(body);
        play();
      } else if (input.length === seq.length) {
        done();
      }
    };
  },

  order(body, done) {
    const n = 6;
    const nums = shuffle(Array.from({ length: n }, (_, i) => i + 1));
    let next = 1;
    body.innerHTML = `<p>Tap the coolant canisters in order, 1 → ${n}.</p>
      <div class="sus-order">${nums.map((v) => `<button data-o="${v}">${v}</button>`).join("")}</div>
      <p class="sus-hint">Wrong order resets nothing — just try again</p>`;
    body.onclick = (e) => {
      const b = e.target.closest("[data-o]");
      if (!b || b.disabled) return;
      if (+b.dataset.o === next) {
        b.disabled = true;
        b.classList.add("ok");
        next++;
        if (next > n) done();
      } else {
        shake(body);
      }
    };
  },

  meter(body, done) {
    let hits = 0;
    const zoneW = 20;
    let zoneA = 15 + Math.random() * 50;
    body.innerHTML = `<p>Stop the needle inside the green zone. Two hits to lock it.</p>
      <div class="sus-meter"><i class="sus-zone" id="susZone"></i><i class="sus-needle" id="susNeedle"></i></div>
      <button class="sus-big" id="susStop">STOP</button>
      <p class="sus-hint" id="susMeterMsg">Hit 1 of 2</p>`;
    const zone = $("susZone");
    const needle = $("susNeedle");
    const msg = $("susMeterMsg");
    const placeZone = () => { if (zone) { zone.style.left = zoneA + "%"; zone.style.width = zoneW + "%"; } };
    placeZone();
    let pos = 0;
    let dir = 1;
    const tick = setInterval(() => {
      pos += dir * 2.2;
      if (pos >= 100) { pos = 100; dir = -1; } else if (pos <= 0) { pos = 0; dir = 1; }
      if (needle) needle.style.left = pos + "%";
    }, 16);
    taskCleanup.push(() => clearInterval(tick));
    $("susStop").onclick = () => {
      if (pos >= zoneA && pos <= zoneA + zoneW) {
        hits++;
        if (hits === 2) { done(); return; }
        if (msg) msg.textContent = "Hit 2 of 2";
        zoneA = 10 + Math.random() * 60;
        placeZone();
      } else {
        shake(body);
      }
    };
  },

  riddle(body, done) {
    const bank = RIDDLES;
    const r = pick(bank);
    let typed = "";
    body.innerHTML = `<p class="sus-riddle-q">${escapeHtml(r.q)}</p>
      <p class="sus-hint">Type your answer (lowercase ok).</p>
      <div class="sus-disp" id="susDisp">_</div>
      <div class="sus-keypad sus-keypad-text"><input id="susAns" type="text" maxlength="24" placeholder="your answer" autocomplete="off"></div>
      <button class="go sus-big" id="susAnsGo">SUBMIT</button>`;
    const inp = $("susAns");
    const disp = $("susDisp");
    const check = () => {
      const v = (inp.value || "").trim().toLowerCase();
      if (!v) return;
      const ok = r.a.some((ans) => ans.toLowerCase() === v);
      if (ok) done();
      else {
        shake(body);
        if (disp) disp.textContent = "WRONG — try again";
        taskCleanup.push(setTimeout(() => { if (disp) disp.textContent = "_"; }, 900));
      }
    };
    $("susAnsGo").onclick = check;
    inp.addEventListener("keydown", (e) => { if (e.key === "Enter") { check(); e.preventDefault(); } });
    taskCleanup.push(setTimeout(() => { if (inp) inp.focus(); }, 50));
  },

  math(body, done) {
    const ops = ["+", "-", "*"];
    const op = pick(ops);
    let a = 2 + Math.floor(Math.random() * 12);
    let b = 2 + Math.floor(Math.random() * 12);
    if (op === "-") { if (b > a) [a, b] = [b, a]; }
    const ans = op === "+" ? a + b : op === "-" ? a - b : a * b;
    body.innerHTML = `<p>Solve the equation.</p>
      <p class="sus-code" id="susCode">${a} ${op === "*" ? "×" : op} ${b} = ?</p>
      <div class="sus-disp" id="susDisp">----</div>
      <div class="sus-keypad">${[1, 2, 3, 4, 5, 6, 7, 8, 9, "C", 0].map((k) => `<button data-k="${k}">${k}</button>`).join("")}</div>`;
    let typed = "";
    body.onclick = (e) => {
      const btn = e.target.closest("button");
      if (!btn) return;
      const v = btn.dataset.k;
      if (v === "C") typed = "";
      else if (typed.length < 4) typed += v;
      $("susDisp").textContent = (typed || "----").padEnd(4, "-").slice(0, 4);
      if (typed.length >= String(ans).length && typed.length <= 4) {
        if (+typed === ans) done();
        else if (typed.length === String(ans).length) {
          typed = "";
          $("susDisp").textContent = "WRONG";
          taskCleanup.push(setTimeout(() => { const d = $("susDisp"); if (d) d.textContent = "----"; }, 700));
        }
      }
    };
  },
};

function openTask(index) {
  const task = G.tasks[index];
  const box = $("susTask");
  box.classList.remove("hide");
  G.paused = true;
  runCleanup();
  box.innerHTML = `<div class="sus-modal"><div class="sus-modal-head"><b>${task.room}: ${TYPE[task.type].label}</b><button class="sus-x" data-close>✕</button></div><div id="susTaskBody"></div></div>`;
  box.querySelector("[data-close]").onclick = closeTask;
  const body = $("susTaskBody");

  const done = () => {
    const mine = G.players[0].tasks.find((t) => t.s === index);
    if (mine) mine.done = true;
    closeTask();
    renderTasks();
    toast(`✔ ${task.room} task done`);
    checkWin();
  };

  TASK_UI[task.type](body, done);
}

function closeTask() {
  runCleanup();
  $("susTask").classList.add("hide");
  if (G) G.paused = false;
}

/* ------------------------------------------------------------------ drawing */
let mapCanvas = null;

function buildMap() {
  const map = document.createElement("canvas");
  map.width = W;
  map.height = H;
  const c = map.getContext("2d");
  c.fillStyle = "#070918";
  c.fillRect(0, 0, W, H);
  for (let i = 0; i < 260; i++) {
    c.fillStyle = i % 5 ? "#2a2f66" : "#8a8fe0";
    c.fillRect(Math.random() * W | 0, Math.random() * H | 0, 1, 1);
  }
  // corridors
  CORRIDORS.forEach((r) => {
    c.fillStyle = "#141a3a";
    c.fillRect(r[0] - 3, r[1] - 3, r[2] + 6, r[3] + 6);
    c.fillStyle = "#3a4370";
    c.fillRect(r[0] - 3, r[1] - 3, r[2] + 6, 2);
  });
  CORRIDORS.forEach((r) => {
    for (let x = 0; x < r[2]; x += 10) {
      for (let y = 0; y < r[3]; y += 10) {
        c.fillStyle = ((x + y) / 10) % 2 ? "#2f3760" : "#2a3258";
        c.fillRect(r[0] + x, r[1] + y, Math.min(10, r[2] - x), Math.min(10, r[3] - y));
      }
    }
  });
  // rooms
  ROOM_RECT.forEach((r) => {
    c.fillStyle = "#1d2347";
    c.fillRect(r[0] - 4, r[1] - 4, r[2] + 8, r[3] + 8);
    c.fillStyle = "#5b66a8";
    c.fillRect(r[0] - 4, r[1] - 4, r[2] + 8, 2);
    for (let x = 0; x < r[2]; x += 10) {
      for (let y = 0; y < r[3]; y += 10) {
        c.fillStyle = ((x + y) / 10) % 2 ? "#46527f" : "#3f4b77";
        c.fillRect(r[0] + x, r[1] + y, Math.min(10, r[2] - x), Math.min(10, r[3] - y));
      }
    }
  });
  c.font = "bold 6px monospace";
  c.fillStyle = "#9fa6e8";
  ROOMS.forEach((name, i) => c.fillText(name.toUpperCase(), ROOM_RECT[i][0] + 3, ROOM_RECT[i][1] + ROOM_RECT[i][3] - 3));
  // emergency button marker
  c.fillStyle = "#2a2f66";
  c.beginPath();
  c.arc(360, 70, 11, 0, 6.3);
  c.fill();
  c.fillStyle = "#ff5d73";
  c.fillRect(358, 68, 4, 4);
  return map;
}

function draw() {
  const canvas = $("susCv");
  if (!canvas || !G) return;
  const ctx = canvas.getContext("2d");
  ctx.imageSmoothingEnabled = false;
  const me = G.players[0];
  const camX = Math.max(0, Math.min(W - VW, me.x - VW / 2));
  const camY = Math.max(0, Math.min(H - VH, me.y - VH / 2));

  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = "#05061a";
  ctx.fillRect(0, 0, W, H);
  ctx.setTransform(ZOOM, 0, 0, ZOOM, -camX * ZOOM, -camY * ZOOM);
  ctx.drawImage(mapCanvas, 0, 0);

  G.tasks.forEach((task) => {
    const tint = TYPE[task.type].tint;
    ctx.fillStyle = "#222850";
    ctx.fillRect(task.x - 7, task.y - 6, 14, 11);
    ctx.fillStyle = tint;
    ctx.fillRect(task.x - 5, task.y - 4, 10, 5);
    ctx.fillStyle = "#05061a";
    ctx.fillRect(task.x - 2, task.y - 3, 4, 3);
  });

  if (!me.imp) {
    me.tasks.forEach((t) => {
      if (t.done) return;
      const spot = G.tasks[t.s];
      ctx.fillStyle = "#ffe066";
      ctx.font = "bold 9px monospace";
      ctx.textAlign = "center";
      ctx.fillText("!", spot.x, spot.y - 9 + Math.sin(performance.now() / 200) * 2);
    });
  }

  G.bodies.forEach((b) => {
    ctx.fillStyle = b.of.col;
    ctx.fillRect(b.x - 6, b.y, 12, 5);
    ctx.fillStyle = shade(b.of.col);
    ctx.fillRect(b.x - 6, b.y + 4, 12, 1);
    ctx.fillStyle = "#fff";
    ctx.fillRect(b.x + 2, b.y - 3, 2, 4);
  });

  const range = (me.imp ? 125 : 90) * (me.alive ? 1 : 9);
  const order = G.players.filter((p) => p.alive || p === me).sort((a, b) => a.y - b.y);
  order.forEach((p) => {
    if (p !== me && dist(p, me) > range * 1.05) return;
    ctx.save();
    ctx.translate(Math.round(p.x - 8), Math.round(p.y - 18));
    ctx.globalAlpha = p.alive ? 1 : 0.5;
    drawSprite(ctx, p.look || defaultLook("any"), 1, p.face < 0);
    ctx.restore();
    ctx.font = "bold 5px monospace";
    ctx.textAlign = "center";
    ctx.fillStyle = me.imp && p.imp && p !== me ? "#ff5d73" : "#fff";
    ctx.fillText(p === me ? "▼ YOU" : p.name, p.x, p.y - 22);
  });

  ctx.setTransform(1, 0, 0, 1, 0, 0);
  if (me.alive) {
    const px = (me.x - camX) * ZOOM;
    const py = (me.y - camY) * ZOOM;
    const grad = ctx.createRadialGradient(px, py, range * 0.35, px, py, (range * ZOOM) / 1.2);
    grad.addColorStop(0, "rgba(5,6,26,0)");
    grad.addColorStop(1, "rgba(5,6,26,.95)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);
  }
}

/* ------------------------------------------------------------------ screens */
let ui = null;

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

function toast(text, ms = 2200) {
  const box = $("susToast");
  if (!box) return;
  box.textContent = text;
  box.classList.remove("hide");
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => box.classList.add("hide"), ms);
}

function renderTasks() {
  const list = $("susTasks");
  if (!list || !G) return;
  const me = G.players[0];
  if (me.imp) {
    list.innerHTML = `<span class="sus-task-note">Fake a task. Find a crewmate alone, then press KILL.</span>`;
    return;
  }
  list.innerHTML = me.tasks
    .map((t) => {
      const task = G.tasks[t.s];
      return `<span class="${t.done ? "done" : ""}">${t.done ? "✔" : "📍"} ${task.room}: ${TYPE[task.type].label}</span>`;
    })
    .join("");
}

function renderHud() {
  if (!G) return;
  const me = G.players[0];
  $("susRole").innerHTML = me.imp
    ? `<span style="color:#ff5d73">IMPOSTOR</span>`
    : `<span style="color:#41d3e0">CREWMATE</span>`;
  const pct = Math.round(progress() * 100);
  $("susBar").style.width = pct + "%";
  $("susPct").textContent = pct + "%";

  let use = null;
  let report = false;
  let killTarget = null;
  if (G.phase === "play" && me.alive) {
    if (!me.imp) {
      me.tasks.forEach((t) => {
        const spot = G.tasks[t.s];
        if (!t.done && Math.hypot(me.x - spot.x, me.y + 3 - spot.y) < 22) use = { task: t.s };
      });
    }
    if (!G.used && Math.hypot(me.x - 360, me.y - 70) < 24) use = { meeting: true };
    G.bodies.forEach((b) => { if (dist(me, b) < 30) report = true; });
    if (me.imp) {
      G.players.forEach((p) => {
        if (p.alive && !p.imp && dist(p, me) < 26) killTarget = p;
      });
    }
  }

  ui.currentUse = use;
  ui.currentReport = report;
  ui.currentKill = killTarget;

  $("susUse").disabled = !use;
  $("susUse").textContent = use && use.meeting ? "🚨 MEETING" : "USE";
  $("susReport").disabled = !report;
  $("susKill").classList.toggle("hide", !me.imp);
  $("susKill").disabled = !(killTarget && me.cd <= 0);
  $("susKill").textContent = me.cd > 0 ? `KILL (${Math.ceil(me.cd)})` : "KILL";
}

function renderMeeting() {
  if (!G || !G.meet) return;
  const meet = G.meet;
  const box = $("susMeet");
  box.classList.remove("hide");
  const key = meet.result ? "result" : meet.voted ? "voted" : "open";
  if (box.dataset.key === key) return;
  box.dataset.key = key;

  if (meet.result) {
    const r = meet.result;
    box.innerHTML = `<div class="sus-modal sus-vote-result">
      <h2>VOTES</h2>
      ${r.counts.map((c) => `<p>${escapeHtml(c.name)}: ${c.n}</p>`).join("")}
      <p>Skipped: ${r.skip}</p>
      <h3>${r.ejected ? escapeHtml(r.ejected.name) + " was ejected" : "No one was ejected"}</h3>
      ${r.ejected ? `<p>${escapeHtml(r.ejected.name)} was ${r.ejected.imp ? "an IMPOSTOR!" : "NOT an impostor."}</p>` : ""}
      <button class="go sus-big" id="susCont">Continue</button>
    </div>`;
    $("susCont").onclick = () => continueAfterMeeting();
    return;
  }

  const alive = G.players.filter((p) => p.alive);
  box.innerHTML = `<div class="sus-modal">
    <h2>${escapeHtml(meet.head)}</h2>
    <div class="sus-chat" id="susChat"></div>
    <div class="sus-votes">
      ${alive.map((p) => `<button class="sus-vote" data-v="${p.i}">${p.i === 0 ? "YOU" : escapeHtml(p.name)}</button>`).join("")}
    </div>
    <div class="sus-vote-foot"><small id="susLeft">Voting ends in ${Math.ceil(meet.left)}s</small><button id="susSkip">Skip vote</button></div>
  </div>`;

  const chat = $("susChat");
  meet.lines.forEach((line, i) => {
    setTimeout(() => {
      if (!G || !G.meet || G.meet !== meet) return;
      const p = document.createElement("p");
      p.innerHTML = `<b style="color:${line.bot.col}">${escapeHtml(line.bot.name)}:</b> ${escapeHtml(line.text)}`;
      chat.appendChild(p);
      chat.scrollTop = chat.scrollHeight;
    }, 1300 * (i + 1));
  });

  if (!G.players[0].alive) {
    box.querySelectorAll(".sus-vote").forEach((b) => { b.disabled = true; });
    const skip = $("susSkip");
    if (skip) skip.disabled = true;
    setTimeout(() => { if (G && G.meet === meet && !meet.result) closeMeeting(); }, 1300 * meet.lines.length + 3000);
  }

  const cast = (vote) => {
    if (meet.voted) return;
    meet.voted = true;
    meet.vote = vote;
    box.querySelectorAll(".sus-vote").forEach((b) => { b.disabled = true; });
    $("susSkip").disabled = true;
    toast("Vote cast", 1200);
    setTimeout(() => { if (G && G.meet === meet) closeMeeting(); }, 1800);
  };
  box.querySelectorAll(".sus-vote").forEach((btn) => {
    btn.onclick = () => cast(+btn.dataset.v);
  });
  $("susSkip").onclick = () => cast(-1);
}

function finish() {
  const box = $("susEnd");
  box.classList.remove("hide");
  const me = G.players[0];
  const won = (G.win === "crew") !== me.imp;
  box.innerHTML = `<div class="sus-modal sus-end">
    <h2 style="color:${won ? "#2fbf71" : "#ff5d73"}">${won ? "VICTORY" : "DEFEAT"}</h2>
    <p>${G.win === "crew" ? "The crew saved the station!" : "The impostors took over the station!"}</p>
    <div class="sus-roster">
      ${G.players.map((p) => `<div class="sus-roster-row"><b style="color:${p.col}">${escapeHtml(p.name)}</b><em>${p.imp ? "🔪 impostor" : "🧑‍🚀 crew"}</em></div>`).join("")}
    </div>
    <button class="go sus-big" id="susAgain">Play again</button>
  </div>`;
  $("susAgain").onclick = () => {
    box.classList.add("hide");
    showMenu();
  };
}

function showMenu() {
  G = null;
  $("susGame").classList.add("hide");
  $("susMenu").classList.remove("hide");
  $("susMeet").classList.add("hide");
  $("susTask").classList.add("hide");
  $("susEnd").classList.add("hide");
  $("susHelp").classList.add("hide");
}

function startGame() {
  const size = ui.opt.size;
  const impostors = ui.opt.imps;
  cancelAnimationFrame(raf);
  $("susMeet").dataset.key = "";
  $("susMeet").classList.add("hide");
  $("susTask").classList.add("hide");
  $("susMenu").classList.add("hide");
  $("susGame").classList.remove("hide");
  $("susEnd").classList.add("hide");
  newGame({ size, impostors, role: ui.opt.role, me: ui.person });
  $("susKill").dataset.imp = G.players[0].imp ? "1" : "";
  renderTasks();
  renderHud();
  draw();
  const me = G.players[0];
  toast(
    me.imp
      ? `You are an IMPOSTOR${G.players.filter((p) => p.imp && p !== me).length ? ". Partner: " + G.players.filter((p) => p.imp && p !== me).map((p) => p.name).join(", ") : ""}. Get them alone.`
      : "You are a CREWMATE. Finish tasks and find the impostor.",
    4500
  );
  last = performance.now();
  loop(last);
}

let raf = 0;
let last = 0;

function loop(ts) {
  const dt = Math.min(0.05, (ts - last) / 1000 || 0);
  last = ts;
  if (!G) return;
  if (G.phase === "play" && !G.paused) step(dt);
  draw();
  renderHud();
  if (G.phase === "meet") {
    renderMeeting();
    const left = $("susLeft");
    if (left) left.textContent = `Voting ends in ${Math.ceil(Math.max(0, G.meet.left))}s`;
  }
  if (G.phase === "end" && !G.meet && $("susEnd").classList.contains("hide")) finish();
  raf = requestAnimationFrame(loop);
}

/* ------------------------------------------------------------------ input */
const KEYMAP = { ArrowLeft: "left", a: "left", ArrowRight: "right", d: "right", ArrowUp: "up", w: "up", ArrowDown: "down", s: "down" };

function use() {
  if (!G || G.phase !== "play" || !ui.currentUse) return;
  if (ui.currentUse.meeting) {
    G.used = true;
    closeTask();
    openMeeting(G.players[0], null);
  } else {
    openTask(ui.currentUse.task);
  }
}

function report() {
  if (!G || G.phase !== "play" || !ui.currentReport) return;
  openMeeting(G.players[0], null);
}

function attack() {
  if (!G) return;
  const me = G.players[0];
  const target = ui.currentKill;
  if (G.phase !== "play" || !target || me.cd > 0) return;
  const seen = G.players.filter((p) => p.alive && !p.imp && p !== target && dist(p, me) < 75);
  me.x = target.x;
  me.y = target.y;
  kill(me, target, seen);
  me.cd = 18;
}

function onKey(e) {
  if (!G || $("susOverlay").classList.contains("hide")) return;
  const key = KEYMAP[e.key] || KEYMAP[String(e.key).toLowerCase()];
  if (key) {
    keys[key] = true;
    e.preventDefault();
    return;
  }
  const lower = String(e.key).toLowerCase();
  if (tryTarget(e.target)) return;
  if (lower === "e" || e.key === " ") { use(); e.preventDefault(); }
  if (lower === "r") report();
  if (lower === "q") attack();
}

const tryTarget = (el) => el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA");

function onKeyUp(e) {
  const key = KEYMAP[e.key] || KEYMAP[String(e.key).toLowerCase()];
  if (key) keys[key] = false;
}

/* ------------------------------------------------------------------ markup */
function buildDom() {
  const host = $("susHost");
  host.innerHTML = `
    <div id="susOverlay" class="overlay hide">
      <div class="sus-shell">
        <section id="susMenu" class="sus-pane">
          <h2 class="sus-title">Station Sus</h2>
          <p class="sus-tag">Someone aboard is not who they seem.</p>
          <div class="sus-rules">
            <p><b>Crewmates</b> win by finishing every task, or by voting out all impostors.</p>
            <p><b>Impostors</b> win by eliminating the crew. Kill only when nobody can see you — witnesses will report it.</p>
            <p><b>Dead?</b> You keep playing as a ghost: finish tasks, watch the vote.</p>
            <p><b>Tasks</b> are dealt fresh every shift: 10 stations across a labyrinth map, 9 mini-games (wires, codes, riddles, maths, signals…), a different hand for every pal.</p>
          </div>
          <div class="sus-opt">
            <span class="sus-opt-label">Crew size</span>
            <div class="sus-choice" id="susSize">
              <button data-v="5" data-i="1">5 pals · 1 impostor</button>
              <button data-v="7" data-i="2">7 pals · 2 impostors</button>
              <button data-v="8" data-i="1" class="on">8 pals · 1 impostor</button>
            </div>
          </div>
          <div class="sus-opt">
            <span class="sus-opt-label">Your role</span>
            <div class="sus-choice" id="susRolePick">
              <button data-v="rand" class="on">Random</button>
              <button data-v="crew">Crewmate</button>
              <button data-v="imp">Impostor</button>
            </div>
          </div>
          <p class="sus-controls-line"><b>Move</b> arrows / WASD &nbsp; <b>Use task</b> E or Space &nbsp; <b>Report</b> R &nbsp; <b>Kill</b> Q</p>
          <p class="sus-touch-line"><b>Touch:</b> tap the arrow pad to walk, then USE / REPORT / KILL.</p>
          <button class="sus-start" id="susStart">START SHIFT</button>
          <button class="sus-link" id="susCancel">back to campus</button>
        </section>

        <section id="susGame" class="sus-pane hide">
          <div class="sus-hud">
            <span class="sus-role" id="susRole"></span>
            <div class="sus-bar"><i id="susBar"></i></div>
            <b id="susPct">0%</b>
            <button class="sus-mini" id="susHelp">?</button>
            <button class="sus-mini" id="susFs" aria-label="Toggle fullscreen" title="Toggle fullscreen">⛶</button>
            <button class="sus-mini" id="susLeave">leave</button>
          </div>
          <div class="sus-stage">
            <canvas id="susCv" width="720" height="432" aria-label="Space station map"></canvas>
            <div id="susToast" class="sus-toast hide"></div>
            <div id="susTask" class="sus-ov hide"></div>
            <div id="susMeet" class="sus-ov hide"></div>
            <div id="susEnd" class="sus-ov hide"></div>
            <div id="susHelp" class="sus-ov hide">
              <div class="sus-modal">
                <h2>How to play</h2>
                <p><b>Crewmates:</b> walk to the yellow <b>!</b> markers and press E to do tasks. Everyone's tasks fill the bar at the top — 100% wins.</p>
                <p><b>Tasks:</b> every shift shuffles a new set of stations across the labyrinth and mini-games — wires, memory codes, riddles, maths, breakers, signal patterns, coolant sorting, antenna alignment and more.</p>
                <p><b>Everyone:</b> press R next to a body to report it. Reporting or pressing USE at the cafeteria table calls a meeting, where you vote someone out.</p>
                <p><b>Impostors:</b> press Q when close to a crewmate to eliminate them. Never do it in front of a witness. You can also fake tasks to blend in.</p>
                <p><b>Controls:</b> arrows / WASD to move, E or Space to use, R to report, Q to kill.</p>
                <button class="go" id="susHelpClose">Got it</button>
              </div>
            </div>
          </div>
          <div class="sus-tasks" id="susTasks"></div>
          <div class="sus-ctl">
            <div class="sus-pad">
              <span></span><button data-dir="up" aria-label="Up">▲</button><span></span>
              <button data-dir="left" aria-label="Left">◀</button><span></span><button data-dir="right" aria-label="Right">▶</button>
              <span></span><button data-dir="down" aria-label="Down">▼</button><span></span>
            </div>
            <div class="sus-acts">
              <button id="susUse" class="go">USE</button>
              <button id="susReport">REPORT</button>
              <button id="susKill" class="hide">KILL</button>
            </div>
          </div>
        </section>
      </div>
    </div>`;

  mapCanvas = mapCanvas || buildMap();
}

function bind() {
  document.querySelectorAll("#susSize button").forEach((b) => {
    b.onclick = () => {
      ui.opt.size = +b.dataset.v;
      ui.opt.imps = +b.dataset.i;
      document.querySelectorAll("#susSize button").forEach((x) => x.classList.toggle("on", x === b));
    };
  });
  document.querySelectorAll("#susRolePick button").forEach((b) => {
    b.onclick = () => {
      ui.opt.role = b.dataset.v;
      document.querySelectorAll("#susRolePick button").forEach((x) => x.classList.toggle("on", x === b));
    };
  });

  $("susStart").onclick = () => {
    if (document.body.classList.contains("mobile-ui") && !fullscreenOn()) requestFullscreen();
    startGame();
  };
  $("susFs").onclick = () => toggleFullscreen();
  $("susCancel").onclick = () => close();
  $("susLeave").onclick = () => close();
  $("susHelp").onclick = () => $("susHelp").classList.remove("hide");
  $("susHelpClose").onclick = () => $("susHelp").classList.add("hide");

  $("susUse").onclick = use;
  $("susReport").onclick = report;
  $("susKill").onclick = attack;

  document.querySelectorAll(".sus-pad [data-dir]").forEach((b) => {
    const dir = b.dataset.dir;
    b.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      keys[dir] = true;
      b.setPointerCapture?.(e.pointerId);
    });
    ["pointerup", "pointercancel", "pointerleave"].forEach((ev) => b.addEventListener(ev, () => { keys[dir] = false; }));
  });

  window.addEventListener("keydown", onKey);
  window.addEventListener("keyup", onKeyUp);
}

/* ------------------------------------------------------------------ public */
export function initSus({ onOpen, onClose } = {}) {
  ui = { opt: { size: 8, imps: 1, role: "rand" }, person: null, currentUse: null, currentReport: false, currentKill: null };
  let previous = null;

  buildDom();
  bind();

  function open(person) {
    ui.person = person || { name: "You", look: null };
    previous = null;
    cancelAnimationFrame(raf);
    raf = 0;
    G = null;
    $("susOverlay").classList.remove("hide");
    showMenu();
    onOpen && onOpen();
  }

  function close() {
    cancelAnimationFrame(raf);
    raf = 0;
    G = null;
    Object.keys(keys).forEach((k) => { keys[k] = false; });
    $("susOverlay").classList.add("hide");
    onClose && onClose();
  }

  function pause() {
    // used by the campus when the overlay is dismissed by another panel
  }

  return { open, close, pause, get playing() { return Boolean(G) && !$("susOverlay").classList.contains("hide"); } };
}
