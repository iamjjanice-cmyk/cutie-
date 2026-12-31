"""러브(래브라도) 네온 포즈 -> ../art.json
실행:  .venv/bin/python <project>/src/tools/art.py [preview.png]   (png를 주면 모든 포즈를 한 장에 그린다)
포즈마다 몸 전체를 부호 거리 도형(엉덩이, 몸통, 가슴, 목, 머리, 긴 주둥이, 굵은 꼬리, 다리)의 부드러운 합집합으로 만들고
윤곽선을 따서 배 밑 한 곳을 열어 전극을 둔다: 포즈 하나 = 굽힌 관 하나. 귀(늘어진 귀), 눈, 코는 따로 가는 관.
단위: 오른쪽을 보고, 땅은 y = 0, 몸길이 약 0.5 (film.js가 DS배 해서 미터로).
엔진 구조와 sdf.py는 Lemo-Opuscar Neon Tubes 데모 코드(MIT)를 바탕으로 했다.
"""
import json, math, os, sys
import numpy as np
from sdf import sd_circle, sd_ellipse, sd_capsule, smin, marching, split_loop, smooth, resample, rdp, bez, r2

HERE = os.path.dirname(os.path.abspath(__file__))
COL = 'gold'          # 러브의 색 (world.js GAS.gold)

def rot2(v, a): c, s = math.cos(a), math.sin(a); return (v[0] * c - v[1] * s, v[0] * s + v[1] * c)
def add(p, v): return (p[0] + v[0], p[1] + v[1])

def T(P, c, eps=0.0012):
    P = np.asarray(P, float)
    if eps: P = rdp(P, eps)
    return {'p': r2(P), 'c': c}

def silhouette(prims, box, step=0.004, k=0.024):
    xs = np.arange(box[0], box[2], step); ys = np.arange(box[1], box[3], step)
    X, Y = np.meshgrid(xs, ys)
    F = None
    for p in prims:
        d = p(X, Y); F = d if F is None else smin(F, d, k)
    loops = marching(F, box[0], box[1], step)
    loops.sort(key=lambda L: -len(L))
    return loops[0]

def cap(a, b, r0, r1): return lambda X, Y: sd_capsule(X, Y, a, b, r0, r1)
def ell(c, rx, ry, a=0.0): return lambda X, Y: sd_ellipse(X, Y, c, rx, ry, a)
def cir(c, r): return lambda X, Y: sd_circle(X, Y, c, r)

FRONT = (0.036, 0.029, 0.025); HIND = (0.05, 0.033, 0.025)

def dog_pose(P):
    hip, chest, head = P['hip'], P['chest'], P['head']; ha = P.get('headA', 0.0)
    ba = math.atan2(chest[1] - hip[1], chest[0] - hip[0])
    hr = P.get('hipR', (0.11, 0.1)); cr = P.get('chestR', (0.1, 0.095))
    prims = [ell(hip, hr[0], hr[1], P.get('hipA', ba)), cap(hip, chest, *P.get('bodyR', (0.092, 0.088))),
             ell(chest, cr[0], cr[1], ba), cap(chest, head, 0.062, 0.056), cir(head, 0.074)]
    mo = P.get('mouth', 0.0)
    m0 = add(head, rot2((0.03, -0.012), ha))
    if mo <= 0:       # 긴 주둥이: 두꺼운 캡슐
        m1 = add(head, rot2((0.135, -0.03), ha))
        prims.append(cap(m0, m1, 0.05, 0.036))
    else:             # 입을 벌림: 위턱과 아래턱
        for s_, sc in ((1, 1.0), (-1, 0.7)):
            a = ha + s_ * mo / 2 - 0.12; m1 = add(m0, rot2((0.11, 0.0), a))
            prims.append(cap(m0, m1, 0.032 * sc + 0.012, 0.02 * sc + 0.008))
    # 굵은 수달 꼬리: 두 마디 캡슐
    if 'tail' in P:
        t0, t1, t2 = P['tail']
        prims += [cap(t0, t1, 0.034, 0.024), cap(t1, t2, 0.024, 0.014)]
    for L in P.get('legs', []):
        root, joint, paw = L[0], L[1], L[2]; r0, rm, r1 = (L[3] if len(L) > 3 else FRONT)
        prims += [cap(root, joint, r0, rm), cap(joint, paw, rm, r1)]
        pa = L[4] if len(L) > 4 else 0.0
        prims.append(ell(add(paw, (0.01, 0.0)), 0.036, 0.018, pa))
    pts = [q for L in P.get('legs', []) for q in L[:3]] + [hip, chest, head] + (list(P['tail']) if 'tail' in P else [])
    xs = [q[0] for q in pts]; ys = [q[1] for q in pts]
    box = (min(xs) - 0.2, min(ys) - 0.2, max(xs) + 0.28, max(ys) + 0.22)
    out = silhouette(prims, box)
    cut = P.get('cut', ((hip[0] + chest[0]) / 2, min(hip[1], chest[1]) - 0.4))
    o = split_loop(smooth(resample(out, 0.005), 3, closed=True), cut, 0.045)
    # 눈
    ec = add(head, rot2((0.035, 0.022), ha)); et = P.get('eye', 'open')
    if et == 'closed':        # 잠든 눈: 아래로 휜 짧은 선
        eye = [add(ec, rot2((x, -0.008 * (1 - (x / 0.02) ** 2)), ha)) for x in np.linspace(-0.02, 0.02, 10)]
    elif et == 'happy':       # 웃는 눈: 위로 휜 짧은 선
        eye = [add(ec, rot2((x, 0.009 * (1 - (x / 0.02) ** 2)), ha)) for x in np.linspace(-0.02, 0.02, 10)]
    else:                     # 둥근 눈
        r = 0.0135 if et == 'open' else 0.017
        eye = [add(ec, (r * math.cos(a), r * math.sin(a))) for a in np.linspace(0.4, 2 * math.pi + 0.2, 18)]
    # 늘어진 귀: 머리 뒤쪽에서 아래로 늘어진 물방울 모양 한 줄
    ef = P.get('earLift', 0.0)
    eb = add(head, rot2((-0.025, 0.045), ha)); ea = ha - 1.75 + ef
    ear = [add(eb, rot2((0.0, 0.0), ea)), add(eb, rot2((0.05, 0.03), ea)), add(eb, rot2((0.1, 0.012), ea)), add(eb, rot2((0.11, -0.012), ea)),
           add(eb, rot2((0.08, -0.03), ea)), add(eb, rot2((0.03, -0.035), ea))]
    ear = bez(ear[0], ear[1], ear[2], ear[3], 10).tolist() + bez(ear[3], ear[4], ear[5], add(eb, rot2((0.0, -0.02), ea)), 10).tolist()[1:]
    # 코: 주둥이 끝 작은 점
    nc = add(head, rot2((0.14, -0.012), ha)) if mo <= 0 else add(m0, rot2((0.115, 0.0), ha + mo / 2 - 0.12))
    nose = [add(nc, (0.011 * math.cos(a), 0.009 * math.sin(a))) for a in np.linspace(0.3, 2 * math.pi + 0.1, 14)]
    collar = add(chest, rot2((0.05, 0.08), ba)) if 'collar' not in P else P['collar']
    return {'outline': T(o, COL, 0.0008), 'eye': T(eye, 'white', 0.0003), 'ear': T(ear, COL, 0.0006), 'nose': T(nose, 'white', 0.0003),
            'collar': [round(collar[0], 4), round(collar[1], 4)], 'headA': ha, 'nosePt': [round(nc[0], 4), round(nc[1], 4)]}

def legs4(fa, fb, ha_, hb):
    """네 다리: 앞다리 둘, 뒷다리 둘 (발 x 위치와 들림)"""
    out = []
    for (px, lift) in (fa, fb):
        out.append(((0.12, 0.25), (lerp(0.12, px, 0.5) + 0.01, 0.13 + lift * 0.5), (px, 0.015 + lift), FRONT))
    for (px, lift) in (ha_, hb):
        out.append(((-0.19, 0.25), (lerp(-0.19, px, 0.5) - 0.045, 0.12 + lift * 0.5), (px, 0.015 + lift), HIND))
    return out
def lerp(a, b, t): return a + (b - a) * t

STAND_TAIL = ((-0.28, 0.3), (-0.38, 0.27), (-0.47, 0.2))
SIT_TAIL = ((-0.22, 0.05), (-0.33, 0.025), (-0.43, 0.02))
POSES = {
    # 집 간판: 잠 → 고개 듦 → 일어나 위(목줄 쪽)를 봄
    'sleep': dict(hip=(-0.17, 0.1), hipR=(0.12, 0.095), chest=(0.07, 0.095), chestR=(0.1, 0.085), head=(0.22, 0.075), headA=-0.08, eye='closed',
                  legs=[((0.1, 0.045), (0.2, 0.02), (0.31, 0.015), FRONT)], tail=((-0.28, 0.07), (-0.38, 0.03), (-0.46, 0.02))),
    'lie_up': dict(hip=(-0.17, 0.1), hipR=(0.12, 0.095), chest=(0.07, 0.11), chestR=(0.1, 0.09), head=(0.2, 0.26), headA=0.12, eye='open',
                   legs=[((0.1, 0.045), (0.2, 0.02), (0.31, 0.015), FRONT)], tail=((-0.28, 0.08), (-0.39, 0.06), (-0.47, 0.1))),
    'stand_up': dict(hip=(-0.18, 0.3), chest=(0.11, 0.31), head=(0.22, 0.5), headA=0.45, eye='wide',
                     legs=legs4((0.16, 0), (0.12, 0), (-0.2, 0), (-0.16, 0)), tail=((-0.28, 0.33), (-0.39, 0.38), (-0.46, 0.46))),
    # 산책: 4장으로 도는 걸음 (8분음표마다 전환)
    'walk_1': dict(hip=(-0.18, 0.3), chest=(0.11, 0.3), head=(0.25, 0.44), headA=0.05,
                   legs=legs4((0.25, 0), (0.05, 0.03), (-0.29, 0), (-0.11, 0.05)), tail=STAND_TAIL),
    'walk_2': dict(hip=(-0.18, 0.31), chest=(0.11, 0.315), head=(0.25, 0.455), headA=0.08,
                   legs=legs4((0.18, 0.06), (0.12, 0), (-0.22, 0.0), (-0.17, 0.06)), tail=((-0.28, 0.31), (-0.38, 0.3), (-0.47, 0.25))),
    'walk_3': dict(hip=(-0.18, 0.3), chest=(0.11, 0.3), head=(0.25, 0.44), headA=0.05,
                   legs=legs4((0.05, 0.03), (0.25, 0), (-0.11, 0.05), (-0.29, 0)), tail=STAND_TAIL),
    'walk_4': dict(hip=(-0.18, 0.31), chest=(0.11, 0.315), head=(0.25, 0.455), headA=0.08,
                   legs=legs4((0.12, 0), (0.18, 0.06), (-0.17, 0.06), (-0.22, 0.0)), tail=((-0.28, 0.31), (-0.38, 0.33), (-0.46, 0.3))),
    # 커피 간판 앞: 앉기, 컵 쪽으로 킁킁 두 장, 행복하게 입 벌림
    'sit': dict(hip=(-0.12, 0.14), hipR=(0.13, 0.125), chest=(0.04, 0.33), chestR=(0.095, 0.1), head=(0.1, 0.52), headA=0.15, eye='open',
                legs=[((0.05, 0.26), (0.07, 0.13), (0.08, 0.015), FRONT), ((-0.08, 0.1), (0.0, 0.05), (0.02, 0.015), HIND)], tail=SIT_TAIL),
    'sniff_a': dict(hip=(-0.12, 0.14), hipR=(0.13, 0.125), chest=(0.05, 0.35), chestR=(0.095, 0.1), head=(0.15, 0.58), headA=0.55, eye='open',
                    legs=[((0.06, 0.27), (0.07, 0.13), (0.08, 0.015), FRONT), ((-0.08, 0.1), (0.0, 0.05), (0.02, 0.015), HIND)], tail=SIT_TAIL, earLift=0.15),
    'sniff_b': dict(hip=(-0.12, 0.14), hipR=(0.13, 0.125), chest=(0.055, 0.36), chestR=(0.095, 0.1), head=(0.17, 0.6), headA=0.68, eye='closed',
                    legs=[((0.06, 0.27), (0.07, 0.13), (0.08, 0.015), FRONT), ((-0.08, 0.1), (0.0, 0.05), (0.02, 0.015), HIND)], tail=SIT_TAIL, earLift=0.25),
    'sit_happy': dict(hip=(-0.12, 0.14), hipR=(0.13, 0.125), chest=(0.04, 0.33), chestR=(0.095, 0.1), head=(0.1, 0.52), headA=0.05, eye='happy', mouth=0.55,
                      legs=[((0.05, 0.26), (0.07, 0.13), (0.08, 0.015), FRONT), ((-0.08, 0.1), (0.0, 0.05), (0.02, 0.015), HIND)],
                      tail=((-0.22, 0.05), (-0.31, 0.1), (-0.38, 0.18))),
    'sit_happy_b': dict(hip=(-0.12, 0.14), hipR=(0.13, 0.125), chest=(0.04, 0.33), chestR=(0.095, 0.1), head=(0.1, 0.52), headA=0.05, eye='happy', mouth=0.55,
                        legs=[((0.05, 0.26), (0.07, 0.13), (0.08, 0.015), FRONT), ((-0.08, 0.1), (0.0, 0.05), (0.02, 0.015), HIND)],
                        tail=((-0.22, 0.05), (-0.33, 0.02), (-0.43, 0.06))),
}

def main():
    art = {'dog': {k: dog_pose(v) for k, v in POSES.items()}}
    json.dump(art, open(os.path.join(HERE, '..', 'art.json'), 'w'), separators=(',', ':'))
    print('art.json', os.path.getsize(os.path.join(HERE, '..', 'art.json')), 'bytes;', len(POSES), 'dog poses')
    if len(sys.argv) > 1: preview(art, sys.argv[1])

def preview(art, out):
    from PIL import Image, ImageDraw
    col = {'gold': (255, 191, 74), 'white': (235, 235, 255)}
    names = list(art['dog']); n = len(names); cols = 4; cw, ch = 360, 340; s = 380
    img = Image.new('RGB', (cols * cw, ((n + cols - 1) // cols) * ch), (12, 12, 16)); d = ImageDraw.Draw(img)
    for i, k in enumerate(names):
        ox, oy = (i % cols) * cw + 180, (i // cols) * ch + 290
        d.line([(ox - 170, oy), (ox + 170, oy)], fill=(40, 40, 50))
        P = art['dog'][k]
        for t in [P['outline'], P['eye'], P['ear'], P['nose']]:
            d.line([(ox + x * s, oy - y * s) for x, y in t['p']], fill=col[t['c']], width=3, joint='curve')
        a = P['collar']; d.ellipse([ox + a[0] * s - 4, oy - a[1] * s - 4, ox + a[0] * s + 4, oy - a[1] * s + 4], outline=(80, 130, 255))
        d.text((ox - 170, oy - 280), k, fill=(200, 200, 200))
    img.save(out)

if __name__ == '__main__':
    main()
