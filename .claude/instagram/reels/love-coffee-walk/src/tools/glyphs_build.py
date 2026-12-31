"""'산책', '커피' 네온 한글: Noto Sans KR(OFL) 굵은 글꼴의 뼈대 위에 손으로 놓은 관 -> ../glyphs.json (han 키에 한글), 라틴 대문자는 그대로 둔다.
.venv/bin/python <project>/src/tools/glyphs_build.py    검사: tools/glyph_check.py out.png
격자 10 x 10, y는 아래로. 글자 = 유닛(관 하나, 양 끝 전극) 목록, 유닛 = 획(꺾은선) 목록. 획 사이는 검게 칠한 되돌림으로 잇고,
되돌림은 빛나는 획 뒤로만 지나가게 했다. 한 점짜리 획 [(x, y), (x, y)]은 되돌림이 꺾이는 자리다.
형식과 도구는 Lemo-Opuscar Neon Tubes 데모(MIT)를 따랐다."""
import json, os
HERE = os.path.dirname(os.path.abspath(__file__))
P = lambda x, y: [(x, y), (x, y)]
HAN = {
    '산': [
        [[(3.15, 1.0), (3.15, 2.6), (2.6, 3.9), (1.0, 5.5)], P(3.15, 2.8), [(3.2, 3.1), (4.1, 4.4), (5.4, 5.3)]],
        [[(7.0, 0.4), (7.0, 7.2)], P(7.0, 3.65), [(7.0, 3.65), (8.9, 3.65)]],
        [[(2.4, 6.6), (2.4, 9.0), (8.0, 9.0)]],
    ],
    '책': [
        [[(2.7, 0.5), (2.7, 2.0)], P(2.7, 2.0), [(0.7, 2.0), (4.7, 2.0)], P(2.7, 2.0), [(2.7, 2.0), (2.7, 3.0), (2.2, 4.2), (0.7, 5.6)], P(2.7, 3.2), [(2.75, 3.3), (3.6, 4.5), (4.7, 5.4)]],
        [[(5.7, 0.55), (5.7, 6.0)], P(5.7, 3.6), [(5.7, 3.6), (7.65, 3.6)], P(7.65, 3.6), [(7.65, 0.4), (7.65, 6.0)]],
        [[(2.0, 7.0), (7.65, 7.0), (7.65, 9.6)]],
    ],
    '커': [
        [[(0.9, 1.85), (4.45, 1.85), (4.35, 3.2), (3.8, 5.0), (2.7, 6.5), (0.95, 7.85)]],
        [[(0.9, 4.45), (3.9, 4.1)]],
        [[(5.15, 4.5), (7.45, 4.5)], P(7.45, 4.5), [(7.45, 0.4), (7.45, 9.6)]],
    ],
    '피': [
        [[(0.6, 1.8), (5.8, 1.8)], P(2.1, 1.8), [(2.1, 1.8), (2.1, 6.95)], P(0.4, 7.0), [(0.4, 7.0), (6.25, 6.65)], P(4.4, 6.75), [(4.4, 6.75), (4.4, 1.8)]],
        [[(7.45, 0.4), (7.45, 9.6)]],
    ],
}

def main():
    path = os.path.join(HERE, '..', 'glyphs.json')
    G = json.load(open(path))
    G['han'] = {ch: [[[list(p) for p in st] for st in unit] for unit in units] for ch, units in HAN.items()}
    G['_doc'] = ('Neon tube centrelines: Hangul hand-laid on the skeleton of Noto Sans KR (OFL), 10x10 grid; Latin caps from the Lemo-Opuscar demo. y grows downward.')
    json.dump(G, open(path, 'w'), ensure_ascii=False, separators=(',', ':'))
    print('glyphs:', ''.join(G['han']), '| latin:', ''.join(sorted(G['lat'])))

if __name__ == '__main__':
    main()
