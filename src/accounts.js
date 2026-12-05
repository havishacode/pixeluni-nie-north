// Username directory: names are locked to one college email.
// Stored in localStorage so the site stays a static build (GitHub Pages friendly).
const DIR_KEY = "pixeluni.accounts.v1";
const SESSION_KEY = "pixeluni.session.v1";
const lookKey = (email) => "pixeluni.look.v1:" + email;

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

export function directory() {
  const list = read(DIR_KEY, []);
  return Array.isArray(list) ? list : [];
}

export function memberCount() {
  return directory().length;
}

export function validate({ username, usn, email }) {
  const name = String(username || "").trim();
  const mail = String(email || "").trim().toLowerCase();
  const id = String(usn || "").trim();

  if (name.length < 3 || name.length > 16) return "Username needs 3–16 characters.";
  if (!/^[a-z0-9_]+$/i.test(name)) return "Username can only use letters, numbers and underscores.";
  if (!/^[a-z0-9]{5,15}$/i.test(id)) return "Enter your USN (5–15 letters or numbers).";
  if (!/^[^@\s]+@nie\.ac\.in$/.test(mail)) return "Use your college email — it has to end in @nie.ac.in.";
  return null;
}

// Creates the account, or signs an existing one back in.
export function enter({ username, usn, email }) {
  const problem = validate({ username, usn, email });
  if (problem) return { ok: false, error: problem };

  const name = String(username).trim();
  const mail = String(email).trim().toLowerCase();
  const dir = directory();
  const byName = dir.find((a) => a.name.toLowerCase() === name.toLowerCase());
  const byMail = dir.find((a) => a.email === mail);

  if (byName && byName.email !== mail) {
    return { ok: false, error: `“${byName.name}” is already locked to another @nie.ac.in email. Pick a different username.` };
  }
  if (byMail && byMail.name.toLowerCase() !== name.toLowerCase()) {
    return { ok: false, error: `That email is already linked to “${byMail.name}”. Sign in with that username.` };
  }

  let account = byMail;
  if (!account) {
    account = { name, email: mail, usn: String(usn).trim().toUpperCase(), created: Date.now() };
    dir.push(account);
  } else {
    account.usn = String(usn).trim().toUpperCase();
  }
  write(DIR_KEY, dir);
  write(SESSION_KEY, { username: account.name, email: account.email });

  return { ok: true, account, returning: Boolean(byMail) };
}

export function session() {
  const s = read(SESSION_KEY, null);
  return s && s.email && s.username ? s : null;
}

export function clearSession() {
  try {
    localStorage.removeItem(SESSION_KEY);
  } catch {
    /* ignore */
  }
}

export function savedLook(email) {
  return read(lookKey(email), null);
}

export function saveLook(email, look) {
  write(lookKey(email), look);
}
