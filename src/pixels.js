// Sprite system from Pixel Pal Maker: 16-wide layers, 18 tall once stacked.
export const OY = 2;
export const SPRITE_H = 18;
const INK = "#2b2140";

const rep = (n, s) => Array(n).fill(s);

const BASE = [
  1,
  "....ssssssss....",
  "...ssssssssss...",
  "...ssssssssss...",
  "...ssessssess...",
  "...ssessssess...",
  "...sbssmmssbs...",
  "....ssssssss....",
  ".......ss.......",
];

// entries: [name, tag(g/b/n), backLayer, frontLayer]; layer = [startRow, ...rows]
const HAIR = [
  ["None", "n"],
  ["Long", "g", [2].concat(rep(9, "..hhhhhhhhhhhh..")), [0, "....hhhhhhhh....", "...hhhhhhhhhh...", "...hhhhhhhhhh...", "...hhhhhhhhhh...", "...h........h...", "...h........h...", "...h........h..."]],
  ["Pigtails", "g", 0, [0, "....hhhhhhhh....", "...hhhhhhhhhh...", "...hhhhhhhhhh...", "...hhhhhhhhhh...", ".hqh........hqh.", ".hhh........hhh.", ".hh..........hh.", ".hh..........hh."]],
  ["Bob", "g", 0, [0, "....hhhhhhhh....", "...hhhhhhhhhh...", "...hhhhhhhhhh...", "..hhhhhhhhhhhh..", "..hh........hh..", "..hh........hh..", "..hh........hh..", "..hh........hh.."]],
  ["Bun", "n", 0, [-1, "......hhhh......", ".....hhhhhh.....", "....hhhhhhhh....", "...hhhhhhhhhh...", "...hhhhhhhhhh...", "...h........h...", "...h........h..."]],
  ["Spiky", "b", 0, [0, ".....h.hh.h.....", "....hhhhhhhh....", "...hhhhhhhhhh...", "...hh.hhhh.hh...", "...h........h..."]],
  ["Swoop", "b", 0, [0, "....hhhhhhh.....", "...hhhhhhhhhh...", "...hhhhhhhhhh...", "...hhhhh...hh...", "...h........h..."]],
  ["Buzz", "b", 0, [1, "....hhhhhhhh....", "...hhhhhhhhhh...", "...hh......hh..."]],
  ["Mohawk", "n", 0, [-1, ".......hh.......", "......hhhh......", "......hhhh......", "......hhhh......", "......hhhh......"]],
  ["Fluffy", "n", 0, [-1, "...hhhhhhhhhh...", "..hhhhhhhhhhhh..", "..hhhhhhhhhhhh..", "..hhh.hhhh.hhh..", "..hh........hh.."]],
];

const OUT = [
  ["Tee & shorts", "n", 0, [8, ".....pppppp.....", "....pppppppp....", "....spppppps....", ".....pppppp.....", ".....qqqqqq.....", ".....qq..qq.....", ".....qq..qq.....", "....kkk..kkk...."]],
  ["Hoodie", "b", 0, [8, ".....pppppp.....", "....ppwppwpp....", "....ppwppwpp....", "....spppppps....", ".....qqqqqq.....", ".....qq..qq.....", ".....qq..qq.....", "....kkk..kkk...."]],
  ["Sundress", "g", 0, [8, ".....pppppp.....", "....pppppppp....", "....spppppps....", "....pppppppp....", "...pppppppppp...", "...qqqqqqqqqq...", ".....ss..ss.....", "....kkk..kkk...."]],
  ["Princess gown", "g", 0, [8, ".....pppppp.....", "...qppppppppq...", "....spppppps....", "....qqqqqqqq....", "...pppppppppp...", "..pppypppppypp..", "..pppppppppppp..", "....kk....kk...."]],
  ["Knight", "b", 0, [8, ".....pppppp.....", "...pppppppppp...", "....sppqqpps....", ".....pppppp.....", ".....qqqqqq.....", ".....pp..pp.....", ".....pp..pp.....", "....ddd..ddd...."]],
  ["Wizard robe", "n", 0, [8, ".....pppppp.....", "...qppppppppq...", "...qsppppppsq...", "....pppppppp....", "...ppypppppyp...", "...pppppppppp...", "...qqqqqqqqqq...", "....kkk..kkk...."]],
  ["Astronaut", "n", 0, [8, ".....pppppp.....", "....pppppppp....", "....ppppqppp....", "....pppppppp....", ".....pppppp.....", ".....pp..pp.....", ".....pp..pp.....", "....qqq..qqq...."]],
  ["Cozy costume", "n", 0, [8, "....pppppppp....", "...pppwwwwppp...", "...ppwxwxwppp...", "...ppwxxxwppp...", "...ppwwxwwppp...", ".....pp..pp.....", ".....pp..pp.....", "....ppp..ppp...."]],
  ["Ninja", "b", 0, [8, ".....pppppp.....", "....pppppppp....", "....spppppps....", ".....qqqqqq.....", ".....pppppp.....", ".....pp..pp.....", ".....pp..pp.....", "....ddd..ddd...."]],
];

const HAT = [
  ["None", "n"],
  ["Cat ears", "n", 0, [0, "...p........p...", "...pp......pp...", "...pxp....pxp..."]],
  ["Bunny ears", "n", 0, [-2, "....pp....pp....", "....px....xp....", "....px....xp....", "....px....xp...."]],
  ["Crown", "g", 0, [-1, "....y..yy..y....", "....yyxyyxyy...."]],
  ["Flower crown", "g", 0, [0, "....G..GG..G....", "...xyxyxyxyxy..."]],
  ["Bow", "g", 0, [0, ".........qq.qq..", ".........qqwqq..", ".........qq.qq.."]],
  ["Wizard hat", "n", 0, [-2, ".......pp.......", "......pppp......", ".....ppyppp.....", "..qqqqqqqqqqqq.."]],
  ["Knight helm", "b", 0, [-2, ".......qq.......", "....pppppppp....", "...pppppppppp...", "...pppppppppp...", "...pp......pp...", "...pp......pp..."]],
  ["Beanie", "n", 0, [-1, ".......yy.......", "....pppppppp....", "...pppppppppp...", "...qqqqqqqqqq..."]],
  ["Ninja band", "b", 0, [2, "...qqqqqqqqqq...", "............qq..", ".............q.."]],
  ["Sprout", "n", 0, [-2, ".....GG..GG.....", "......GGGG......", ".......GG......."]],
  ["Mushroom", "n", 0, [-1, "....rrrrrrrr....", "..rrrrwrrwrrrr..", "..rrrrrrrrrrrr.."]],
];

const EXT = [
  ["None", "n"],
  ["Glasses", "n", 0, [3, "....kkk..kkk....", "....k.k..k.k....", "....k.k..k.k....", "....kkk..kkk...."]],
  ["Shades", "n", 0, [4, "...kkkkkkkkkk....", "....kkk..kkk...."]],
  ["Cape", "n", [8, "....qqqqqqqq...."].concat(rep(6, "...qqqqqqqqqq...")), 0],
  ["Fairy wings", "n", [8, "..cc........cc..", ".ccc........ccc.", ".ccc........ccc.", "..cc........cc.."], 0],
  ["Fluffy tail", "n", [11, "............p...", "...........pp...", "...........ppp..", "............pww."], 0],
  ["Sword", "b", 0, [3].concat(rep(7, "............c..."), ["...........yyy..", "............k..."])],
  ["Star wand", "n", 0, [3, "............y...", "...........yyy..", "............y..."].concat(rep(5, "............q..."))],
  ["Balloon", "n", 0, [1, "..........xx.xx.", "..........xxxxx.", "...........xxx..", "............x..."].concat(rep(6, "............w..."))],
  ["Scarf", "n", 0, [7, "....qqqqqqqq....", ".....qqqqqq.....", ".....qq........."]],
  ["Slime pal", "n", 0, [13, ".GG.............", "GkGG............", "GGGG............"]],
  ["Ghost pal", "n", 0, [12, ".ww.............", "wkwk............", "wwww............", "w.ww............"]],
];

function norm(list) {
  return list.map((e) => ({ name: e[0], tag: e[1], back: e[2] || 0, front: e[3] || 0, layers: e.slice(2) }));
}

export const HAIR_ITEMS = norm(HAIR);
export const OUTFITS = norm(OUT);
export const HATS = norm(HAT);
export const EXTRAS = norm(EXT);

export const SKIN = ["#ffe0c2", "#f5c79a", "#d9a06c", "#a8714a", "#7a4a2d", "#b6f0c4", "#d3b8ff"];
export const HC = ["#2b2140", "#7a4a2d", "#e8b84a", "#e84a5f", "#ff8fb1", "#6fa8ff", "#7ee0a8", "#f4f0ff"];
export const PC = ["#ff8fb1", "#7a6bff", "#4cc36b", "#ffb347", "#6fd6ff", "#e84a5f", "#f4f0ff", "#8a8fa3"];
export const QC = ["#ffd23f", "#7a6bff", "#ff8fb1", "#2b2140", "#4cc36b", "#6fd6ff", "#ff7a45", "#f4f0ff"];

export const CATS = [
  { key: "hair", label: "Hair", items: HAIR_ITEMS },
  { key: "outfit", label: "Outfit", items: OUTFITS },
  { key: "hat", label: "Hat", items: HATS },
  { key: "extra", label: "Extras", items: EXTRAS },
];

export const COLS = [
  { label: "Skin", key: "skin", swatches: SKIN },
  { label: "Hair", key: "hairC", swatches: HC },
  { label: "Outfit", key: "p", swatches: PC },
  { label: "Accent", key: "q", swatches: QC },
];

const indexOfName = (list, name) => {
  for (let i = 0; i < list.length; i++) if (list[i].name === name) return i;
  return 0;
};

export function defaultLook(gender) {
  const d = {
    girl: ["Long", "Sundress", "None", "None", "#f5c79a", "#7a4a2d", "#ff8fb1", "#ffd23f"],
    boy: ["Spiky", "Hoodie", "None", "None", "#f5c79a", "#2b2140", "#6fd6ff", "#2b2140"],
    any: ["Fluffy", "Cozy costume", "Cat ears", "None", "#ffe0c2", "#e8b84a", "#ffb347", "#ffd23f"],
  }[gender];
  return {
    g: gender,
    hair: indexOfName(HAIR_ITEMS, d[0]),
    outfit: indexOfName(OUTFITS, d[1]),
    hat: indexOfName(HATS, d[2]),
    extra: indexOfName(EXTRAS, d[3]),
    skin: d[4],
    hairC: d[5],
    p: d[6],
    q: d[7],
    name: "",
  };
}

export function fits(look, item) {
  return look.g === "any" || item.tag === "n" || item.tag === (look.g === "girl" ? "g" : "b");
}

function shade(hex) {
  const n = parseInt(hex.slice(1), 16);
  return "rgb(" + (((n >> 16) * 0.7) | 0) + "," + ((((n >> 8) & 255) * 0.7) | 0) + "," + (((n & 255) * 0.7) | 0) + ")";
}

function palette(s) {
  return {
    s: s.skin, h: s.hairC, p: s.p, d: shade(s.p), q: s.q, e: INK, k: INK, w: "#fff",
    y: "#ffd23f", x: "#ff8fb1", c: "#8fdcff", G: "#4cc36b", r: "#e84a5f", m: "#c8505f", b: "#ffa0b4",
  };
}

function lay(ctx, L, P, z, flip) {
  if (!L || !L.length) return;
  for (let i = 1; i < L.length; i++) {
    const row = L[i];
    for (let j = 0; j < 16; j++) {
      const ch = row[j];
      if (!ch || ch === ".") continue;
      const col = P[ch];
      if (!col) continue;
      ctx.fillStyle = col;
      ctx.fillRect((flip ? 15 - j : j) * z, (L[0] + i - 1 + OY) * z, z, z);
    }
  }
}

export function drawSprite(ctx, look, z = 1, flip = false) {
  const P = palette(look);
  const ex = EXTRAS[look.extra];
  const ha = HAIR_ITEMS[look.hair];
  lay(ctx, ex.back, P, z, flip);
  lay(ctx, ha.back, P, z, flip);
  lay(ctx, BASE, P, z, flip);
  lay(ctx, OUTFITS[look.outfit].front, P, z, flip);
  lay(ctx, ha.front, P, z, flip);
  lay(ctx, HATS[look.hat].front, P, z, flip);
  lay(ctx, ex.front, P, z, flip);
}

export function randomLook(look) {
  const pick = (list) => {
    const ok = [];
    list.forEach((e, i) => { if (fits(look, e)) ok.push(i); });
    return ok[Math.floor(Math.random() * ok.length)];
  };
  const pc = (arr) => arr[Math.floor(Math.random() * arr.length)];
  return {
    ...look,
    hair: pick(HAIR_ITEMS),
    outfit: pick(OUTFITS),
    hat: Math.random() < 0.35 ? 0 : pick(HATS),
    extra: Math.random() < 0.4 ? 0 : pick(EXTRAS),
    skin: pc(SKIN),
    hairC: pc(HC),
    p: pc(PC),
    q: pc(QC),
  };
}
