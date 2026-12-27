"""수도권 노선도(subway/schem.svg, geo.svg, signs.json, meta.json, hanja.json)에 CTX(계획)를 넣는다. 다시 돌려도 결과가 같다.
서울~천안은 1호선(경부선)을 따라 나란히, 천안 아래는 대전 자료(dj/)에서 가져온다.
실행: python3 subway/tools/ctx.py   (shapely 필요)"""
import json, os, re
from shapely.geometry import LineString, Point
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__))) + '/'
CX, GAP = '#45695A', 8.5
NM = {'서울역': '서울', '정부청사': '정부대전청사'}   # 대전 노선도 이름 -> 수도권 노선도 이름
rd = lambda f: open(R + f, encoding='utf-8').read()
def wr(f, t): open(R + f, 'w', encoding='utf-8').write(t)
def flat(d):
    """M·L·Q·C 경로를 점들로"""
    out = []
    for c, a in re.findall(r'([MLQC])([^MLQC]*)', d):
        n = [float(v) for v in re.findall(r'-?[\d.]+', a)]; p = list(zip(n[::2], n[1::2]))
        if c in 'ML': out += p; continue
        k = 2 if c == 'Q' else 3
        for i in range(0, len(p), k):
            q = [out[-1]] + p[i:i + k]
            for s in range(1, 9):
                w = q; u = s / 8
                while len(w) > 1: w = [(a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u) for a, b in zip(w, w[1:])]
                out.append(w[0])
    return out
def pos(t, n):
    m = re.search(r'<circle(?: class="p?x")? cx="([^"]*)" cy="([^"]*)"[^>]*data-n="%s"' % re.escape(n), t); return float(m[1]), float(m[2])
def leg(L, a, b):
    """선 L에서 점 a부터 b까지"""
    u, v = L.project(Point(a)), L.project(Point(b)); w = [Point(p) for p in L.coords]
    m = sorted((L.project(p), p.coords[0]) for p in w if min(u, v) < L.project(p) < max(u, v))
    return [a] + [p for _, p in (m if u < v else m[::-1])] + [b]
def gyeongbu(t):
    """서울~천안 1호선 옆으로 GAP만큼 비켜 놓은 선"""
    P = [LineString(flat(d)) for d in re.findall(r'<path d="([^"]*)" stroke="#0052A4"[^>]*data-l="0"', t[:t.index('id="pl"')])]
    pts = []; via = ['서울', '구로', '금천구청', '병점', '천안']
    for a, b in zip(via, via[1:]):
        A, B = pos(t, a), pos(t, b)
        L = min(P, key=lambda l: l.distance(Point(A)) + l.distance(Point(B))); pts += leg(L, A, B)
    off = LineString(pts).simplify(.3).offset_curve(GAP * SIDE, join_style=1).simplify(.2)
    if off.geom_type != 'LineString': off = max(off.geoms, key=lambda g: g.length)
    q = list(off.coords); A, B = pos(t, '서울'), pos(t, '천안')
    if Point(q[0]).distance(Point(A)) > Point(q[-1]).distance(Point(A)): q.reverse()
    while Point(q[-1]).distance(Point(B)) < 18: q.pop()
    return [A] + q + [B]
SIDE = 1
line = lambda p: 'M' + ' L'.join(f'{x:.1f},{y:.1f}' for x, y in p)
def group(paths, dots, texts):
    o = ['<g data-p="pCX">'] + [f'<path d="{d}" stroke="{CX}"/>' for d in paths]
    o += [f'<circle cx="{x:.1f}" cy="{y:.1f}" r="3.4" stroke="{CX}" data-n="{n}" data-pl="pCX"/>' for n, (x, y) in dots.items()]
    return '\n'.join(o + [f'<text x="{x:.1f}" y="{y:.1f}" text-anchor="{a}">{n}</text>' for n, x, y, a in texts] + ['</g>\n'])
def put(t, g, bottom):
    t = re.sub(r'<g data-p="pCX">.*?</g>\n', '', t, flags=re.S); i = t.index('</g><g class="st">')
    t = t[:i] + g + t[i:]; a = re.search(r'viewBox="(\S+) (\S+) (\S+) (\S+)"', t)
    return t.replace(a[0], f'viewBox="{a[1]} {a[2]} {a[3]} {bottom - int(a[2])}"', 1)

def main():
    # 도식
    t = rd('schem.svg'); X, Y = pos(t, '천안'); T, D = Y + 95, 34
    S = {'조치원': (X, T)}
    for i, n in enumerate(['한별동', '정부세종청사', '대평동', '반석', '정부대전청사']): S[n] = (X, T + D * (i + 1))
    for i, n in enumerate(['오송', '충북도청', '청주공항']): S[n] = (X + 72 * (i + 1), T)
    tx = [(n, x + 7, y + 3.8, 'start') for n, (x, y) in S.items() if x == X and n != '조치원'] + [('조치원', X - 7, T + 3.8, 'end')]
    tx += [(n, x, y + (24 if n == '청주공항' else 16), 'middle') for n, (x, y) in S.items() if x > X]
    wr('schem.svg', put(t, group([line(gyeongbu(t)), line([(X, Y), S['정부대전청사']]), line([S['조치원'], S['청주공항']])], S, tx), round(T + D * 5 + 60)))

    # 지형: 대전 지형 지도의 좌표를 옮긴다(둘 다 위경도에 비례)
    t = rd('geo.svg'); g = rd('dj/geo.svg'); GEO = {'서울': (37.5547, 126.9723), '천안': (36.8101, 127.1467)}
    (ax, ay), (bx, by) = pos(t, '서울'), pos(t, '천안'); ky = (by - ay) / (GEO['서울'][0] - GEO['천안'][0]); k = ky / (111.32 * 135)
    cx, cy = pos(g, '천안'); mv = lambda x, y: (bx + (x - cx) * k, by + (y - cy) * k)
    S = {NM.get(n, n): mv(*pos(g, n)) for n in ['조치원', '한별동', '정부세종청사', '대평동', '반석', '정부청사', '오송', '충북도청', '청주공항']}
    seg = g[g.index('<g data-p="pCX"'):]; seg = seg[:seg.index('</g>')]
    ds = re.findall(r' d="([^"]*)"', seg)[:2]   # 정부청사~청주공항, 조치원~천안
    ds = [re.sub(r'(-?[\d.]+),(-?[\d.]+)', lambda m: '%.1f,%.1f' % mv(float(m[1]), float(m[2])), d) for d in ds]
    tx = [(n, x + (16 if n == '청주공항' else 8), y + 3.8, 'start') for n, (x, y) in S.items() if n not in ('오송', '충북도청')] + [(n, *(S[n][0], S[n][1] + 16), 'middle') for n in ('오송', '충북도청')]
    wr('geo.svg', put(t, group([line(gyeongbu(t))] + ds, S, tx), round(max(y for _, y in S.values()) + 90)))

    # 역명판: 대전 자료의 CTX를 옮기고, 앞뒤를 서울에서 내려가는 차례로 뒤집는다
    J = lambda o: json.dumps(o, ensure_ascii=False, separators=(',', ':'))
    def js(f, fn):
        raw = rd(f); d = json.loads(raw); fn(d); wr(f, (J(d) if '": ' not in raw[:300] else json.dumps(d, ensure_ascii=False)) + raw[len(raw.rstrip('\n')):])
    dj = json.loads(rd('dj/signs.json'))
    def signs(d):
        for n in list(d):
            d[n] = [e for e in d[n] if e['l'] != 'CTX']
            if not d[n]: del d[n]
        for n, es in dj.items():
            for e in es:
                if e['l'] != 'CTX': continue
                f = lambda L: [NM.get(x, x) for x in L]; m = NM.get(n, n); p, q = f(e['next']), f(e['prev'])
                if m == '조치원': p, q = ['천안'], ['한별동', '오송']
                if m in ('오송', '충북도청', '청주공항'): p, q = q, p
                o = dict(l='CTX', c=CX, op='etc', no='', prev=p, next=q, en=e['en'], k='pCX', plan='계획')
                if m == '서울': o['to'] = '정부세종청사까지 약 85분, 정부대전청사까지 약 96분 예상'
                elif m in ('정부대전청사', '정부세종청사'): o['to'] = e['to']
                if m not in ('서울', '천안'): o['go'] = ['dj', n]
                d.setdefault(m, []).append(o)
    js('signs.json', signs)
    def meta(d): d['planned'] = [q for q in d['planned'] if q[0] != 'pCX'] + [['pCX', 'CTX', CX, '계획']]
    js('meta.json', meta)
    hj = json.loads(rd('dj/hanja.json')); js('hanja.json', lambda d: d.update({NM.get(n, n): hj[n] for n in dj if n in hj and NM.get(n, n) not in d and any(e['l'] == 'CTX' for e in dj[n])}))

if __name__ == '__main__': main()
