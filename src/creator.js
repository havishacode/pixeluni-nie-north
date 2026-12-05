import { CATS, COLS, defaultLook, drawSprite, fits, randomLook } from "./pixels.js";

const $ = (id) => document.getElementById(id);

export function initCreator({ onPlay, show }) {
  let st = defaultLook("girl");
  let tab = 0;

  /* ---------- start screen ---------- */
  const cards = [];
  [["girl", "Girl", "dresses and bows"], ["boy", "Boy", "capes and swords"], ["any", "Non-binary", "every style"]].forEach((a) => {
    const b = document.createElement("button");
    b.className = "gc";
    const cv = document.createElement("canvas");
    cv.width = 96;
    cv.height = 108;
    b.appendChild(cv);
    b.insertAdjacentHTML("beforeend", "<span>" + a[1] + "</span><small>" + a[2] + "</small>");
    b.onclick = () => {
      st = defaultLook(a[0]);
      $("nm").value = "";
      tab = 0;
      build();
      show("vMake");
    };
    $("pick").appendChild(b);
    cards.push({ ctx: cv.getContext("2d"), look: defaultLook(a[0]) });
  });

  /* ---------- dress-up ---------- */
  const ok = (item) => fits(st, item);

  function build() {
    const T = $("tabs");
    T.innerHTML = "";
    CATS.concat([{ label: "Colors" }]).forEach((c, i) => {
      const b = document.createElement("button");
      b.textContent = c.label;
      b.className = i === tab ? "on" : "";
      b.onclick = () => { tab = i; build(); };
      T.appendChild(b);
    });

    const O = $("opts");
    O.innerHTML = "";

    if (tab === 4) {
      COLS.forEach((row) => {
        const d = document.createElement("div");
        d.className = "cr";
        d.innerHTML = "<b>" + row.label + "</b>";
        row.swatches.forEach((c) => {
          const b = document.createElement("button");
          b.className = "sw" + (st[row.key] === c ? " on" : "");
          b.style.background = c;
          b.setAttribute("aria-label", row.label + " " + c);
          b.onclick = () => { st[row.key] = c; build(); };
          d.appendChild(b);
        });
        O.appendChild(d);
      });
      return;
    }

    const cat = CATS[tab];
    const g = document.createElement("div");
    g.className = "grid";
    cat.items.forEach((e, i) => {
      if (!ok(e)) return;
      const b = document.createElement("button");
      b.className = "tile" + (st[cat.key] === i ? " on" : "");
      const cv = document.createElement("canvas");
      cv.width = 64;
      cv.height = 72;
      drawSprite(cv.getContext("2d"), { ...st, [cat.key]: i }, 4, false);
      b.appendChild(cv);
      b.insertAdjacentHTML("beforeend", "<span>" + e.name + "</span>");
      b.onclick = () => { st[cat.key] = i; build(); };
      g.appendChild(b);
    });
    O.appendChild(g);
  }

  $("rnd").onclick = () => { st = randomLook(st); build(); };
  $("nm").oninput = function () { st.name = this.value.trim(); };
  $("back").onclick = () => show("vStart");
  $("play").onclick = () => onPlay({ ...st });

  /* ---------- preview loop ---------- */
  const pv = $("pv").getContext("2d");
  function loop(ts) {
    pv.clearRect(0, 0, 192, 216);
    pv.save();
    pv.translate(0, -((Math.floor(ts / 450) % 2) * 12));
    drawSprite(pv, st, 12, false);
    pv.restore();

    cards.forEach((c, i) => {
      c.ctx.clearRect(0, 0, 96, 108);
      c.ctx.save();
      c.ctx.translate(0, -((Math.floor(ts / 450 + i) % 2) * 6));
      drawSprite(c.ctx, c.look, 6, false);
      c.ctx.restore();
    });
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);
  build();

  return {
    open(look, { skipPicker = false } = {}) {
      if (look) {
        st = look;
        $("nm").value = st.name || "";
        tab = 0;
        build();
      }
      if (skipPicker) show("vMake");
      else show("vStart");
    },
  };
}
