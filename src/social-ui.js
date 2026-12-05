import { drawSprite, defaultLook } from "./pixels.js";
import * as store from "./store.js";

const $ = (id) => document.getElementById(id);

function paintAvatar(canvas, look) {
  const ctx = canvas.getContext("2d");
  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  drawSprite(ctx, look || defaultLook("any"), Math.max(1, Math.floor(canvas.width / 16)), false);
}

function el(tag, cls, text) {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text !== undefined) node.textContent = text;
  return node;
}

export function initSocial({ toast, onPeople } = {}) {
  let me = null;
  let state = { online: [], following: [], friends: [], incoming: [] };
  let chatWith = null;
  let chatMessages = [];
  let timer = 0;

  const overlays = () => Array.from(document.querySelectorAll(".overlay")).filter((n) => !n.classList.contains("hide"));

  function relationOf(id) {
    if (!me) return "none";
    if (me.id === id) return "self";
    if (state.friends.some((p) => p.id === id)) return "friends";
    const online = state.online.find((p) => p.id === id);
    return online ? online.relation : "none";
  }

  function publish() {
    if (onPeople) onPeople(state.online.map((p) => ({ email: p.id, name: p.name, look: p.look })));
  }

  async function refresh() {
    state = await store.snapshot();
    me = state.me;
    publish();
    if (!$("social").classList.contains("hide")) renderPeople();
    if (chatWith) await loadThread();
  }

  /* ---------------- people panel ---------------- */
  function personRow(person, sub) {
    const row = el("div", "person");
    const cv = el("canvas");
    cv.width = 32;
    cv.height = 36;
    cv.style.cursor = "pointer";
    cv.onclick = () => openProfile(person.id);
    paintAvatar(cv, person.look);
    row.appendChild(cv);

    const info = el("div", "person-info");
    const name = el("b", "", person.name);
    name.onclick = () => openProfile(person.id);
    info.appendChild(name);
    info.appendChild(el("small", "", sub));
    row.appendChild(info);
    return row;
  }

  function renderPeople() {
    const list = $("people");
    if (!list) return;
    list.innerHTML = "";
    if (!me) return;

    state.incoming.forEach((p) => {
      const row = personRow(p, "wants to be friends");
      const yes = el("button", "mini go", "Accept");
      yes.onclick = async () => {
        await store.acceptRequest(p.id);
        toast && toast("You are now friends with " + p.name);
        await refresh();
      };
      row.appendChild(yes);
      list.appendChild(row);
    });

    if (!state.online.length) {
      list.appendChild(
        el(
          "p",
          "people-empty",
          store.hosted
            ? "Nobody else is on campus right now. Invite a classmate to sign in and they'll appear here."
            : "Nobody else is online right now. Open this site in another tab or window to see a classmate."
        )
      );
    }

    state.online.forEach((p) => {
      const row = personRow(p, (p.section || "no section") + " · online");
      const rel = p.relation;
      if (rel === "friends") {
        const chat = el("button", "mini", "Chat");
        chat.onclick = () => openChat(p);
        row.appendChild(chat);
      } else if (rel === "none") {
        const add = el("button", "mini", "Add");
        add.onclick = async () => {
          await store.sendRequest(p.id);
          toast && toast("Friend request sent to " + p.name);
          await refresh();
        };
        row.appendChild(add);
      } else {
        row.appendChild(el("span", "tag", rel === "sent" ? "requested" : "accept above"));
      }
      list.appendChild(row);
    });

    if (state.following.length) {
      list.appendChild(el("p", "people-sub", "Following"));
      state.following.forEach((p) => {
        list.appendChild(personRow(p, p.section || "no section"));
      });
    }

    if (state.friends.length) {
      list.appendChild(el("p", "people-sub", "Friends"));
      state.friends.forEach((p) => {
        const row = personRow(p, p.section || "no section");
        const chat = el("button", "mini", "Chat");
        chat.onclick = () => openChat(p);
        row.appendChild(chat);
        list.appendChild(row);
      });
    }
  }

  /* ---------------- chat ---------------- */
  async function loadThread() {
    if (!chatWith) return;
    chatMessages = await store.thread(chatWith);
    renderChat();
  }

  function renderChat() {
    if (!me) return;
    const empty = $("chatEmpty");
    const head = $("chatHead");
    const log = $("chatLog");
    const form = $("chatForm");
    if (!empty || !head || !log || !form) return;

    if (!chatWith) {
      empty.classList.remove("hide");
      head.classList.add("hide");
      log.classList.add("hide");
      form.classList.add("hide");
      return;
    }

    empty.classList.add("hide");
    head.classList.remove("hide");
    log.classList.remove("hide");

    const known =
      state.friends.find((p) => p.id === chatWith) ||
      state.online.find((p) => p.id === chatWith) ||
      state.following.find((p) => p.id === chatWith) ||
      { id: chatWith, name: "Student", look: null };

    head.innerHTML = "";
    const cv = el("canvas");
    cv.width = 24;
    cv.height = 27;
    paintAvatar(cv, known.look);
    head.appendChild(cv);
    head.appendChild(el("b", "", known.name));
    const isFriend = relationOf(chatWith) === "friends";
    if (!isFriend) head.appendChild(el("small", "", "friends only"));

    const wasAtBottom = log.scrollHeight - log.scrollTop - log.clientHeight < 24;
    log.innerHTML = "";
    if (!chatMessages.length) {
      log.appendChild(
        el("p", "chat-hint", isFriend ? "Say hi to " + known.name + "." : "Become friends to chat with " + known.name + ".")
      );
    }
    chatMessages.forEach((m) => {
      const row = el("div", "msg" + (m.from === me.id ? " mine" : ""));
      row.appendChild(el("span", "msg-body", m.text));
      row.appendChild(el("small", "", new Date(m.at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })));
      log.appendChild(row);
    });
    if (wasAtBottom) log.scrollTop = log.scrollHeight;
    form.classList.toggle("hide", !isFriend);
  }

  async function openChat(person) {
    chatWith = person.id;
    $("social").classList.remove("hide");
    renderPeople();
    await loadThread();
    const input = $("chatInput");
    if (input && !$("chatForm").classList.contains("hide")) input.focus();
  }

  /* ---------------- profiles ---------------- */
  async function openProfile(id, mine = false) {
    if (!me) return;
    const person = id === me.id ? me : await store.profile(id);
    if (!person) return;
    paintAvatar($("profileAvatar"), person.look);
    $("pName").textContent = person.name + (mine || id === me.id ? " (you)" : "");
    $("pMeta").textContent = [person.usn ? "USN " + person.usn : "", person.email || ""].filter(Boolean).join(" · ");
    $("pSection").textContent = person.section || "Section not set yet";
    $("pAbout").textContent =
      person.about || (mine || id === me.id ? "Tell classmates a bit about yourself." : "This pal has not written an about me yet.");

    const insta = $("pInsta");
    if (person.instagram) {
      insta.textContent = "📷 @" + person.instagram;
      insta.href = "https://instagram.com/" + encodeURIComponent(person.instagram);
      insta.classList.remove("hide");
    } else {
      insta.classList.add("hide");
      insta.removeAttribute("href");
    }

    const actions = $("pActions");
    actions.innerHTML = "";
    if (mine || id === me.id) {
      const edit = el("button", "go", "Edit my profile");
      edit.onclick = () => openEditor();
      actions.appendChild(edit);
    } else {
      const following = state.following.some((p) => p.id === id);
      const follow = el("button", following ? "on" : "", following ? "Following" : "Follow");
      follow.onclick = async () => {
        const now = await store.toggleFollow(id);
        follow.textContent = now ? "Following" : "Follow";
        follow.classList.toggle("on", now);
        toast && toast(now ? "Following " + person.name : "Unfollowed " + person.name);
        await refresh();
      };
      actions.appendChild(follow);

      const rel = relationOf(id);
      if (rel === "friends") {
        const chat = el("button", "go", "Message");
        chat.onclick = () => {
          $("profile").classList.add("hide");
          openChat(person);
        };
        actions.appendChild(chat);
      } else if (rel === "sent") {
        const sent = el("button", "", "Request sent");
        sent.disabled = true;
        actions.appendChild(sent);
      } else if (rel === "incoming") {
        const yes = el("button", "go", "Accept friend");
        yes.onclick = async () => {
          await store.acceptRequest(id);
          toast && toast("You are now friends with " + person.name);
          await refresh();
          await openProfile(id);
        };
        actions.appendChild(yes);
      } else {
        const add = el("button", "go", "Add friend");
        add.onclick = async () => {
          await store.sendRequest(id);
          toast && toast("Friend request sent to " + person.name);
          add.textContent = "Request sent";
          add.disabled = true;
          await refresh();
        };
        actions.appendChild(add);
      }
    }

    $("profile").classList.remove("hide");
  }

  /* ---------------- editor ---------------- */
  async function openEditor() {
    me = await store.me();
    if (!me) return;
    $("mSection").value = me.section || "";
    $("mAbout").value = me.about || "";
    $("mInsta").value = me.instagram || "";
    $("meErr").textContent = "";
    $("editMe").classList.remove("hide");
    $("mSection").focus();
  }

  /* ---------------- wiring ---------------- */
  function bind() {
    $("friends").onclick = () => {
      if (!me) return;
      $("friends").classList.add("on");
      $("social").classList.remove("hide");
      renderPeople();
      renderChat();
    };
    $("socialClose").onclick = () => {
      $("friends").classList.remove("on");
      $("social").classList.add("hide");
    };
    $("social").addEventListener("click", (e) => {
      if (e.target === $("social")) {
        $("friends").classList.remove("on");
        $("social").classList.add("hide");
      }
    });

    $("me").onclick = () => openProfile(me && me.id, true);
    $("profileClose").onclick = () => $("profile").classList.add("hide");
    $("profile").addEventListener("click", (e) => {
      if (e.target === $("profile")) $("profile").classList.add("hide");
    });

    $("meCancel").onclick = () => $("editMe").classList.add("hide");
    $("meClose").onclick = () => $("editMe").classList.add("hide");
    $("editMe").addEventListener("click", (e) => {
      if (e.target === $("editMe")) $("editMe").classList.add("hide");
    });

    $("meForm").onsubmit = async (e) => {
      e.preventDefault();
      await store.updateProfile({
        section: $("mSection").value.trim().slice(0, 24),
        about: $("mAbout").value.trim().slice(0, 180),
        instagram: $("mInsta").value,
      });
      $("editMe").classList.add("hide");
      toast && toast("Profile saved");
      await refresh();
    };

    $("chatForm").onsubmit = async (e) => {
      e.preventDefault();
      if (!chatWith) return;
      const input = $("chatInput");
      const text = input.value;
      input.value = "";
      const sent = await store.sendMessage(chatWith, text);
      if (!sent) {
        toast && toast("Message not sent. Are you friends yet?");
        input.value = text;
        return;
      }
      await loadThread();
    };

    window.addEventListener(
      "keydown",
      (e) => {
        if (e.key !== "Escape") return;
        const open = overlays();
        if (!open.length) return;
        open.forEach((n) => n.classList.add("hide"));
        $("friends").classList.remove("on");
        e.stopPropagation();
      },
      true
    );
  }

  /* ---------------- lifecycle ---------------- */
  async function start() {
    me = await store.me();
    if (!me) return;
    await store.startPresence();
    await refresh();
    clearInterval(timer);
    timer = setInterval(() => {
      refresh();
    }, 15000);
  }

  async function stop() {
    clearInterval(timer);
    timer = 0;
    chatWith = null;
    chatMessages = [];
    await store.stopPresence();
    state = { online: [], following: [], friends: [], incoming: [] };
    publish();
    $("social").classList.add("hide");
    $("profile").classList.add("hide");
    $("editMe").classList.add("hide");
    $("friends").classList.remove("on");
  }

  bind();
  store.subscribe(() => {
    if (!me) return;
    refresh();
  });
  window.addEventListener("beforeunload", () => {
    store.stopPresence();
  });

  return {
    start,
    stop,
    openProfile: (id) => openProfile(id),
    openMine: () => me && openProfile(me.id, true),
  };
}
