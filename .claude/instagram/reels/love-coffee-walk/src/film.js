// 러브와 나의 새벽 산책 · 네온관 세로 영상, 30초. render(t)는 t에만 기대고 같은 t면 언제나 같은 그림이다.
// 밤의 끝, 밝은 래브라도 러브가 먼저 일어나 목줄(나)을 데리고 골목 끝 커피 간판까지 걷고, 해가 뜨는 길로 돌아온다.
// 돌아오는 길에 간판이 하나씩 꺼지고 하늘이 밝아진다. 러브는 진짜 네온 간판처럼 포즈마다 굽힌 관 하나, 박자에 맞춰 바뀌고 사이 그림은 없다.
// 엔진(관 그리기, gl.js 셰이더, lib.js)은 Lemo-Opuscar Neon Tubes 데모 코드(MIT)를 바탕으로 했다.
import { clamp, lerp, seg, ss, eio, hsh, track, tubeFromStrokes } from './lib.js';
import { buildStreet, BUILDINGS, FRONTS, UPPER, AC, GAS, artTube, LEDGE, HOME_X, CAFE_X } from './world.js';
import { makeGL } from './gl.js';

const W = innerWidth, H = innerHeight, S = W / 1920;
const DUR = 30.0; window.DUR = DUR;
const G = await (await fetch('glyphs.json')).json();
const A = await (await fetch('art.json')).json();

const F = 1.3 * W;                      // 초점 거리, px
const BEAT = 0.5;                       // 120 BPM, 마디는 짝수 초
const DS = 1.5;                         // 러브 크기: 그림 단위 -> 미터 (선 키 약 0.85 m)
const ST = buildStreet(G);
const SIGN = Object.fromEntries(ST.signs.map(s => [s.id, s]));

// ================================================================== 시간표
export const T = {
  home: 0.35, fill0: 1.0, fill1: 1.6, up: 1.9, stand: 2.6, leash: 3.0, walk: 4.0, whip0: 12.0, whip1: 12.75, cafe: 12.8, sit: 13.0,
  sniff: 15.25, happy: 17.5, turn: 19.75, back: 20.0, dawn0: 19.0, dawn1: 28.5, homeArr: 27.25, rise: 27.0,
};
const WALK = { x0: HOME_X + 0.1, x1: 12.6 };                          // 나가는 길: 4–12초
const BACKV = 2.0;                                                    // 돌아오는 길 속도 m/s
const backX = t => CAFE_X - 0.2 - BACKV * (t - T.back);
const passBack = x => T.back + (CAFE_X - 0.2 - x) / BACKV;           // 돌아오는 러브가 x를 지나는 시각

// ================================================================== 전원
function strike(t, t0, sd = 0) {          // 네온 점등: 두 번 번쩍, 그다음 끝까지 밝아짐
  const d = t - t0; if (d < 0) return 0;
  const j = hsh(sd) * 0.03;
  if (d < 0.05 + j) return 1.0; if (d < 0.12 + j) return 0.0; if (d < 0.17 + j) return 0.7; if (d < 0.23 + j) return 0.08;
  return Math.min(1, 0.6 + (d - 0.23 - j) * 5);
}
function offAt(t, t1) { const d = t - t1; return d < 0 ? 1 : d < 0.04 ? 0.25 : d < 0.07 ? 0.7 : 0; }
const hum = (t, sd) => 1 - 0.03 * hsh(Math.floor(t * 30) * 1.7 + sd);
const mixc = (a, b, w) => [lerp(a[0], b[0], w), lerp(a[1], b[1], w), lerp(a[2], b[2], w)];
const ON = {      // 회로 -> [켜지는 시각, 아르곤 예열?, 꺼지는 시각]   꺼짐은 돌아오는 러브가 지나갈 때 (새벽)
  'home.house': [T.home, 0, 28.8], 'home.win': [0.6, 0, 28.35], 'home.en': [0.8, 1, 28.6],
  'moon': [4.6, 0, passBack(5.1)], 'star': [4.9, 0, passBack(5.1) + 0.25],
  'paw.pad': [5.9, 0, passBack(7.6)], 'paw.toe0': [6.05, 0, passBack(7.6) + 0.06], 'paw.toe1': [6.2, 0, passBack(7.6) + 0.12], 'paw.toe2': [6.35, 0, passBack(7.6) + 0.18], 'paw.toe3': [6.5, 0, passBack(7.6) + 0.24],
  'walk.san': [7.5, 0, passBack(10.0)], 'walk.chaek': [8.0, 0, passBack(10.9)],
  'arrow0': [9.5, 0, passBack(13.3)], 'arrow1': [9.5625, 0, passBack(13.3)], 'arrow2': [9.625, 0, passBack(13.3)], 'arrow.head': [9.75, 0, passBack(13.3)],
  'cafe.cup': [T.cafe, 0, 99], 'cafe.saucer': [12.9, 0, 99], 'cafe.keo': [13.0, 0, 99], 'cafe.pi': [13.15, 0, 99], 'cafe.en': [13.3, 1, 99],
  'cafe.steamA': [13.5, 0, 99], 'cafe.steamB': [14.0, 0, 99],
  'leash': [T.leash, 1, 99],
};
function circuit(name, t) {
  const o = ON[name]; if (!o) return { p: 0, fill: 1 };
  let p = strike(t, o[0], name.length * 3.1 + o[0]), col = null;
  if (o[1]) {           // 아르곤 + 수은: 흐린 보라로 켜져 1초쯤 지나 파랑이 된다
    const w = seg(t, o[0], o[0] + 1.1); p *= 0.35 + 0.65 * w;
    col = mixc([0.55, 0.3, 0.85], GAS.argon, w);
  }
  p *= offAt(t, o[2]);
  // 김: 한 박자마다 두 모양이 번갈아
  if (name === 'cafe.steamA' && t >= 14.0) p *= Math.floor((t - 13.5) / BEAT) % 2 ? 0 : 1;
  if (name === 'cafe.steamB') p *= Math.floor((t - 13.5) / BEAT) % 2 ? 1 : 0;
  // 화살표: 8분음표마다 카페 쪽으로 흐른다
  if (/^arrow\d$/.test(name) && t > 9.95) { const k = +name.slice(-1), ph = Math.floor((t - 9.5) / (BEAT / 2)) % 4; p *= ph === 3 ? 0 : (k <= ph ? 1 : 0); }
  // 별: 가끔 반짝
  if (name === 'star' && t > 5.3) p *= hsh(Math.floor(t * 4)) > 0.85 ? 0.35 : 1;
  return { p: clamp(p * hum(t, name.length * 7.3)), fill: 1, col };
}

// ================================================================== 러브: 포즈 하나 = 굽힌 관 하나, 박자에 맞춰 바뀜
const CK = [];
const K_ = (t, pose, x, face, o = {}) => CK.push({ t, pose, x, y: LEDGE, face, mv: o.mv ?? 0 });
function walk(t0, t1, x0, x1, face, dt = 0.125) {
  const n = Math.round((t1 - t0) / dt);
  for (let i = 0; i < n; i++) K_(t0 + i * dt, 'walk_' + (1 + i % 4), lerp(x0, x1, i / n), face, { mv: 1 });
}
{
  // 1 집: 자는 러브, 빛이 몸을 채우고, 고개 들고, 일어나 위(나)를 본다
  K_(0, 'sleep', HOME_X, 1); K_(T.up, 'lie_up', HOME_X, 1); K_(T.stand, 'stand_up', HOME_X + 0.05, 1, { mv: 1 });
  // 2 나가는 길: 골목 끝까지, 휙 돌아가는 카메라 속에서 마지막 걸음
  walk(T.walk, T.whip0, WALK.x0, WALK.x1, 1);
  walk(T.whip0, T.sit, WALK.x1, CAFE_X, 1);
  // 3 카페: 앉기, 킁킁, 행복하게 꼬리 흔들기, 돌아서기
  K_(T.sit, 'sit', CAFE_X, 1, { mv: 1 });
  ['sniff_a', 'sniff_b', 'sniff_a', 'sniff_b', 'sniff_a', 'sniff_b'].forEach((p, i) => K_(T.sniff + i * 0.25, p, CAFE_X, 1, { mv: 1 }));
  K_(16.75, 'sit', CAFE_X, 1);
  for (let t = T.happy, i = 0; t < T.turn - 0.01; t += 0.25, i++) K_(t, i % 2 ? 'sit_happy_b' : 'sit_happy', CAFE_X, 1, { mv: i === 0 ? 1 : 0 });
  K_(T.turn, 'stand_up', CAFE_X - 0.15, -1, { mv: 1 });
  // 4 돌아오는 길: 해가 뜨고 간판이 하나씩 꺼진다
  walk(T.back, T.homeArr, backX(T.back), backX(T.homeArr), -1);
  // 5 집 앞: 앉아서 꼬리
  K_(T.homeArr, 'sit', HOME_X + 0.15, 1, { mv: 1 });
  for (let t = 28.0, i = 0; t < DUR; t += 0.25, i++) K_(t, i % 2 ? 'sit_happy_b' : 'sit_happy', HOME_X + 0.15, 1);
}
CK.sort((a, b) => a.t - b.t);
const keyAt = t => { let i = 0; while (i + 1 < CK.length && CK[i + 1].t <= t) i++; return i; };
const dogCache = new Map();
function dogTubes(i) {
  if (dogCache.has(i)) return dogCache.get(i);
  const k = CK[i], P = A.dog[k.pose], o = { flip: k.face < 0, z: 0.05 };
  const r = { outline: artTube(P.outline, DS, k.x, k.y, 'love', { ...o, D: 0.018 }), ear: artTube(P.ear, DS, k.x, k.y, 'love', { ...o, D: 0.014 }),
    eye: artTube(P.eye, DS, k.x, k.y, 'love.eye', { ...o, D: 0.011, ties: false }), nose: artTube(P.nose, DS, k.x, k.y, 'love.eye', { ...o, D: 0.011, ties: false }),
    collar: [k.x + P.collar[0] * DS * k.face, k.y + P.collar[1] * DS] };
  dogCache.set(i, r); return r;
}

// ================================================================== 카메라: [t, lx, ly, ln K, 눈높이]
const L = Math.log;
const walkX = t => lerp(WALK.x0, WALK.x1, seg(t, T.walk, T.whip0));
const SHOTS = (() => {
  const s0 = [[0, 2.05, 3.55, L(390), 3.55], [T.walk, 2.3, 3.55, L(440), 3.55]];
  const s1 = [[T.walk, 2.3, 3.55, L(440), 3.55], [5.0, walkX(5) + 0.8, 3.6, L(410), 3.6]];
  for (let t = 6; t <= 12; t++) s1.push([t, walkX(t) + 0.95, 3.6, L(410), 3.6]);
  s1.push([T.whip1, 17.92, 3.6, L(430), 3.6], [16.0, 17.95, 3.58, L(452), 3.58], [T.back, 17.9, 3.58, L(448), 3.58]);
  const s2 = [[T.back, 17.9, 3.58, L(448), 3.58]];
  for (let t = 21; t <= 26; t++) s2.push([t, backX(t) - 0.95, 3.6, L(410), 3.6]);
  s2.push([T.rise, 2.25, 3.6, L(420), 3.6], [28.0, 2.2, 4.0, L(380), 3.9], [DUR, 2.15, 5.3, L(265), 4.8]);
  return [{ t0: 0, t1: T.walk, keys: s0 }, { t0: T.walk, t1: T.back, keys: s1 }, { t0: T.back, t1: DUR + 1, keys: s2 }].map(s => ({ ...s, f: track(s.keys) }));
})();
function cam(t) {
  const si = SHOTS.findIndex(s => t >= s.t0 && t < s.t1), s = SHOTS[si < 0 ? SHOTS.length - 1 : si];
  let [lx, ly, lk, E] = s.f(t);
  lx += 0.008 * Math.sin(t * 1.3); ly += 0.006 * Math.sin(t * 1.7 + 1);       // 손에 든 듯한 아주 작은 숨
  const K = Math.exp(lk) * S;
  return { mode: 0, shot: si, lx, ly, K, E, D: F / K };
}

// ================================================================== layers
const mkc = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
const TOP = 2 * H, CHT = H + TOP;         // layers reach two screen heights above the frame: a low camera mirrors signs far above it
const EW = W >> 1, EH = CHT >> 1;
const C = { prof: mkc(W, CHT), tcol: mkc(W, CHT), ovl: mkc(W, CHT), add: mkc(W, CHT), emit: mkc(EW, EH), rain: mkc(W, H) };
const X = Object.fromEntries(Object.entries(C).map(([k, c]) => [k, c.getContext('2d')]));
const rgb = (c, m = 1) => `rgb(${Math.round(clamp(c[0] * m) * 255)},${Math.round(clamp(c[1] * m) * 255)},${Math.round(clamp(c[2] * m) * 255)})`;
function tfStreet(c, z) {
  const d = c.D - z; if (d < 0.15) return null;
  const Kz = F / d;
  return { m: [Kz, 0, 0, -Kz, W / 2 - c.lx * Kz, TOP + H / 2 + c.K * (c.ly - c.E) + Kz * c.E], K: Kz };
}
function setT(ctx, tf) { const m = tf.m; ctx.setTransform(m[0], m[1], m[2], m[3], m[4], m[5]); }
function wtext(ctx, str, x, y, size, font) { ctx.save(); ctx.translate(x, y); ctx.scale(size / 100, -size / 100); ctx.font = font.replace('#', '100px'); ctx.fillText(str, 0, 0); ctx.restore(); }
function setE(tf) { const m = tf.m; X.emit.setTransform(m[0] / 2, m[1] / 2, m[2] / 2, m[3] / 2, m[4] / 2, m[5] / 2); }
function proj(tf, x, y) { const m = tf.m; return [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5] - TOP]; }   // -> screen px

// ---------------------------------------------------------------- tube drawing
const MAT = { clear: 0, coat: 85, paint: 170, metal: 255 };
function bands(ctx, path, D, K, mat, vmax = 1) {
  const N = clamp(Math.round(D * K / 2.2), 2, 28);
  for (let i = 0; i < N; i++) {
    const f = 1 - i / N, r = 1 - (i + 0.5) / N, h = Math.sqrt(Math.max(0, 1 - r * r)) * vmax;
    ctx.strokeStyle = `rgb(${Math.round((0.1 + 0.9 * h) * 255)},${mat},0)`;
    ctx.lineWidth = Math.max(D * f, (i ? 0.6 : 1.3) / K); ctx.stroke(path);
  }
}
function dome(ctx, x, y, R, K, mat) {
  const N = clamp(Math.round(R * 2 * K / 2.2), 2, 24);
  for (let i = 0; i < N; i++) {
    const f = 1 - i / N, r = 1 - (i + 0.5) / N, h = Math.sqrt(Math.max(0, 1 - r * r));
    ctx.fillStyle = `rgb(${Math.round((0.1 + 0.9 * h) * 255)},${mat},0)`;
    ctx.beginPath(); ctx.arc(x, y, Math.max(R * f, 0.7 / K), 0, 6.2832); ctx.fill();
  }
}
// pass 0: painted ranges (behind), pass 1: lit strokes, ties, electrode caps. st.fill lights the tube from its start; st.from from its end
function drawTube(Tb, tf, st, pass, opt = {}) {
  const K = tf.K, D = Tb.D, P = X.prof, Cc = X.tcol, E = X.emit;
  const p = st.p, col = st.col || Tb.col, lit0 = st.from ? Tb.len * (1 - st.fill) : 0, lit1 = st.from ? Tb.len : Tb.len * st.fill;
  setT(P, tf); setT(Cc, tf); setE(tf);
  P.lineCap = Cc.lineCap = E.lineCap = 'round'; P.lineJoin = Cc.lineJoin = E.lineJoin = 'round';
  for (const g of Tb.paths) {
    if (g.paint !== (pass === 0)) continue;
    const mat = g.paint ? MAT.paint : Tb.coat ? MAT.coat : MAT.clear;
    bands(P, g.path, D, K, mat);
    Cc.setLineDash([]); Cc.strokeStyle = '#000'; Cc.lineWidth = D + 1 / K; Cc.stroke(g.path);
    if (g.paint) continue;
    const a = Math.max(g.a, lit0), b = Math.min(g.b, lit1);
    if (b <= a || p < 0.003) continue;
    const dash = (a > g.a || b < g.b) ? [0, a - g.a, b - a, 1e4] : [];
    Cc.setLineDash(dash); Cc.strokeStyle = rgb(col, p); Cc.lineWidth = D + 0.5 / K; Cc.stroke(g.path);
    E.setLineDash(dash); E.globalAlpha = p;
    E.strokeStyle = rgb(col, 0.55); E.lineWidth = Math.max(D * 1.9, 2.4 / K); E.stroke(g.path);
    E.strokeStyle = rgb(col); E.lineWidth = Math.max(D * 0.8, 1.2 / K); E.stroke(g.path);
    E.globalAlpha = 1;
  }
  Cc.setLineDash([]); E.setLineDash([]);
  if (pass === 1) {
    if (Tb.ties && !opt.noTies) {
      P.strokeStyle = `rgb(150,255,0)`; P.lineWidth = Math.max(D * 0.11, 0.7 / K); P.lineCap = 'butt';
      P.beginPath();
      for (const [x, y, tx, ty] of Tb.tiesAt) { P.moveTo(x - ty * D * 0.62, y + tx * D * 0.62); P.lineTo(x + ty * D * 0.62, y - tx * D * 0.62); }
      P.stroke(); P.lineCap = 'round';
    }
    if (Tb.ends) [Tb.pts[0], Tb.pts[Tb.pts.length - 1]].forEach((q, i) => {
      if (!Tb.caps[i]) return;
      const cr = D * (D < 0.013 ? 0.62 : 0.78); dome(P, q[0], q[1], cr, K, MAT.paint);
      Cc.fillStyle = '#000'; Cc.beginPath(); Cc.arc(q[0], q[1], cr * 1.02, 0, 6.2832); Cc.fill();
    });
  }
}

// ---------------------------------------------------------------- 거리의 벽, 가게, 창, 실외기
function rect(ctx, x0, y0, x1, y1) { ctx.fillRect(x0, y0, x1 - x0, y1 - y0); }
function drawFacade(c, t) {
  const tf = tfStreet(c, 0); if (!tf) return;
  const O = X.ovl, Ad = X.add; setT(O, tf); setT(Ad, tf); setE(tf);
  const vx0 = c.lx - W / 2 / tf.K - 1, vx1 = c.lx + W / 2 / tf.K + 1;
  const vis = (a, b) => b > vx0 && a < vx1;
  for (const [x0, y0, x1, y1, kind, lc, grp] of FRONTS) {
    if (!vis(x0, x1)) continue;
    O.fillStyle = '#26262a'; rect(O, x0 - 0.06, y0 - 0.02, x1 + 0.06, y1 + 0.06);
    if (kind === 'shutter') {
      O.fillStyle = '#5a5a5c'; rect(O, x0, 0, x1, y1);
      for (let y = 0.04; y < y1; y += 0.075) { O.fillStyle = 'rgba(20,20,22,0.55)'; rect(O, x0, y, x1, y + 0.012); O.fillStyle = 'rgba(160,160,165,0.25)'; rect(O, x0, y + 0.014, x1, y + 0.022); }
      O.fillStyle = '#3c3c3e'; rect(O, x0, 0, x1, 0.06);
      O.fillStyle = 'rgba(40,30,25,0.35)'; for (let k = 0; k < 6; k++) { const xx = x0 + (x1 - x0) * hsh(k + x0); rect(O, xx, 0, xx + 0.03, 0.4 + hsh(k * 3 + x0) * 1.2); }
      continue;
    }
    O.fillStyle = '#050608'; rect(O, x0, y0, x1, y1);
    O.fillStyle = '#2c2c30';
    if (kind === 'win') { const n = Math.max(1, Math.round((x1 - x0) / 1.3)); for (let k = 1; k < n; k++) { const xx = x0 + (x1 - x0) * k / n; rect(O, xx - 0.03, y0, xx + 0.03, y1); } rect(O, x0, y0 + (y1 - y0) * 0.78, x1, y0 + (y1 - y0) * 0.78 + 0.04); }
    else { rect(O, x0 + 0.04, 1.0, x1 - 0.04, 1.06); }
    if (lc && lc[0] + lc[1] + lc[2] > 0) {
      const on = grp === 'home' ? 0.5 * (1 - 0.6 * seg(t, 28.2, 28.5)) : 0.6;
      const gr = Ad.createLinearGradient(0, y1, 0, y0); gr.addColorStop(0, rgb(lc, 0.42 * on)); gr.addColorStop(0.25, rgb(lc, 0.2 * on)); gr.addColorStop(0.7, rgb(lc, 0.1 * on)); gr.addColorStop(1, rgb(lc, 0.05 * on));
      Ad.fillStyle = gr; rect(Ad, x0 + 0.02, y0 + 0.02, x1 - 0.02, y1 - 0.02);
      for (let xx = x0 + 0.35; xx < x1 - 0.2; xx += 0.9) { const lg = Ad.createRadialGradient(xx, y1 - 0.12, 0, xx, y1 - 0.12, 0.5); lg.addColorStop(0, rgb(lc, 1.6 * on)); lg.addColorStop(0.15, rgb(lc, 0.5 * on)); lg.addColorStop(1, rgb(lc, 0)); Ad.fillStyle = lg; rect(Ad, xx - 0.5, y1 - 0.62, xx + 0.5, y1 - 0.02); }
      Ad.fillStyle = '#000';
      if (grp === 'cafe' && kind === 'win') { rect(Ad, x0, 0.35, x1, 0.95); for (const cx of [16.8, 17.7, 18.6]) { rect(Ad, cx - 0.04, 0.95, cx + 0.04, 1.2); rect(Ad, cx - 0.2, 1.2, cx + 0.2, 1.24); } }
      if (grp === 'home' && kind === 'win') { rect(Ad, x0 + 0.1, 0.4, x0 + 0.55, 1.5); }
      setE(tf); X.emit.globalCompositeOperation = 'lighter'; X.emit.fillStyle = rgb(lc, 0.25 * on); rect(X.emit, x0, y0, x1, y1);
    }
    O.fillStyle = 'rgba(120,130,150,0.06)'; O.beginPath(); O.moveTo(x0 + 0.2, y0); O.lineTo(x0 + 0.6, y0); O.lineTo(x0 + 1.1, y1); O.lineTo(x0 + 0.7, y1); O.fill();
  }
  // 러브가 걷는 처마 턱: 거리 전체를 잇는 긴 돌 띠
  O.fillStyle = '#3e3c3a'; rect(O, vx0, LEDGE - 0.12, vx1, LEDGE); O.fillStyle = '#5a5654'; rect(O, vx0, LEDGE - 0.02, vx1, LEDGE); O.fillStyle = '#242322'; rect(O, vx0, LEDGE - 0.16, vx1, LEDGE - 0.12);
  for (const [x0, y0, x1, y1, lit, i] of UPPER) {
    if (!vis(x0, x1)) continue;
    O.fillStyle = '#323034'; rect(O, x0 - 0.08, y0 - 0.1, x1 + 0.08, y1 + 0.06);
    O.fillStyle = '#07080b'; rect(O, x0, y0, x1, y1);
    O.fillStyle = '#2a2a2e'; rect(O, (x0 + x1) / 2 - 0.025, y0, (x0 + x1) / 2 + 0.025, y1); rect(O, x0, y0 + 0.62, x1, y0 + 0.66);
    O.fillStyle = 'rgba(40,40,45,0.9)'; rect(O, x0 - 0.1, y0 - 0.25, x1 + 0.1, y0 - 0.22);
    const offT = 22.0 + hsh(i * 3.3) * 5.5;
    if (lit && t < offT) {
      const gr = Ad.createLinearGradient(0, y0, 0, y1); gr.addColorStop(0, rgb(lit, 0.18)); gr.addColorStop(1, rgb(lit, 0.32));
      Ad.fillStyle = gr; rect(Ad, x0 + 0.03, y0 + 0.03, x1 - 0.03, y1 - 0.03);
      Ad.fillStyle = '#000'; rect(Ad, x0 + 0.03, y0 + 0.03, x0 + 0.03 + (x1 - x0) * 0.28, y1 - 0.03);
      X.emit.fillStyle = rgb(lit, 0.18); rect(X.emit, x0, y0, x1, y1);
    }
  }
  for (const [x, y] of AC) {
    if (!vis(x - 1, x + 1)) continue;
    O.fillStyle = '#8a8a86'; rect(O, x - 0.4, y - 0.28, x + 0.4, y + 0.28);
    O.fillStyle = '#5a5a58'; O.beginPath(); O.arc(x + 0.12, y, 0.2, 0, 6.3); O.fill();
    O.strokeStyle = '#3a3a38'; O.lineWidth = 0.012; for (let k = -3; k <= 3; k++) { O.beginPath(); O.moveTo(x + 0.12 + k * 0.05, y - 0.2); O.lineTo(x + 0.12 + k * 0.05, y + 0.2); O.stroke(); }
    O.fillStyle = '#4a4a48'; rect(O, x - 0.44, y - 0.36, x - 0.4, y - 0.28); rect(O, x + 0.4, y - 0.36, x + 0.44, y - 0.28);
  }
  O.fillStyle = '#3a3836';
  for (const x of [0.02, 3.57, 8.62, 12.32, 15.22, 15.88, 21.62]) { if (vis(x, x)) { rect(O, x - 0.05, 0, x + 0.05, 8.2); O.fillStyle = '#2a2826'; for (let y = 0.6; y < 8; y += 1.2) rect(O, x - 0.07, y, x + 0.07, y + 0.05); O.fillStyle = '#3a3836'; } }
  for (const sg of ST.signs) {
    const b = sg.backer;
    if (b && vis(b.x0, b.x1)) {
      O.fillStyle = b.trim; rect(O, b.x0 - 0.035, b.y0 - 0.035, b.x1 + 0.035, b.y1 + 0.035);
      O.fillStyle = b.col; rect(O, b.x0, b.y0, b.x1, b.y1);
      O.fillStyle = 'rgba(0,0,0,0.25)'; for (let k = 0; k < 5; k++) { const xx = b.x0 + (b.x1 - b.x0) * hsh(k * 2.1 + b.x0); rect(O, xx, b.y0, xx + 0.012, b.y0 + (b.y1 - b.y0) * (0.3 + 0.5 * hsh(k + b.y0))); }
      O.fillStyle = 'rgba(200,200,200,0.35)'; for (const [rx, ry] of [[b.x0 + 0.05, b.y0 + 0.05], [b.x1 - 0.05, b.y0 + 0.05], [b.x0 + 0.05, b.y1 - 0.05], [b.x1 - 0.05, b.y1 - 0.05]]) { O.beginPath(); O.arc(rx, ry, 0.012, 0, 6.3); O.fill(); }
    }
    if (sg.xf && vis(sg.xf[0] - 0.3, sg.xf[0] + 0.3)) {
      const [x, y] = sg.xf; O.fillStyle = '#4c4e50'; rect(O, x - 0.13, y - 0.2, x + 0.13, y + 0.2); O.fillStyle = '#2c2e30'; rect(O, x - 0.13, y + 0.16, x + 0.13, y + 0.2);
      O.strokeStyle = '#121212'; O.lineWidth = 0.02; O.beginPath(); O.moveTo(x, y + 0.2); O.lineTo(x, y + 0.45); O.stroke();
    }
  }
}

function drawOccluder(c, z, fn) {
  const tf = tfStreet(c, z); if (!tf) return null;
  setT(X.prof, tf); setT(X.tcol, tf); setE(tf);
  fn(tf);
  return tf;
}
function cables(c) {
  for (const [z, ys] of [[4.6, [6.55, 6.85]], [7.5, [7.4]]]) {
    drawOccluder(c, z, tf => {
      const x0 = c.lx - W / 2 / tf.K - 1, x1 = c.lx + W / 2 / tf.K + 1;
      for (const y of ys) {
        X.prof.strokeStyle = `rgb(${Math.round(0.55 * 255)},${MAT.paint},0)`; X.prof.lineWidth = Math.max(0.014, 1.2 / tf.K);
        X.prof.beginPath();
        for (let x = Math.floor(x0); x <= x1; x += 0.25) { const u = ((x % 9) + 9) % 9 / 9; const yy = y - 0.35 * 4 * u * (1 - u); x === Math.floor(x0) ? X.prof.moveTo(x, yy) : X.prof.lineTo(x, yy); }
        X.prof.stroke();
      }
    });
  }
}
// a white-blue spark with a few streaks (electrode at the first frame; the crack)
function spark(c, [ex, ey], age, life, R = 0.02, n = 14) {
  const tf = tfStreet(c, 0.05); if (!tf || age < 0 || age > life) return;
  const a = 1 - age / life;
  setT(X.add, tf); X.add.globalCompositeOperation = 'lighter';
  const g = X.add.createRadialGradient(ex, ey, 0, ex, ey, R); g.addColorStop(0, `rgba(235,245,255,${a})`); g.addColorStop(0.4, `rgba(170,190,255,${0.5 * a})`); g.addColorStop(1, 'rgba(100,120,255,0)');
  X.add.fillStyle = g; X.add.beginPath(); X.add.arc(ex, ey, R, 0, 6.3); X.add.fill();
  X.add.strokeStyle = `rgba(255,240,210,${a})`; X.add.lineWidth = Math.max(0.0012, 1 / tf.K); X.add.lineCap = 'round';
  for (let i = 0; i < n; i++) { const an = hsh(i * 3.1 + ex) * 6.28, v = (0.3 + hsh(i * 7.7) * 0.5) * R / 0.02, dt = age + 0.02, x = ex + Math.cos(an) * v * dt, y = ey + Math.sin(an) * v * dt - 4.9 * dt * dt; X.add.beginPath(); X.add.moveTo(x, y); X.add.lineTo(x - Math.cos(an) * 0.4 * R, y - Math.sin(an) * 0.4 * R); X.add.stroke(); }
  setE(tf); X.emit.fillStyle = `rgba(200,220,255,${a})`; X.emit.beginPath(); X.emit.arc(ex, ey, R * 0.6, 0, 6.3); X.emit.fill();
  X.add.globalCompositeOperation = 'source-over';
}

// ================================================================== 한 장
const cvs = document.getElementById('c'); cvs.width = W; cvs.height = H;
const gl = makeGL(cvs, W, H, TOP);
const bldU = new Float32Array(32), bldC = new Float32Array(24);
BUILDINGS.forEach(([b, c], i) => { bldU.set(b, i * 4); bldC.set(c, i * 3); });
function streetLights(t) { const pw = new Map(); for (const tb of ST.all) if (!pw.has(tb.circ)) pw.set(tb.circ, circuit(tb.circ, t)); return pw; }
function clearLayers() {
  for (const k of ['prof', 'tcol', 'add']) { const x = X[k]; x.setTransform(1, 0, 0, 1, 0, 0); x.globalCompositeOperation = 'source-over'; x.globalAlpha = 1; x.fillStyle = '#000'; x.fillRect(0, 0, W, CHT); }
  X.ovl.setTransform(1, 0, 0, 1, 0, 0); X.ovl.clearRect(0, 0, W, CHT);
  X.emit.setTransform(1, 0, 0, 1, 0, 0); X.emit.globalCompositeOperation = 'source-over'; X.emit.fillStyle = '#000'; X.emit.fillRect(0, 0, EW, EH); X.emit.globalCompositeOperation = 'lighter';
  X.rain.setTransform(1, 0, 0, 1, 0, 0); X.rain.clearRect(0, 0, W, H);        // 비는 없다 (맑은 새벽)
}
// 목줄 = "나": 화면 위쪽 밖의 손에서 러브의 목줄 고리까지 내려오는 아르곤 관. 빛은 손 쪽에서 먼저 흘러내린다
function leashTube(c, t) {
  const ki = keyAt(t), k = CK[ki], d = dogTubes(ki), [cx, cy] = d.collar;
  const hx = cx - (t < T.walk ? 0.35 : 0.85 * k.face), hy = c.ly + H / (2 * c.K) + 0.5;
  const P = []; for (let i = 0; i <= 30; i++) { const u = i / 30, v = 1 - u, mx = lerp(hx, cx, 0.85), my = cy + 0.5; P.push([v * v * cx + 2 * u * v * mx + u * u * hx, v * v * cy + 2 * u * v * my + u * u * hy]); }
  return tubeFromStrokes([P], { col: GAS.argon, coat: false, circ: 'leash', D: 0.013, fil: 0.004, z: 0.06, ties: false, caps: [true, false] });
}
function drawDog(c, t) {
  const ki = keyAt(t), d = dogTubes(ki);
  const tf = tfStreet(c, 0.05); if (!tf) return;
  const h = hum(t, 5.1);
  // 깨어남: 눈이 켜지기 전 러브는 차가운 우윳빛 유리, 그다음 빛이 코에서 꼬리로 몸을 채운다
  const wake = t < T.fill1;
  const pOut = wake ? (t < T.fill0 ? 0 : 1) : 1, fillOut = wake ? (t < T.fill0 ? 1 : ss(seg(t, T.fill0, T.fill1))) : 1;
  const pRest = t < T.fill1 - 0.05 ? 0 : strike(t, T.fill1 - 0.05, 3);
  for (const pass of [0, 1]) {
    drawTube(d.outline, tf, { p: pOut * h, fill: fillOut }, pass);
    drawTube(d.ear, tf, { p: pRest * h, fill: 1 }, pass);
    drawTube(d.eye, tf, { p: pRest * h, fill: 1 }, pass, { noTies: true });
    drawTube(d.nose, tf, { p: pRest * h, fill: 1 }, pass, { noTies: true });
  }
  if (t >= T.leash) {
    const lt = leashTube(c, t), ltf = tfStreet(c, 0.06), pw = circuit('leash', t);
    if (ltf) for (const pass of [0, 1]) drawTube(lt, ltf, { p: pw.p, col: pw.col, fill: ss(seg(t, T.leash, T.leash + 0.45)), from: true }, pass, { noTies: true });
  }
}
function drawStreet(c, t) {
  drawFacade(c, t);
  X.emit.globalCompositeOperation = 'lighter';
  const pw = streetLights(t), tf = tfStreet(c, 0.05);
  if (tf) {
    const vx0 = c.lx - W / 2 / tf.K - 0.5, vx1 = c.lx + W / 2 / tf.K + 0.5, vy0 = c.ly - 1.5 * H / tf.K - 1, vy1 = c.ly + (TOP + H) / tf.K + 1;
    const inView = tb => tb.bb[2] > vx0 && tb.bb[0] < vx1 && tb.bb[3] > vy0 && tb.bb[1] < vy1;
    for (const pass of [0, 1]) for (const tb of ST.all) if (inView(tb)) drawTube(tb, tf, pw.get(tb.circ), pass);
  }
  drawDog(c, t);
  spark(c, EL, t - T.home, 0.22, 0.02);
  cables(c);
}
const EL = SIGN.home.tubes[0].pts[0];          // 가장 먼저 불꽃이 튀는 전극 (집 간판)

function uniformsFor(c, t) {
  const d = ss(seg(t, T.dawn0, T.dawn1));
  const u = { mode: 0, K: c.K, t, F, gain: 2.5, bld: bldU, bldC, exposure: 1, vig: 0.55 - 0.2 * d, bloomGain: 1 - 0.25 * d, lightGain: 1.35, tubeD: 0.015,
    drop: [0, 0, -9, 0], pud1: [9.5, 0.9, 6.0, 0.8], pud2: [0, -99, 1, 1], rain: 0, calm: 0, dawn: d };
  u.A = [1 / c.K, 0, 0, -1 / c.K]; u.B = [c.lx - W / 2 / c.K, c.ly + (TOP + H / 2) / c.K]; u.lx = c.lx; u.ly = c.ly; u.E = c.E;
  u.amb = mixc([0.014, 0.016, 0.03], [0.3, 0.25, 0.24], d);
  u.floorAmb = mixc([0.008, 0.01, 0.016], [0.16, 0.14, 0.15], d);
  u.envC = mixc([0.1, 0.11, 0.14], [0.55, 0.5, 0.52], d);
  u.lift = [0.012 * d, 0.007 * d, 0.004 * d];
  u.wet = 0.14;                                                    // 새벽이슬로 살짝 젖은 길
  return u;
}
function motion(c, cp) {
  if (c.shot !== cp.shot) return { mT: [0, 0], mS: 0, mR: 0 };
  return { mT: [(c.lx - cp.lx) * cp.K, -(c.ly - cp.ly) * cp.K], mS: 1 - cp.K / c.K, mR: 0 };
}
function render(t) {
  t = clamp(t, 0, DUR);
  const c = cam(t), cp = cam(Math.max(0, t - 0.5 / 30));
  clearLayers();
  drawStreet(c, t);
  const u = uniformsFor(c, t);
  Object.assign(u, motion(c, cp));
  gl.frame(C, u);
}
window.render = render;

// ================================================================== 읽을 글자(readcheck)와 소리 신호
function boxStreet(c, bb, z) {
  const tf = tfStreet(c, z); if (!tf) return null;
  const a = proj(tf, bb[0], bb[3]), b = proj(tf, bb[2], bb[1]);
  return { x0: a[0], y0: a[1], x1: b[0], y1: b[1] };
}
window.TEXTS = t => {
  const c = cam(t), out = [];
  const push = (id, sg, which) => { const b = boxStreet(c, sg[which].bb, 0.05); if (b) out.push({ id, text: sg[which].text, ...b }); };
  if (t >= 1.2 && t < T.walk) push('home.en', SIGN.home, 'en');
  if (t >= 8.4 && t < 11.0) push('walk.zh', SIGN.walk, 'zh');
  if (t >= 13.6 && t < T.back) { push('cafe.zh', SIGN.cafe, 'zh'); push('cafe.en', SIGN.cafe, 'en'); }
  return out;
};
function evList() {
  const ev = [];
  const panX = (t, x) => { const c = cam(t), tf = tfStreet(c, 0.05); return tf ? clamp((proj(tf, x, 0)[0] / W) * 2 - 1, -1, 1) : 0; };
  const seen = new Set();
  for (const tb of [...ST.all, { circ: 'leash', gas: 'argon', bb: [HOME_X, 0, HOME_X, 0] }]) {
    const o = ON[tb.circ]; if (!o || seen.has(tb.circ)) continue; seen.add(tb.circ);
    const cx = (tb.bb[0] + tb.bb[2]) / 2;
    ev.push({ t: o[0], type: 'strike', circ: tb.circ, gas: tb.gas, pan: panX(o[0], cx) });
    if (o[2] < DUR) ev.push({ t: o[2], type: 'off', circ: tb.circ, pan: panX(o[2], cx) });
  }
  ev.push({ t: T.home, type: 'spark' }, { t: T.fill0, type: 'fill', dur: T.fill1 - T.fill0 }, { t: T.fill1 - 0.05, type: 'strike', circ: 'love.eye', gas: 'white', pan: 0 });
  CK.forEach((k, i) => {
    if (!k.mv || i === 0) return;
    const type = /^walk/.test(k.pose) ? 'step' : /^sniff/.test(k.pose) ? 'sniff' : 'move';
    ev.push({ t: k.t, type, pose: k.pose, pan: panX(k.t, k.x) });
  });
  CK.forEach(k => { if (/^sit_happy/.test(k.pose)) ev.push({ t: k.t, type: 'wag', pan: panX(k.t, k.x) }); });
  ev.push({ t: T.whip0, type: 'whip', dur: T.whip1 - T.whip0 }, { t: T.dawn0, type: 'dawn', dur: T.dawn1 - T.dawn0 });
  return ev.sort((a, b) => a.t - b.t);
}
window.EV = evList();
window.T = T;
render(0);
window.READY = true;
