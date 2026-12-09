// One interface for the whole app. With VITE_SUPABASE_URL + VITE_SUPABASE_ANON_KEY
// set, everything goes through the hosted backend (real college email
// verification, global usernames, server-enforced friends and chat).
// Without them the site falls back to the original local browser store so it
// still runs straight from GitHub Pages.
import * as accounts from "./accounts.js";
import * as local from "./social.js";
import * as backend from "./backend.js";

export const hosted = backend.hosted;

function empty() {
  return { me: null, online: [], following: [], friends: [], incoming: [] };
}

/* ---------------- auth ---------------- */
export async function signUp({ username, usn, email, password }) {
  if (!hosted) return { ok: false, error: "Hosted mode is not configured." };
  const problem = checkFields({ username, usn, email });
  if (problem) return { ok: false, error: problem };
  if (String(password || "").length < 8) return { ok: false, error: "Password must be at least 8 characters." };
  return backend.signUp({ username, usn, email, password });
}

export async function verifyCode({ email, token }) {
  if (!hosted) return { ok: false, error: "Hosted mode is not configured." };
  if (!/^\d{6}$/.test(String(token || "").trim())) return { ok: false, error: "Enter the 6-digit code from your email." };
  return backend.verifyCode({ email, token });
}

export async function resendCode(email) {
  if (!hosted) return { ok: false, error: "Hosted mode is not configured." };
  return backend.resendCode(email);
}

export async function signIn(fields) {
  if (hosted) return backend.signIn({ email: fields.email, password: fields.password });
  const result = accounts.enter({ username: fields.username, usn: fields.usn, email: fields.email });
  return result.ok ? { ok: true } : { ok: false, error: result.error };
}

export async function signOut() {
  if (hosted) return backend.signOut();
  accounts.clearSession();
}

export async function me() {
  if (hosted) return backend.me();
  const session = accounts.session();
  if (!session) return null;
  const p = local.profile(session.email);
  return {
    id: session.email,
    email: session.email,
    name: session.username,
    usn: p.usn,
    look: p.look,
    section: p.section,
    about: p.about,
    instagram: p.instagram,
    verified: true,
  };
}

function checkFields({ username, usn, email }) {
  return accounts.validate({ username, usn, email });
}

/* ---------------- social data ---------------- */
export async function snapshot() {
  if (hosted) return backend.snapshot();

  const session = accounts.session();
  if (!session) return empty();
  const self = await me();

  const withProfile = (email, relation) => {
    const p = local.profile(email);
    return { id: email, name: p.name, look: p.look, section: p.section, relation };
  };

  const online = local.onlinePlayers(session.email).map((p) => ({
    id: p.email,
    name: p.name,
    look: p.look,
    section: p.section,
    relation: p.relation,
  }));

  return {
    me: self,
    online,
    following: local.following(session.email).map((email) => withProfile(email, "following")),
    friends: local.friends(session.email).map((email) => withProfile(email, "friends")),
    incoming: local.incoming(session.email).map((p) => ({ id: p.email, name: p.name, look: p.look, section: p.section, relation: "incoming" })),
  };
}

export async function profile(id) {
  if (hosted) return backend.profile(id);
  const p = local.profile(id);
  return { id, name: p.name, look: p.look, section: p.section, about: p.about, instagram: p.instagram, usn: p.usn, email: id };
}

export async function updateProfile(patch) {
  if (hosted) return backend.updateProfile(patch);
  const session = accounts.session();
  if (!session) return false;
  local.updateProfile(session.email, patch);
  return true;
}

export async function saveLook(look) {
  if (hosted) return backend.updateProfile({ look });
  const session = accounts.session();
  if (session) accounts.saveLook(session.email, look);
  return true;
}

export async function toggleFollow(id) {
  if (hosted) return backend.toggleFollow(id);
  const session = accounts.session();
  if (!session) return false;
  return local.toggleFollow(session.email, id);
}

export async function sendRequest(id) {
  if (hosted) return backend.sendRequest(id);
  const session = accounts.session();
  if (!session) return false;
  return local.sendRequest(session.email, id);
}

export async function acceptRequest(id) {
  if (hosted) return backend.acceptRequest(id);
  const session = accounts.session();
  if (!session) return false;
  return local.acceptRequest(session.email, id);
}

export async function thread(id) {
  if (hosted) return backend.thread(id);
  const session = accounts.session();
  if (!session) return [];
  return local.thread(session.email, id);
}

export async function sendMessage(id, text) {
  if (hosted) return backend.sendMessage(id, text);
  const session = accounts.session();
  if (!session) return false;
  return local.sendMessage(session.email, id, text);
}

/* ---------------- blog ---------------- */
export async function feed() {
  if (hosted) return backend.feed();
  const session = accounts.session();
  if (!session) return [];
  return local.feed(session.email);
}

export async function toggleVote(postId) {
  if (hosted) return backend.toggleVote(postId);
  const session = accounts.session();
  if (!session) return { ok: false };
  local.toggleVote(session.email, postId);
  return { ok: true };
}

export async function createPost(text) {
  if (hosted) return backend.createPost(text);
  const session = accounts.session();
  if (!session) return false;
  return local.createPost(session.email, text);
}

export async function createComment(postId, text) {
  if (hosted) return backend.createComment(postId, text);
  const session = accounts.session();
  if (!session) return false;
  return local.createComment(session.email, postId, text);
}

export async function friendCount(id) {
  if (hosted) return backend.friendCount(id);
  return local.friends(id).length;
}

/* ---------------- notifications ---------------- */
export async function notifications() {
  if (hosted) return backend.notifications();
  const session = accounts.session();
  if (!session) return [];
  return local.notifications(session.email);
}

export async function unreadNotifications() {
  if (hosted) return backend.unreadNotifications();
  const session = accounts.session();
  if (!session) return 0;
  return local.unreadNotifications(session.email);
}

export async function markNotificationsRead() {
  if (hosted) return backend.markNotificationsRead();
  const session = accounts.session();
  if (!session) return false;
  return local.markNotificationsRead(session.email);
}

/* ---------------- presence + live updates ---------------- */
let beat = 0;

export function subscribe(fn) {
  return hosted ? backend.subscribe(fn) : local.subscribe(fn);
}

export async function startPresence() {
  if (hosted) {
    const self = await backend.me();
    if (self) await backend.startPresence(self);
    return;
  }
  const session = accounts.session();
  if (!session) return;
  const announce = () => local.heartbeat(session.email, session.username);
  announce();
  clearInterval(beat);
  beat = setInterval(announce, 15000);
}

export async function stopPresence() {
  clearInterval(beat);
  beat = 0;
  if (hosted) return backend.stopPresence();
  const session = accounts.session();
  if (session) local.goOffline(session.email);
}

export { checkFields };
