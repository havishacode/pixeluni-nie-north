// PixelUni NIE North background: the scrollable pixel campus and the indoor courtyard.
export const WORLD = 1500;
export const INSIDE_WORLD = 1450;

export function drawOutside(ctx, { camera, night }) {
  const W = 480;
  const H = 240;
  const rect = (a, b, w, h, col) => {
    ctx.fillStyle = col;
    ctx.fillRect(Math.round(a), Math.round(b), Math.round(w), Math.round(h));
  };
  const cloud = (a, b, s = 1) => {
    rect(a, b + 3 * s, 25 * s, 6 * s, "#fff8e8");
    rect(a + 6 * s, b, 18 * s, 10 * s, "#fff8e8");
    rect(a + 17 * s, b - 3 * s, 13 * s, 13 * s, "#fff8e8");
  };
  const tree = (a, b, s = 1) => {
    rect(a + 7 * s, b, 8 * s, 25 * s, "#805a48");
    rect(a, b - 15 * s, 22 * s, 20 * s, "#66a66f");
    rect(a + 5 * s, b - 23 * s, 16 * s, 15 * s, "#80bc7b");
    rect(a + 3 * s, b - 12 * s, 5 * s, 4 * s, "#a5d48a");
  };
  const building = (a, b, w, h, style = 0) => {
    const base = style ? "#dce7ea" : "#f4f2e9";
    const shade = style ? "#afc5cd" : "#d5d9d8";
    rect(a + 5, b + 5, w, h, shade);
    rect(a, b, w - 5, h - 5, base);
    rect(a, b, w - 5, 4, "#fffdf5");
    for (let yy = b + 8; yy < b + h - 6; yy += 17) {
      rect(a, yy, w - 5, 1, shade);
      for (let xx = a + 11; xx < a + w - 10; xx += 25) rect(xx, yy, 1, 17, shade);
    }
    for (let yy = b + 11; yy < b + h - 15; yy += 23) {
      for (let xx = a + 8; xx < a + w - 15; xx += 26) {
        rect(xx, yy, 11, 9, "#263e57");
        rect(xx + 1, yy + 1, 8, 2, "#5a83a0");
        rect(xx + 9, yy, 2, 9, "#bdced0");
      }
    }
    rect(a - 2, b + h - 5, w + 8, 5, "#a9b4b2");
  };

  const sky = night ? "#344b72" : "#92c9ee";
  const far = night ? "#50627d" : "#b9dce7";
  rect(0, 0, W, H, sky);

  if (night) {
    for (let i = 0; i < 22; i++) {
      const xx = (i * 83 + 19) % W;
      const yy = (i * 37 + 13) % 110;
      rect(xx, yy, 2, 2, "#fff0b5");
    }
    rect(390, 25, 22, 22, "#ffe59a");
    rect(397, 21, 22, 22, sky);
  } else {
    rect(386, 25, 26, 26, "#ffe491");
    rect(391, 29, 18, 18, "#ffedb2");
  }

  rect(0, 139, W, 30, far);
  for (let i = 0; i < 9; i++) {
    const xx = ((i * 93 - camera * 0.16) % 570) - 40;
    cloud(xx, 30 + (i % 3) * 22, 0.65 + (i % 2) * 0.18);
  }
  for (let i = 0; i < 8; i++) {
    const xx = ((i * 112 - camera * 0.3) % 550) - 40;
    rect(xx, 123 - (i % 3) * 12, 28, 45, night ? "#53667f" : "#a4c5c9");
    rect(xx + 5, 130 - (i % 3) * 12, 4, 4, "#d9e8db");
  }

  rect(0, 169, W, 71, night ? "#37594e" : "#75ad73");
  rect(0, 188, W, 52, night ? "#525b64" : "#aeb6b1");
  rect(0, 185, W, 4, "#e8e2ce");
  rect(0, 231, W, 9, "#283a4c");
  for (let a = -(camera % 50); a < W; a += 50) rect(a, 232, 25, 3, "#f1c96d");

  ctx.save();
  ctx.translate(-camera, 0);

  building(40, 88, 190, 94);
  building(125, 68, 210, 114);
  building(264, 42, 235, 140);
  building(440, 68, 150, 114, 1);
  building(584, 85, 175, 97);

  rect(431, 40, 39, 142, "#657b85");
  rect(436, 35, 31, 146, "#4ea9cb");
  for (let yy = 42; yy < 178; yy += 18) {
    rect(439, yy, 24, 2, "#b4e2e8");
    rect(450, yy, 2, 15, "#d0eef0");
  }

  rect(70, 145, 192, 9, "#243a53");
  rect(83, 150, 177, 4, "#6690a3");
  rect(89, 153, 7, 29, "#324c63");
  rect(232, 153, 7, 29, "#324c63");
  rect(102, 156, 115, 4, "#d5d1c5");
  rect(111, 161, 3, 20, "#fff6e5");
  rect(207, 161, 3, 20, "#fff6e5");
  rect(152, 165, 32, 17, "#233b56");
  rect(155, 168, 26, 14, "#6791a3");
  rect(125, 83, 46, 6, "#253f61");
  rect(132, 84, 32, 3, "#91c4dc");

  rect(0, 181, WORLD, 8, "#537c54");
  rect(0, 189, WORLD, 2, "#eee1be");
  for (let i = 0; i < 26; i++) {
    const a = 18 + i * 61;
    tree(a, 181, i % 3 === 0 ? 1.05 : 0.72);
    if (i % 2 === 0) {
      rect(a + 25, 180, 2, 9, "#ecdfbb");
      rect(a + 23, 179, 6, 2, "#f9e5a4");
    }
  }
  for (let i = 0; i < 14; i++) {
    const a = 22 + i * 110;
    rect(a, 181, 27, 4, i % 2 ? "#478452" : "#528d59");
    rect(a + 4, 179, 4, 2, "#f4d884");
    rect(a + 17, 178, 3, 3, "#e58c7d");
  }

  ctx.restore();
}

export function drawInterior(ctx, { camera, night }) {
  const W = 480;
  const H = 240;
  const rect = (a, b, w, h, col) => {
    ctx.fillStyle = col;
    ctx.fillRect(Math.round(a), Math.round(b), Math.round(w), Math.round(h));
  };

  rect(0, 0, W, H, "#d4eff1");
  rect(0, 0, W, 135, "#c9e9f3");
  rect(386, 22, 27, 27, "#ffe69c");

  ctx.save();
  ctx.translate(-camera, 0);

  rect(0, 61, INSIDE_WORLD, 81, "#f8f8f0");
  rect(0, 60, INSIDE_WORLD, 5, "#fffdf8");
  rect(0, 137, INSIDE_WORLD, 5, "#d4d9d6");

  for (let a = 20; a < INSIDE_WORLD; a += 150) {
    rect(a, 80, 45, 55, "#e7ece9");
    rect(a + 5, 85, 35, 50, "#fffef8");
    rect(a + 8, 92, 29, 22, "#8fc5d6");
    rect(a + 9, 94, 25, 3, "#dff6f5");
    rect(a + 18, 116, 2, 2, "#536d7a");
    rect(a + 54, 72, 3, 65, "#d5dddb");
  }

  const garden = 640;
  rect(garden, 0, 141, 280, 110, "#f3f2e9");
  rect(garden, 0, 280, 110, "#fffdf8");
  rect(garden + 5, 0, 270, 5, "#fffdf8");
  rect(garden + 13, 10, 254, 121, "#8ccbed");
  rect(garden + 13, 10, 254, 121, "#9dd8d2");
  rect(garden + 13, 114, 254, 17, "#82ba7c");

  for (let i = 0; i < 5; i++) {
    const a = garden + 40 + i * 45;
    rect(a + 7, 91, 7, 25, "#805a48");
    rect(a, 66, 23, 27, "#63a56c");
    rect(a + 5, 57, 16, 18, "#83c582");
    rect(a + 3, 68, 4, 4, "#b9dd8b");
  }
  for (let i = 0; i < 8; i++) {
    const a = garden + 22 + i * 31;
    rect(a, 122, 5, 3, i % 2 ? "#f2c96d" : "#e88e83");
  }

  rect(0, 142, INSIDE_WORLD, 98, "#f7f7f1");
  rect(0, 142, INSIDE_WORLD, 5, "#d6dddc");
  for (let a = 0; a < INSIDE_WORLD; a += 48) rect(a, 151, 1, 89, "#e4e7e3");
  for (let a = 0; a < INSIDE_WORLD; a += 96) rect(a, 194, 48, 1, "#e9ebe7");

  rect(0, 45, INSIDE_WORLD, 8, "#ecf0eb");
  rect(0, 46, INSIDE_WORLD, 2, "#fffef8");

  ctx.restore();
}
