import "./style.css";
import { initCreator } from "./creator.js";
import { fullscreenOn, requestFullscreen } from "./fullscreen.js";
import { Campus } from "./game.js";
import { startFloaties } from "./landing.js";
import { initSocial } from "./social-ui.js";
import { initSus } from "./sus.js";
import { initCollegeRun } from "./collegerun.js";
import { initLudo } from "./games/ludo.js";
import { initChess } from "./games/chess.js";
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

/* ---------------- desktop / mobile play mode ---------------- */
const MODE_KEY = "pixeluni-play-mode";
let playMode = "desktop";

function guessMode() {
  return window.matchMedia("(pointer: coarse)").matches && window.innerWidth < 900 ? "mobile" : "desktop";
}

function setPlayMode(mode, { save = true, goFull = false } = {}) {
  playMode = mode === "mobile" ? "mobile" : "desktop";
  document.body.classList.toggle("mobile-ui", playMode === "mobile");
  const desk = $("modeDesk");
  const mob = $("modeMob");
  if (desk) desk.classList.toggle("on", playMode === "desktop");
  if (mob) mob.classList.toggle("on", playMode === "mobile");
  if ($("modeNote")) {
    $("modeNote").textContent =
      playMode === "mobile"
        ? "Mobile mode: big touch buttons, fullscreen in portrait or landscape."
        : "Pick Mobile for big touch controls and fullscreen.";
  }
  if (save) {
    try {
      localStorage.setItem(MODE_KEY, playMode);
    } catch {
      /* private mode */
    }
  }
  if (goFull && playMode === "mobile") requestFullscreen();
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

$("modeDesk").onclick = () => setPlayMode("desktop");
$("modeMob").onclick = () => setPlayMode("mobile", { goFull: true });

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
    if (playMode === "mobile" && !fullscreenOn()) requestFullscreen();
    await store.saveLook(look);
    campus.setLook(look);
    show("vGame");
    campus.start();
    socialUI.start();
  },
});

socialUI = initSocial({ toast, onPeople: (list) => campus.setPeople(list) });
campus.onPerson = (id) => socialUI.openProfile(id);

const sus = initSus({
  onOpen: () => campus.stop(),
  onClose: () => {
    show("vGame");
    campus.start();
  },
});

$("gate").onclick = async () => {
  if (playMode === "mobile" && !fullscreenOn()) requestFullscreen();
  const person = await store.me();
  if (!person) return;
  sus.open({ name: person.name || person.look?.name || "You", look: person.look || null });
};

const collegeRun = initCollegeRun({
  onOpen: () => campus.stop(),
  onClose: () => {
    show("vGame");
    campus.start();
  },
});

$("runGate").onclick = async () => {
  if (playMode === "mobile" && !fullscreenOn()) requestFullscreen();
  const person = await store.me();
  if (!person) return;
  collegeRun.open({ name: person.name || person.look?.name || "You", look: person.look || null });
};

// Ludo and chess sit beside Station Sus in the courtyard. Both are realtime
// tables with real students only, so they open straight into matchmaking.
const pauseCampus = () => campus.stop();
const resumeCampus = () => {
  show("vGame");
  campus.start();
};
const ludo = initLudo({ onOpen: pauseCampus, onClose: resumeCampus, toast });
const chess = initChess({ onOpen: pauseCampus, onClose: resumeCampus, toast });

$("ludoGate").onclick = async () => {
  if (playMode === "mobile" && !fullscreenOn()) requestFullscreen();
  const person = await store.me();
  if (!person) return;
  ludo.open(person);
};

$("chessGate").onclick = async () => {
  if (playMode === "mobile" && !fullscreenOn()) requestFullscreen();
  const person = await store.me();
  if (!person) return;
  chess.open(person);
};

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

let savedMode = "";
try {
  savedMode = localStorage.getItem(MODE_KEY) || "";
} catch {
  /* private mode */
}
setPlayMode(savedMode || guessMode(), { save: false });
window.addEventListener("resize", () => {
  if (!document.body.classList.contains("mobile-ui")) return;
  // Keep the page sized to the visible viewport as Chrome hides/shows its toolbar.
  document.documentElement.style.setProperty("--vh", window.innerHeight * 0.01 + "px");
});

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
