// Hosted mode: Supabase auth + Postgres + realtime presence.
// Only the *public* anon key lives in the browser; every rule that matters
// (college-only signup, unique usernames, friends-only chat) is enforced by
// Postgres RLS in supabase/schema.sql, not by this file.
import { createClient } from "@supabase/supabase-js";

const env = (import.meta && import.meta.env) || {};
const URL = env.VITE_SUPABASE_URL || "";
const ANON = env.VITE_SUPABASE_ANON_KEY || "";

export const hosted = Boolean(URL && ANON);

export const db = hosted
  ? createClient(URL, ANON, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
    })
  : null;

/* ---------------- change notifications ---------------- */
const listeners = new Set();

export function subscribe(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function notify() {
  listeners.forEach((fn) => {
    try {
      fn();
    } catch {
      /* ignore a broken listener */
    }
  });
}

if (hosted) {
  db.auth.onAuthStateChange(() => notify());
}

/* ---------------- helpers ---------------- */
export function cleanInstagram(value) {
  return String(value || "")
    .trim()
    .replace(/^@+/, "")
    .replace(/^https?:\/\/(www\.)?instagram\.com\//i, "")
    .replace(/\/+$/, "")
    .replace(/[^A-Za-z0-9._]/g, "")
    .slice(0, 30);
}

function rowProfile(row) {
  if (!row) return null;
  return {
    id: row.id,
    email: row.email,
    name: row.username,
    usn: row.usn || "",
    section: row.section || "",
    about: row.about || "",
    instagram: row.instagram || "",
    look: row.look || null,
  };
}

function friendly(message) {
  const m = String(message || "");
  if (/only @nie\.ac\.in/i.test(m)) return "Use your college email — it has to end in @nie.ac.in.";
  if (/already taken/i.test(m)) return "That username is already taken. Pick another one.";
  if (/invalid username/i.test(m)) return "Username needs 3–16 letters, numbers or underscores.";
  if (/valid usn/i.test(m)) return "Enter your USN (5–15 letters or numbers).";
  if (/already registered|already exists/i.test(m)) return "That email already has an account. Sign in instead.";
  if (/invalid login credentials/i.test(m)) return "Wrong email or password.";
  if (/email not confirmed/i.test(m)) return "Confirm your email first — check your @nie.ac.in inbox.";
  if (/token has expired|invalid.*(otp|token)|otp.*expired/i.test(m)) return "That code is wrong or has expired. Try again or resend it.";
  if (/expired/i.test(m)) return "That code has expired. Send a new one.";
  if (/password/i.test(m)) return "Password must be at least 8 characters.";
  if (/rate limit|too many/i.test(m)) return "Too many attempts. Wait a minute and try again.";
  return m || "Something went wrong. Try again.";
}

let currentId = null;

/* ---------------- auth ---------------- */
export async function signUp({ email, password, username, usn }) {
  const { data, error } = await db.auth.signUp({
    email: String(email).trim().toLowerCase(),
    password,
    options: {
      data: { username: String(username).trim().toLowerCase(), usn: String(usn).trim().toUpperCase() },
      emailRedirectTo: window.location.origin + window.location.pathname,
    },
  });
  if (error) return { ok: false, error: friendly(error.message) };
  if (!data.session) return { ok: true, needsCode: true };
  currentId = data.user ? data.user.id : null;
  notify();
  return { ok: true };
}

// 6-digit code from the "Confirm signup" email template ({{ .Token }}).
export async function verifyCode({ email, token }) {
  const { data, error } = await db.auth.verifyOtp({
    email: String(email).trim().toLowerCase(),
    token: String(token).replace(/\s+/g, ""),
    type: "signup",
  });
  if (error) return { ok: false, error: friendly(error.message) };
  currentId = data.user ? data.user.id : null;
  notify();
  return { ok: true };
}

export async function resendCode(email) {
  const { error } = await db.auth.resend({ type: "signup", email: String(email).trim().toLowerCase() });
  return error ? { ok: false, error: friendly(error.message) } : { ok: true };
}

export async function signIn({ email, password }) {
  const { data, error } = await db.auth.signInWithPassword({
    email: String(email).trim().toLowerCase(),
    password,
  });
  if (error) return { ok: false, error: friendly(error.message) };
  currentId = data.user ? data.user.id : null;
  notify();
  return { ok: true };
}

export async function signOut() {
  currentId = null;
  await stopPresence();
  await db.auth.signOut();
  notify();
}

export async function me() {
  const { data } = await db.auth.getUser();
  const user = data && data.user;
  if (!user) return null;
  currentId = user.id;
  // Email is not selectable by students (see the column grants in schema.sql),
  // so it comes from the auth session instead.
  const { data: row } = await db
    .from("profiles")
    .select("id, username, usn, section, about, instagram, look")
    .eq("id", user.id)
    .maybeSingle();
  const base = (row && { ...rowProfile(row), email: user.email }) || {
    id: user.id,
    email: user.email,
    name: String(user.email || "student").split("@")[0],
    usn: "",
    section: "",
    about: "",
    instagram: "",
    look: null,
  };
  // Verified students only get past the sign-in screen and into the creator.
  return { ...base, verified: Boolean(user.email_confirmed_at || user.confirmed_at) };
}

/* ---------------- profiles ---------------- */
export async function profile(id) {
  const { data } = await db
    .from("profiles")
    .select("id, username, usn, section, about, instagram, look")
    .eq("id", id)
    .maybeSingle();
  return rowProfile(data);
}

export async function updateProfile(patch) {
  const self = await me();
  if (!self) return false;
  const clean = {};
  if (patch.section !== undefined) clean.section = String(patch.section).slice(0, 24);
  if (patch.about !== undefined) clean.about = String(patch.about).slice(0, 180);
  if (patch.instagram !== undefined) clean.instagram = cleanInstagram(patch.instagram);
  if (patch.look !== undefined) clean.look = patch.look;
  if (!Object.keys(clean).length) return false;
  const { error } = await db.from("profiles").update(clean).eq("id", self.id);
  notify();
  return !error;
}

/* ---------------- snapshot ---------------- */
export async function snapshot() {
  const self = await me();
  if (!self) return { me: null, online: [], following: [], friends: [], incoming: [] };

  const [profsRes, followRes, shipRes] = await Promise.all([
    db.from("profiles").select("id, username, usn, section, about, instagram, look"),
    db.from("follows").select("following").eq("follower", self.id),
    db.from("friendships").select("requester, addressee, status").or(`requester.eq.${self.id},addressee.eq.${self.id}`),
  ]);

  const profMap = new Map();
  (profsRes.data || []).forEach((row) => profMap.set(row.id, rowProfile(row)));

  const friendsSet = new Set();
  const sentSet = new Set();
  const incomingSet = new Set();

  (shipRes.data || []).forEach((row) => {
    const other = row.requester === self.id ? row.addressee : row.requester;
    if (row.status === "accepted") friendsSet.add(other);
    else if (row.requester === self.id) sentSet.add(other);
    else incomingSet.add(other);
  });

  const followingIds = (followRes.data || []).map((row) => row.following);

  const relationOf = (id) => {
    if (friendsSet.has(id)) return "friends";
    if (sentSet.has(id)) return "sent";
    if (incomingSet.has(id)) return "incoming";
    return "none";
  };

  const online = onlineNow()
    .filter((p) => p.id !== self.id)
    .map((p) => {
      const known = profMap.get(p.id) || {};
      return {
        id: p.id,
        name: p.name || known.name || "Student",
        look: p.look || known.look || null,
        section: p.section || known.section || "",
        relation: relationOf(p.id),
      };
    })
    .sort((a, b) => (a.relation === b.relation ? a.name.localeCompare(b.name) : a.relation === "friends" ? -1 : 1));

  const asProfile = (id, relation) => {
    const p = profMap.get(id) || { id, name: "Student", look: null, section: "" };
    return { ...p, relation };
  };

  return {
    me: self,
    online,
    following: followingIds.map((id) => asProfile(id, "following")),
    friends: Array.from(friendsSet).map((id) => asProfile(id, "friends")),
    incoming: Array.from(incomingSet).map((id) => asProfile(id, "incoming")),
  };
}

/* ---------------- follows ---------------- */
export async function toggleFollow(id) {
  const self = await me();
  if (!self || self.id === id) return false;
  const { data } = await db.from("follows").select("following").eq("follower", self.id).eq("following", id).maybeSingle();
  if (data) {
    await db.from("follows").delete().eq("follower", self.id).eq("following", id);
    notify();
    return false;
  }
  await db.from("follows").insert({ follower: self.id, following: id });
  notify();
  return true;
}

/* ---------------- friends ---------------- */
export async function sendRequest(id) {
  const self = await me();
  if (!self || self.id === id) return false;
  const { error } = await db.from("friendships").insert({ requester: self.id, addressee: id, status: "pending" });
  notify();
  return !error;
}

export async function acceptRequest(id) {
  const self = await me();
  if (!self) return false;
  const { error } = await db
    .from("friendships")
    .update({ status: "accepted" })
    .eq("requester", id)
    .eq("addressee", self.id);
  notify();
  return !error;
}

/* ---------------- chat ---------------- */
export async function thread(id) {
  const self = await me();
  if (!self) return [];
  const { data, error } = await db
    .from("messages")
    .select("sender, body, created_at")
    .or(`and(sender.eq.${self.id},recipient.eq.${id}),and(sender.eq.${id},recipient.eq.${self.id})`)
    .order("created_at", { ascending: true })
    .limit(200);
  if (error) return [];
  return (data || []).map((row) => ({ from: row.sender, text: row.body, at: Date.parse(row.created_at) }));
}

export async function sendMessage(id, text) {
  const self = await me();
  if (!self) return false;
  const body = String(text || "").trim().slice(0, 200);
  if (!body) return false;
  const { error } = await db.from("messages").insert({ sender: self.id, recipient: id, body });
  notify();
  return !error;
}

/* ---------------- blog ---------------- */
export async function feed() {
  const self = await me();
  const { data: rows, error } = await db
    .from("posts")
    .select("id, author, body, created_at")
    .order("created_at", { ascending: false })
    .limit(60);
  if (error || !rows || !rows.length) return [];

  const ids = rows.map((row) => row.id);
  // People you follow are shown first; the sorting happens after the rows load.
  const followQuery = self
    ? db.from("follows").select("following").eq("follower", self.id)
    : Promise.resolve({ data: [] });
  const [commentsRes, profsRes, votesRes, followRes] = await Promise.all([
    db
      .from("post_comments")
      .select("id, post_id, author, body, created_at")
      .in("post_id", ids)
      .order("created_at", { ascending: true })
      .limit(400),
    db.from("profiles").select("id, username, section, look"),
    db.from("post_votes").select("post_id, voter").in("post_id", ids).limit(5000),
    followQuery,
  ]);

  const people = new Map();
  (profsRes.data || []).forEach((p) => people.set(p.id, p));
  const who = (id) => {
    const p = people.get(id);
    return { name: (p && p.username) || "Student", look: (p && p.look) || null, section: (p && p.section) || "" };
  };

  const byId = new Map();
  const posts = rows.map((row) => {
    const post = {
      id: row.id,
      author: row.author,
      body: row.body,
      at: Date.parse(row.created_at),
      ...who(row.author),
      votes: 0,
      voted: false,
      comments: [],
    };
    byId.set(post.id, post);
    return post;
  });

  (votesRes.data || []).forEach((row) => {
    const post = byId.get(row.post_id);
    if (!post) return;
    post.votes += 1;
    if (self && row.voter === self.id) post.voted = true;
  });

  (commentsRes.data || []).forEach((row) => {
    const post = byId.get(row.post_id);
    if (!post) return;
    post.comments.push({
      id: row.id,
      author: row.author,
      body: row.body,
      at: Date.parse(row.created_at),
      ...who(row.author),
    });
  });

  const followed = new Set((followRes.data || []).map((row) => row.following));
  const rank = (post) => (followed.has(post.author) ? 0 : 1);
  posts.sort((a, b) => rank(a) - rank(b) || b.at - a.at);

  return posts;
}

export async function createPost(text) {
  const self = await me();
  if (!self) return false;
  const body = String(text || "").trim().slice(0, 400);
  if (!body) return false;
  const { error } = await db.from("posts").insert({ author: self.id, body });
  notify();
  return !error;
}

export async function createComment(postId, text) {
  const self = await me();
  if (!self) return false;
  const body = String(text || "").trim().slice(0, 280);
  if (!body) return false;
  const { error } = await db.from("post_comments").insert({ post_id: postId, author: self.id, body });
  notify();
  return !error;
}

// One upvote per student per post; clicking again takes it back.
export async function toggleVote(postId) {
  const self = await me();
  if (!self) return { ok: false };
  const { data, error } = await db
    .from("post_votes")
    .select("post_id")
    .eq("post_id", postId)
    .eq("voter", self.id)
    .maybeSingle();
  if (error) return { ok: false };
  if (data) {
    const { error: delError } = await db.from("post_votes").delete().eq("post_id", postId).eq("voter", self.id);
    notify();
    return { ok: !delError };
  }
  const { error: insError } = await db.from("post_votes").insert({ post_id: postId, voter: self.id });
  notify();
  return { ok: !insError };
}

/* ---------------- notifications ---------------- */
// Rows are written by Postgres triggers (see schema.sql section 9), so every
// student gets them even when the other person is on another device.
export async function notifications() {
  const self = await me();
  if (!self) return [];
  const { data: rows, error } = await db
    .from("notifications")
    .select("id, actor, kind, post_id, read_at, created_at")
    .eq("user_id", self.id)
    .order("created_at", { ascending: false })
    .limit(40);
  if (error || !rows || !rows.length) return [];

  const actorIds = Array.from(new Set(rows.map((row) => row.actor)));
  const postIds = Array.from(new Set(rows.map((row) => row.post_id).filter((id) => id !== null && id !== undefined)));
  const [peopleRes, postsRes] = await Promise.all([
    db.from("profiles").select("id, username, look").in("id", actorIds),
    postIds.length
      ? db.from("posts").select("id, body").in("id", postIds)
      : Promise.resolve({ data: [] }),
  ]);

  const people = new Map();
  (peopleRes.data || []).forEach((p) => people.set(p.id, p));
  const bodies = new Map();
  (postsRes.data || []).forEach((p) => bodies.set(String(p.id), p.body));

  return rows.map((row) => {
    const person = people.get(row.actor) || {};
    return {
      id: row.id,
      kind: row.kind,
      at: Date.parse(row.created_at),
      read: Boolean(row.read_at),
      post: row.post_id === null || row.post_id === undefined ? null : String(row.post_id),
      snippet: row.post_id === null ? "" : String(bodies.get(String(row.post_id)) || "").slice(0, 80),
      actor: { id: row.actor, name: person.username || "Student", look: person.look || null },
    };
  });
}

export async function unreadNotifications() {
  const self = await me();
  if (!self) return 0;
  const { count, error } = await db
    .from("notifications")
    .select("id", { count: "exact", head: true })
    .eq("user_id", self.id)
    .is("read_at", null);
  return error ? 0 : count || 0;
}

export async function markNotificationsRead() {
  const self = await me();
  if (!self) return false;
  const { error } = await db
    .from("notifications")
    .update({ read_at: new Date().toISOString() })
    .eq("user_id", self.id)
    .is("read_at", null);
  return !error;
}

export async function friendCount(id) {
  const { data, error } = await db.rpc("friend_count", { who: id });
  if (error) return 0;
  return Number(data) || 0;
}

/* ---------------- presence ---------------- */
let channel = null;

export function onlineNow() {
  if (!channel) return [];
  const state = channel.presenceState();
  const out = [];
  Object.keys(state).forEach((key) => {
    (state[key] || []).forEach((p) => out.push({ id: key, ...p }));
  });
  return out;
}

export async function startPresence(self) {
  if (!hosted || channel || !self) return;
  channel = db.channel("pixeluni-campus", { config: { presence: { key: self.id } } });
  channel.on("presence", { event: "sync" }, () => notify());
  channel.on("presence", { event: "join" }, () => notify());
  channel.on("presence", { event: "leave" }, () => notify());
  channel.on("postgres_changes", { event: "INSERT", schema: "public", table: "messages" }, () => notify());
  channel.on("postgres_changes", { event: "INSERT", schema: "public", table: "posts" }, () => notify());
  channel.on("postgres_changes", { event: "INSERT", schema: "public", table: "post_comments" }, () => notify());
  channel.on("postgres_changes", { event: "INSERT", schema: "public", table: "post_votes" }, () => notify());
  channel.on("postgres_changes", { event: "INSERT", schema: "public", table: "notifications" }, () => notify());
  await channel.subscribe((status) => {
    if (status === "SUBSCRIBED") {
      channel.track({
        name: self.name,
        look: self.look,
        section: self.section,
        usn: self.usn,
      });
      notify();
    }
  });
}

export async function stopPresence() {
  if (!channel) return;
  try {
    await channel.untrack();
    await db.removeChannel(channel);
  } catch {
    /* ignore */
  }
  channel = null;
  notify();
}

export async function currentUserId() {
  return currentId;
}
