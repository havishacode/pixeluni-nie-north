import { fullscreenOn, toggleFullscreen } from "./fullscreen.js";
import { drawSprite } from "./pixels.js";
import { drawOutside, drawInterior, WORLD, INSIDE_WORLD } from "./campus.js";

const W = 480;
const H = 240;
const FLOOR = 178;

function hashPos(email) {
  let h = 0;
  const s = String(email || "student");
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return 0.08 + (h % 1000) / 1250;
}

export class Campus {
  constructor(canvas, { onEdit } = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.ctx.imageSmoothingEnabled = false;
    this.onEdit = onEdit;
    this.look = null;

    this.px = 240;
    this.py = FLOOR;
    this.vy = 0;
    this.ground = true;
    this.dir = 1;
    this.camera = 0;
    this.night = false;
    this.mode = "outside";
    this.keys = {};
    this.frame = 0;
    this.toast = "";
    this.toastTime = 0;
    this.raf = 0;
    this.running = false;
    this.audio = null;
    this.melody = null;
    this.drag = null;
    this.dragMoved = false;
    this.people = [];
    this.spots = [];
    this.onPerson = null;

    this.bind();
    window.addEventListener("resize", () => this.fit());
  }

  fit() {
    const box = this.canvas.parentElement;
    if (!box) return;
    const rect = box.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const scale = Math.min(rect.width / W, rect.height / H);
    this.canvas.style.width = Math.round(W * scale) + "px";
    this.canvas.style.height = Math.round(H * scale) + "px";
  }

  get worldWidth() {
    return this.mode === "inside" ? INSIDE_WORLD : WORLD;
  }

  setLook(look) {
    this.look = look;
  }

  // Other players standing around campus. Positions are derived from the
  // email so a pal always shows up in the same spot.
  setPeople(list) {
    this.people = (list || []).map((p) => ({ ...p, pos: p.pos !== undefined ? p.pos : hashPos(p.email) }));
    this.people.sort((a, b) => a.pos - b.pos);
  }

  /* ---------------- input ---------------- */
  bind() {
    window.addEventListener("keydown", (e) => {
      if (!this.running) return;
      if (e.target && (e.target.tagName === "INPUT" || e.target.tagName === "TEXTAREA")) return;
      if (document.querySelector(".overlay:not(.hide)")) return;
      if (e.key.toLowerCase() === "e") { this.toggleDoor(); return; }
      if (e.key === "Escape") { this.onEdit && this.onEdit(); return; }
      if (["ArrowLeft", "ArrowRight", "ArrowUp", " "].includes(e.key)) e.preventDefault();
      this.keys[e.key] = true;
      if (e.key === "ArrowUp" || e.key === " ") this.keys.jump = true;
    });
    window.addEventListener("keyup", (e) => {
      this.keys[e.key] = false;
      if (e.key === "ArrowUp" || e.key === " ") this.keys.jump = false;
    });

    document.querySelectorAll("[data-key]").forEach((b) => {
      const k = b.dataset.key;
      b.addEventListener("pointerdown", (e) => {
        e.preventDefault();
        this.keys[k] = true;
        b.setPointerCapture(e.pointerId);
      });
      for (const ev of ["pointerup", "pointercancel", "lostpointercapture"]) {
        b.addEventListener(ev, () => { this.keys[k] = false; });
      }
    });

    const view = document.getElementById("view");
    view.addEventListener("pointerdown", (e) => {
      if (e.target.closest("button")) return;
      this.drag = { x: e.clientX, c: this.camera };
    });
    window.addEventListener("pointermove", (e) => {
      if (!this.drag) return;
      if (Math.abs(e.clientX - this.drag.x) > 6) this.dragMoved = true;
      const w = this.worldWidth;
      this.camera = Math.max(0, Math.min(w - W, this.drag.c + (this.drag.x - e.clientX) * 1.4));
      this.px = Math.max(8, Math.min(w - 12, this.camera + 170));
    });
    window.addEventListener("pointerup", () => { this.drag = null; });

    this.canvas.addEventListener("click", (e) => {
      if (!this.running) return;
      if (this.dragMoved) { this.dragMoved = false; return; }
      const rect = this.canvas.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const x = ((e.clientX - rect.left) / rect.width) * W;
      const y = ((e.clientY - rect.top) / rect.height) * H;
      const hit = this.spots.find((s) => x >= s.x - 11 && x <= s.x + 11 && y >= s.y - 8 && y <= s.y + 20);
      if (hit && this.onPerson) this.onPerson(hit.email);
    });

    document.getElementById("door").onclick = () => this.toggleDoor();
    document.getElementById("edit").onclick = () => this.onEdit && this.onEdit();
    document.getElementById("light").onclick = () => {
      this.night = !this.night;
      document.getElementById("light").textContent = this.night ? "☾" : "☼";
    };
    const fsBtn = document.getElementById("fullscreen");
    if (fsBtn) {
      fsBtn.onclick = () => {
        toggleFullscreen();
        setTimeout(() => {
          this.fit();
          fsBtn.setAttribute("aria-label", fullscreenOn() ? "Exit fullscreen" : "Toggle fullscreen");
        }, 120);
      };
    }
    document.getElementById("music").onclick = () => this.toggleMusic();
  }

  toggleDoor() {
    this.mode = this.mode === "outside" ? "inside" : "outside";
    this.px = this.mode === "inside" ? 700 : 240;
    this.camera = Math.max(0, Math.min(this.worldWidth - W, this.px - 170));
    this.py = FLOOR;
    this.vy = 0;
    document.getElementById("door").textContent = this.mode === "inside" ? "↩ OUTSIDE" : "↪ GO INSIDE";
    document.getElementById("badge").innerHTML = this.mode === "inside"
      ? "DAY 01 &nbsp;·&nbsp; <b>COURTYARD</b>"
      : "DAY 01 &nbsp;·&nbsp; <b>CAMPUS</b>";
    const gate = document.getElementById("gate");
    if (gate) gate.classList.toggle("hide", this.mode !== "inside");
    const runGate = document.getElementById("runGate");
    if (runGate) runGate.classList.toggle("hide", this.mode !== "inside");
    const ludoGate = document.getElementById("ludoGate");
    if (ludoGate) ludoGate.classList.toggle("hide", this.mode !== "inside");
    const chessGate = document.getElementById("chessGate");
    if (chessGate) chessGate.classList.toggle("hide", this.mode !== "inside");
  }

  toggleMusic() {
    const btn = document.getElementById("music");
    if (this.audio) {
      clearInterval(this.melody);
      this.audio.close();
      this.audio = null;
      this.melody = null;
      btn.style.background = "#fff8e8";
      return;
    }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      this.audio = new AC();
      btn.style.background = "#d9f0df";
      const notes = [523, 659, 784, 659, 587, 698, 880, 698];
      let i = 0;
      const pluck = () => {
        if (!this.audio) return;
        const o = this.audio.createOscillator();
        const g = this.audio.createGain();
        o.type = "triangle";
        o.frequency.value = notes[i++ % notes.length];
        g.gain.setValueAtTime(0.0001, this.audio.currentTime);
        g.gain.exponentialRampToValueAtTime(0.018, this.audio.currentTime + 0.025);
        g.gain.exponentialRampToValueAtTime(0.0001, this.audio.currentTime + 0.22);
        o.connect(g);
        g.connect(this.audio.destination);
        o.start();
        o.stop(this.audio.currentTime + 0.23);
      };
      pluck();
      this.melody = setInterval(pluck, 300);
    } catch {
      this.audio = null;
    }
  }

  /* ---------------- loop ---------------- */
  start() {
    if (this.running) return;
    this.running = true;
    this.frame = 0;
    this.px = this.mode === "inside" ? 700 : 240;
    this.camera = Math.max(0, Math.min(this.worldWidth - W, this.px - 170));
    this.py = FLOOR;
    this.vy = 0;
    this.ground = true;
    this.fit();
    const loop = () => {
      if (!this.running) return;
      this.step();
      this.render();
      this.raf = requestAnimationFrame(loop);
    };
    this.raf = requestAnimationFrame(loop);
  }

  stop() {
    this.running = false;
    cancelAnimationFrame(this.raf);
    this.drag = null;
    this.keys = {};
  }

  step() {
    const k = this.keys;
    const right = k.right || k.ArrowRight || k.d;
    const left = k.left || k.ArrowLeft || k.a;
    if (right) this.px += 2.2;
    if (left) this.px -= 2.2;
    if (right || left) this.dir = right ? 1 : -1;

    this.px = Math.max(8, Math.min(this.worldWidth - 12, this.px));

    if ((k.jump || k[" "] || k.ArrowUp) && this.ground) {
      this.vy = -5.2;
      this.ground = false;
    }
    this.vy += 0.24;
    this.py += this.vy;
    if (this.py >= FLOOR) {
      this.py = FLOOR;
      this.vy = 0;
      this.ground = true;
    }

    this.camera = Math.max(0, Math.min(this.worldWidth - W, this.px - 170));
    this.frame++;

    if (this.toastTime > 0) this.toastTime--;
    if (this.px > 570 && this.px < 770) { this.toast = "The glass tower catches the sun ✦"; this.toastTime = 2; }
    else if (this.px > 250 && this.px < 400) { this.toast = "Welcome to campus!"; this.toastTime = 2; }
  }

  render() {
    const ctx = this.ctx;
    const scene = { camera: this.camera, night: this.night, frame: this.frame };
    if (this.mode === "inside") drawInterior(ctx, scene);
    else drawOutside(ctx, scene);

    if (!this.look) return;

    const sx = Math.round(this.px - this.camera);
    const bob = this.ground ? Math.floor(Math.sin(this.frame / 5)) : 0;
    const top = Math.round(this.py) + 4 + bob;

    ctx.save();
    ctx.translate(sx - 8, top);
    drawSprite(ctx, this.look, 1, this.dir < 0);
    ctx.restore();

    if (this.look.name) {
      ctx.font = "bold 9px system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.lineWidth = 3;
      ctx.strokeStyle = "rgba(40,20,80,.7)";
      ctx.fillStyle = "#fff";
      ctx.strokeText(this.look.name, sx, top - 4);
      ctx.fillText(this.look.name, sx, top - 4);
    }

    this.spots = [];
    if (this.mode === "outside") {
      for (const p of this.people) {
        if (!p.look) continue;
        const wx = Math.round(p.pos * this.worldWidth);
        const psx = wx - Math.round(this.camera);
        if (psx < -24 || psx > W + 24) continue;
        const pbob = Math.floor(Math.sin((this.frame + p.pos * 60) / 11)) > 0 ? 1 : 0;
        const ptop = FLOOR + 4 - pbob;
        ctx.save();
        ctx.translate(psx - 8, ptop);
        drawSprite(ctx, p.look, 1, false);
        ctx.restore();
        ctx.font = "bold 9px system-ui, sans-serif";
        ctx.textAlign = "center";
        ctx.lineWidth = 3;
        ctx.strokeStyle = "rgba(40,20,80,.7)";
        ctx.fillStyle = "#fff";
        ctx.strokeText(p.name, psx, ptop - 4);
        ctx.fillText(p.name, psx, ptop - 4);
        this.spots.push({ email: p.email, x: psx, y: ptop });
      }
    }

    if (this.toastTime > 0 && this.toast) {
      ctx.font = "bold 9px system-ui, sans-serif";
      ctx.textAlign = "center";
      const tw = ctx.measureText(this.toast).width + 14;
      ctx.fillStyle = "#fff8e8";
      ctx.fillRect(Math.round(sx - tw / 2), top - 30, Math.round(tw), 14);
      ctx.fillStyle = "#26384b";
      ctx.fillRect(Math.round(sx - tw / 2), top - 30, Math.round(tw), 2);
      ctx.fillText(this.toast, sx, top - 20);
    }
  }
}
