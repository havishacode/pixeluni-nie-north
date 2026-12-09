// Chess — two real students per table, same realtime room model as Ludo.
// Full rules: castling, en passant, check, checkmate and stalemate.
// Promotion is automatic to a queen.
import * as store from "../store.js";
import * as rules from "./chess-rules.js";
import * as net from "./net.js";

const $ = (id) => document.getElementById(id);
const SIZE = 480;
const SQ = SIZE / 8;

const GLYPH = { k: "♚", q: "♛", r: "♜", b: "♝", n: "♞", p: "♟" };

let R = null;
let person = null;
let selected = -1;
let targets = [];
let onOpenCb = null;
let onCloseCb = null;
let onToast = null;
let built = false;

const el = (tag, cls, text) => {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text !== undefined) node.textContent = text;
  return node;
};

/* ------------------------------------------------------------------ drawing */
function paint() {
  const cv = $("chessBoard");
  if (!cv) return;
  const ctx = cv.getContext("2d");
  ctx.clearRect(0, 0, SIZE, SIZE);
  const state = R && R.state;

  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      ctx.fillStyle = (r + c) % 2 === 0 ? "#f3e7c9" : "#7d8f74";
      ctx.fillRect(c * SQ, r * SQ, SQ, SQ);
    }
  }

  if (R && selected >= 0) {
    ctx.fillStyle = "rgba(228,64,79,.35)";
    const c = selected & 7;
    const r = selected >> 3;
    ctx.fillRect(c * SQ, r * SQ, SQ, SQ);
  }

  if (state) {
    const checkSq = rules.inCheck(state, state.turn) ? rules.kingSquare(state, state.turn) : -1;
    if (checkSq >= 0) {
      ctx.fillStyle = "rgba(228,64,79,.45)";
      ctx.fillRect((checkSq & 7) * SQ, (checkSq >> 3) * SQ, SQ, SQ);
    }

    (targets || []).forEach((sq) => {
      ctx.fillStyle = state.board[sq] === "." ? "rgba(23,43,70,.35)" : "rgba(228,64,79,.55)";
      ctx.beginPath();
      ctx.arc((sq & 7) * SQ + SQ / 2, (sq >> 3) * SQ + SQ / 2, state.board[sq] === "." ? 7 : 13, 0, Math.PI * 2);
      ctx.fill();
    });

    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    for (let i = 0; i < 64; i++) {
      const p = state.board[i];
      if (p === ".") continue;
      const white = p === p.toUpperCase();
      const glyph = GLYPH[p.toLowerCase()] || "?";
      const x = (i & 7) * SQ + SQ / 2;
      const y = (i >> 3) * SQ + SQ / 2 + 2;
      ctx.font = "bold 34px Georgia, serif";
      ctx.lineWidth = 3;
      ctx.strokeStyle = white ? "#2b2214" : "#fff8e8";
      ctx.strokeText(glyph, x, y);
      ctx.fillStyle = white ? "#fffdf5" : "#1d2733";
      ctx.fillText(glyph, x, y);
    }

    // rank / file hints on the edge
    ctx.font = "10px ui-monospace, monospace";
    ctx.fillStyle = "#172b46";
    for (let c = 0; c < 8; c++) ctx.fillText(rules.FILES[c], c * SQ + SQ / 2, SIZE - 8);
  }
}

/* ------------------------------------------------------------------- DOM */
function buildDom() {
  if (built) return;
  built = true;
  const wrap = el("div", "overlay hide");
  wrap.id = "chessOverlay";
  wrap.innerHTML = `
    <div class="sheet game-sheet">
      <header class="sheet-head">
        <h2>Chess · <span id="chessCode">····</span></h2>
        <div class="game-head-actions">
          <button class="mini" id="chessCopy" type="button">Copy code</button>
          <button class="x" id="chessClose" type="button" aria-label="Close">✕</button>
        </div>
      </header>
      <div class="game-body">
        <div class="game-side">
          <p class="game-note" id="chessNote"></p>
          <div class="seats" id="chessSeats"></div>
          <p class="game-sub">Friends at other tables</p>
          <div class="seats" id="chessFriends"></div>
          <p class="game-log" id="chessMoves"></p>
        </div>
        <div class="game-main">
          <canvas id="chessBoard" width="480" height="480" aria-label="Chess board"></canvas>
          <div class="game-bar">
            <span class="game-turn" id="chessTurn"></span>
            <button class="mini" id="chessLeave" type="button">Leave table</button>
          </div>
        </div>
      </div>
    </div>`;
  $("gamesHost").appendChild(wrap);
}

function renderSide() {
  const state = R && R.state;
  const seats = $("chessSeats");
  if (!seats) return;
  seats.innerHTML = "";

  const rows = [
    { name: "White", id: R && R.white },
    { name: "Black", id: R && R.black },
  ];
  rows.forEach((row) => {
    const known = R && R.members.find((m) => m.id === row.id);
    const line = el("div", "seat" + (known ? "" : " empty"));
    const dot = el("span", "seat-dot");
    dot.style.background = row.name === "White" ? "#f3e7c9" : "#1d2733";
    line.appendChild(dot);
    line.appendChild(el("b", "", known ? known.name : row.id ? "…" : "open seat"));
    if (hidden(row.id)) line.appendChild(el("small", "", "you"));
    line.appendChild(el("small", "seat-colour", row.name.toLowerCase()));
    seats.appendChild(line);
  });

  const note = $("chessNote");
  const count = R ? R.members.length : 0;
  if (!R || !R.started) {
    note.textContent = count >= 2 ? "Both players here — starting…" : "Waiting for one opponent. Real students only — share the code " + (R ? R.code : "") + ".";
  } else if (state && rules.inCheckmate(state)) {
    note.textContent = "Checkmate — " + (state.turn === "w" ? "Black" : "White") + " wins.";
  } else if (state && rules.inStalemate(state)) {
    note.textContent = "Stalemate — this one is a draw.";
  } else if (R.color === null) {
    note.textContent = "This board is already playing — you are watching.";
  } else {
    note.textContent = "Click a piece, then a highlighted square. Promotion is automatic to a queen.";
  }

  const turn = $("chessTurn");
  if (!R || !R.started || !state) turn.textContent = "Waiting to start";
  else if (rules.inCheckmate(state) || rules.inStalemate(state)) turn.textContent = "Game over";
  else if (R.color === null) turn.textContent = (state.turn === "w" ? "White" : "Black") + " to move";
  else turn.textContent = state.turn === R.color ? (rules.inCheck(state) ? "Your move — you are in check!" : "Your move") : "Waiting for your opponent";

  const log = $("chessMoves");
  if (log && state && state.last) {
    const from = rules.toSquare(state.last.from);
    const to = rules.toSquare(state.last.to);
    log.textContent = "Last move: " + from + " → " + to;
  }

  const friends = $("chessFriends");
  if (!friends) return;
  friends.innerHTML = "";
  const friendIds = new Set((R && R.friends) || []);
  const elsewhere = net
    .lobbyPeers()
    .filter((p) => p.game === "chess" && p.room && (!R || p.room !== R.code) && friendIds.has(p.id));
  if (!elsewhere.length) friends.appendChild(el("p", "game-empty", "None of your friends are playing chess right now."));
  elsewhere.forEach((p) => {
    const line = el("div", "seat");
    const dot = el("span", "seat-dot");
    dot.style.background = "#64816e";
    line.appendChild(dot);
    line.appendChild(el("b", "", p.name));
    const join = el("button", "mini", "Join");
    join.onclick = () => switchTable(p.room);
    line.appendChild(join);
    friends.appendChild(line);
  });
}

const hidden = (id) => Boolean(id && person && id === person.id);

function render() {
  if (R) {
    const code = $("chessCode");
    if (code) code.textContent = R.code;
  }
  renderSide();
  paint();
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
  if (!payload || !payload.state || !R) return;
  const incoming = payload.state;
  if (R.state && incoming.rev < R.state.rev) return;
  R.state = incoming;
  R.white = payload.white || R.white;
  R.black = payload.black || R.black;
  R.started = true;
  R.color = person.id === R.white ? "w" : person.id === R.black ? "b" : null;
  selected = -1;
  targets = [];
  render();
}

function sendState() {
  if (!R || !R.state || !R.room) return;
  R.room.send("state", { state: R.state, white: R.white, black: R.black });
}

function maybeStart() {
  if (!R || R.started) return;
  const members = R.members || [];
  if (members[0]?.id !== person.id || members.length < 2) return;
  R.white = members[0].id;
  R.black = members[1].id;
  R.state = rules.newGame();
  R.started = true;
  R.color = person.id === R.white ? "w" : "b";
  sendState();
  render();
}

function onMembers(members) {
  if (!R) return;
  R.members = members;
  if (!R.started) maybeStart();
  if (R.started && R.state && members.length > 0 && R.members[0] && R.members[0].id === person.id) sendState();
  render();
}

async function joinTable(code) {
  leaveRoom();
  R = { code, started: false, state: null, color: null, white: null, black: null, members: [], friends: [], room: null };
  await net.setPresence("chess", code);
  R.room = net.joinRoom("chess", code, { onMembers, onState: adopt });
  await refreshFriends();
  render();
}

function leaveRoom() {
  if (R && R.room) R.room.leave();
  R = null;
  selected = -1;
  targets = [];
}

async function switchTable(code) {
  const target = code || net.matchTable(net.lobbyPeers(), "chess").code;
  if (!target) {
    onToast && onToast("All 7 tables are full right now.");
    return;
  }
  await joinTable(target);
}

/* ------------------------------------------------------------------ actions */
function clickBoard(event) {
  if (!R || !R.started || !R.state || !R.color) return;
  const state = R.state;
  if (state.turn !== R.color || rules.inCheckmate(state) || rules.inStalemate(state)) return;

  const cv = $("chessBoard");
  const rect = cv.getBoundingClientRect();
  const c = Math.floor(((event.clientX - rect.left) / rect.width) * 8);
  const r = Math.floor(((event.clientY - rect.top) / rect.height) * 8);
  if (c < 0 || c > 7 || r < 0 || r > 7) return;
  const sq = r * 8 + c;
  const piece = state.board[sq];
  const mine = piece !== "." && (piece === piece.toUpperCase() ? "w" : "b") === R.color;

  if (selected >= 0 && targets.indexOf(sq) !== -1) {
    const moved = rules.applyMove(state, selected, sq);
    if (!rules.inCheck(moved, R.color)) {
      R.state = moved;
      selected = -1;
      targets = [];
      sendState();
      render();
      return;
    }
  }

  if (mine) {
    selected = sq;
    targets = rules.movesFrom(state, sq);
  } else {
    selected = -1;
    targets = [];
  }
  paint();
  renderSide();
}

/* ------------------------------------------------------------------ public */
export function initChess({ onOpen, onClose, toast } = {}) {
  buildDom();
  onOpenCb = onOpen;
  onCloseCb = onClose;
  onToast = toast;

  $("chessClose").onclick = () => close();
  $("chessLeave").onclick = () => close();
  $("chessOverlay").addEventListener("click", (e) => {
    if (e.target === $("chessOverlay")) close();
  });
  $("chessCopy").onclick = async () => {
    if (!R) return;
    try {
      await navigator.clipboard.writeText(R.code);
      onToast && onToast("Table code " + R.code + " copied.");
    } catch {
      onToast && onToast("Table code: " + R.code);
    }
  };
  $("chessBoard").addEventListener("click", clickBoard);

  net.watch(() => {
    if (R && !$("chessOverlay").classList.contains("hide")) renderSide();
  });

  async function open(player) {
    person = player;
    $("chessOverlay").classList.remove("hide");
    onOpenCb && onOpen();

    if (!net.online()) {
      $("chessCode").textContent = "offline";
      $("chessNote").textContent =
        "Chess is multiplayer with real students only, so it needs the hosted campus backend. Run the site with Supabase configured to play.";
      $("chessSeats").innerHTML = "";
      $("chessFriends").innerHTML = "";
      $("chessTurn").textContent = "";
      paint();
      return;
    }

    await net.enterLobby(player);
    const peers = net.lobbyPeers();
    const mine = peers.find((p) => p.id === person.id && p.game === "chess" && p.room);
    const pick = mine ? { code: mine.room } : net.matchTable(peers, "chess");
    if (!pick.code) {
      $("chessCode").textContent = "full";
      $("chessNote").textContent = pick.reason || "No table free.";
      return;
    }
    await joinTable(pick.code);
  }

  async function close() {
    if (R) await net.setPresence("chess", null);
    leaveRoom();
    $("chessOverlay").classList.add("hide");
    onCloseCb && onCloseCb();
  }

  return { open, close, get playing() { return Boolean(R) && !$("chessOverlay").classList.contains("hide"); } };
}
