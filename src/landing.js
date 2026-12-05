// Floating pixel pals behind the landing screen.
import { defaultLook, drawSprite, randomLook } from "./pixels.js";

export function startFloaties(canvas) {
  const ctx = canvas.getContext("2d");
  ctx.imageSmoothingEnabled = false;

  const pals = [];
  const genders = ["girl", "boy", "any"];
  for (let i = 0; i < 18; i++) {
    const look = randomLook(defaultLook(genders[i % 3]));
    look.name = "";
    pals.push({
      look,
      x: Math.random(),
      y: Math.random(),
      vx: (Math.random() - 0.5) * 0.02,
      vy: (Math.random() - 0.5) * 0.014,
      z: 3 + Math.floor(Math.random() * 3),
      flip: Math.random() < 0.5,
      phase: Math.random() * Math.PI * 2,
    });
  }

  let w = 0;
  let h = 0;
  let last = 0;

  function resize() {
    const rect = canvas.getBoundingClientRect();
    w = Math.max(1, Math.round(rect.width));
    h = Math.max(1, Math.round(rect.height));
    canvas.width = w;
    canvas.height = h;
    ctx.imageSmoothingEnabled = false;
  }

  function draw(t) {
    const dt = last ? Math.min(48, t - last) : 16;
    last = t;

    ctx.clearRect(0, 0, w, h);
    for (const p of pals) {
      p.x += p.vx * (dt / 16);
      p.y += p.vy * (dt / 16);
      if (p.x < -0.12) p.x = 1.12;
      if (p.x > 1.12) p.x = -0.12;
      if (p.y < -0.2) p.y = 1.2;
      if (p.y > 1.2) p.y = -0.2;

      const bob = Math.sin(t / 900 + p.phase) * 7;
      const x = Math.round(p.x * w);
      const y = Math.round(p.y * h + bob);

      ctx.save();
      ctx.translate(x - 8 * p.z, y);
      drawSprite(ctx, p.look, p.z, p.flip);
      ctx.restore();
    }
    requestAnimationFrame(draw);
  }

  resize();
  window.addEventListener("resize", resize);
  requestAnimationFrame(draw);
}
