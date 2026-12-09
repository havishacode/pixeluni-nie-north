// Classic Ludo rules — pure functions, no DOM, no network.
// Four seats, four pawns each. Progress per pawn:
//   -1      still in the yard (needs a 6 to come out)
//   0..50   on the shared 52-cell ring, counted from that colour's start
//   51..55  the colour's home column
//   56      home
// A pawn needs the exact number to reach 56. Rolling a 6 or capturing a pawn
// earns another roll; three 6s in a row forfeits the turn.

export const SEATS = 4;
export const PAWNS = 4;
export const LAST_RING = 50;
export const FIRST_HOME = 51;
export const FINISHED = 56;

export const COLOURS = ["#e4404f", "#3aa655", "#f0b429", "#3b7dd8"];
export const COLOUR_NAMES = ["Red", "Green", "Yellow", "Blue"];
export const DARK = ["#a82533", "#25753b", "#a97c12", "#25579c"];

// The shared ring, clockwise, starting on red's start square.
export const RING = (() => {
  const cells = [];
  for (let c = 1; c <= 5; c++) cells.push([c, 6]);
  for (let r = 5; r >= 0; r--) cells.push([6, r]);
  cells.push([7, 0], [8, 0]);
  for (let r = 1; r <= 5; r++) cells.push([8, r]);
  for (let c = 9; c <= 14; c++) cells.push([c, 6]);
  cells.push([14, 7], [14, 8]);
  for (let c = 13; c >= 9; c--) cells.push([c, 8]);
  for (let r = 9; r <= 14; r++) cells.push([8, r]);
  cells.push([7, 14], [6, 14]);
  for (let r = 13; r >= 9; r--) cells.push([6, r]);
  for (let c = 5; c >= 0; c--) cells.push([c, 8]);
  cells.push([0, 7], [0, 6]);
  return cells;
})();

export const START = [0, 13, 26, 39];

// The five coloured cells that lead each colour into the middle.
export const HOME_PATH = [
  [[1, 7], [2, 7], [3, 7], [4, 7], [5, 7]],
  [[7, 1], [7, 2], [7, 3], [7, 4], [7, 5]],
  [[13, 7], [12, 7], [11, 7], [10, 7], [9, 7]],
  [[7, 13], [7, 12], [7, 11], [7, 10], [7, 9]],
];

// Start squares plus the four star squares are safe from capture.
export const SAFE_RING = new Set([0, 8, 13, 21, 26, 34, 39, 47]);

// Where the four pawns wait in each yard, in grid cells.
export const YARD = [
  [[2, 2], [4, 2], [2, 4], [4, 4]],
  [[11, 2], [13, 2], [11, 4], [13, 4]],
  [[11, 11], [13, 11], [11, 13], [13, 13]],
  [[2, 11], [4, 11], [2, 13], [4, 13]],
];

export const ringIndex = (seat, progress) => (START[seat] + progress) % 52;

export function cellOf(seat, progress) {
  if (progress < 0) return null;
  if (progress <= LAST_RING) return RING[ringIndex(seat, progress)];
  if (progress < FINISHED) return HOME_PATH[seat][progress - FIRST_HOME];
  return [7, 7];
}

export function seatCount(players) {
  return Math.max(3, Math.min(SEATS, players));
}

export function newGame(players) {
  const seats = [];
  for (let i = 0; i < SEATS; i++) seats.push(players[i] || null);
  return {
    v: 1,
    rev: 0,
    seats,
    count: players.length,
    pawns: [
      [-1, -1, -1, -1],
      [-1, -1, -1, -1],
      [-1, -1, -1, -1],
      [-1, -1, -1, -1],
    ],
    turn: 0,
    dice: 0,
    sixes: 0,
    phase: "roll",
    winner: null,
    log: [],
  };
}

const clone = (state) => ({
  ...state,
  seats: state.seats.map((s) => (s ? { ...s } : null)),
  pawns: state.pawns.map((row) => row.slice()),
  log: (state.log || []).slice(-8),
});

const say = (state, text) => {
  state.log.push(text);
  if (state.log.length > 8) state.log.shift();
};

export function legalPawns(state) {
  if (state.phase !== "move" || state.winner !== null) return [];
  const seat = state.turn;
  const dice = state.dice;
  const out = [];
  state.pawns[seat].forEach((progress, i) => {
    if (progress === FINISHED) return;
    if (progress < 0) {
      if (dice === 6) out.push(i);
      return;
    }
    if (progress + dice <= FINISHED) out.push(i);
  });
  return out;
}

function nextTurn(state) {
  state.turn = (state.turn + 1) % SEATS;
  state.dice = 0;
  state.sixes = 0;
  state.phase = "roll";
}

// Occupants of a ring cell, used for captures and drawing.
export function ringOccupants(state, index) {
  const out = [];
  for (let seat = 0; seat < SEATS; seat++) {
    if (!state.seats[seat]) continue;
    state.pawns[seat].forEach((progress, pawn) => {
      if (progress < 0 || progress > LAST_RING) return;
      if (ringIndex(seat, progress) === index) out.push({ seat, pawn });
    });
  }
  return out;
}

export function applyRoll(state, seat, dice) {
  if (state.winner !== null || state.phase !== "roll" || seat !== state.turn) {
    return { ok: false, state, message: "Not your roll." };
  }
  const next = clone(state);
  next.dice = dice;
  next.rev = (state.rev || 0) + 1;

  if (dice === 6) {
    next.sixes = (state.sixes || 0) + 1;
    if (next.sixes >= 3) {
      say(next, (next.seats[seat] || {}).name + " rolled three 6s and lost the turn.");
      nextTurn(next);
      return { ok: true, state: next, message: "Three sixes — turn lost." };
    }
  } else {
    next.sixes = 0;
  }

  next.phase = "move";
  if (!legalPawns(next).length) {
    say(next, (next.seats[seat] || {}).name + " has no legal move.");
    nextTurn(next);
    return { ok: true, state: next, message: "No legal move — pass." };
  }
  return { ok: true, state: next, message: "" };
}

// Used when a student leaves mid-game, so the table never stalls on a ghost.
export function passTurn(state, seat) {
  if (state.winner !== null || seat !== state.turn) return { ok: false, state };
  const next = clone(state);
  next.rev = (state.rev || 0) + 1;
  say(next, (next.seats[seat] || {}).name + " left the table.");
  nextTurn(next);
  return { ok: true, state: next };
}

export function applyMove(state, seat, pawn) {
  if (state.winner !== null || state.phase !== "move" || seat !== state.turn) {
    return { ok: false, state, message: "Not your move." };
  }
  if (legalPawns(state).indexOf(pawn) === -1) {
    return { ok: false, state, message: "That pawn cannot move." };
  }

  const next = clone(state);
  const dice = state.dice;
  const from = state.pawns[seat][pawn];
  const to = from < 0 ? 0 : from + dice;
  next.pawns[seat][pawn] = to;
  next.rev = (state.rev || 0) + 1;

  if (from < 0) say(next, (next.seats[seat] || {}).name + " brought a pawn out.");

  let captured = 0;
  if (to <= LAST_RING) {
    const index = ringIndex(seat, to);
    if (!SAFE_RING.has(index)) {
      for (let other = 0; other < SEATS; other++) {
        if (other === seat || !next.seats[other]) continue;
        next.pawns[other].forEach((progress, i) => {
          if (progress < 0 || progress > LAST_RING) return;
          if (ringIndex(other, progress) !== index) return;
          next.pawns[other][i] = -1;
          captured++;
        });
      }
      if (captured) say(next, (next.seats[seat] || {}).name + " sent a pawn home.");
    }
  }

  const done = next.pawns[seat].every((p) => p === FINISHED);
  if (done) {
    next.winner = seat;
    next.phase = "over";
    next.dice = 0;
    say(next, (next.seats[seat] || {}).name + " wins the table!");
    return { ok: true, state: next, message: "" };
  }

  if (dice === 6 || captured) {
    next.dice = 0;
    next.phase = "roll";
    if (dice !== 6) next.sixes = 0;
  } else {
    nextTurn(next);
  }
  return { ok: true, state: next, message: "" };
}
