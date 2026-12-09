// Ludo — real students only. A table is a Supabase realtime channel:
// presence is the seating chart, broadcast carries the dice and the moves.
// Three people are needed to start, four can sit down, and pawns are drawn as
// each student's own pixel character.
import { drawSprite, defaultLook } from "../pixels.js";
import * as store from "../store.js";
import * as rules from "./ludo-rules.js";
import * as net from "./net.js";

const $ = (id) => document.getElementById(id);
const CELL = 32;
const BOARD = CELL * 15;

let R = null; // current table
let person = null;
let diceTimer = 0;
let pulseTimer = 0;
let onOpenCb = null;
let onCloseCb = null;
let onToast = null;
let built = false;

const baseOrigin = (seat) => [[0, 0], [9, 0], [9, 9], [0, 9]][seat];

const el = (tag, cls, text) => {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text !== undefined) node.textContent = text;
  return node;
};

/* ------------------------------------------------------------------ drawing */
function paintCell(ctx, c, r, fill, stroke = "#c3b795") {
  ctx.fillStyle = fill;
  ctx.fillRect(c * CELL, r * CELL, CELL, CELL);
  ctx.strokeStyle = stroke;
  ctx.lineWidth = 1;
  ctx.strokeRect(c * CELL + 0.5, r * CELL + 0.5, CELL - 1, CELL - 1);
}

function tint(hex, amount) {
  const n = parseInt(hex.slice(1), 16);
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  const mix = (v) => Math.round(v + (255 - v) * amount);
  return "rgb(" + mix(r) + "," + mix(g) + "," + mix(b) + ")";
}

function drawBoard(ctx, state) {
  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = "#f4ecd8";
  ctx.fillRect(0, 0, BOARD, BOARD);

  // the four home bases
  rules.COLOURS.forEach((colour, seat) => {
    const [bx, by] = baseOrigin(seat);
    ctx.fillStyle = colour;
    ctx.fillRect(bx * CELL, by * CELL, 6 * CELL, 6 * CELL);
    ctx.fillStyle = "#fff8e8";
    ctx.fillRect((bx + 1) * CELL, (by + 1) * CELL, 4 * CELL, 4 * CELL);
    ctx.fillStyle = tint(colour, 0.55);
    ctx.fillRect((bx + 1) * CELL, (by + 1) * CELL, 4 * CELL, 4 * CELL);
  });

  // the shared ring
  rules.RING.forEach(([c, r], index) => {
    const startSeat = rules.START.indexOf(index);
    const fill = startSeat >= 0 ? rules.COLOURS[startSeat] : "#fffdf6";
    paintCell(ctx, c, r, fill);
    if (startSeat >= 0) {
      ctx.fillStyle = "#fff8e8";
      ctx.beginPath();
      ctx.arc(c * CELL + CELL / 2, r * CELL + CELL / 2, 4, 0, Math.PI * 2);
      ctx.fill();
    } else if (rules.SAFE_RING.has(index)) {
      ctx.fillStyle = "#b9ab86";
      ctx.beginPath();
      ctx.arc(c * CELL + CELL / 2, r * CELL + CELL / 2, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#fffdf6";
      ctx.beginPath();
      ctx.arc(c * CELL + CELL / 2, r * CELL + CELL / 2, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
  });

  // coloured home columns
  rules.HOME_PATH.forEach((path, seat) => {
    path.forEach(([c, r]) => paintCell(ctx, c, r, tint(rules.COLOURS[seat], 0.25)));
  });

  // the finish triangles
  const mid = 7 * CELL;
  const colours = rules.COLOURS;
  const tri = (points, fill) => {
    ctx.beginPath();
    ctx.moveTo(points[0], points[1]);
    ctx.lineTo(points[2], points[3]);
    ctx.lineTo(points[4], points[5]);
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
  };
  tri([6 * CELL, 6 * CELL, 9 * CELL, 6 * CELL, mid, mid], colours[1]);
  tri([9 * CELL, 6 * CELL, 9 * CELL, 9 * CELL, mid, mid], colours[2]);
  tri([9 * CELL, 9 * CELL, 6 * CELL, 9 * CELL, mid, mid], colours[3]);
  tri([6 * CELL, 9 * CELL, 6 * CELL, 6 * CELL, mid, mid], colours[0]);

  ctx.strokeStyle = "#8d8064";
  ctx.lineWidth = 2;
  ctx.strokeRect(1, 1, BOARD - 2, BOARD - 2);
}

function pawnAt(state, seat, index) {
  const progress = state.pawns[seat][index];
  if (progress < 0) {
    const [gx, gy] = rules.YARD[seat][index];
    return { x: gx * CELL, y: gy * CELL, yard: true };
  }
  const cell = rules.cellOf(seat, progress);
  if (!cell) return null;
  return { x: (cell[0] + 0.5) * CELL, y: (cell[1] + 0.5) * CELL, yard: false };
}

function drawPawn(ctx, seat, look, x, y, lift) {
  ctx.save();
  ctx.fillStyle = "rgba(23,43,70,.22)";
  ctx.beginPath();
  ctx.ellipse(x, y + 11, 9, 4, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = rules.DARK[seat];
  ctx.lineWidth = 2;
  ctx.fillStyle = rules.COLOURS[seat];
  ctx.beginPath();
  ctx.arc(x, y, 13, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.save();
  ctx.beginPath();
  ctx.rect(x - 13, y - 15 + lift, 26, 28);
  ctx.clip();
  ctx.translate(x - 16, y - 18 + lift);
  drawSprite(ctx, look || defaultLook("any"), 2, false);
  ctx.restore();
  ctx.restore();
}

function drawPawns(ctx, state) {
  const stacks = new Map();
  for (let seat = 0; seat < rules.SEATS; seat++) {
    if (!state.seats[seat]) continue;
    for (let i = 0; i < rules.PAWNS; i++) {
      const spot = pawnAt(state, seat, i);
      if (!spot) continue;
      const key = Math.round(spot.x) + ":" + Math.round(spot.y);
      const n = stacks.get(key) || 0;
      stacks.set(key, n + 1);
      const off = spot.yard ? 0 : (n % 4) * 5 - 7;
      drawPawn(ctx, seat, state.seats[seat].look, spot.x + off, spot.y + (spot.yard ? 0 : off / 2), -n);
    }
  }
}

function highlight(ctx, state, seat) {
  if (!state || seat < 0) return;
  const movable = new Set(rules.legalPawns(state));
  if (!movable.size) return;
  const pulse = 0.55 + 0.35 * Math.sin(Date.now() / 260);
  ctx.save();
  ctx.strokeStyle = "rgba(228,64,79," + pulse.toFixed(2) + ")";
  ctx.lineWidth = 3;
  movable.forEach((i) => {
    const spot = pawnAt(state, seat, i);
    if (!spot) return;
    ctx.beginPath();
    ctx.arc(spot.x, spot.y, 16, 0, Math.PI * 2);
    ctx.stroke();
  });
  ctx.restore();
}

function paint() {
  const cv = $("ludoBoard");
  if (!cv) return;
  const ctx = cv.getContext("2d");
  const state = R && R.state ? R.state : rules.newGame([]);
  drawBoard(ctx, state);
  drawPawns(ctx, state);
  if (R && R.state && R.started) highlight(ctx, R.state, R.mySeat);
}

/* ------------------------------------------------------------------- DOM */
function buildDom() {
  if (built) return;
  built = true;
  const host = $("gamesHost");
  const wrap = el("div", "overlay hide");
  wrap.id = "ludoOverlay";
  wrap.innerHTML = `
    <div class="sheet game-sheet">
      <header class="sheet-head">
        <h2>Ludo · <span id="ludoCode">····</span></h2>
        <div class="game-head-actions">
          <button class="mini" id="ludoCopy" type="button">Copy code</button>
          <button class="x" id="ludoClose" type="button" aria-label="Close">✕</button>
        </div>
      </header>
      <div class="game-body">
        <div class="game-side">
          <p class="game-note" id="ludoNote"></p>
          <div class="seats" id="ludoSeats"></div>
          <p class="game-sub" id="ludoFriendsTitle">Friends at other tables</p>
          <div class="seats" id="ludoFriends"></div>
          <p class="game-log" id="ludoLog"></p>
        </div>
        <div class="game-main">
          <canvas id="ludoBoard" width="480" height="480" aria-label="Ludo board"></canvas>
          <div class="game-bar">
            <button class="go" id="ludoRoll" type="button">Roll</button>
            <span class="dice" id="ludoDice">–</span>
            <span class="game-turn" id="ludoTurn"></span>
          </div>
        </div>
      </div>
    </div>`;
  host.appendChild(wrap);
}

function renderSide() {
  const seats = $("ludoSeats");
  const note = $("ludoNote");
  const turn = $("ludoTurn");
  const roll = $("ludoRoll");
  const dice = $("ludoDice");
  if (!seats) return;

  seats.innerHTML = "";
  const state = R && R.state;
  const list = state && state.seats.filter(Boolean).length ? state.seats : (R && R.members) || [];

  for (let i = 0; i < rules.SEATS; i++) {
    const player = list[i];
    const row = el("div", "seat" + (player ? "" : " empty"));
    const dot = el("span", "seat-dot");
    dot.style.background = rules.COLOURS[i];
    row.appendChild(dot);
    row.appendChild(el("b", "", player ? player.name : "open seat"));
    if (player && R && player.id === person.id) row.appendChild(el("small", "", "you"));
    if (player && !(R && R.members.some((m) => m.id === player.id))) row.appendChild(el("small", "away", "away"));
    row.appendChild(el("small", "seat-colour", rules.COLOUR_NAMES[i]));
    seats.appendChild(row);
  }

  const count = (R && R.members ? R.members.length : 0);
  if (!R || !R.started) {
    note.textContent =
      count >= 3
        ? "Everyone is here — starting…"
        : count + " of 3 needed. Real students only: no bots, ever. Share the code " + (R ? R.code : "") + ".";
  } else if (R.state && R.state.winner !== null) {
    note.textContent = (R.state.seats[R.state.winner] || {}).name + " won this table. Leave and press Ludo again for a new one.";
  } else if (R.mySeat < 0) {
    note.textContent = "This table is already playing — you are watching.";
  } else {
    note.textContent = "Classic rules: a 6 brings a pawn out, a capture or a 6 earns another roll.";
  }

  if (R && R.state) {
    dice.textContent = R.state.dice || "–";
  }
  const mine = R && R.started && R.state && R.state.turn === R.mySeat && R.mySeat >= 0 && R.state.winner === null;
  roll.disabled = !mine || R.state.phase !== "roll";
  roll.classList.toggle("on", Boolean(mine && R.state.phase === "roll"));

  if (!R || !R.started) turn.textContent = "Waiting to start";
  else if (R.state.winner !== null) turn.textContent = "Table finished";
  else {
    const who = R.state.seats[R.state.turn] || { name: "?" };
    turn.textContent = R.state.turn === R.mySeat ? "Your turn" : who.name + "'s turn";
  }

  const log = $("ludoLog");
  if (log && R && R.state) log.textContent = (R.state.log || []).slice(-3).join(" ");

  // friends at other tables
  const friendsBox = $("ludoFriends");
  if (!friendsBox) return;
  friendsBox.innerHTML = "";
  const friendIds = new Set((R && R.friends) || []);
  const elsewhere = net
    .lobbyPeers()
    .filter((p) => p.game === "ludo" && p.room && (!R || p.room !== R.code) && friendIds.has(p.id));
  if (!elsewhere.length) {
    friendsBox.appendChild(el("p", "game-empty", "None of your friends are at another table."));
  } else {
    elsewhere.forEach((p) => {
      const row = el("div", "seat");
      const dot = el("span", "seat-dot");
      dot.style.background = "#64816e";
      row.appendChild(dot);
      row.appendChild(el("b", "", p.name));
      const join = el("button", "mini", "Join");
      join.onclick = () => switchTable(p.room);
      row.appendChild(join);
      friendsBox.appendChild(row);
    });
  }
}

/* ------------------------------------------------------------------ rooms */
async function refreshFriends() {
  if (!R) return;
  try {
    const snap = await store.snapshot();
    R.friends = (snap.friends || []).map((f) => f.id);
  } catch {
    R.friends = [];
  }
}

function adopt(payload) {
  if (!payload || !payload.state) return;
  const incoming = payload.state;
  if (!R) return;
  if (!R.state || incoming.rev >= R.state.rev) {
    R.state = incoming;
    R.started = true;
    R.mySeat = (incoming.seats || []).findIndex((s) => s && s.id === person.id);
  }
  render();
}

function sendState() {
  if (!R || !R.state || !R.room) return;
  R.room.send("state", { state: R.state });
}

function maybeStart() {
  if (!R || R.started) return;
  const members = R.members || [];
  const host = members[0];
  if (!host || host.id !== person.id) return;
  if (members.length < net.minPlayers("ludo")) return;
  const seated = members.slice(0, rules.SEATS);
  R.state = rules.newGame(seated.map((m) => ({ id: m.id, name: m.name, look: m.look })));
  R.started = true;
  R.mySeat = R.state.seats.findIndex((s) => s && s.id === person.id);
  sendState();
  render();
}

function onMembers(members) {
  if (!R) return;
  R.members = members;
  if (!R.started) maybeStart();
  render();
}

function render() {
  if (R) {
    const code = $("ludoCode");
    if (code) code.textContent = R.code;
    renderSide();
    paint();
  }
  syncWatchdog();
}

// If a seated student leaves mid-game, the table skips their turn instead of
// freezing. Any client may post the skip; everyone keeps the highest revision.
function syncWatchdog() {
  clearTimeout(pulseTimer);
  pulseTimer = 0;
  if (!R || !R.started || !R.state || R.state.winner !== null) return;
  const turnSeat = R.state.turn;
  const seated = R.state.seats[turnSeat];
  if (!seated) {
    pulseTimer = setTimeout(() => {
      if (!R || !R.state) return;
      const res = rules.passTurn(R.state, turnSeat);
      if (res.ok) {
        R.state = res.state;
        sendState();
        render();
      }
    }, 6000);
    return;
  }
  if (R.members && R.members.some((m) => m.id === seated.id)) return;
  pulseTimer = setTimeout(() => {
    const res = rules.passTurn(R.state, turnSeat);
    if (res.ok) {
      R.state = res.state;
      sendState();
      render();
    }
  }, 6000);
}

async function joinTable(code, fresh) {
  leaveRoom();
  R = { code, started: false, state: null, mySeat: -1, members: [], friends: [], room: null };
  await net.setPresence("ludo", code);
  R.room = net.joinRoom("ludo", code, {
    onMembers,
    onState: adopt,
    onReady: () => {
      if (fresh && R) {
        // the first person in a fresh table just waits here
      }
      render();
    },
  });
  await refreshFriends();
  render();
  return code;
}

function leaveRoom() {
  if (R && R.room) R.room.leave();
  R = null;
}

async function switchTable(code) {
  const fresh = !code;
  const target = code || net.matchTable(net.lobbyPeers(), "ludo").code;
  if (!target) {
    onToast && onToast("All 7 tables are full right now.");
    return;
  }
  await joinTable(target, fresh);
}

/* ------------------------------------------------------------------ actions */
function rollDice() {
  if (!R || !R.started || !R.state) return;
  if (R.state.turn !== R.mySeat || R.state.phase !== "roll" || R.state.winner !== null) return;
  const button = $("ludoRoll");
  if (button) button.disabled = true;
  clearInterval(diceTimer);
  let ticks = 0;
  diceTimer = setInterval(() => {
    const dice = $("ludoDice");
    if (dice) dice.textContent = 1 + Math.floor(Math.random() * 6);
    ticks++;
    if (ticks < 7) return;
    clearInterval(diceTimer);
    const buf = new Uint32Array(1);
    if (window.crypto && window.crypto.getRandomValues) window.crypto.getRandomValues(buf);
    else buf[0] = Math.floor(Math.random() * 4294967296);
    const value = (buf[0] % 6) + 1;
    const res = rules.applyRoll(R.state, R.mySeat, value);
    if (!res.ok) return render();
    R.state = res.state;
    sendState();
    if (res.message) onToast && onToast(res.message);
    render();
  }, 60);
}

function clickBoard(event) {
  if (!R || !R.started || !R.state || R.mySeat < 0) return;
  const cv = $("ludoBoard");
  const rect = cv.getBoundingClientRect();
  const gx = ((event.clientX - rect.left) / rect.width) * BOARD;
  const gy = ((event.clientY - rect.top) / rect.height) * BOARD;
  const movable = rules.legalPawns(R.state);
  if (!movable.length) return;

  let best = -1;
  let bestDist = 1e9;
  movable.forEach((i) => {
    const spot = pawnAt(R.state, R.mySeat, i);
    if (!spot) return;
    const d = Math.hypot(spot.x - gx, spot.y - gy);
    if (d < bestDist) {
      bestDist = d;
      best = i;
    }
  });
  if (best < 0 || bestDist > 34) return;

  const res = rules.applyMove(R.state, R.mySeat, best);
  if (!res.ok) {
    onToast && onToast(res.message);
    return;
  }
  R.state = res.state;
  sendState();
  render();
}

/* ------------------------------------------------------------------ public */
export function initLudo({ onOpen, onClose, toast } = {}) {
  buildDom();
  onOpenCb = onOpen;
  onCloseCb = onClose;
  onToast = toast;

  $("ludoClose").onclick = () => close();
  $("ludoOverlay").addEventListener("click", (e) => {
    if (e.target === $("ludoOverlay")) close();
  });
  $("ludoCopy").onclick = async () => {
    if (!R) return;
    try {
      await navigator.clipboard.writeText(R.code);
      onToast && onToast("Table code " + R.code + " copied.");
    } catch {
      onToast && onToast("Table code: " + R.code);
    }
  };
  $("ludoRoll").onclick = rollDice;
  $("ludoBoard").addEventListener("click", clickBoard);

  net.watch(() => {
    if (R && !$("ludoOverlay").classList.contains("hide")) renderSide();
  });

  async function open(player) {
    person = player;
    $("ludoOverlay").classList.remove("hide");
    onOpenCb && onOpen();

    if (!net.online()) {
      $("ludoCode").textContent = "offline";
      $("ludoNote").textContent =
        "Ludo is multiplayer with real students only, so it needs the hosted campus backend. Run the site with Supabase configured to play.";
      $("ludoSeats").innerHTML = "";
      $("ludoFriends").innerHTML = "";
      $("ludoTurn").textContent = "";
      $("ludoRoll").disabled = true;
      const cv = $("ludoBoard");
      const ctx = cv.getContext("2d");
      drawBoard(ctx, rules.newGame([]));
      return;
    }

    await net.enterLobby(player);
    const peers = net.lobbyPeers();
    const mine = peers.find((p) => p.id === person.id && p.game === "ludo" && p.room);
    const pick = mine ? { code: mine.room, fresh: false } : net.matchTable(peers, "ludo");
    if (!pick.code) {
      $("ludoCode").textContent = "full";
      $("ludoNote").textContent = pick.reason || "No table free.";
      $("ludoRoll").disabled = true;
      return;
    }
    await joinTable(pick.code, pick.fresh);
  }

  async function close() {
    clearInterval(diceTimer);
    clearTimeout(pulseTimer);
    if (R) await net.setPresence("ludo", null);
    leaveRoom();
    $("ludoOverlay").classList.add("hide");
    onCloseCb && onCloseCb();
  }

  return { open, close, get playing() { return Boolean(R) && !$("ludoOverlay").classList.contains("hide"); } };
}
