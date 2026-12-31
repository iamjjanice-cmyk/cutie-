"""러브와 나의 새벽 산책 · 음악 + 효과음 + 내레이션 -> mix.wav (48 kHz 스테레오, 영상 길이와 정확히 같음, 약 -16 LUFS; 마스터링은 mux.sh가 -14 LUFS로).
라이브러리 폴더에서, 그림의 신호(events.json)를 먼저 뽑은 뒤 실행:
    node core/render/events.mjs <project>/src && .venv/bin/python <project>/src/audio.py
D장조 시티팝, 120 BPM (한 박 0.5초), 마디는 짝수 초. 드럼, 베이스, 일렉트릭 피아노, 패드, 리드, 종소리, 새소리까지 모두 여기서 합성한다 (샘플, 녹음 없음).
네온 소리는 그림을 따른다: 점등 소리는 film.js의 strike()와 같은 번쩍임 모양, 시각은 events.json에서 읽는다.
내레이션: voice/out/l1~l4.wav (edge-tts ko-KR-SunHiNeural), 음악보다 약 10 dB 크게, 말할 때 음악을 살짝 눌러 준다.
합성기 함수는 Lemo-Opuscar Neon Tubes 데모 audio.py(MIT)에서 가져왔다.
"""
import os, sys, json, math, subprocess
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.environ.get('LIB', '/root/lemo-opuscar'))
import numpy as np, soundfile as sf
from scipy.signal import resample_poly
from core.audio.sfx import SR, lp, hp, bp, noise, norm, t_, env_exp, click, thump, whoosh

rng = np.random.default_rng(31)
EVF = json.load(open(os.path.join(HERE, 'events.json')))
DUR = float(EVF['dur']); N = int(round(DUR * SR)); EV = EVF['ev']
BEAT = 0.5; BAR = 2.0

def hsh(n): n = math.sin(n * 127.1 + 311.7) * 43758.5453; return n - math.floor(n)
def mtof(m): return 440.0 * 2 ** ((m - 69) / 12)
NOTE = {'C': 0, 'C#': 1, 'Db': 1, 'D': 2, 'Eb': 3, 'E': 4, 'F': 5, 'F#': 6, 'G': 7, 'Ab': 8, 'A': 9, 'Bb': 10, 'B': 11}
KEY = -3                                  # F장조로 적은 음을 D장조로 옮겨 연주한다
def nm(s): return 12 * (int(s[-1]) + 1) + NOTE[s[:-1]] + KEY

# 내레이션 시작 시각 (초): 집 / 나가는 길 / 카페 / 돌아오는 길. 11–12초, 19–20초는 거의 조용히
VOICE_AT = {'l1': 0.45, 'l2': 5.2, 'l3': 13.7, 'l4': 21.3}

mus = np.zeros((N + SR * 2, 2)); fx = np.zeros((N + SR * 2, 2))
def put(buf, x, at, g=1.0, pan=0.0):
    s = int(round(at * SR))
    if s >= len(buf): return
    if s < 0: x = x[-s:]; s = 0
    e = min(len(buf), s + len(x)); a = (pan + 1) * np.pi / 4
    if x.ndim == 1: buf[s:e, 0] += x[:e - s] * g * np.cos(a) * 1.414; buf[s:e, 1] += x[:e - s] * g * np.sin(a) * 1.414
    else: buf[s:e] += x[:e - s] * g
def addm(buf, x, at, g=1.0):
    s = int(round(at * SR)); e = min(len(buf), s + len(x))
    if s < len(buf) and e > s: buf[s:e] += x[:e - s] * g

# ------------------------------------------------------------------ synth voices
def adsr(d, a=0.005, dc=0.1, s=0.7, r=0.1):
    n = int(d * SR); nr = int(r * SR); e = np.ones(n + nr)
    na = max(1, int(a * SR)); nd = max(1, int(dc * SR))
    e[:na] = np.linspace(0, 1, na); e[na:na + nd] = np.linspace(1, s, len(e[na:na + nd])); e[na + nd:n] = s
    e[n:] = s * np.exp(-np.arange(nr) / (r * SR / 5)) if nr else 0
    return e
def fit(e, n): return np.pad(e, (0, max(0, n - len(e))))[:n]
def saw(f, n, ph=0.0): return 2 * ((np.arange(n) * f / SR + ph) % 1) - 1
def kick(v=1.0):
    d = 0.42; tt = t_(d); f = 62 + 95 * np.exp(-tt / 0.035)
    x = np.sin(2 * np.pi * np.cumsum(f) / SR) * env_exp(d, 0.16) + hp(noise(d), 2000) * env_exp(d, 0.003) * 0.4
    return np.tanh(x * 1.6) * v
def clap(v=1.0):
    d = 0.35; x = np.zeros(int(d * SR)); nz = bp(noise(d), 900, 3200)
    for k, o in enumerate([0, 0.011, 0.022]): s = int(o * SR); x[s:] += nz[s:] * env_exp(d - o, 0.006)[:len(x) - s] * (0.8 if k < 2 else 1)
    return norm(x + nz * env_exp(d, 0.09) * 0.45) * v
def snare(v=1.0):
    d = 0.25; tt = t_(d); x = bp(noise(d), 1500, 7000) * env_exp(d, 0.06) + np.sin(2 * np.pi * 190 * tt) * env_exp(d, 0.04) * 0.6
    return norm(x) * v
def hat(v=1.0, open_=False):
    d = 0.35 if open_ else 0.06; return hp(noise(d), 7000) * env_exp(d, 0.11 if open_ else 0.014) * v
def cymbal(v=1.0):
    d = 2.5; return hp(noise(d), 4500) * env_exp(d, 0.7) * v
def bass_note(m, d, v=1.0, cut=500):
    f = mtof(m); n = int((d + 0.05) * SR)
    x = saw(f, n) * 0.6 + np.sign(np.sin(2 * np.pi * f * np.arange(n) / SR)) * 0.2; tt = np.arange(n) / SR
    return (lp(x, cut, 2) * 0.7 + lp(x, cut * 3, 2) * 0.3 * np.exp(-tt / 0.05)) * fit(adsr(d, 0.004, 0.08, 0.8, 0.05), n) * v
def epiano(m, d, v=1.0):
    f = mtof(m); n = int((d + 0.6) * SR); tt = np.arange(n) / SR
    idx = 1.6 * np.exp(-tt / 0.25) + 0.3
    x = np.sin(2 * np.pi * f * tt + idx * np.sin(2 * np.pi * f * tt)) * np.exp(-tt / 1.4) + 0.18 * np.sin(2 * np.pi * f * 14 * tt) * np.exp(-tt / 0.03)
    rel = np.ones(n); k = int(d * SR); rel[k:] = np.exp(-np.arange(n - k) / (0.12 * SR))
    return x * rel * v
def pad(ms, d, v=1.0, cut=1800, a=0.6):
    n = int((d + 1.0) * SR); out = np.zeros(n)
    for m in ms:
        f = mtof(m)
        for det in (-0.12, 0.0, 0.11): out += saw(f * 2 ** (det / 12), n, rng.random())
    return lp(lp(out, cut, 2), cut * 1.4, 2) * fit(adsr(d, a, 0.3, 0.85, 1.0), n) * v / len(ms)
def lead(m, d, v=1.0, glide_from=None):
    n = int((d + 0.25) * SR); tt = np.arange(n) / SR
    f = mtof(m) * (1 + 0.006 * np.sin(2 * np.pi * 5.5 * tt) * np.minimum(1, tt / 0.3))
    if glide_from is not None: f = f * (1 + (mtof(glide_from) / mtof(m) - 1) * np.exp(-tt / 0.04))
    ph = np.cumsum(f) / SR; x = (np.where((ph % 1) < 0.42, 1.0, -1.0) * 0.5 + (2 * (ph % 1) - 1) * 0.5)
    return lp(x, 3200, 2) * fit(adsr(d, 0.01, 0.15, 0.7, 0.15), n) * v
def pluck(m, v=1.0, d=0.5):
    f = mtof(m); n = int((d + 0.3) * SR); tt = np.arange(n) / SR; x = saw(f, n) + saw(f * 1.005, n, 0.3)
    return (lp(x, 1200, 2) * 0.5 + hp(x, 1200) * np.exp(-tt / 0.06) * 0.6) * np.exp(-tt / 0.28) * v
def bell(m, v=1.0, d=1.5):
    f = mtof(m); tt = t_(d)
    return sum(a * np.sin(2 * np.pi * f * r * tt + rng.random() * 6) * np.exp(-tt / tau) for r, a, tau in [(1, 1, 0.9), (2.76, 0.45, 0.35), (5.4, 0.25, 0.15), (8.93, 0.12, 0.07)]) * v
def stereo_delay(x, t_l=0.375, t_r=0.5, fb=0.35, mix=0.35):
    out = np.stack([x, x], 1).astype(np.float64)
    for ch, dt in ((0, t_l), (1, t_r)):
        k = int(dt * SR); y = out[:, ch].copy()
        for i in range(1, 5):
            if k * i >= len(y): break
            y[k * i:] += x[:len(y) - k * i] * mix * fb ** (i - 1)
        out[:, ch] = y
    return out

# ------------------------------------------------------------------ 화성: 마디별 (구간, 코드); 이름은 F장조로 적고 KEY로 D장조가 된다
CH = {'F': (nm('F2'), ['A3', 'C4', 'E4', 'G4']), 'Bb': (nm('Bb1'), ['A3', 'D4', 'F4', 'C5']), 'C': (nm('C2'), ['Bb3', 'D4', 'E4', 'G4']),
      'Am': (nm('A1'), ['G3', 'C4', 'E4', 'B4']), 'Dm': (nm('D2'), ['F3', 'A3', 'C4', 'E4']), 'Gm': (nm('G1'), ['F3', 'Bb3', 'D4', 'A4'])}
CH = {k: (b, [nm(x) for x in u]) for k, (b, u) in CH.items()}
BARS = {0: ('intro', 'F'), 1: ('intro', 'F'), 2: ('walk', 'Bb'), 3: ('walk', 'C'), 4: ('walk', 'Am'), 5: ('walk', 'Dm'),
        6: ('cafe', 'Bb'), 7: ('cafe', 'C'), 8: ('cafe', 'Am'), 9: ('cafe', 'Gm'), 10: ('dawn', 'Bb'), 11: ('dawn', 'C'), 12: ('dawn', 'Am'), 13: ('dawn', 'Dm'), 14: ('end', 'F')}
NB = 15
# 거의 조용한 두 곳 (11–12초, 19–20초): 패드만 남는다
def quiet(t): return 11.0 <= t < 12.0 or 19.0 <= t < 20.0

pad_bus = np.zeros(len(mus))
for b in range(NB):
    t0 = b * BAR; sec, c = BARS[b]
    cut = {'intro': 900, 'walk': 1500, 'cafe': 1300, 'dawn': 2400, 'end': 1600}[sec]
    vol = {'intro': 0.5, 'walk': 0.42, 'cafe': 0.5, 'dawn': 0.5, 'end': 0.6}[sec]
    d = BAR if b < NB - 1 else DUR - t0 + 0.3
    addm(pad_bus, pad(CH[c][1], d, vol, cut, a=0.9 if b == 0 else 0.4), t0)
put(mus, stereo_delay(pad_bus, 0.011, 0.017, 0.0, 0.6), 0, 0.9)

drums = np.zeros((len(mus), 2)); bassb = np.zeros(len(mus)); keys = np.zeros(len(mus))
for b in range(NB):
    t0 = b * BAR; sec, c = BARS[b]; root = CH[c][0]
    for k in range(4):
        tb = t0 + k * BEAT
        if tb >= DUR or quiet(tb): continue
        if sec == 'intro' and tb >= 2.0 and k == 0: put(drums, kick(0.55), tb)
        if sec == 'walk':                                     # 걷는 박자: 쿵-짝, 8분 하이햇
            if k in (0, 2): put(drums, kick(0.85), tb)
            if k in (1, 3): put(drums, clap(0.4), tb, 1.0, 0.05)
            for j in range(2): put(drums, hat(0.28 if j else 0.4), tb + j * 0.25, 1.0, 0.35)
            pat = [(0, 0, 0.2), (0.25, 12, 0.12)] if k != 3 else [(0, 7, 0.2), (0.25, 10, 0.15)]
            for o, iv, d in pat: addm(bassb, bass_note(root + iv, d, 0.8, 520), tb + o)
        if sec == 'cafe':                                     # 카페: 반으로 느린 박, 따뜻하게
            if k == 0: put(drums, kick(0.7), tb)
            if k == 2: put(drums, snare(0.25), tb, 1.0, 0.05)
            put(drums, hat(0.18), tb + 0.25, 1.0, 0.3)
            if k == 0: addm(bassb, bass_note(root, 1.4, 0.75, 380), tb)
        if sec == 'dawn':                                     # 새벽: 가장 꽉 찬 부분
            put(drums, kick(1.0), tb)
            if k in (1, 3): put(drums, clap(0.6), tb, 1.0, 0.05)
            for j in range(4): put(drums, hat(0.45 if j == 2 else 0.3), tb + j * 0.125, 1.0, 0.35)
            if k in (1, 3): put(drums, hat(0.3, True), tb + 0.25, 1.0, -0.3)
            pat = [(0, 0, 0.2), (0.25, 12, 0.12)] if k != 3 else [(0, 7, 0.2), (0.25, 10, 0.15)]
            if k == 1: pat = [(0.25, 0, 0.15)]
            for o, iv, d in pat: addm(bassb, bass_note(root + iv, d, 0.9, 720), tb + o)
    if sec in ('walk', 'dawn', 'cafe'):
        hits = [0.0, 0.75, 1.25] if sec != 'cafe' else [0.0, 1.0]
        for o in hits:
            if quiet(t0 + o): continue
            for i, m in enumerate(CH[c][1]): addm(keys, epiano(m, 0.45 if sec != 'cafe' else 0.9, 0.2), t0 + o + i * 0.008)
# 첫 화음 (집 간판이 켜질 때), 마지막 화음 (해 뜬 집 앞)
for i, m in enumerate(CH['F'][1] + [nm('F3')]): addm(keys, epiano(m, 3.0, 0.22), 0.35 + i * 0.02)
for i, m in enumerate([nm('F3'), nm('A3'), nm('C4'), nm('E4'), nm('G4')]): addm(keys, epiano(m, 4.0, 0.26), 28.0 + i * 0.03)
addm(bassb, bass_note(nm('F2'), 2.0, 0.7, 280), 28.0)
put(drums, cymbal(0.35), 12.0, 1.0, -0.2); put(drums, cymbal(0.4), 20.0, 1.0, 0.2); put(drums, kick(1.0), 20.0)
put(mus, drums, 0, 0.8); put(mus, np.stack([bassb, bassb], 1), 0, 0.75); put(mus, stereo_delay(keys, 0.0, 0.012, 0.0, 0.7), 0, 0.85)

# 새벽 멜로디 (20–28초): 내레이션이 끝난 뒤 크게, 말하는 동안엔 작게
lead_b = np.zeros(len(mus)); prev = None
HOOK1 = [(0.0, 'C5', 0.4), (0.5, 'D5', 0.25), (0.75, 'F5', 0.5), (1.5, 'G5', 0.25), (1.75, 'A5', 0.25), (2.0, 'G5', 0.5), (2.75, 'F5', 0.25), (3.0, 'D5', 0.5), (3.5, 'C5', 0.25), (3.75, 'D5', 0.25)]
HOOK2 = [(0.0, 'A5', 0.4), (0.5, 'G5', 0.25), (0.75, 'F5', 0.5), (1.5, 'D5', 0.25), (1.75, 'F5', 0.25), (2.0, 'C6', 0.75), (3.0, 'A5', 0.9)]
for base, hook, v in ((20.0, HOOK1, 0.16), (24.0, HOOK2, 0.24)):
    for o, n_, d in hook: addm(lead_b, lead(nm(n_), d, v, prev), base + o); prev = nm(n_)
put(mus, stereo_delay(lead_b, 0.375, 0.25, 0.4, 0.3), 0, 0.8)

# 간판이 켜질 때마다 '딩-동' 두 음 (그 마디 코드의 맨 위 음과 그 아래 5도), 꺼질 때마다 높은 종 (밝게 올라간다: 아침)
stabs = np.zeros(len(mus)); seenT = set()
for e in EV:
    if e['type'] == 'strike' and 4.0 < e['t'] < 14.0 and round(e['t'], 1) not in seenT:
        seenT.add(round(e['t'], 1)); top = CH[BARS[min(NB - 1, int(e['t'] // BAR))][1]][1][-1] + 12
        addm(stabs, bell(top, 0.2, 1.0), e['t']); addm(stabs, bell(top - 7, 0.16, 1.2), e['t'] + 0.125)
UP = [nm(x) for x in ['C6', 'D6', 'F6', 'G6', 'A6', 'C7']]; k = 0; seenT = set()
for e in EV:
    if e['type'] == 'off' and 20.0 < e['t'] < 27.0 and round(e['t'], 1) not in seenT:
        seenT.add(round(e['t'], 1)); addm(stabs, bell(UP[min(k, len(UP) - 1)], 0.16, 1.6), e['t']); k += 1
# 김: 한 박마다 아주 작은 종 (커피 김이 모양을 바꿀 때)
for i in range(int((20.0 - 13.5) / BEAT)):
    tb = 13.5 + i * BEAT
    if not quiet(tb): addm(stabs, bell(nm('A6') if i % 2 else nm('F6'), 0.05, 0.8), tb)
put(mus, stereo_delay(stabs, 0.375, 0.5, 0.35, 0.3), 0, 0.8)

# ------------------------------------------------------------------ 네온 효과음 (events.json을 따른다)
def strike_env(sd, d=1.4):
    tt = t_(d); j = hsh(sd) * 0.03
    e = np.where(tt < 0.05 + j, 1.0, np.where(tt < 0.12 + j, 0.0, np.where(tt < 0.17 + j, 0.7, np.where(tt < 0.23 + j, 0.08, np.minimum(1, 0.6 + (tt - 0.23 - j) * 5)))))
    k = int(0.0015 * SR); return np.convolve(e, np.ones(k) / k, 'same')

def buzz(d, f0=100.0, rasp=0.5):
    tt = t_(d)
    x = sum((0.7 / k ** 0.8) * np.sin(2 * np.pi * f0 * k * tt + k * 1.3) for k in range(1, 16))
    x = x * 0.6 + np.tanh((2 * ((tt * f0) % 1) - 1) * 3) * rasp * 0.4
    return norm(x + hp(noise(d), 3000) * (rng.random(len(tt)) > 0.985) * 3) * 0.6

def neon_strike(sd, gas='neon', d=1.2):
    e = strike_env(sd, d); tt = t_(d)
    loud = np.where(tt < 0.3, 1.0, 0.12 + 0.88 * np.exp(-(tt - 0.3) / 0.1))
    x = hp(buzz(d, 100, 0.6 if gas == 'neon' else 0.35), 90) * e * loud * 0.8
    for i in np.nonzero((e[1:] > 0.5) & (e[:-1] <= 0.5))[0]:
        c = click(0.75 + 0.2 * hsh(sd + i), 1.0) * 0.3; x[i:i + len(c)] += c[:len(x) - i]
    cl = lp(noise(0.07), 900) * env_exp(0.07, 0.012) * 0.5; x[:len(cl)] += cl
    x[-int(0.2 * SR):] *= np.linspace(1, 0, int(0.2 * SR))
    return x

def relay(v=1.0, pitch=1.0):
    d = 0.08; tt = t_(d)
    return norm(fit(click(0.55 * pitch, 1.0), len(tt)) * 0.8 + np.sin(2 * np.pi * 3100 * pitch * tt) * env_exp(d, 0.01) * 0.25) * v

def sizzle(d, dens=0.03):
    tt = t_(d); m = np.convolve((rng.random(len(tt)) < dens).astype(float), np.ones(40) / 4, 'same')
    return norm(hp(noise(d), 2500) * m + bp(buzz(d, 100, 0.8), 200, 3000) * 0.25)

def glass_ting(m, v=1.0, d=1.2):
    f = mtof(m); tt = t_(d)
    return sum(a * np.sin(2 * np.pi * f * r * tt) * np.exp(-tt / tau) for r, a, tau in [(1, 1, 0.5), (2.32, 0.5, 0.25), (4.25, 0.3, 0.12), (6.63, 0.15, 0.06)]) * v

def sniff(v=1.0):           # 코로 킁: 짧은 바람 소리 두 번
    d = 0.16; x = np.zeros(int(d * SR))
    for o in (0.0, 0.08):
        s = int(o * SR); n_ = bp(noise(0.06), 1800, 6500) * env_exp(0.06, 0.018); x[s:s + len(n_)] += n_[:len(x) - s]
    return norm(x) * v
def chirp(f0=3800, v=1.0):  # 새소리: 짧게 위로 휘는 사인 두세 번
    d = 0.22; tt = t_(d); x = np.zeros(len(tt))
    for o in (0.0, 0.07, 0.14):
        dd = 0.05; ft = f0 * (1 + 0.35 * t_(dd) / dd); b = np.sin(2 * np.pi * np.cumsum(ft) / SR) * np.sin(np.pi * t_(dd) / dd) ** 2
        s = int(o * SR); x[s:s + len(b)] += b[:len(x) - s]
    return x * v

pan_of = lambda e: 0.6 * e.get('pan', 0)
for e in EV:
    t0, ty = e['t'], e['type']
    if ty == 'strike':
        sd = len(e['circ']) * 3.1 + t0
        g = 0.45 if e['circ'].startswith(('paw.toe', 'arrow', 'cafe.steam', 'star')) else 0.7
        put(fx, neon_strike(sd, e.get('gas', 'neon')), t0, g, pan_of(e)); put(fx, thump(0.5, 60), t0, 0.2 * g, pan_of(e))
    elif ty == 'off':
        put(fx, relay(0.6, 0.8), t0, 0.3, pan_of(e)); put(fx, lp(buzz(0.12, 100, 0.6), 1500) * np.linspace(1, 0, int(0.12 * SR)), t0, 0.2, pan_of(e))
    elif ty == 'spark':
        put(fx, hp(noise(0.12), 2000) * env_exp(0.12, 0.02), t0, 0.45, 0.0); put(fx, click(1.3, 1.0), t0, 0.3)
    elif ty == 'fill':
        d = e['dur'] + 0.3; tt = t_(d); f = 100 * (1 + 0.6 * tt / d)
        put(fx, hp(np.sin(2 * np.pi * np.cumsum(f) / SR) * 0.5 + bp(noise(d), 800, 3000) * 0.15, 60) * np.minimum(1, tt / 0.1) * np.minimum(1, (d - tt) / 0.2), t0, 0.22)
        put(fx, bell(nm('C6'), 0.5, 1.6), t0 + e['dur'], 0.22)
    elif ty == 'step':          # 러브의 발: 계전기 딸깍 + 처마 돌을 딛는 작은 쿵
        put(fx, relay(0.4, 1.3 + 0.2 * hsh(t0 * 7)), t0, 0.1, pan_of(e)); put(fx, thump(0.35, 110), t0, 0.08, pan_of(e))
    elif ty == 'sniff': put(fx, sniff(1.0), t0, 0.28, pan_of(e))
    elif ty == 'wag': put(fx, relay(0.3, 1.7), t0, 0.06, pan_of(e))
    elif ty == 'move': put(fx, thump(0.6, 90), t0, 0.22, pan_of(e)); put(fx, relay(0.6, 0.9), t0, 0.15, pan_of(e))
    elif ty == 'whip': put(fx, whoosh(e['dur'] + 0.2, 1.0), t0, 0.35, 0.3)

# 새벽 새소리 (21초부터, 점점 많이)
for k in range(16):
    at = 21.0 + 8.5 * (k / 16) ** 0.8 + rng.random() * 0.4
    put(fx, chirp(3300 + rng.random() * 1500, 1.0), at, 0.05 + 0.04 * k / 16, rng.uniform(-0.8, 0.8))
# 변압기 웅웅: 켜진 간판만큼, 해 뜨면 줄어든다
ht = np.arange(N) / SR
hum_amt = np.interp(ht, [0, 0.35, 4.0, 10.0, 13.0, 20.0, 24.0, 27.0, 29.0, DUR], [0.1, 0.35, 0.5, 0.9, 1.0, 1.0, 0.6, 0.35, 0.15, 0.0])
humv = hp(lp(buzz(DUR + 0.1, 100, 0.25)[:N], 900), 90) * hum_amt * 0.045
fx[:N, 0] += humv; fx[:N, 1] += np.roll(humv, 211)

# ------------------------------------------------------------------ 내레이션
voice = np.zeros(N); vmask = np.zeros(N)
for vid, at in VOICE_AT.items():
    a, sr = sf.read(os.path.join(HERE, 'voice', 'out', vid + '.wav'), dtype='float64')
    if a.ndim > 1: a = a.mean(1)
    a = resample_poly(a, SR, sr); s = int(at * SR); e = min(N, s + len(a))
    voice[s:e] += a[:e - s]; vmask[s:e] = 1
    assert at + len(a) / SR < DUR - 0.5, vid
voice = hp(voice, 90, 2)
duckv = np.convolve(vmask, np.ones(int(0.25 * SR)) / int(0.25 * SR), 'same')      # 말하는 동안 음악을 살짝 내린다 (0.25초에 걸쳐 부드럽게)

# ------------------------------------------------------------------ 섞기
music = mus[:N].copy()
for c in range(2): music[:, c] = hp(music[:, c], 48, 3)
fxl = np.sqrt(np.convolve(np.mean(fx[:N] ** 2, 1), np.ones(2400) / 2400, 'same'))
music *= (1 / (1 + 14 * fxl) * (1 - 0.45 * duckv))[:, None]
bed = music * 0.25 + fx[:N]
rms = lambda v, m: np.sqrt(np.mean(v[m > 0.5] ** 2) + 1e-12)
vm = vmask > 0.5
VG = 10 ** (10.0 / 20) * rms(np.mean(bed, 1), vmask) / rms(voice, vmask)        # 말하는 구간에서 목소리가 배경보다 10 dB 크게
mix = bed + (voice * VG)[:, None]
for c in range(2): mix[:, c] = hp(mix[:, c], 30, 2)
fo = int(0.8 * SR); mix[N - fo:N] *= np.linspace(1, 0, fo)[:, None] ** 1.5
mix[:int(0.004 * SR)] *= np.linspace(0, 1, int(0.004 * SR))[:, None]
mix = mix[:N]
VBAL = 20 * np.log10(rms(voice * VG, vmask) / rms(np.mean(bed, 1), vmask))

def measure(x):
    p = os.path.join(HERE, '.meas.wav'); sf.write(p, x.astype(np.float32), SR)
    out = subprocess.run(['ffmpeg', '-hide_banner', '-nostats', '-i', p, '-af', 'ebur128=peak=true', '-f', 'null', '-'], capture_output=True, text=True).stderr
    os.remove(p)
    I = float([l for l in out.splitlines() if l.strip().startswith('I:')][-1].split()[1])
    pk = float([l for l in out.splitlines() if l.strip().startswith('Peak:')][-1].split()[1])
    return I, pk
from scipy.ndimage import maximum_filter1d, uniform_filter1d
def tp_limit(x, ceil):           # limit the 4x oversampled signal, so inter-sample peaks stay under the ceiling too
    up = resample_poly(x, 4, 1); m = maximum_filter1d(np.abs(up), size=4 * 481)
    g = uniform_filter1d(np.minimum(1, ceil / np.maximum(m, 1e-9)), size=4 * 240)[::4][:len(x)]
    return x * np.pad(g, (0, len(x) - len(g)), constant_values=1)
TARGET = -16.0
for _ in range(4):
    I, pk = measure(mix); mix *= 10 ** ((TARGET - I) / 20)
    for c in range(2): mix[:, c] = tp_limit(mix[:, c], 10 ** (-5.6 / 20))
I, pk = measure(mix)
mix = mix.astype(np.float32); assert mix.shape == (N, 2)
sf.write(os.path.join(HERE, 'mix.wav'), mix, SR, subtype='PCM_24')
db = lambda v: 20 * np.log10(np.sqrt(np.mean(v ** 2)) + 1e-9)
print('voice over bed while speaking: %+.1f dB' % VBAL)
print('mix.wav %.3f s; integrated %.1f LUFS; true peak %.1f dBTP; music %.1f dB, foley %.1f dB (RMS before gain)' % (len(mix) / SR, I, pk, db(music * 0.25), db(fx[:N])))
