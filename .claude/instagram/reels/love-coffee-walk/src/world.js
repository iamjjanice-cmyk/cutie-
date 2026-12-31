// 러브와 나의 새벽 산책: 거리 (미터). x는 벽을 따라, y는 보도에서 위로, z는 벽에서 카메라 쪽으로.
// 왼쪽부터: 집(HOME 집 모양 간판) → 달과 별 → 발바닥 → 산책 → 화살표 → 골목 끝 카페(커피잔, 김, 커피 COFFEE).
// 러브는 가게 위 처마 턱(LEDGE) 위를 걷는다. 엔진 구조는 Lemo-Opuscar Neon Tubes 데모 코드(MIT)를 바탕으로 했다.
import { tubeFromStrokes, hanzi, latin, latinWidth } from './lib.js';

// 가스 색 (선형 발광값). 투명 유리: neon = 주황빨강, argon + 수은 = 파랑. 나머지는 형광 코팅.
export const GAS = {
  neon: [1.0, 0.11, 0.035], argon: [0.24, 0.46, 1.0],
  green: [0.45, 1.0, 0.12], white: [0.92, 0.9, 1.0], pink: [1.0, 0.24, 0.62],
  turq: [0.12, 0.95, 0.85], yellow: [1.0, 0.72, 0.16], gold: [1.0, 0.6, 0.16],
};
export const CLEAR = { neon: true, argon: true };
function T(strokes, gas, circ, opt = {}) { return tubeFromStrokes(strokes, { col: GAS[gas], coat: !CLEAR[gas], circ, gas, ...opt }); }
function tag(tubes, gas, circ) { for (const t of tubes) { t.col = GAS[gas]; t.coat = !CLEAR[gas]; t.circ = circ; t.gas = gas; } return tubes; }
export function artTube(tb, s, ox, oy, circ, opt = {}) {
  const sx = opt.flip ? -s : s;
  const P = tb.p.map(([x, y]) => [ox + x * sx, oy + y * s]);
  return tubeFromStrokes([P], { col: GAS[tb.c], coat: !CLEAR[tb.c], circ, gas: tb.c, fil: opt.fil ?? 0.004, D: opt.D ?? 0.016, z: opt.z ?? 0.05, ties: opt.ties ?? true, ends: opt.ends ?? true });
}
const arc = (cx, cy, rx, ry, a0, a1, step = 6) => { const P = []; for (let a = a0; a <= a1 + 1e-6; a += step) P.push([cx + rx * Math.cos(a * Math.PI / 180), cy + ry * Math.sin(a * Math.PI / 180)]); return P; };
const ring = (cx, cy, r, ry = r) => arc(cx, cy, r, ry, 100, 440, 8);      // 고리: 위쪽에 전극 틈을 남긴다

export const LEDGE = 2.72;                 // 러브가 걷는 처마 턱의 윗면
export const HOME_X = 2.35;                // 러브가 자는 자리
export const CAFE_X = 16.62;               // 러브가 커피잔 옆에 앉는 자리

export function buildStreet(G) {
  const signs = [];
  // ------------------------------------------------ 집: 하얀 집 모양, 노란 창, HOME
  {
    const x0 = 0.55, x1 = 2.15, y0 = 3.05, y1 = 3.95, cx = (x0 + x1) / 2;
    const house = T([[[x0 + 0.06, y0], [x0, y0], [x0, y1], [cx, y1 + 0.62], [x1, y1], [x1, y0], [x0 + 0.25, y0]]], 'white', 'home.house', { fil: 0.03 });
    const w0 = cx - 0.27, w1 = cx + 0.27, wy0 = y0 + 0.22, wy1 = y0 + 0.68;
    const win = T([[[w0 + 0.04, wy0], [w0, wy0], [w0, wy1], [w1, wy1], [w1, wy0], [w0 + 0.1, wy0]], [[cx, wy0], [cx, wy1]], [[w0, (wy0 + wy1) / 2], [w1, (wy0 + wy1) / 2]]], 'yellow', 'home.win', { fil: 0.015 });
    const eh = 0.13, ew = latinWidth(G, 'HOME', eh);
    const en = tag(latin(G, 'HOME', cx - ew / 2, 2.98 - 0.04, eh, { D: 0.011 }).tubes, 'argon', 'home.en');
    signs.push({ id: 'home', z: 0, tubes: [house, win, ...en], xf: [2.55, 3.55], en: { text: 'HOME', bb: [cx - ew / 2, 2.94 - eh, cx + ew / 2, 2.94] } });
  }
  // ------------------------------------------------ 달과 별 (밤)
  {
    const cx = 5.1, cy = 3.9, R = 0.42;
    const outer = arc(cx, cy, R, R, 55, 305, 5), inner = arc(cx + 0.17, cy, R * 0.8, R * 0.86, 55, 305, 5).reverse();
    const moon = T([[...outer, ...inner.slice(1)]], 'yellow', 'moon', { fil: 0.02 });
    const st = []; for (let k = 0; k <= 10; k++) { const r = k % 2 ? 0.055 : 0.13, a = Math.PI / 2 + k * Math.PI / 5; st.push([5.85 + r * Math.cos(a), 4.45 + r * Math.sin(a)]); }
    const star = T([st], 'white', 'star', { fil: 0.008 });
    signs.push({ id: 'moon', z: 0, tubes: [moon, star], xf: [6.2, 3.4] });
  }
  // ------------------------------------------------ 발바닥 (분홍)
  {
    const cx = 7.6, cy = 3.55;
    const pad = T([arc(cx, cy, 0.3, 0.24, 100, 440, 8)], 'pink', 'paw.pad', { fil: 0.02 });
    const toes = [[-0.33, 0.33], [-0.12, 0.47], [0.12, 0.47], [0.33, 0.33]].map(([dx, dy], i) => T([ring(cx + dx, cy + dy, 0.095, 0.115)], 'pink', 'paw.toe' + i, { fil: 0.01, ties: false }));
    signs.push({ id: 'paw', z: 0, tubes: [pad, ...toes] });
  }
  // ------------------------------------------------ 산책 (연두, 큰 한글)
  {
    const s = 0.84, gap = 0.1, x0 = 9.55, top = 4.42;
    const san = tag(hanzi(G, '산', x0, top, s), 'green', 'walk.san');
    const chaek = tag(hanzi(G, '책', x0 + s + gap, top, s), 'green', 'walk.chaek');
    signs.push({ id: 'walk', z: 0, backer: { x0: x0 - 0.17, y0: top - s - 0.15, x1: x0 + 2 * s + gap + 0.17, y1: top + 0.12, col: '#0b1a0c', trim: '#2c4a30' },
      tubes: [...san, ...chaek], zh: { text: '산책', bb: [x0, top - s, x0 + 2 * s + gap, top] }, xf: [11.75, 3.5] });
  }
  // ------------------------------------------------ 화살표: 카페 쪽으로 8분음표마다 흐른다
  {
    const ar = [], y = 3.75;
    for (let k = 0; k < 3; k++) { const xa = 12.55 + k * 0.42; ar.push(T([[[xa, y], [xa + 0.28, y]]], 'neon', 'arrow' + k, { ties: false })); }
    ar.push(T([[[13.85, y + 0.22], [14.07, y], [13.85, y - 0.22]]], 'neon', 'arrow.head', { fil: 0.02, ties: false }));
    signs.push({ id: 'arrow', z: 0, tubes: ar });
  }
  // ------------------------------------------------ 카페: 커피잔(네온), 받침(하양), 김 두 장(분홍), 커피(청록), COFFEE(아르곤)
  {
    const x0 = 17.12, x1 = 17.84, y0 = 3.12, y1 = 3.78;
    const cup = T([[[x0, y1], [x0, y0 + 0.14], [x0 + 0.03, y0 + 0.04], [x0 + 0.12, y0], [x1 - 0.12, y0], [x1 - 0.03, y0 + 0.04], [x1, y0 + 0.14], [x1, y1]]], 'neon', 'cafe.cup', { fil: 0.03 });
    const handle = T([arc(x1, (y0 + y1) / 2 + 0.03, 0.17, 0.17, -75, 75, 6)], 'neon', 'cafe.cup', { fil: 0.01 });
    const saucer = T([[[x0 - 0.2, y0 - 0.07], [x1 + 0.2, y0 - 0.07]]], 'white', 'cafe.saucer');
    const steam = (ph, circ) => [17.3, 17.48, 17.66].map((sx, i) => {
      const P = []; for (let k = 0; k <= 16; k++) { const u = k / 16; P.push([sx + 0.06 * Math.sin(u * 2 * Math.PI * 1.1 + ph + i * 1.3), y1 + 0.12 + u * (0.5 + 0.06 * (i % 2))]); }
      return T([P], 'pink', circ, { ties: false, D: 0.012 });
    });
    const s = 0.72, gap = 0.1, kx = 18.15, top = 4.28;
    const keo = tag(hanzi(G, '커', kx, top, s), 'turq', 'cafe.keo');
    const pi = tag(hanzi(G, '피', kx + s + gap, top, s), 'turq', 'cafe.pi');
    const eh = 0.13, ecx = kx + s + gap / 2, ew = latinWidth(G, 'COFFEE', eh);
    const en = tag(latin(G, 'COFFEE', ecx - ew / 2, 3.33, eh).tubes, 'argon', 'cafe.en');
    signs.push({ id: 'cafe', z: 0, backer: { x0: 16.92, y0: 2.92, x1: 19.88, y1: 4.42, col: '#1f100a', trim: '#4a3020' },
      tubes: [cup, handle, saucer, ...steam(0, 'cafe.steamA'), ...steam(Math.PI, 'cafe.steamB'), ...keo, ...pi, ...en],
      zh: { text: '커피', bb: [kx, top - s, kx + 2 * s + gap, top] }, en: { text: 'COFFEE', bb: [ecx - ew / 2, 3.33 - eh, ecx + ew / 2, 3.33] }, xf: [20.15, 3.5] });
  }
  for (const sg of signs) sg.tubes.forEach(t => { if (t.z === undefined || t.z === 0.05) t.z = sg.z + 0.05; });
  const all = signs.flatMap(s => s.tubes);
  return { signs, all };
}

// 벽을 따라 선 건물: [x0, x1, 종류(0 벽돌, 1 타일, 2 회벽), 씨앗], 색. 골목은 거의 검은 틈.
export const BUILDINGS = [
  [[-15, 0.0, 0, 2], [0.24, 0.14, 0.12]], [[0.0, 3.55, 2, 3], [0.45, 0.40, 0.33]], [[3.55, 8.6, 0, 4], [0.21, 0.135, 0.12]], [[8.6, 12.3, 1, 5], [0.40, 0.49, 0.44]],
  [[12.3, 15.2, 1, 6], [0.42, 0.46, 0.52]], [[15.2, 15.9, 2, 9], [0.035, 0.035, 0.04]], [[15.9, 21.6, 2, 7], [0.45, 0.40, 0.33]], [[21.6, 40, 0, 8], [0.25, 0.16, 0.14]],
];
// 1층: [x0, y0, x1, y1, 종류, 불빛 색, 무리]  종류: win(유리창), door(문), shutter(셔터: 새벽이라 닫힌 가게)
export const FRONTS = [
  [-6.5, 0.0, -0.5, 2.35, 'shutter', null, 'none'],
  [0.25, 0.4, 1.55, 2.3, 'win', [0.36, 0.22, 0.1], 'home'], [1.85, 0.0, 2.85, 2.3, 'door', [0.3, 0.18, 0.08], 'home'],
  [3.9, 0.0, 6.3, 2.35, 'shutter', null, 'none'], [6.7, 0.0, 8.2, 2.35, 'shutter', null, 'none'],
  [8.9, 0.0, 10.9, 2.35, 'shutter', null, 'none'], [11.3, 0.0, 12.0, 2.35, 'door', [0.0, 0.0, 0.0], 'none'], [12.6, 0.0, 14.9, 2.35, 'shutter', null, 'none'],
  [16.2, 0.35, 19.1, 2.35, 'win', [0.38, 0.22, 0.09], 'cafe'], [19.4, 0.0, 20.4, 2.35, 'door', [0.34, 0.2, 0.08], 'cafe'],
  [22.0, 0.0, 27.5, 2.35, 'shutter', null, 'none'],
];
export const UPPER = [];
{
  const xs = [[-5.2, -4.0], [-2.6, -1.4], [0.5, 1.5], [2.2, 3.1], [4.3, 5.5], [6.6, 7.8], [9.0, 10.0], [10.9, 11.9], [12.8, 14.0], [16.4, 17.6], [18.4, 19.6], [20.2, 21.2], [22.6, 23.8], [24.8, 26.0]];
  xs.forEach(([a, b], i) => {
    for (const [y0, y1] of [[5.05, 6.15], [6.85, 7.95]]) {
      const lit = (i * 7 + Math.round(y0)) % 5 === 1 ? [0.3, 0.2, 0.1] : (i * 3 + Math.round(y0)) % 7 === 2 ? [0.12, 0.16, 0.2] : null;
      UPPER.push([a, y0, b, y1, lit, i]);
    }
  });
}
export const AC = [[-3.3, 4.6], [3.05, 4.75], [8.1, 5.5], [14.4, 4.7], [21.0, 4.7], [24.0, 6.45]];
