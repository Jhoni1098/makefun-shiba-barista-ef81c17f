// Shiba Barista Latte Art Sprint
// One original picture drawn entirely by code: a very focused Shiba Inu
// barista pours a thin stream of steamed milk into a big ceramic cup,
// and the latte art coming up in the foam is a tiny Shiba face.
// Node stdlib only: shapes go into a 2x supersampled buffer, downsample
// to 1024x1024, and are encoded as PNG with our own chunk writer.
import { deflateSync } from "node:zlib";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const OUT = 1024;
const SS = 2;
const W = OUT * SS;
const buf = new Uint8ClampedArray(W * W * 4);

type RGBA = [number, number, number, number];
const C = (hex: string, a = 1): RGBA => [
  parseInt(hex.slice(1, 3), 16),
  parseInt(hex.slice(3, 5), 16),
  parseInt(hex.slice(5, 7), 16),
  a,
];

function blend(x: number, y: number, col: RGBA) {
  if (x < 0 || y < 0 || x >= W || y >= W) return;
  const i = (y * W + x) * 4;
  const a = col[3];
  buf[i] = col[0] * a + buf[i] * (1 - a);
  buf[i + 1] = col[1] * a + buf[i + 1] * (1 - a);
  buf[i + 2] = col[2] * a + buf[i + 2] * (1 - a);
  buf[i + 3] = 255;
}

function ellipse(cx: number, cy: number, rx: number, ry: number, col: RGBA, rot = 0) {
  const R = Math.max(rx, ry) + 2;
  const cos = Math.cos(rot), sin = Math.sin(rot);
  for (let y = Math.floor((cy - R) * SS); y <= (cy + R) * SS; y++) {
    for (let x = Math.floor((cx - R) * SS); x <= (cx + R) * SS; x++) {
      const dx = x / SS - cx, dy = y / SS - cy;
      const u = (dx * cos + dy * sin) / rx;
      const v = (-dx * sin + dy * cos) / ry;
      if (u * u + v * v <= 1) blend(x, y, col);
    }
  }
}
function oellipse(cx: number, cy: number, rx: number, ry: number, fill: RGBA, line: RGBA, lw = 7, rot = 0) {
  ellipse(cx, cy, rx + lw / 2, ry + lw / 2, line, rot);
  ellipse(cx, cy, rx - lw / 2, ry - lw / 2, fill, rot);
}
function capsule(x1: number, y1: number, x2: number, y2: number, r: number, col: RGBA) {
  const minx = Math.min(x1, x2) - r - 2, maxx = Math.max(x1, x2) + r + 2;
  const miny = Math.min(y1, y2) - r - 2, maxy = Math.max(y1, y2) + r + 2;
  const dx = x2 - x1, dy = y2 - y1;
  const len2 = dx * dx + dy * dy || 1;
  for (let y = Math.floor(miny * SS); y <= maxy * SS; y++) {
    for (let x = Math.floor(minx * SS); x <= maxx * SS; x++) {
      const px = x / SS, py = y / SS;
      let t = ((px - x1) * dx + (py - y1) * dy) / len2;
      t = Math.max(0, Math.min(1, t));
      const ex = px - (x1 + t * dx), ey = py - (y1 + t * dy);
      if (ex * ex + ey * ey <= r * r) blend(x, y, col);
    }
  }
}
function polygon(pts: [number, number][], col: RGBA) {
  const ys = pts.map((p) => p[1]);
  const miny = Math.floor(Math.min(...ys) * SS), maxy = Math.ceil(Math.max(...ys) * SS);
  for (let y = miny; y <= maxy; y++) {
    const py = y / SS;
    const nodes: number[] = [];
    for (let i = 0; i < pts.length; i++) {
      const [x1, y1] = pts[i];
      const [x2, y2] = pts[(i + 1) % pts.length];
      if ((y1 <= py && y2 > py) || (y2 <= py && y1 > py)) {
        nodes.push(x1 + ((py - y1) / (y2 - y1)) * (x2 - x1));
      }
    }
    nodes.sort((a, b) => a - b);
    for (let n = 0; n + 1 < nodes.length; n += 2) {
      for (let x = Math.ceil(nodes[n] * SS); x <= nodes[n + 1] * SS; x++) blend(x, y, col);
    }
  }
}
function strokePoly(pts: [number, number][], r: number, col: RGBA, close = true) {
  const n = close ? pts.length : pts.length - 1;
  for (let i = 0; i < n; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length];
    capsule(a[0], a[1], b[0], b[1], r, col);
  }
}
function qbez(p0: [number, number], p1: [number, number], p2: [number, number], r: number, col: RGBA) {
  let prev = p0;
  for (let i = 1; i <= 44; i++) {
    const t = i / 44, s = 1 - t;
    const pt: [number, number] = [
      s * s * p0[0] + 2 * s * t * p1[0] + t * t * p2[0],
      s * s * p0[1] + 2 * s * t * p1[1] + t * t * p2[1],
    ];
    capsule(prev[0], prev[1], pt[0], pt[1], r, col);
    prev = pt;
  }
}
function arc(cx: number, cy: number, rx: number, ry: number, a0: number, a1: number, r: number, col: RGBA) {
  let prev: [number, number] = [cx + rx * Math.cos(a0), cy + ry * Math.sin(a0)];
  const steps = 52;
  for (let i = 1; i <= steps; i++) {
    const a = a0 + ((a1 - a0) * i) / steps;
    const pt: [number, number] = [cx + rx * Math.cos(a), cy + ry * Math.sin(a)];
    capsule(prev[0], prev[1], pt[0], pt[1], r, col);
    prev = pt;
  }
}
function rrect(x: number, y: number, w: number, h: number, r: number, col: RGBA) {
  polygon([[x + r, y], [x + w - r, y], [x + w, y + r], [x + w, y + h - r],
           [x + w - r, y + h], [x + r, y + h], [x, y + h - r], [x, y + r]], col);
  ellipse(x + r, y + r, r, r, col); ellipse(x + w - r, y + r, r, r, col);
  ellipse(x + r, y + h - r, r, r, col); ellipse(x + w - r, y + h - r, r, r, col);
}

// ---- palette ----
const INK = C("#3d2417");
const FUR = C("#e8823a");       // shiba red-orange
const FUR_D = C("#c96524");
const FUR_L = C("#f6a65a");
const CREAM = C("#fff3df");
const TEAL = C("#1f6f6b");
const TEAL_D = C("#17524f");
const RED = C("#c93b3b");
const COFFEE = C("#5a3013");
const COFFEE_L = C("#8a5426");
const STEEL = C("#c9d4d8");
const STEEL_D = C("#8fa3ab");

// ---- cafe wall: warm cream over deep teal wainscot ----
for (let y = 0; y < W; y++) {
  const t = y / W;
  const col: RGBA = t < 0.78
    ? [252 - 34 * t, 231 - 44 * t, 196 - 52 * t, 1]
    : [31, 111, 107, 1];
  for (let x = 0; x < W; x++) blend(x, y, col);
}
// soft sun wash, upper right
polygon([[430, 0], [1024, 0], [1024, 640], [760, 820]], C("#fff3c4", 0.14));
// faint wall dots
for (let gy = 60; gy < 760; gy += 96)
  for (let gx = 52 + ((gy / 96) % 2) * 48; gx < 1024; gx += 96)
    ellipse(gx, gy, 6, 6, C("#d99a5b", 0.22));

// menu board, top left
rrect(42, 44, 252, 196, 16, C("#6b4226"));
rrect(56, 58, 224, 168, 10, C("#274d4a"));
for (const [y, w] of [[96, 150], [128, 188], [160, 128], [192, 172]] as const) {
  capsule(84, y, 84 + w, y, 5, C("#f7e8c8", 0.85));
  ellipse(258, y, 7, 7, C("#f2b04e"));
}
ellipse(168, 78, 34, 8, C("#f2b04e")); // chalk title underline

// shelf with cups + jars, top right
capsule(716, 196, 1006, 196, 9, C("#6b4226"));
capsule(716, 190, 1006, 190, 5, C("#8a5a33"));
for (const [x, col] of [[756, RED], [824, TEAL], [892, C("#f2b04e")]] as const) {
  polygon([[x - 26, 142], [x + 26, 142], [x + 20, 188], [x - 20, 188]], col);
  arc(x + 30, 164, 14, 16, -Math.PI / 2, Math.PI / 2, 5, col);
  ellipse(x, 142, 26, 6, C("#fff8ec"));
}
rrect(940, 116, 52, 74, 10, C("#a9743f"));       // bean jar
ellipse(966, 116, 26, 8, C("#6b4226"));
for (const [x, y] of [[954, 142], [976, 156], [958, 172]] as const)
  ellipse(x, y, 8, 11, COFFEE, 0.5);

// pendant lamps
for (const x of [392, 640, 888]) {
  capsule(x, 0, x, 74, 4, INK);
  polygon([[x - 52, 128], [x + 52, 128], [x + 24, 72], [x - 24, 72]], TEAL_D);
  ellipse(x, 132, 30, 12, C("#ffd98a"));
  ellipse(x, 168, 74, 40, C("#ffd98a", 0.16));
}

// ---- curled shiba tail peeking out on the left ----
arc(150, 668, 86, 92, Math.PI * 0.55, Math.PI * 2.35, 40, INK);
arc(150, 668, 86, 92, Math.PI * 0.55, Math.PI * 2.35, 32, FUR);
arc(156, 664, 52, 56, Math.PI * 0.7, Math.PI * 2.2, 24, CREAM);
arc(158, 662, 30, 32, Math.PI * 0.9, Math.PI * 2.5, 13, FUR_D); // spiral curl
ellipse(128, 606, 26, 20, CREAM, -0.5);                          // cream tail tip

// ---- body: cream shirt, teal apron (counter will cover the bottom) ----
oellipse(382, 700, 228, 238, CREAM, INK, 9);
// apron bib + skirt
polygon([[268, 586], [496, 586], [548, 940], [216, 940]], TEAL);
strokePoly([[268, 586], [496, 586], [548, 940], [216, 940]], 6, INK);
polygon([[268, 586], [496, 586], [506, 660], [258, 660]], TEAL_D);
// apron straps over the shoulders
capsule(292, 596, 322, 492, 17, TEAL_D);
capsule(472, 596, 442, 492, 17, TEAL_D);
ellipse(322, 500, 11, 11, C("#f2b04e")); ellipse(442, 500, 11, 11, C("#f2b04e"));
// apron pocket with a spoon + towel, clear of the counter line
rrect(322, 688, 124, 92, 14, TEAL_D);
strokePoly([[322, 688], [446, 688], [446, 780], [322, 780]], 4, C("#0f3d3a"));
capsule(360, 690, 348, 642, 7, STEEL_D); ellipse(346, 632, 13, 18, STEEL);
// pocket stitching + a folded towel draped wide over the pocket edge
for (let x = 336; x <= 432; x += 16) capsule(x, 764, x + 8, 764, 3, C("#f7e8c8", 0.8));
polygon([[392, 688], [444, 688], [440, 748], [396, 748]], C("#f7e8c8"));
capsule(395, 714, 442, 714, 5, RED); capsule(397, 734, 441, 734, 5, RED);
// name tag with paw print, on the chest
rrect(262, 606, 72, 44, 10, C("#fff8ec"));
strokePoly([[262, 606], [334, 606], [334, 650], [262, 650]], 4, INK);
ellipse(298, 634, 11, 8.5, RED);
for (const dx of [-14, 0, 14]) ellipse(298 + dx, 619, 5, 6.5, RED);

// ---- ears (triangular, unmistakably shiba) ----
for (const s of [-1, 1]) {
  const bx = 382 + s * 138;
  polygon([[bx - s * 92, 286], [bx + s * 18, 78], [bx + s * 112, 252]], FUR);
  strokePoly([[bx - s * 92, 286], [bx + s * 18, 78], [bx + s * 112, 252]], 7, INK);
  polygon([[bx - s * 44, 258], [bx + s * 14, 138], [bx + s * 66, 238]], C("#f6c39a"));
}
// ---- head ----
oellipse(382, 364, 222, 198, FUR, INK, 9);
// cream cheeks / urajiro
ellipse(268, 452, 96, 82, CREAM, 0.35);
ellipse(496, 452, 96, 82, CREAM, -0.35);
ellipse(382, 478, 122, 84, CREAM);
// forehead light + brow spots (shiba markings)
ellipse(382, 226, 92, 44, FUR_L, 0);
ellipse(292, 292, 30, 15, CREAM, -0.2);
ellipse(472, 292, 30, 15, CREAM, 0.2);

// barista cap between the ears: a snug dome + short visor toward the cup
{
  const dome: [number, number][] = [];
  for (let i = 0; i <= 24; i++) {
    const a = Math.PI + (i / 24) * Math.PI;
    dome.push([382 + Math.cos(a) * 158, 232 + Math.sin(a) * 96]);
  }
  polygon(dome, TEAL);
  strokePoly(dome, 6, INK, false);
  capsule(224, 232, 540, 232, 7, TEAL_D); // cap band
  ellipse(382, 136, 19, 12, RED); // cap button
  // panel seams
  qbez([382, 140], [330, 180], [318, 230], 3.5, TEAL_D);
  qbez([382, 140], [434, 180], [446, 230], 3.5, TEAL_D);
}
polygon([[478, 214], [616, 240], [608, 266], [472, 242]], TEAL_D); // visor
strokePoly([[478, 214], [616, 240], [608, 266], [472, 242]], 5, INK);
ellipse(382, 196, 27, 18, C("#fff8ec")); // cap badge
ellipse(382, 201, 8, 6, RED);
for (const dx of [-11, 0, 11]) ellipse(382 + dx, 189, 3.6, 4.6, RED);

// focused eyes, locked down-right on the pour
for (const s of [-1, 1]) {
  const ex = 382 + s * 88;
  oellipse(ex, 372, 52, 60, C("#ffffff"), INK, 6);
  ellipse(ex + 20, 392, 27, 34, C("#4a2c14"));   // iris, down-right
  ellipse(ex + 23, 395, 14, 19, C("#181008"));   // pupil
  ellipse(ex + 13, 380, 8, 10, C("#ffffff"));    // sparkle
  // heavy upper lid = concentration
  arc(ex, 366, 56, 62, Math.PI * 1.08, Math.PI * 1.92, 13, FUR_D);
  arc(ex, 366, 56, 62, Math.PI * 1.08, Math.PI * 1.92, 5, INK);
  // angled brow, inner end down
  capsule(ex - s * 44, 300, ex + s * 40, 322, 9, INK);
}
// nose + tiny determined mouth, tongue tip out in concentration
oellipse(428, 452, 34, 24, C("#2b1a10"), INK, 4, -0.08);
ellipse(416, 442, 11, 6, C("#ffffff", 0.75), -0.4);
capsule(428, 476, 424, 496, 5, INK);
arc(404, 492, 20, 14, Math.PI * 0.1, Math.PI * 0.9, 5, INK);
arc(448, 492, 20, 14, Math.PI * 0.1, Math.PI * 0.9, 5, INK);
oellipse(466, 512, 17, 24, C("#f28bab"), INK, 4, 0.35); // tongue tip
capsule(466, 496, 472, 522, 3.5, C("#d96a8c"));
// blush
ellipse(238, 446, 36, 18, C("#f49ac1", 0.5), -0.15);
ellipse(534, 446, 36, 18, C("#f49ac1", 0.5), 0.15);
// one bead of effort on the temple
polygon([[588, 300], [570, 342], [606, 342]], C("#8fd0e8"));
ellipse(588, 344, 19, 16, C("#8fd0e8"));
ellipse(581, 338, 6, 8, C("#ffffff", 0.9), -0.3);

// red bow tie at the neck
polygon([[382, 548], [316, 520], [316, 578]], RED);
polygon([[382, 548], [448, 520], [448, 578]], RED);
strokePoly([[382, 548], [316, 520], [316, 578]], 5, INK);
strokePoly([[382, 548], [448, 520], [448, 578]], 5, INK);
oellipse(382, 549, 20, 20, C("#a82c2c"), INK, 5);

// ---- right arm reaching out behind the pitcher to its handle ----
capsule(536, 648, 648, 626, 50, INK);
capsule(536, 648, 648, 626, 42, CREAM);        // shirt sleeve
capsule(620, 630, 664, 622, 44, TEAL);         // rolled cuff band
capsule(664, 622, 812, 566, 38, INK);
capsule(664, 622, 812, 566, 31, FUR);          // furry forearm (jug covers the middle)

// ---- counter (front of house) ----
polygon([[0, 806], [1024, 766], [1024, 1024], [0, 1024]], C("#8a5a33"));
polygon([[0, 806], [1024, 766], [1024, 806], [0, 848]], C("#a9743f")); // top surface
capsule(-6, 848, 1030, 808, 6, C("#6b4226"));
for (const [y, a] of [[904, 0.35], [968, 0.4]] as const)
  capsule(-10, y, 1034, y - 26, 3, C("#6b4226", a));
for (let i = 0; i < 20; i++) {
  const gx = (i * 211) % 980 + 16, gy = 876 + ((i * 83) % 126);
  capsule(gx, gy, gx + 52 + (i % 4) * 16, gy - 2, 2.2, C("#6b4226", 0.3));
}
// little menu tent + sugar cubes on the counter, left
polygon([[86, 812], [150, 726], [214, 812]], C("#fff8ec"));
strokePoly([[86, 812], [150, 726], [214, 812]], 5, INK);
ellipse(150, 776, 22, 16, RED);
for (const dx of [-17, 0, 17]) ellipse(150 + dx, 756, 6, 8, RED);
capsule(118, 800, 182, 800, 4, INK);
for (const [x, y] of [[452, 812], [486, 820], [469, 794]] as const) {
  rrect(x - 17, y - 17, 34, 34, 6, C("#ffffff"));
  strokePoly([[x - 17, y - 17], [x + 17, y - 17], [x + 17, y + 17], [x - 17, y + 17]], 3.5, C("#cbb59a"));
}

// ---- the big ceramic cup on its saucer, foreground right ----
ellipse(742, 918, 216, 40, C("#000000", 0.22));            // shadow
oellipse(742, 902, 206, 44, C("#fff8ec"), INK, 7);          // saucer
ellipse(742, 896, 150, 30, C("#f0dfc4"));
arc(902, 800, 62, 72, -Math.PI * 0.42, Math.PI * 0.48, 20, INK); // handle
arc(902, 800, 62, 72, -Math.PI * 0.42, Math.PI * 0.48, 13, RED);
// cup body
polygon([[596, 724], [888, 724], [856, 884], [628, 884]], RED);
strokePoly([[596, 724], [888, 724], [856, 884], [628, 884]], 7, INK);
polygon([[612, 748], [680, 748], [664, 868], [636, 868]], C("#e86a5e")); // gloss
polygon([[820, 748], [872, 748], [848, 868], [812, 868]], C("#a82c2c")); // shade
ellipse(742, 884, 114, 18, C("#a82c2c"));
// paw emblem on the cup
ellipse(742, 822, 30, 23, C("#fff8ec"));
for (const [dx, dy] of [[-34, -30], [0, -40], [34, -30]] as const)
  ellipse(742 + dx, 822 + dy, 12, 15, C("#fff8ec"), dx * 0.012);
// coffee surface
oellipse(742, 724, 146, 46, COFFEE, C("#fff8ec"), 9);
ellipse(742, 724, 128, 37, COFFEE_L);
// latte art: a tiny shiba face in the foam, ringed by rosetta leaves
// symmetric rosetta leaves fanning out either side of the foam face
for (const s of [-1, 1])
  for (let i = 0; i < 3; i++) {
    const lx = 742 + s * (64 + i * 26), ly = 714 + i * 9;
    ellipse(lx, ly, 19 - i * 3, 6.5, C("#fff3df", 0.92), s * (0.5 - i * 0.22));
  }
polygon([[706, 706], [716, 682], [730, 700]], C("#fff3df")); // foam ears
polygon([[778, 706], [768, 682], [754, 700]], C("#fff3df"));
ellipse(742, 720, 42, 27, C("#fff3df"));                     // foam face
ellipse(726, 716, 5, 4, COFFEE); ellipse(758, 716, 5, 4, COFFEE); // eyes
ellipse(742, 728, 7, 5, COFFEE);                             // nose
arc(742, 730, 12, 7, Math.PI * 0.15, Math.PI * 0.85, 3, COFFEE);
// little foam heart just right of the face, where the pour finishes
ellipse(806, 700, 9, 7, C("#fff3df")); ellipse(822, 700, 9, 7, C("#fff3df"));
polygon([[799, 704], [829, 704], [814, 722]], C("#fff3df"));

// ---- steel milk pitcher, tilted over the cup, paw on the handle ----
// handle behind the paw
arc(806, 540, 52, 62, -Math.PI * 0.45, Math.PI * 0.55, 15, INK);
arc(806, 540, 52, 62, -Math.PI * 0.45, Math.PI * 0.55, 9, STEEL_D);
// body: a tilted jug, spout low on the left
polygon([[648, 486], [790, 448], [824, 600], [700, 648], [636, 560]], STEEL);
strokePoly([[648, 486], [790, 448], [824, 600], [700, 648], [636, 560]], 7, INK);
polygon([[648, 486], [700, 474], [716, 632], [700, 648], [636, 560]], C("#e8f0f2")); // highlight
polygon([[756, 458], [790, 448], [824, 600], [788, 622]], STEEL_D);                  // shade
// milk surface at the lip + spout
ellipse(716, 468, 74, 22, C("#ffffff"), -0.24);
arc(716, 468, 74, 22, Math.PI * 1.05, Math.PI * 1.95, 5, STEEL_D);
polygon([[648, 486], [612, 540], [656, 552]], STEEL);        // spout beak
strokePoly([[648, 486], [612, 540], [656, 552]], 5, INK, false);
// forearm in front of the jug's lower corner, so the grip reads connected
capsule(648, 644, 822, 574, 35, INK);
capsule(648, 644, 822, 574, 28, FUR);
// the paw gripping the handle on the far side, toes curled round it
oellipse(838, 548, 42, 48, CREAM, INK, 7, 0.15);
for (const [x, y] of [[818, 518], [842, 512], [864, 522]] as const)
  capsule(x, y, x - 2, y + 28, 4, INK);
ellipse(838, 570, 15, 11, C("#f6c39a"));

// ---- the pour: one thin, steady stream into the heart ----
qbez([622, 548], [648, 630], [692, 700], 6.5, C("#ffffff"));
qbez([622, 548], [648, 630], [692, 700], 3, C("#f3e2c2"));
ellipse(694, 704, 13, 6, C("#ffffff", 0.9));
// steam curls off the cup
for (const [x, y] of [[820, 640], [872, 664]] as const) {
  qbez([x, y + 44], [x - 22, y + 18], [x, y - 8], 6, C("#ffffff", 0.6));
  qbez([x, y - 8], [x + 20, y - 30], [x + 2, y - 54], 5, C("#ffffff", 0.42));
}
// left paw planted on the counter, steadying the saucer
capsule(238, 700, 300, 792, 42, INK);
capsule(238, 700, 300, 792, 34, CREAM);
capsule(262, 736, 292, 782, 36, TEAL); // rolled cuff
oellipse(330, 816, 58, 36, CREAM, INK, 7, 0.12);
for (const x of [302, 334, 366]) capsule(x, 796, x + 4, 822, 4, INK);

// ---- downsample 2x -> 1024 and encode PNG ----
const raw = Buffer.alloc(OUT * (OUT * 3 + 1));
for (let y = 0; y < OUT; y++) {
  const row = y * (OUT * 3 + 1);
  raw[row] = 0;
  for (let x = 0; x < OUT; x++) {
    let r = 0, g = 0, b = 0;
    for (let dy = 0; dy < SS; dy++)
      for (let dx = 0; dx < SS; dx++) {
        const i = ((y * SS + dy) * W + x * SS + dx) * 4;
        r += buf[i]; g += buf[i + 1]; b += buf[i + 2];
      }
    const o = row + 1 + x * 3, n = SS * SS;
    raw[o] = r / n; raw[o + 1] = g / n; raw[o + 2] = b / n;
  }
}
const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(data: Buffer): number {
  let c = 0xffffffff;
  for (const byte of data) c = CRC_TABLE[(c ^ byte) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}
const ihdr = Buffer.alloc(13);
ihdr.writeUInt32BE(OUT, 0); ihdr.writeUInt32BE(OUT, 4);
ihdr[8] = 8; ihdr[9] = 2;
const png = Buffer.concat([
  Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
  chunk("IHDR", ihdr),
  chunk("IDAT", deflateSync(raw, { level: 9 })),
  chunk("IEND", Buffer.alloc(0)),
]);

const outDir = process.env.MAKEFUN_OUTPUT_DIR || "/output";
mkdirSync(outDir, { recursive: true });
writeFileSync(join(outDir, "entry.png"), png);
console.log(`wrote ${join(outDir, "entry.png")} (${png.length} bytes, ${OUT}x${OUT})`);
