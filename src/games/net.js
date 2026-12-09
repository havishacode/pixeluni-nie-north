// Shared multiplayer plumbing for the campus games.
//
// There is no game server to run: every table is a Supabase Realtime channel.
// Presence is the seat list (who is here), broadcast is the move stream, and
// one shared "lobby" channel lets the hub show which table a friend is at.
// The database is never touched — rooms live and die with the players in them.
import { db, hosted } from "../backend.js";

export const MAX_TABLES = 7;
export const LOBBY = "pixeluni-games-lobby";

export const online = () => Boolean(hosted && db);

let self = null;
let lobby = null;
let wanted = { game: null, room: null };
const watchers = new Set();

function peersOf(channel) {
  if (!channel) return [];
  const state = channel.presenceState() || {};
  const out = [];
  Object.keys(state).forEach((id) => {
    (state[id] || []).forEach((p) => out.push({ id, game: p.game || null, room: p.room || null, name: p.name, look: p.look || null, at: p.at || 0 }));
  });
  return out.sort((a, b) => a.at - b.at || String(a.id).localeCompare(String(b.id)));
}

const fire = () => watchers.forEach((fn) => { try { fn(); } catch { /* one bad listener */ } });

export function watch(fn) {
  watchers.add(fn);
  return () => watchers.delete(fn);
}

async function announce() {
  if (!lobby || !self) return;
  try {
    await lobby.track({ game: wanted.game, room: wanted.room, name: self.name, look: self.look || null, at: self.at });
  } catch {
    /* channel still subscribing */
  }
}

export async function enterLobby(person) {
  if (!online()) return false;
  self = { id: person.id, name: person.name, look: person.look || null, at: Date.now() };
  if (!lobby) {
    lobby = db.channel(LOBBY, { config: { presence: { key: person.id } } });
    lobby.on("presence", { event: "sync" }, fire);
    lobby.on("presence", { event: "join" }, fire);
    lobby.on("presence", { event: "leave" }, fire);
    await lobby.subscribe((status) => {
      if (status === "SUBSCRIBED") announce();
    });
  }
  return true;
}

export async function setPresence(game, room) {
  wanted = { game: game || null, room: room || null };
  await announce();
}

export async function leaveLobby() {
  wanted = { game: null, room: null };
  if (!lobby) return;
  try {
    await lobby.untrack();
    await db.removeChannel(lobby);
  } catch {
    /* ignore */
  }
  lobby = null;
  self = null;
}

export function lobbyPeers() {
  return peersOf(lobby);
}

export function selfId() {
  return self ? self.id : null;
}

/* ------------------------------------------------------------------- rooms */
export function makeCode(length = 4) {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const buf = new Uint8Array(length);
  if (window.crypto && window.crypto.getRandomValues) window.crypto.getRandomValues(buf);
  else for (let i = 0; i < length; i++) buf[i] = Math.floor(Math.random() * 256);
  return Array.from(buf, (b) => alphabet[b % alphabet.length]).join("");
}

// How many students fit at a table of this kind.
export const tableSize = (kind) => (kind === "chess" ? 2 : 4);
export const minPlayers = (kind) => (kind === "chess" ? 2 : 3);

// Tables that already exist, with how full they are.
export function openTables(peers, kind) {
  const rooms = new Map();
  peers
    .filter((p) => p.game === kind && p.room)
    .forEach((p) => rooms.set(p.room, (rooms.get(p.room) || 0) + 1));
  return Array.from(rooms.entries())
    .map(([code, count]) => ({ code, count, size: tableSize(kind) }))
    .sort((a, b) => b.count - a.count || a.code.localeCompare(b.code));
}

// Pick a seat at an existing table, or a brand new table if there is room for
// one. Returns { code, fresh } or { code: null, reason }.
export function matchTable(peers, kind) {
  const tables = openTables(peers, kind);
  const joinable = tables.filter((t) => t.count < t.size);
  if (joinable.length) return { code: joinable[0].code, fresh: false };
  if (tables.length >= MAX_TABLES) {
    return { code: null, reason: "All " + MAX_TABLES + " tables are full right now. Try again in a minute." };
  }
  return { code: makeCode(), fresh: true };
}

export function joinRoom(kind, code, handlers = {}) {
  const channel = db.channel(`${kind}-${code}`, {
    config: { presence: { key: self.id }, broadcast: { self: false } },
  });

  const room = {
    kind,
    code,
    send(event, payload) {
      try {
        channel.send({ type: "broadcast", event, payload });
      } catch {
        /* not subscribed yet */
      }
    },
    members() {
      return peersOf(channel).map((p) => ({ id: p.id, name: p.name || "Student", look: p.look || null, at: p.at }));
    },
    leave() {
      try {
        channel.untrack();
      } catch {
        /* ignore */
      }
      try {
        db.removeChannel(channel);
      } catch {
        /* ignore */
      }
    },
  };

  channel.on("presence", { event: "sync" }, () => handlers.onMembers && handlers.onMembers(room.members()));
  channel.on("presence", { event: "join" }, () => handlers.onMembers && handlers.onMembers(room.members()));
  channel.on("presence", { event: "leave" }, () => handlers.onMembers && handlers.onMembers(room.members()));
  channel.on("broadcast", { event: "state" }, (msg) => handlers.onState && handlers.onState(msg.payload || {}));
  channel.subscribe((status) => {
    if (status !== "SUBSCRIBED") return;
    channel.track({ name: self.name, look: self.look || null, at: self.at });
    handlers.onReady && handlers.onReady();
  });

  return room;
}
