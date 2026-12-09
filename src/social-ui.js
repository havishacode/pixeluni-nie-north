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
  let feedPosts = [];
  let notifRows = [];
  let lastUnread = 0;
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

  const blogOpen = () => $("blogPanel") && !$("blogPanel").classList.contains("hide");

  async function refresh() {
    state = await store.snapshot();
    me = state.me;
    publish();
    if (!$("social").classList.contains("hide")) renderPeople();
    if (chatWith) await loadThread();
    if (blogOpen()) await loadFeed();
    await refreshBell();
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

  /* ---------------- blog ---------------- */
  function timeAgo(at) {
    const mins = Math.max(0, Math.round((Date.now() - at) / 60000));
    if (mins < 1) return "just now";
    if (mins < 60) return mins + "m ago";
    const hours = Math.round(mins / 60);
    if (hours < 24) return hours + "h ago";
    return Math.round(hours / 24) + "d ago";
  }

  function avatarFor(person, w, h) {
    const cv = el("canvas");
    cv.width = w;
    cv.height = h;
    paintAvatar(cv, person.look);
    return cv;
  }

  async function loadFeed() {
    feedPosts = await store.feed();
    renderFeed();
  }

  function renderFeed() {
    const list = $("blogFeed");
    if (!list) return;
    const typed = document.activeElement;
    const typing = typed && (typed.tagName === "INPUT" || typed.tagName === "TEXTAREA") && list.contains(typed);
    if (typing) return;
    list.innerHTML = "";

    if (!feedPosts.length) {
      list.appendChild(el("p", "people-empty", "Nothing here yet. Be the first to post something for the campus."));
      return;
    }

    feedPosts.forEach((post) => {
      const card = el("article", "post");
      card.dataset.post = String(post.id);
      const head = el("div", "post-head");
      head.appendChild(avatarFor(post, 32, 36));
      const who = el("div", "post-who");
      const name = el("b", "", post.name);
      name.onclick = () => openProfile(post.author);
      who.appendChild(name);
      who.appendChild(el("small", "", [post.section, timeAgo(post.at)].filter(Boolean).join(" · ")));
      head.appendChild(who);
      card.appendChild(head);

      card.appendChild(el("p", "post-body", post.body));

      const actions = el("div", "post-actions");
      const vote = el("button", "vote" + (post.voted ? " on" : ""), "▲ " + (post.votes || 0));
      vote.type = "button";
      vote.setAttribute("aria-pressed", post.voted ? "true" : "false");
      vote.title = post.voted ? "Take back your upvote" : "Upvote this post";
      vote.setAttribute("aria-label", (post.voted ? "Remove upvote from " : "Upvote ") + post.name + "'s post, " + (post.votes || 0) + " upvotes");
      vote.onclick = async () => {
        const res = await store.toggleVote(post.id);
        if (!res || !res.ok) {
          toast && toast("Upvote did not save. Try again.");
          return;
        }
        await loadFeed();
      };
      actions.appendChild(vote);
      actions.appendChild(el("small", "", (post.votes || 0) === 1 ? "1 upvote" : (post.votes || 0) + " upvotes"));
      card.appendChild(actions);

      const thread = el("div", "comments");
      post.comments.forEach((c) => {
        const row = el("div", "comment");
        const cname = el("b", "", c.name);
        cname.onclick = () => openProfile(c.author);
        row.appendChild(cname);
        row.appendChild(el("span", "", c.body));
        thread.appendChild(row);
      });
      card.appendChild(thread);

      const form = el("form", "comment-form");
      const input = el("input");
      input.type = "text";
      input.maxLength = 280;
      input.placeholder = "Reply with a comment…";
      input.setAttribute("aria-label", "Comment on " + post.name + "'s post");
      form.appendChild(input);
      const send = el("button", "mini", "Reply");
      send.type = "submit";
      form.appendChild(send);
      form.onsubmit = async (e) => {
        e.preventDefault();
        const text = input.value;
        if (!text.trim()) return;
        const ok = await store.createComment(post.id, text);
        if (!ok) {
          toast && toast("Comment did not send. Try again.");
          return;
        }
        await loadFeed();
      };
      card.appendChild(form);
      list.appendChild(card);
    });
  }

  async function openBlog(focus) {
    $("blogPanel").classList.remove("hide");
    await loadFeed();
    $("blogFeed").scrollTop = 0;
    if (!focus) return;
    const card = Array.from(document.querySelectorAll("#blogFeed .post")).find(
      (node) => node.dataset.post === String(focus)
    );
    if (!card) return;
    card.scrollIntoView({ block: "center" });
    card.classList.add("flash");
    setTimeout(() => card.classList.remove("flash"), 1400);
  }

  /* ---------------- notifications ---------------- */
  function notifPhrase(n) {
    if (n.kind === "follow") return "started following you";
    if (n.kind === "upvote") return "upvoted your post";
    if (n.kind === "comment") return "commented on your post";
    if (n.kind === "post") return "posted something new";
    return "interacted with you";
  }

  const notifIcon = (kind) =>
    kind === "follow" ? "＋" : kind === "upvote" ? "▲" : kind === "comment" ? "💬" : "✎";

  function pingTab(newest) {
    if (typeof Notification === "undefined" || Notification.permission !== "granted") return;
    const line = newest.slice(0, 2).map((n) => n.actor.name + " " + notifPhrase(n)).join(" · ");
    if (!line) return;
    try {
      new Notification("PixelUni · NIE North", { body: line, tag: "pixeluni-notifications" });
    } catch {
      /* some browsers refuse notifications outside a service worker */
    }
  }

  async function refreshBell() {
    if (!me) return;
    const count = await store.unreadNotifications();
    const dot = $("bellDot");
    if (dot) dot.classList.toggle("hide", !count);
    if (count > lastUnread && document.hidden) {
      const items = await store.notifications();
      pingTab(items.filter((n) => !n.read));
    }
    lastUnread = count;
  }

  function renderNotifications() {
    const list = $("notifList");
    if (!list) return;
    list.innerHTML = "";
    if (!notifRows.length) {
      list.appendChild(
        el("p", "people-empty", "Nothing yet. Upvotes, comments, new followers and posts from people you follow land here.")
      );
      return;
    }
    notifRows.forEach((n) => {
      const row = el("button", "notif" + (n.read ? "" : " unread"));
      row.type = "button";
      row.appendChild(avatarFor(n.actor, 28, 32));
      const body = el("div", "notif-body");
      const line = el("p", "notif-line");
      line.appendChild(el("b", "", n.actor.name));
      line.appendChild(el("span", "", " " + notifPhrase(n)));
      body.appendChild(line);
      if (n.snippet && n.kind !== "follow") body.appendChild(el("small", "notif-snippet", n.snippet));
      body.appendChild(el("small", "notif-time", timeAgo(n.at)));
      row.appendChild(body);
      row.appendChild(el("span", "notif-icon", notifIcon(n.kind)));
      row.onclick = () => openNotification(n);
      list.appendChild(row);
    });
  }

  async function openNotifications() {
    $("notifs").classList.remove("hide");
    notifRows = await store.notifications();
    renderNotifications();
    await store.markNotificationsRead();
    lastUnread = 0;
    const dot = $("bellDot");
    if (dot) dot.classList.add("hide");
  }

  function openNotification(n) {
    $("notifs").classList.add("hide");
    if (n.post) {
      openBlog(n.post);
      return;
    }
    if (n.actor && n.actor.id) openProfile(n.actor.id);
  }

  function updateBlogCount() {
    const text = $("blogText");
    const label = $("blogCount");
    if (text && label) label.textContent = text.value.length + "/400";
  }

  /* ---------------- profiles ---------------- */
  async function openProfile(id, mine = false) {
    if (!me) return;
    const person = id === me.id ? me : await store.profile(id);
    if (!person) return;
    paintAvatar($("profileAvatar"), person.look);
    $("pName").textContent = person.name + (mine || id === me.id ? " (you)" : "");
    $("pMeta").textContent = [person.usn ? "USN " + person.usn : "", person.email || ""].filter(Boolean).join(" · ");
    const friends = $("pFriends");
    if (friends) {
      friends.textContent = "…";
      store.friendCount(id).then((count) => {
        friends.textContent = count === 0 ? "No friends yet" : count + (count === 1 ? " friend" : " friends");
      });
    }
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

    $("bell").onclick = () => {
      if (!me) return;
      if (typeof Notification !== "undefined" && Notification.permission === "default") {
        try {
          Notification.requestPermission();
        } catch {
          /* older browsers only ask through a callback */
        }
      }
      openNotifications();
    };
    $("notifClose").onclick = () => $("notifs").classList.add("hide");
    $("notifs").addEventListener("click", (e) => {
      if (e.target === $("notifs")) $("notifs").classList.add("hide");
    });

    $("blog").onclick = () => {
      if (!me) return;
      openBlog();
    };
    $("blogClose").onclick = () => $("blogPanel").classList.add("hide");
    $("blogPanel").addEventListener("click", (e) => {
      if (e.target === $("blogPanel")) $("blogPanel").classList.add("hide");
    });
    $("blogText").addEventListener("input", updateBlogCount);
    $("blogForm").onsubmit = async (e) => {
      e.preventDefault();
      const input = $("blogText");
      const text = input.value;
      if (!text.trim()) return;
      const ok = await store.createPost(text);
      if (!ok) {
        toast && toast("Post did not send. Try again.");
        return;
      }
      input.value = "";
      updateBlogCount();
      await loadFeed();
      toast && toast("Posted to the campus blog");
    };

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
    $("blogPanel").classList.add("hide");
    $("notifs").classList.add("hide");
    $("friends").classList.remove("on");
    notifRows = [];
    lastUnread = 0;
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
