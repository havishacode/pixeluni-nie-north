// Chess rules — pure functions, no DOM, no network.
// Board is a 64-char array, index 0 = a8 (top-left), index 63 = h1.
// Uppercase is white (moves up the board, towards index 0), lowercase is black.
// Promotion is automatic to a queen, which is all a campus game needs.

export const FILES = "abcdefgh";

export function initialBoard() {
  return (
    "rnbqkbnr" +
    "pppppppp" +
    "........" +
    "........" +
    "........" +
    "........" +
    "PPPPPPPP" +
    "RNBQKBNR"
  ).split("");
}

export function newGame() {
  return {
    v: 1,
    rev: 0,
    board: initialBoard(),
    turn: "w",
    castle: { K: true, Q: true, k: true, q: true },
    ep: -1,
    halfmove: 0,
    last: null,
  };
}

const isWhite = (p) => p !== "." && p === p.toUpperCase();
const colorOf = (p) => (p === "." ? null : isWhite(p) ? "w" : "b");

const KNIGHT = [[-2, -1], [-2, 1], [-1, -2], [-1, 2], [1, -2], [1, 2], [2, -1], [2, 1]];
const DIAG = [[-1, -1], [-1, 1], [1, -1], [1, 1]];
const ORTHO = [[-1, 0], [1, 0], [0, -1], [0, 1]];
const ALL8 = DIAG.concat(ORTHO);

const rowOf = (i) => i >> 3;
const colOf = (i) => i & 7;
const at = (r, c) => (r < 0 || r > 7 || c < 0 || c > 7 ? -1 : r * 8 + c);

export function toSquare(i) {
  return FILES[colOf(i)] + (8 - rowOf(i));
}

export function fromSquare(name) {
  const m = /^([a-h])([1-8])$/.exec(String(name || ""));
  if (!m) return -1;
  return at(8 - Number(m[2]), FILES.indexOf(m[1]));
}

/* ------------------------------------------------------------------ attacks */
// Is `sq` attacked by any piece of `by`? Pawn pushes are ignored on purpose.
export function attacked(state, sq, by) {
  const b = state.board;
  const pawnStep = by === "w" ? 1 : -1; // a white pawn attacks from one row below
  for (const dc of [-1, 1]) {
    const from = at(rowOf(sq) + pawnStep, colOf(sq) + dc);
    if (from >= 0 && b[from] === (by === "w" ? "P" : "p")) return true;
  }
  for (const [dr, dc] of KNIGHT) {
    const from = at(rowOf(sq) + dr, colOf(sq) + dc);
    if (from >= 0 && b[from] === (by === "w" ? "N" : "n")) return true;
  }
  for (const [dr, dc] of ALL8) {
    let r = rowOf(sq) + dr;
    let c = colOf(sq) + dc;
    let dist = 1;
    while (at(r, c) >= 0) {
      const p = b[at(r, c)];
      if (p !== ".") {
        if (colorOf(p) === by) {
          const t = p.toLowerCase();
          const diagonal = dr !== 0 && dc !== 0;
          if (t === "q") return true;
          if (t === "k" && dist === 1) return true;
          if (t === "r" && !diagonal) return true;
          if (t === "b" && diagonal) return true;
        }
        break;
      }
      r += dr;
      c += dc;
      dist++;
    }
  }
  return false;
}

export function kingSquare(state, color) {
  const king = color === "w" ? "K" : "k";
  return state.board.indexOf(king);
}

export function inCheck(state, color) {
  const k = kingSquare(state, color);
  if (k < 0) return false;
  return attacked(state, k, color === "w" ? "b" : "w");
}

/* -------------------------------------------------------------- move making */
export function applyMove(state, from, to) {
  const next = {
    ...state,
    board: state.board.slice(),
    castle: { ...state.castle },
    rev: (state.rev || 0) + 1,
    last: { from, to },
    halfmove: (state.halfmove || 0) + 1,
  };
  const b = next.board;
  const piece = b[from];
  const color = colorOf(piece);
  const target = b[to];
  const lower = piece.toLowerCase();

  next.ep = -1;

  // en passant capture: the captured pawn is beside the destination
  if (lower === "p" && to === state.ep && target === "." && colOf(to) !== colOf(from)) {
    b[at(rowOf(to) + (color === "w" ? 1 : -1), colOf(to))] = ".";
  }

  b[to] = piece;
  b[from] = ".";

  // promotion
  if (lower === "p" && (rowOf(to) === 0 || rowOf(to) === 7)) {
    b[to] = color === "w" ? "Q" : "q";
  }

  // rook moves / captures retire the matching castle right
  if (piece === "K") {
    next.castle.K = false;
    next.castle.Q = false;
    if (to - from === 2) {
      b[from + 1] = b[from + 3];
      b[from + 3] = ".";
    } else if (from - to === 2) {
      b[from - 1] = b[from - 4];
      b[from - 4] = ".";
    }
  }
  if (piece === "k") {
    next.castle.k = false;
    next.castle.q = false;
    if (to - from === 2) {
      b[from + 1] = b[from + 3];
      b[from + 3] = ".";
    } else if (from - to === 2) {
      b[from - 1] = b[from - 4];
      b[from - 4] = ".";
    }
  }
  if (piece === "R") {
    if (from === 63) next.castle.K = false;
    if (from === 56) next.castle.Q = false;
  }
  if (piece === "r") {
    if (from === 7) next.castle.k = false;
    if (from === 0) next.castle.q = false;
  }
  if (to === 63) next.castle.K = false;
  if (to === 56) next.castle.Q = false;
  if (to === 7) next.castle.k = false;
  if (to === 0) next.castle.q = false;

  // a double pawn push opens the en-passant square
  if (lower === "p" && Math.abs(rowOf(to) - rowOf(from)) === 2) {
    next.ep = at((rowOf(to) + rowOf(from)) / 2, colOf(to));
  }
  if (lower === "p" || target !== ".") next.halfmove = 0;

  next.turn = color === "w" ? "b" : "w";
  return next;
}

/* ------------------------------------------------------------- move grading */
function pseudoMoves(state) {
  const b = state.board;
  const color = state.turn;
  const mine = color === "w" ? (p) => isWhite(p) : (p) => p !== "." && !isWhite(p);
  const out = [];

  for (let i = 0; i < 64; i++) {
    const p = b[i];
    if (p === "." || colorOf(p) !== color) continue;
    const t = p.toLowerCase();
    const r = rowOf(i);
    const c = colOf(i);

    if (t === "p") {
      const dir = color === "w" ? -1 : 1;
      const startRow = color === "w" ? 6 : 1;
      const one = at(r + dir, c);
      if (one >= 0 && b[one] === ".") {
        out.push({ from: i, to: one });
        const two = at(r + 2 * dir, c);
        if (r === startRow && two >= 0 && b[two] === ".") out.push({ from: i, to: two });
      }
      for (const dc of [-1, 1]) {
        const to = at(r + dir, c + dc);
        if (to < 0) continue;
        if (b[to] !== "." && !mine(b[to])) out.push({ from: i, to });
        else if (to === state.ep && b[to] === ".") out.push({ from: i, to });
      }
      continue;
    }

    if (t === "n" || t === "k") {
      const dirs = t === "n" ? KNIGHT : ALL8;
      for (const [dr, dc] of dirs) {
        const to = at(r + dr, c + dc);
        if (to < 0) continue;
        if (b[to] === "." || !mine(b[to])) out.push({ from: i, to });
      }
      if (t === "k") {
        const home = color === "w" ? 60 : 4;
        const rights = color === "w" ? state.castle : state.castle;
        const canK = color === "w" ? rights.K : rights.k;
        const canQ = color === "w" ? rights.Q : rights.q;
        const enemy = color === "w" ? "b" : "w";
        if (i === home && !attacked(state, home, enemy)) {
          if (canK && b[home + 1] === "." && b[home + 2] === "." && b[home + 3] === (color === "w" ? "R" : "r")) {
            if (!attacked(state, home + 1, enemy) && !attacked(state, home + 2, enemy)) out.push({ from: i, to: home + 2 });
          }
          if (canQ && b[home - 1] === "." && b[home - 2] === "." && b[home - 3] === "." && b[home - 4] === (color === "w" ? "R" : "r")) {
            if (!attacked(state, home - 1, enemy) && !attacked(state, home - 2, enemy)) out.push({ from: i, to: home - 2 });
          }
        }
      }
      continue;
    }

    const dirs = t === "q" ? ALL8 : t === "r" ? ORTHO : DIAG;
    for (const [dr, dc] of dirs) {
      let rr = r + dr;
      let cc = c + dc;
      while (at(rr, cc) >= 0) {
        const to = at(rr, cc);
        if (b[to] !== ".") {
          if (!mine(b[to])) out.push({ from: i, to });
          break;
        }
        out.push({ from: i, to });
        rr += dr;
        cc += dc;
      }
    }
  }
  return out;
}

export function movesFrom(state, from) {
  return legalMoves(state).filter((m) => m.from === from).map((m) => m.to);
}

export function legalMoves(state) {
  const color = state.turn;
  const out = [];
  for (const move of pseudoMoves(state)) {
    const after = applyMove(state, move.from, move.to);
    if (!inCheck(after, color)) out.push(move);
  }
  return out;
}

export function inCheckmate(state) {
  if (!inCheck(state, state.turn)) return false;
  return legalMoves(state).length === 0;
}

export function inStalemate(state) {
  if (inCheck(state, state.turn)) return false;
  return legalMoves(state).length === 0;
}

export function hasMove(state, from, to) {
  return legalMoves(state).some((m) => m.from === from && m.to === to);
}

/* ------------------------------------------------------------------- perft */
// Node counting for tests; not used by the UI.
export function perft(state, depth) {
  if (depth === 0) return 1;
  let nodes = 0;
  for (const move of legalMoves(state)) {
    nodes += perft(applyMove(state, move.from, move.to), depth - 1);
  }
  return nodes;
}
