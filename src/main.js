import "./style.css";
import { initCreator } from "./creator.js";
import { Campus } from "./game.js";
import { startFloaties } from "./landing.js";
import { initSocial } from "./social-ui.js";
import * as store from "./store.js";

const $ = (id) => document.getElementById(id);
const SCREENS = ["vLanding", "vStart", "vMake", "vGame"];

function show(view) {
  for (const v of SCREENS) $(v).classList.toggle("hide", v !== view);
  document.body.classList.toggle("playing", view === "vGame");
  document.body.classList.toggle("landing-on", view === "vLanding");
}

let toastTimer = 0;
function toast(text) {
  const box = $("toast");
  if (!box) return;
  box.textContent = text;
  box.classList.remove("hide");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => box.classList.add("hide"), 2400);
}

function paintWho(person) {
  const text = person ? person.name + " · " + person.email : "";
  document.querySelectorAll("[data-who]").forEach((el) => {
    el.textContent = text;
  });
}

/* ---------------- sign in / sign up / verify ---------------- */
let authMode = store.hosted ? "signin" : "local";
let pendingEmail = "";

function setAuthMode(mode) {
  authMode = mode;
  const hosted = store.hosted;
  const verifying = mode === "verify";

  document.querySelectorAll("[data-newonly]").forEach((n) => {
    n.classList.toggle("hide", hosted && mode !== "signup");
  });
  document.querySelectorAll("[data-hostedonly]").forEach((n) => {
    n.classList.toggle("hide", !hosted || verifying);
  });
  document.querySelectorAll("[data-codeonly]").forEach((n) => {
    n.classList.toggle("hide", !verifying);
  });

  $("authTitle").textContent = verifying
    ? "Verify your email"
    : hosted && mode === "signup"
      ? "Create your account"
      : "Sign in to campus";
  $("authSub").textContent = !hosted
    ? "Your username gets locked to your NIE email, so nobody else can take it."
    : verifying
      ? "One last step before your pixel pal exists."
      : mode === "signup"
        ? "One name per student. Your username is locked to your verified college email."
        : "Sign in with your college email and password.";
  $("authGo").textContent = verifying ? "Verify & enter" : hosted && mode === "signup" ? "Create account" : "Continue";
  $("authSwitch").classList.toggle("hide", !hosted || verifying);
  $("authMode").textContent = mode === "signup" ? "Already have an account? Sign in" : "New here? Create your account";
  $("authResend").classList.toggle("hide", !verifying);
  $("authNote").textContent = !hosted
    ? "Local mode: accounts and chats live in this browser only."
    : verifying
      ? "We emailed a 6-digit code to " + (pendingEmail || "your college inbox") + ". It expires after an hour."
      : mode === "signup"
        ? "We email a verification code to your @nie.ac.in address."
        : "";
  $("authErr").textContent = "";
  $("fCode").value = "";
}

async function enterCampus() {
  const person = await store.me();
  if (!person) return;
  if (store.hosted && person.verified === false) {
    pendingEmail = person.email;
    setAuthMode("verify");
    $("auth").classList.remove("hide");
    $("fCode").focus();
    return;
  }
  $("auth").classList.add("hide");
  paintWho(person);
  const look = person.look ? { ...person.look, name: person.look.name || person.name } : null;
  creator.open(look || undefined, { skipPicker: Boolean(look) });
  if (!look) show("vStart");
}

$("login").onclick = () => {
  pendingEmail = "";
  setAuthMode(store.hosted ? "signin" : "local");
  $("auth").classList.remove("hide");
  $("fUser").focus();
};

$("authBack").onclick = () => $("auth").classList.add("hide");

$("authMode").onclick = () => setAuthMode(authMode === "signup" ? "signin" : "signup");

$("authResend").onclick = async () => {
  const r = await store.resendCode(pendingEmail || $("fMail").value);
  if (r.ok) {
    $("authErr").textContent = "";
    $("authNote").textContent = "New code sent to " + pendingEmail + ". Check your inbox.";
  } else {
    $("authErr").textContent = r.error;
  }
};

$("authForm").onsubmit = async (e) => {
  e.preventDefault();
  const username = $("fUser").value;
  const usn = $("fUsn").value;
  const email = $("fMail").value;
  const password = $("fPass").value;
  $("authErr").textContent = "";

  if (!store.hosted) {
    const result = await store.signIn({ username, usn, email });
    if (!result.ok) {
      $("authErr").textContent = result.error;
      return;
    }
    await enterCampus();
    return;
  }

  if (authMode === "verify") {
    const result = await store.verifyCode({ email: pendingEmail || email, token: $("fCode").value });
    if (!result.ok) {
      $("authErr").textContent = result.error;
      return;
    }
    await enterCampus();
    return;
  }

  if (authMode === "signup") {
    const result = await store.signUp({ username, usn, email, password });
    if (!result.ok) {
      $("authErr").textContent = result.error;
      return;
    }
    if (result.needsCode) {
      pendingEmail = String(email).trim().toLowerCase();
      setAuthMode("verify");
      $("fCode").focus();
      return;
    }
    await enterCampus();
    return;
  }

  const result = await store.signIn({ email, password });
  if (!result.ok) {
    $("authErr").textContent = result.error;
    if (/confirm your email/i.test(result.error || "")) {
      pendingEmail = String(email).trim().toLowerCase();
      setAuthMode("verify");
      $("fCode").focus();
    }
    return;
  }
  await enterCampus();
};

/* ---------------- character + campus ---------------- */
let creator;
let socialUI;

const campus = new Campus($("game"), {
  onEdit: () => {
    campus.stop();
    creator.open(undefined, { skipPicker: true });
    show("vMake");
  },
});

creator = initCreator({
  show,
  onPlay: async (look) => {
    await store.saveLook(look);
    campus.setLook(look);
    show("vGame");
    campus.start();
    socialUI.start();
  },
});

socialUI = initSocial({ toast, onPeople: (list) => campus.setPeople(list) });
campus.onPerson = (id) => socialUI.openProfile(id);

document.querySelectorAll("[data-out]").forEach((b) => {
  b.onclick = async () => {
    campus.stop();
    socialUI.stop();
    await store.signOut();
    paintWho(null);
    show("vLanding");
  };
});

/* ---------------- boot ---------------- */
startFloaties($("floaties"));
setAuthMode(authMode);

(async () => {
  const person = await store.me();
  if (!person) {
    paintWho(null);
    show("vLanding");
    return;
  }
  if (store.hosted && person.verified === false) {
    paintWho(null);
    show("vLanding");
    pendingEmail = person.email;
    setAuthMode("verify");
    $("auth").classList.remove("hide");
    return;
  }
  paintWho(person);
  const look = person.look ? { ...person.look, name: person.look.name || person.name } : null;
  creator.open(look || undefined, { skipPicker: Boolean(look) });
  if (!look) show("vStart");
})();
