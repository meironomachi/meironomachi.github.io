"""city.py(대전·광주)와 city2.py(부산·대구)가 함께 쓰는 그리기 도구"""
import heapq, html, json, math, sys
from pathlib import Path

BIG = set()  # 색이 하나뿐이어도 갈아타는 역으로 그릴 역
RAW = Path(sys.argv[1]); OUT = Path(__file__).resolve().parents[1]
jl = lambda f: json.loads((RAW / f).read_bytes().decode('utf-8', 'replace'))['elements']
J = lambda o: json.dumps(o, ensure_ascii=False, separators=(',', ':'))

# ── 공통 그리기 ──
def rounded(pts, r=26, at=()):
    """at: 역이 놓인 꼭짓점. 점이 선에서 벗어나지 않게 조금만 굴린다"""
    R = r
    d = f'M{pts[0][0]:.1f},{pts[0][1]:.1f}'
    for a, b, c in zip(pts, pts[1:], pts[2:]):
        r = 7 if tuple(b) in at else R
        def to(p, q, k):
            L = math.dist(p, q); t = min(k, L / 2) / L; return p[0] + (q[0]-p[0])*t, p[1] + (q[1]-p[1])*t
        u, v = to(b, a, r), to(b, c, r)
        d += f' L{u[0]:.1f},{u[1]:.1f} Q{b[0]:.1f},{b[1]:.1f} {v[0]:.1f},{v[1]:.1f}'
    return d + f' L{pts[-1][0]:.1f},{pts[-1][1]:.1f}'
def spline(p):
    d = f'M{p[0][0]:.1f},{p[0][1]:.1f}'; q = [p[0]] + list(p) + [p[-1]]
    for i in range(1, len(q) - 2):
        a, b, c, e = q[i-1], q[i], q[i+1], q[i+2]
        d += ' C' + ' '.join(f'{x:.1f},{y:.1f}' for x, y in ((b[0]+(c[0]-a[0])/6, b[1]+(c[1]-a[1])/6), (c[0]-(e[0]-b[0])/6, c[1]-(e[1]-b[1])/6), c))
    return d
def flat(pts, step=5):
    o = []
    for a, b in zip(pts, pts[1:]):
        n = max(1, int(math.dist(a, b) / step)); o += [(a[0]+(b[0]-a[0])*i/n, a[1]+(b[1]-a[1])*i/n) for i in range(n)]
    return o + [pts[-1]]
def simplify(p, e):
    if len(p) < 3: return p
    a, b = p[0], p[-1]; L = math.dist(a, b) or 1e-9
    ds = [abs((b[0]-a[0])*(a[1]-q[1]) - (a[0]-q[0])*(b[1]-a[1])) / L if L > 1e-6 else math.dist(a, q) for q in p[1:-1]]
    i = max(range(len(ds)), key=ds.__getitem__)
    return [a, b] if ds[i] < e else simplify(p[:i+2], e)[:-1] + simplify(p[i+1:], e)
def width(s, fs): return sum(fs * (.92 if ord(c) > 0x2e80 else .36 if c in '·()' else .58) for c in s)

def place(pos, big, lines, label, prefer):
    """이름표를 선·점·다른 이름과 겹치지 않는 자리에 놓는다. prefer 로 자리를 못 박을 수 있다."""
    dense = [q for l in lines for q in flat(l)]; done = {}; boxes = []
    order = sorted(pos, key=lambda n: (n not in prefer, n not in big, -len(label(n))))
    for n in order:
        x, y = pos[n]; fs = 12.5 if n in big else 10.5; w = width(label(n), fs); g = 10 if n in big else 8.5; best = None
        for k, (dx, dy, an, cost) in {'r': (g, fs*.36, 'start', 0), 'l': (-g, fs*.36, 'end', .3), 't': (0, -g-1.5, 'middle', .2), 'b': (0, g+fs*.86, 'middle', .2),
               'tr': (g*.75, -g*.75, 'start', .5), 'br': (g*.75, g*.75+fs*.7, 'start', .5), 'tl': (-g*.75, -g*.75, 'end', .6), 'bl': (-g*.75, g*.75+fs*.7, 'end', .6)}.items():
            if n in prefer and k != prefer[n]: continue
            tx, ty = x+dx, y+dy; x0 = tx if an == 'start' else tx-w if an == 'end' else tx-w/2; B = (x0-1, ty-fs*.82, x0+w+1, ty+fs*.2)
            hit = sum(B[0]-3 < q[0] < B[2]+3 and B[1]-3 < q[1] < B[3]+3 for q in dense)
            pts = sum(B[0]-5 < p[0] < B[2]+5 and B[1]-5 < p[1] < B[3]+5 for m, p in pos.items() if m != n)
            lap = sum(max(0, min(B[2], b[2])-max(B[0], b[0])) * max(0, min(B[3], b[3])-max(B[1], b[1])) for b in boxes)
            c = cost + hit*.8 + pts*8 + lap*.6
            if best is None or c < best[0]: best = (c, tx, ty, an, B)
        if best[0] > 5: print('  이름표 확인:', label(n), round(best[0], 1))
        boxes.append(best[4]); done[n] = (best[1], best[2], best[3], fs)
    return done, boxes

def svg(pos, st, pl, rivers, curves, lines, label, prefer={}, rail_w=6):
    """st: 이미 다니는 노선 [(번호, 색, 길들, 역들)], pl: 공사 중 [(키, 색, 길들, 역들)]"""
    on = {}
    for i, c, _, names, *_x in st:
        for n in names: on.setdefault(n, []).append((i, c))
    plan = {}
    for k, c, _, names, *_x in pl:
        for n in names: plan.setdefault(n, []).append((k, c))
    big = {n for n in pos if len({c for _, c in on.get(n, []) + plan.get(n, [])}) > 1 or n in BIG}
    T, boxes = place(pos, big, lines, label, prefer); e = html.escape
    txt = lambda n, cls: f'<text class="{cls}" data-n="{e(n)}" x="{T[n][0]:.1f}" y="{T[n][1]:.1f}" text-anchor="{T[n][2]}">{e(label(n))}</text>'
    xs = [b[0] for b in boxes] + [b[2] for b in boxes] + [p[0] for p in pos.values()]; ys = [b[1] for b in boxes] + [b[3] for b in boxes] + [p[1] for p in pos.values()]
    x0, y0, x1, y1 = min(xs)-40, min(ys)-40, max(xs)+40, max(ys)+40
    o = [f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{x0:.0f} {y0:.0f} {x1-x0:.0f} {y1-y0:.0f}">']
    o += [f'<path class="rv" style="stroke-width:{w}" d="{d}"/>' for w, d in rivers]
    o += ['<g class="ln">'] + [f'<path data-l="{i}" stroke="{c}" stroke-width="{rail_w}" d="{d}"/>' for i, c, ds, *_x in st for d in ds] + [f'<path class="soon" data-open="{x[4][0]}" data-l="{x[0]}" stroke="{x[1]}" stroke-width="{rail_w}" d="{d}"/>' for x in st if len(x) > 4 for d in x[4][1]] + ['</g>', '<g id="pl" class="pl">']
    for k, c, ds, names, *op in pl: o += [f'<g data-p="{k}"' + (f' data-open="{op[0]}"' if op else '') + '>'] + [f'<path stroke="{c}" d="{d}"/>' for d in ds] + ['</g>']
    o += ['</g>', '<g class="st">']
    for n, (x, y) in pos.items():
        if n in on: o.append(f'<circle cx="{x:.1f}" cy="{y:.1f}" r="{5.6 if n in big else 4}" stroke="{"#1d1d1b" if n in big else on[n][0][1]}" data-n="{e(n)}" data-l="{" ".join(str(i) for i, _ in on[n])}" data-ps="{" ".join(k for k, _ in plan.get(n, []))}"/>')
        else: o.append(f'<circle cx="{x:.1f}" cy="{y:.1f}" r="{5.6 if n in big else 3.6}" stroke="{"#1d1d1b" if n in big else plan[n][0][1]}" data-n="{e(n)}" data-l="" data-ps="{" ".join(k for k, _ in plan[n])}"/>')
    o += ['</g>', '<g class="lbl">'] + [txt(n, 'i' if n in big else 'r') for n in pos] + ['</g></svg>']
    return '\n'.join(o)

def chain(names, loop=False):
    m = len(names); return {n: ([names[i-1]] if i or loop else [], [names[(i+1) % m]] if i < m-1 or loop else []) for i, n in enumerate(names)}

def proj(lat0, lon0, k):
    c = math.cos(math.radians(lat0)); return lambda lat, lon: ((lon-lon0)*c*111.32*k, -(lat-lat0)*111.32*k)
def snap(p, line):
    return min(line, key=lambda q: math.dist(p, q))
def ways(f, P, ok, eps=1.2):
    out = []
    for w in jl(f):
        if ok(w['tags']): out.append((w, [P(g['lat'], g['lon']) for g in w['geometry']]))
    return out
def dline(p, e=1.2): return 'M' + ' L'.join(f'{x:.1f},{y:.1f}' for x, y in simplify(p, e))

def write(city, meta, signs, hj, sub, tt, sch, geo):
    d = OUT / city; d.mkdir(exist_ok=True)
    for f, o in (('meta', meta), ('signs', signs), ('hanja', hj), ('subname', sub), ('tt', tt)): (d / f'{f}.json').write_text(J(o), encoding='utf-8')
    (d / 'schem.svg').write_text(sch, encoding='utf-8'); (d / 'geo.svg').write_text(geo, encoding='utf-8')
    print(city, len(signs), '역', {l: sum(any(s['l'] == l for s in v) for v in signs.values()) for l in dict.fromkeys(s['l'] for v in signs.values() for s in v)})

def railway(kl):
    """실제 선로 조각들을 그래프로 이어, 두 점 사이를 선로를 따라 가는 함수를 돌려준다"""
    key = lambda q: (round(q[0], 1), round(q[1], 1)); adj = {}; ends = {key(q) for l in kl for q in (l[0], l[-1])}; kl = [flat(l, 6) for l in kl]
    for l in kl:
        for a, b in zip(l, l[1:]): adj.setdefault(key(a), []).append((key(b), math.dist(a, b))); adj.setdefault(key(b), []).append((key(a), math.dist(a, b)))
    nodes = list(adj)
    for a in ends:  # 끊긴 조각 사이(역 구내 등 30m 안쪽)는 건너뛸 수 있게 한다
        for b in nodes:
            if a != b and abs(a[0]-b[0]) < 6 and abs(a[1]-b[1]) < 6: w = 3 * math.dist(a, b) + 3; adj[a].append((b, w)); adj[b].append((a, w))
    def follow(a, b):
        s, t = snap(a, nodes), snap(b, nodes); D = {s: 0}; pv = {}; h = [(0, s)]
        while h:
            x, u = heapq.heappop(h)
            if u == t: break
            if x > D[u]: continue
            for v, w in adj[u]:
                if x + w < D.get(v, 1e18): D[v] = x + w; pv[v] = u; heapq.heappush(h, (x + w, v))
        if t not in D or D[t] > 1.8 * math.dist(a, b): print('  선로를 못 찾아 곧게 이음', round(D.get(t, -1)), round(math.dist(a, b))); return []
        o = [t]
        while o[-1] != s: o.append(pv[o[-1]])
        return o[::-1][1:-1]
    return follow
