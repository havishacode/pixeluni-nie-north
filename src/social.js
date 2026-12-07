// Social layer: profiles, presence, follows, friend requests and chat.
// The site is a static build (GitHub Pages), so everything here lives in this
// browser's localStorage and syncs live between tabs/windows. To make it work
// across devices, replace read/write/presence with calls to a hosted backend —
// the rest of the UI does not need to change.
import { directory, savedLook } from "./accounts.js";

const K = {
  profiles: "pixeluni.profiles.v1",
  presence: "pixeluni.presence.v1",
  follows: "pixeluni.follows.v1",
  friends: "pixeluni.friends.v1",
  chat: "pixeluni.chat.v1",
  posts: "pixeluni.posts.v1",
  comments: "pixeluni.comments.v1",
  votes: "pixeluni.votes.v1",
};

export const ONLINE_MS = 45000;
export const SOCIAL_EVENT = "pixeluni:social";

function read(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    const value = JSON.parse(raw);
    return value === null || value === undefined ? fallback : value;
  } catch {
    return fallback;
  }
}

function write(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

/* ---------------- live update plumbing ---------------- */
let channel = null;
try {
  if ("BroadcastChannel" in window) channel = new BroadcastChannel("pixeluni-social");
} catch {
  channel = null;
}

const listeners = new Set();

export function subscribe(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

function notify() {
  listeners.forEach((fn) => {
    try {
      fn();
    } catch {
      /* one broken listener must not stop the rest */
    }
  });
}

if (channel) channel.onmessage = () => notify();
window.addEventListener("storage", (e) => {
  if (e.key && e.key.indexOf("pixeluni.") === 0) notify();
});

function emit() {
  notify();
  try {
    if (channel) channel.postMessage(1);
  } catch {
    /* ignore */
  }
}

/* ---------------- profiles ---------------- */
export function profile(email, fallbackLook = null) {
  const acct = directory().find((a) => a.email === email);
  const extra = read(K.profiles, {})[email] || {};
  return {
    email,
    name: acct ? acct.name : extra.name || "Student",
    usn: acct ? acct.usn : extra.usn || "",
    section: extra.section || "",
    about: extra.about || "",
    instagram: cleanInstagram(extra.instagram || ""),
    look: savedLook(email) || fallbackLook || null,
  };
}

export function updateProfile(email, patch) {
  const all = read(K.profiles, {});
  all[email] = { ...(all[email] || {}), ...patch };
  write(K.profiles, all);
  emit();
}

export function cleanInstagram(value) {
  return String(value || "")
    .trim()
    .replace(/^@+/, "")
    .replace(/^https?:\/\/(www\.)?instagram\.com\//i, "")
    .replace(/\/+$/, "")
    .replace(/[^A-Za-z0-9._]/g, "")
    .slice(0, 30);
}

/* ---------------- presence ---------------- */
export function heartbeat(email, name) {
  const map = read(K.presence, {});
  map[email] = { name, t: Date.now() };
  write(K.presence, map);
  emit();
}

export function goOffline(email) {
  const map = read(K.presence, {});
  if (!map[email]) return;
  delete map[email];
  write(K.presence, map);
  emit();
}

export function onlinePlayers(me) {
  const map = read(K.presence, {});
  const now = Date.now();
  const out = [];
  Object.keys(map).forEach((email) => {
    const seen = map[email] || {};
    if (email === me || now - (seen.t || 0) > ONLINE_MS) return;
    out.push({ ...profile(email, null), seen: seen.t || 0, relation: relation(me, email) });
  });
  return out.sort((a, b) => (a.relation === b.relation ? a.name.localeCompare(b.name) : a.relation === "friends" ? -1 : 1));
}

/* ---------------- follows ---------------- */
function followsMap() {
  const value = read(K.follows, {});
  return value && typeof value === "object" ? value : {};
}

export function following(email) {
  const list = followsMap()[email];
  return Array.isArray(list) ? list : [];
}

export function isFollowing(me, email) {
  return following(me).indexOf(email) !== -1;
}

export function toggleFollow(me, email) {
  const map = followsMap();
  const list = Array.isArray(map[me]) ? map[me].slice() : [];
  const at = list.indexOf(email);
  if (at === -1) list.push(email);
  else list.splice(at, 1);
  map[me] = list;
  write(K.follows, map);
  emit();
  return at === -1;
}

export function followers(email) {
  const map = followsMap();
  return Object.keys(map).filter((who) => (map[who] || []).indexOf(email) !== -1);
}

/* ---------------- friends ---------------- */
function requests() {
  const list = read(K.friends, []);
  return Array.isArray(list) ? list : [];
}

export function friends(me) {
  return requests()
    .filter((r) => r.status === "accepted" && (r.from === me || r.to === me))
    .map((r) => (r.from === me ? r.to : r.from));
}

export function relation(me, email) {
  if (!me || me === email) return "self";
  if (friends(me).indexOf(email) !== -1) return "friends";
  const list = requests();
  if (list.some((r) => r.status === "pending" && r.from === me && r.to === email)) return "sent";
  if (list.some((r) => r.status === "pending" && r.from === email && r.to === me)) return "incoming";
  return "none";
}

export function incoming(me) {
  return requests()
    .filter((r) => r.status === "pending" && r.to === me)
    .map((r) => ({ ...profile(r.from), at: r.at }));
}

export function sendRequest(me, email) {
  if (relation(me, email) !== "none") return false;
  const list = requests();
  list.push({ from: me, to: email, status: "pending", at: Date.now() });
  write(K.friends, list);
  emit();
  return true;
}

export function acceptRequest(me, email) {
  const list = requests();
  const hit = list.find((r) => r.status === "pending" && r.from === email && r.to === me);
  if (!hit) return false;
  hit.status = "accepted";
  hit.at = Date.now();
  write(K.friends, list);
  emit();
  return true;
}

export function removeFriend(me, email) {
  const left = requests().filter(
    (r) => !(r.status === "accepted" && ((r.from === me && r.to === email) || (r.from === email && r.to === me)))
  );
  write(K.friends, left);
  emit();
  return true;
}

/* ---------------- chat ---------------- */
const pairKey = (a, b) => [a, b].sort().join("|");

export function thread(me, email) {
  const all = read(K.chat, {});
  const list = all[pairKey(me, email)];
  return Array.isArray(list) ? list : [];
}

export function sendMessage(me, email, text) {
  const body = String(text || "").trim().slice(0, 200);
  if (!body) return false;
  if (relation(me, email) !== "friends") return false;
  const all = read(K.chat, {});
  const key = pairKey(me, email);
  const list = Array.isArray(all[key]) ? all[key] : [];
  list.push({ from: me, text: body, at: Date.now() });
  all[key] = list.slice(-120);
  write(K.chat, all);
  emit();
  return true;
}

export function unreadCount(me, email) {
  return thread(me, email).filter((m) => m.from !== me).length;
}

/* ---------------- blog ---------------- */
function posts() {
  const list = read(K.posts, []);
  return Array.isArray(list) ? list : [];
}

function comments() {
  const list = read(K.comments, []);
  return Array.isArray(list) ? list : [];
}

const authorOf = (email) => {
  const p = profile(email);
  return { author: email, name: p.name, look: p.look, section: p.section };
};

function votes() {
  const list = read(K.votes, []);
  return Array.isArray(list) ? list : [];
}

export function voteCount(postId) {
  return votes().filter((v) => v.post === postId).length;
}

export function hasVoted(me, postId) {
  return votes().some((v) => v.post === postId && v.by === me);
}

export function toggleVote(me, postId) {
  const list = votes();
  const at = list.findIndex((v) => v.post === postId && v.by === me);
  if (at === -1) list.push({ post: postId, by: me, at: Date.now() });
  else list.splice(at, 1);
  write(K.votes, list.slice(-4000));
  emit();
  return at === -1;
}

export function feed(me = null) {
  const all = comments();
  return posts()
    .slice()
    .sort((a, b) => b.at - a.at)
    .slice(0, 60)
    .map((post) => ({
      id: post.id,
      body: post.body,
      at: post.at,
      ...authorOf(post.author),
      votes: voteCount(post.id),
      voted: me ? hasVoted(me, post.id) : false,
      comments: all
        .filter((c) => c.post === post.id)
        .sort((a, b) => a.at - b.at)
        .map((c) => ({ id: c.id, body: c.body, at: c.at, ...authorOf(c.author) })),
    }));
}

export function createPost(me, text) {
  const body = String(text || "").trim().slice(0, 400);
  if (!body) return false;
  const list = posts();
  list.unshift({ id: "p" + Date.now() + Math.random().toString(36).slice(2, 6), author: me, body, at: Date.now() });
  write(K.posts, list.slice(0, 200));
  emit();
  return true;
}

export function createComment(me, postId, text) {
  const body = String(text || "").trim().slice(0, 280);
  if (!body) return false;
  const list = comments();
  list.push({ id: "c" + Date.now() + Math.random().toString(36).slice(2, 6), post: postId, author: me, body, at: Date.now() });
  write(K.comments, list.slice(-800));
  emit();
  return true;
}
