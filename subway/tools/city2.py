"""부산권·대구권·전북권 노선도 자료를 만든다.   python3 subway/tools/city2.py <원자료 폴더>

원자료: 위키백과 노선 문서의 역 목록(w_*.txt), OpenStreetMap(Overpass) 역 좌표·선로 json.
역 시각표는 공식 자료를 받을 수 있었던 부산김해경전철만 있다.
"""
import re, math
from citylib import *

# ── 역 목록 읽기 ──
def clean(s):
    s = re.sub(r'<ref[^>]*/>|<ref.*?</ref>|<!--.*?-->|<del>|</del>|\'\'+', '', s, flags=re.S); s = re.sub(r'\{\{[^}]*\}\}', '', s)
    s = re.sub(r'<small>|</small>|<br ?/?>', '', s); return re.sub(r'\[\[(?:[^|\]]*\|)?([^\]]*)\]\]', r'\1', s).strip()
def table(f, pat, cols):
    t = (RAW / f'w_{f}.txt').read_text(encoding='utf-8'); t = t[t.index('역 목록'):]; out = []
    for r in re.split(r'\n\|-[^\n]*', t):
        c = []
        for l in r.split('\n'):
            if l[:1] in '|!' and l[:2] not in ('|}', '|+'):
                l = re.sub(r'<ref.*?</ref>', '', l[1:])
                m = re.match(r'^[^\[\{|]*(?:style|rowspan|colspan|align|width)=[^|]*\|(?!\|)(.*)$', l); c.append(clean(m.group(1) if m else l))
        i = next((i for i, x in enumerate(c) if re.fullmatch(pat, x)), None)
        if i is None: continue
        g = [c[i + k] if i + k < len(c) else '' for k in cols]; m = re.match(r'^(.*?)\((.*)\)[^)]*$', g[1]); n, s = (m.group(1), m.group(2)) if m else (g[1], '')
        out.append([g[0], n.strip(), re.sub(r'\(.*', '', g[2]).strip(), re.sub(r'\(.*', '', g[3]).strip(), s.strip()])
    return out
HAN = lambda h, n: '' if h == n else h

class City:
    def __init__(s): s.signs, s.hj, s.sub, s.names = {}, {}, {}, {}
    def line(s, l, c, op, rows, key={}, **plan):
        """key: {역명: 다른 역과 헷갈리지 않게 쓰는 키}. rows 의 역명은 그 노선의 정식 이름"""
        ks = [key.get(r[1], r[1]) for r in rows]; ch = chain(ks); s.names[l] = ks
        for (no, n, en, h, sb), k in zip(rows, ks):
            e = dict(l=l, c=c, op=op, no=no, prev=ch[k][0], next=ch[k][1], en=en); e.update(plan); s.signs.setdefault(k, []).append(e)
            if HAN(h, n) and not s.hj.get(k): s.hj[k] = h
            if sb: s.sub.setdefault(k, {})[l] = sb
    def fix(s, k, l, **kw):
        for e in s.signs[k]:
            if e['l'] == l: e.update(kw)
def put(S, names, pts):
    assert len(names) == len(pts), (len(names), len(pts), names); S.update({n: p for n, p in zip(names, pts)})
def osm(f, P):
    o = {}
    for e in jl(f):
        t = e['tags']
        if t.get('railway') == 'station': o.setdefault(t['name'], []).append((t.get('station') or 'train', P(e['lat'], e['lon'])))
    return o
def pick(o, n, kinds): return next(p for k in kinds for s, p in o[n] if s == k)
OPEN = '2026-12-31'
NOTE = '역 목록: <a href="https://ko.wikipedia.org/">위키백과</a> · 역 위치: <a href="https://www.openstreetmap.org/copyright">© OpenStreetMap 기여자</a>'

# ── 부산 ──
def busan():
    X = City(); C = {'1호선': '#F06A00', '2호선': '#81BF48', '3호선': '#BB8C00', '4호선': '#217DCB', 'B': '#8652A1', 'K': '#003DA5', 'Y': '#59C3B8', '5': '#F14C53'}
    r = {i: table(f'부산_도시철도_{i}호선', r'\d{3}', (0, 1, 2, 4, 0)) for i in (1, 2)}; r.update({i: table(f'부산_도시철도_{i}호선', r'\d{3}', (0, 1, 2, 4, 0)) for i in (3, 4)})
    bg = table('부산-김해_경전철', r'\d{1,2}', (0, 1, 2, 3, 0)); dh = table('동해선_광역전철', r'K\d{3}', (0, 1, 2, 3, 0)); ys = table('양산_도시철도', r'\d{3}', (0, 1, 2, 3, 0)); l5 = table('부산_도시철도_5호선', r'50\d', (0, 1, 2, 3, 0))
    assert [len(v) for v in r.values()] == [40, 44, 17, 14] and (len(bg), len(dh), len(ys), len(l5)) == (21, 24, 7, 7), ([len(v) for v in r.values()], len(bg), len(dh), len(ys), len(l5))
    for v in r[2]:
        if v[1] == '양산': v[4] = ''       # 2026-12-31 '양산역(시청)' → '양산역'
    for v in r[1]:
        if v[1] == '부산진': v[4] = '해양수산부·동구청'  # 2025-12 개정
    key = {'동래': '동래(동해선)', '좌천': '좌천(동해선)'}
    for i in r: X.line(f'{i}호선', C[f'{i}호선'], 'etc', r[i])
    X.line('부산김해경전철', C['B'], 'etc', bg); X.line('동해선', C['K'], 'kr', dh, key)
    X.line('양산선', C['Y'], 'etc', ys, plan='2026.12.31', open=OPEN, k='pYS'); X.line('5호선', C['5'], 'etc', l5, plan='2029', k='pB5')
    X.fix('양산중앙', '2호선', plan='2026.12.31', open=OPEN); X.fix('북울산', '동해선', plan='2026.12.31', open=OPEN); X.sub.setdefault('양산중앙', {})['2호선'] = '종합운동장'; X.fix('양산중앙', '2호선', en='Yangsan Jungang')
    n1, n2, n3, n4 = (X.names[f'{i}호선'] for i in (1, 2, 3, 4)); nb, nk, ny, n5 = (X.names[k] for k in ('부산김해경전철', '동해선', '양산선', '5호선'))
    S = {}; W = lambda y, xs: [(x, y) for x in xs]; V = lambda x, ys_: [(x, y) for y in ys_]
    put(S, n1, V(-620, (830, 780, 730, 680, 630, 580, 530)) + W(460, (-550, -485, -430, -375, -315, -255, -195, -135, -75)) + V(0, (405, 355, 305, 255, 205, 155, 105, 55, 0, -60, -120, -180, -250, -330, -430, -490, -540, -590, -640, -690, -740, -790, -840, -900)))
    put(S, n2, W(-90, (1240, 1170, 1100, 1020, 920, 820, 735)) + [(650, -50), (610, -10), (570, 30), (530, 70)] + W(100, (450, 370, 310, 250, 190)) + [(135, 45), (62, 0)] + W(0, (0, -60, -115, -170, -225, -280, -335, -400)) + V(-480, (-90, -150, -200, -250, -300, -350, -430, -490, -540, -590, -640, -690, -740, -800, -850, -900, -950, -1020)))
    put(S, n3, [S['수영'], (490, -250), (330, -250), (170, -250), S['연산'], (-85, -250), (-165, -285), (-200, -355), (-200, -430), (-270, -430), (-335, -430), (-400, -430), S['덕천'], (-560, -430), (-640, -430), (-720, -430), (-800, -430)])
    put(S, n4, [S['미남'], S['동래'], (70, -430), (130, -430), (200, -430), (270, -430), (330, -430), (390, -430), (480, -430), (570, -480), (620, -530), (670, -580), (720, -630), (770, -680)])
    put(S, nb, [S['사상'], (-560, -90), (-670, -90)] + V(-800, (-185, -255, -330)) + [S['대저']] + V(-800, (-490, -545, -600)) + W(-690, (-900, -965, -1030, -1095, -1160, -1225)) + V(-1300, (-760, -815, -870, -925, -980)))
    put(S, nk, [S['부전'], (-85, -170), S['거제'], S['교대'], (140, -370), (230, -370), (330, -370), (560, -370), (790, -220), S['벡스코']] + V(1010, (-230, -285, -335, -390, -445, -500, -555, -610, -665, -720, -775, -830, -890, -960)))
    put(S, ny, [S['노포'], (-90, -1020), (-190, -1020), (-330, -1020), S['양산중앙'], (-560, -1020), (-640, -1020)]); put(S, n5, [S['사상']] + V(-550, (40, 110, 180, 260, 360)) + [S['하단']])
    L1 = [S['다대포해수욕장'], S['신평'], S['하단'], (-55, 460), (0, 405), S['노포']]
    L2 = [S['장산'], (690, -90), (500, 100), (190, 100), (90, 0), (-420, 0), (-480, -60), S['양산']]
    L3 = [S['수영'], (650, -170), (570, -250), (-130, -250), (-200, -320), S['미남'], S['대저']]; L4 = [S['미남'], (520, -430), S['안평']]
    LB = [S['사상'], (-730, -90), (-800, -160), (-800, -640), (-850, -690), (-1260, -690), (-1300, -730), S['가야대']]
    LK = [S['부전'], (-85, -145), S['거제'], S['교대'], (40, -370), (640, -370), S['벡스코'], (1010, -180), S['태화강']]
    LY = [S['노포'], (0, -980), (-40, -1020), S['북정']]; L5 = [S['사상'], (-550, -20), S['하단']]; e2 = [S['양산'], S['양산중앙']]; ek = [S['태화강'], S['북울산']]
    at = {tuple(v) for v in S.values()}; G = lambda *p: [rounded(x, 26, at) for x in p]
    rivers = [(40, spline([(-900, -1500), (-760, -1050), (-640, -750), (-600, -430), (-612, -90), (-680, 250), (-760, 550), (-850, 1100)])), (14, spline([(330, -800), (420, -560), (435, -430), (450, -370), (560, -310), (690, -250), (778, -90), (790, 20)]))]
    order = list(dict.fromkeys(n1 + n2 + n3 + n4 + nb + nk + ny + n5)); sg = X.signs; lab = lambda n: re.sub(r'\(동해선\)$', '', n)
    def st(p): return [(0, C['1호선'], p[0], n1), (1, C['2호선'], p[1], n2, (OPEN, p[7])), (2, C['3호선'], p[2], n3), (3, C['4호선'], p[3], n4), (4, C['B'], p[4], nb), (5, C['K'], p[5], nk, (OPEN, p[8]))]
    pl = lambda p: [('pYS', C['Y'], p[6], ny, OPEN), ('pB5', C['5'], p[9], n5)]
    P_ = [G(x) for x in (L1, L2, L3, L4, LB, LK, LY, e2, ek, L5)]
    pre = {'서면': 'tr', '연산': 'br', '교대': 'l', '거제': 'bl', '부전': 'r', '동래': 'tl', '미남': 'tl', '덕천': 'tr', '사상': 'r', '하단': 'tl', '수영': 'r', '벡스코': 'b', '대저': 'bl', '노포': 'r', '양산중앙': 't', '경성대·부경대': 'b', '거제해맞이': 'l'}
    sch = svg({n: S[n] for n in order}, st(P_), pl(P_), rivers, [], [L1, L2, L3, L4, LB, LK, LY, L5, e2, ek], lab, pre)
    # 지형
    P = proj(35.17, 129.06, 75); o = osm('n_bs.json', P); pt = {}
    for n in dict.fromkeys(n1 + n2 + n3 + n4 + nb):
        if n != '양산중앙': pt[n] = pick(o, n, ('subway', 'light_rail'))
    for n, k in zip([v[1] for v in dh], nk):
        if k not in pt and k != '북울산': pt[k] = pick(o, n, ('train',))
    for n, la, lo in (('북울산', 35.6147, 129.3718), ('사송', 35.3035, 129.0788), ('내송', 35.3154, 129.0658), ('양산시청', 35.335, 129.0356), ('양산중앙', 35.3438, 129.0338), ('신기', 35.3533, 129.0381), ('북정', 35.3615, 129.0412)): pt[n] = P(la, lo)
    g5 = next([P(g['lat'], g['lon']) for g in e['geometry']] for e in jl('g_bs.json') if e['id'] == 629397246); L = sum(math.dist(a, b) for a, b in zip(g5, g5[1:])); D = flat(g5, 2)
    for n, km in zip(n5[1:-1], (1.3, 2.0, 2.8, 4.0, 5.9)): pt[n] = D[min(len(D)-1, round(km / 6.9 * len(D)))]  # 거리는 근사
    kl = [l for _, l in ways('h_bs.json', P, lambda t: '동해' in t['name'])]; f = railway(kl); kp = [pt[n] for n in nk[:-1]]; gk = [kp[0]]
    for a, b in zip(kp, kp[1:]): gk += f(a, b) + [b]
    gk = simplify(gk, 1.5); g = [[pt[n] for n in x] for x in (n1, n2[:-1], n3, n4, nb)]; gy = [pt[n] for n in ny]; ge2, gek = [pt['양산'], pt['양산중앙']], [pt['태화강'], pt['북울산']]
    P_ = [[spline(x)] for x in g] + [[dline(gk, .1)], [spline(gy)], [dline(ge2)], [dline(gek)], [dline(g5)]]
    RW = {'낙동강': 30, '서낙동강': 14, '수영강': 9, '온천천': 6, '양산천': 9}
    rv = [(RW[e['tags']['name']], dline(l, 2)) for e, l in ways('r_bs.json', P, lambda t: t['name'] in RW)]
    geo = svg({n: pt[n] for n in order}, st(P_), pl(P_), rv, [], g + [gk, gy, simplify(g5, 1), ge2, gek], lab)
    up = '05:00 05:01 05:04 05:06 05:08 05:11 05:14 05:16 05:18 05:19 05:21 05:22 05:24 05:26 05:27 05:29 05:31 05:32 05:34 05:37|23:41 23:42 23:45 23:47 23:50 23:53 23:55 23:57 23:59 00:01 00:02 00:04 00:06 00:08 00:09 00:11 00:12 00:14 00:16 00:19'.split('|')
    dn = '05:38 05:35 05:33 05:30 05:28 05:25 05:23 05:21 05:19 05:18 05:16 05:14 05:13 05:11 05:09 05:08 05:06 05:04 05:01 05:00|00:14 00:11 00:09 00:07 00:04 00:01 00:00 23:58 23:56 23:54 23:53 23:51 23:49 23:48 23:46 23:44 23:43 23:41 23:38 23:36'.split('|')
    tt = {n: {'부산김해경전철': {'wk': {}}} for n in nb}
    for names, t, dest, d in ((nb[:-1], up, '가야대', 'dn'), (nb[1:], dn, '사상', 'up')):
        a, b = (x.split() for x in t); assert len(a) == len(b) == len(names) == 20
        for n, x, y in zip(names, a, b): tt[n]['부산김해경전철']['wk'][d] = [[x, dest], [y, dest]]
    write('bs', {'title': '부산권 전철 노선도', 'n': 8, 'lines': [[l, C[l]] for l in ('1호선', '2호선', '3호선', '4호선')] + [['부산김해경전철', C['B']], ['동해선', C['K']]], 'planned': [['pYS', '양산선', C['Y'], '12.31', OPEN], ['pB5', '5호선 사상~하단', C['5'], '2029']],
      'home': [0, -120], 'homeg': [0, 0], 'note': NOTE + ' · 시각표: 부산김해경전철', 'lname': {'동해선|동래(동해선)': '동래', '동해선|좌천(동해선)': '좌천'}}, sg, X.hj, X.sub, tt, sch, geo)

# ── 대구 ──
def daegu():
    X = City(); C = {'1호선': '#D93F5C', '2호선': '#00AA80', '3호선': '#FFB100', 'K': '#0054A6'}
    r = {i: table(f'대구_도시철도_{i}호선', r'\d{3}', (0, 1, 2, 3, 0)) for i in (1, 2, 3)}; dk = [v for v in table('대경선', r'K\d{3}', (0, 1, 2, 3, 0)) if not v[1].startswith(('왜관공단', '원대'))]
    assert [len(v) for v in r.values()] == [35, 29, 30] and len(dk) == 8, ([len(v) for v in r.values()], dk)
    for i in r: X.line(f'{i}호선', C[f'{i}호선'], 'etc', r[i])
    X.line('대경선', C['K'], 'kr', dk, {'대구': '대구역', '동대구': '동대구역'}); n1, n2, n3, nk = (X.names[l] for l in ('1호선', '2호선', '3호선', '대경선')); X.hj.update({'대경선|대구역': '大邱', '대경선|동대구역': '東大邱'})
    S = {}; W = lambda y, xs: [(x, y) for x in xs]; V = lambda x, ys_: [(x, y) for y in ys_]
    put(S, n1, [(-710, 510), (-670, 470), (-630, 430), (-590, 390), (-550, 350), (-510, 310), (-470, 270), (-430, 230)] + W(200, (-360, -290, -230, -170, -110)) + [(-45, 155), (0, 90), (0, 0), (0, -75), (0, -200)] + W(-250, (90, 180, 280, 350, 415, 480, 540, 600, 660, 720, 780, 840, 900, 960, 1035)) + [(1120, -290), (1180, -350)])
    put(S, n2, [(-850, -150), (-825, -75), (-785, -35)] + W(0, (-715, -655, -590, -520, -460, -400, -340, -280, -220, -160, -90, 0, 80, 150, 220, 290, 360, 430, 495, 580, 650, 710, 770, 830, 890, 950)))
    put(S, n3, V(-430, (-840, -790, -740, -690, -640, -590, -540, -490, -440, -390)) + W(-330, (-355, -290, -225, -160)) + V(-90, (-260, -140, -70, 0)) + [(-45, 45), S['명덕']] + W(90, (70, 140, 210, 280)) + V(340, (170, 225, 280)) + [(385, 335), (425, 375), (465, 415)])
    put(S, nk, V(-560, (-750, -640, -530, -400)) + [(-250, -200), S['대구역'], S['동대구역'], (800, 170)])
    L1 = [S['설화명곡'], (-400, 200), (-90, 200), (0, 110), S['대구역'], (50, -250), (1080, -250), S['하양']]; L2 = [S['문양'], (-850, -100), (-750, 0), S['영남대']]
    L3 = [S['칠곡경대병원'], (-430, -370), (-390, -330), (-130, -330), (-90, -290), S['청라언덕'], S['명덕'], (290, 90), (340, 140), (340, 290), S['용지']]
    LK = [S['구미'], (-560, -260), (-500, -200), (230, -200), S['동대구역'], (700, 170), S['경산']]
    at = {tuple(v) for v in S.values()}; G = lambda *p: [rounded(x, 26, at) for x in p]
    rivers = [(24, spline([(1500, -120), (900, -170), (560, -175), (447, -250), (380, -340), (150, -420), (-150, -430), (-395, -345), (-620, -260), (-720, -130), (-752, 0), (-830, 130)])),
              (36, spline([(-640, -1200), (-720, -800), (-800, -500), (-960, -250), (-930, 0), (-820, 180), (-850, 420), (-950, 800)])), (12, spline([(240, 700), (160, 400), (105, 90), (115, 0), (135, -250), (140, -420)]))]
    order = list(dict.fromkeys(n1 + n2 + n3 + nk)); lab = lambda n: n
    st = lambda p: [(i, c, p[i], n) for i, (c, n) in enumerate(((C['1호선'], n1), (C['2호선'], n2), (C['3호선'], n3), (C['K'], nk)))]
    pre = {'반월당': 'tr', '청라언덕': 'tl', '명덕': 'br', '대구역': 'bl', '동대구역': 't'}
    sch = svg({n: S[n] for n in order}, st([G(x) for x in (L1, L2, L3, LK)]), [], rivers, [], [L1, L2, L3, LK], lab, pre)
    P = proj(35.8655, 128.5934, 90); o = osm('n_dg.json', P); pt = {}
    al = {'동대구역': '동대구'}
    for n in dict.fromkeys(n1 + n2 + n3): pt[n] = pick(o, al.get(n, n), ('subway', 'monorail'))
    for n in nk:
        if n not in pt: pt[n] = pick(o, n, ('train',))
    kl = [l for _, l in ways('h_dg.json', P, lambda t: '경부' in t['name'] and '고속' not in t['name'])]; f = railway(kl); kp = [pt[n] for n in nk]; gk = [kp[0]]
    for a, b in zip(kp, kp[1:]): gk += f(a, b) + [b]
    gk = simplify(gk, 1.5); g = [[pt[n] for n in x] for x in (n1, n2, n3)]; RW = {'낙동강': 34, '금호강': 20, '신천': 9}
    rv = [(RW[e['tags']['name']], dline(l, 2)) for e, l in ways('r_dg.json', P, lambda t: t['name'] in RW)] if (RAW / 'r_dg.json').exists() else []
    geo = svg({n: pt[n] for n in order}, st([[spline(x)] for x in g] + [[dline(gk, .1)]]), [], rv, [], g + [gk], lab)
    write('dg', {'title': '대구권 전철 노선도', 'n': 4, 'lines': [[l, C[l]] for l in ('1호선', '2호선', '3호선')] + [['대경선', C['K']]], 'planned': [], 'home': [0, 0], 'homeg': [0, 0], 'note': NOTE, 'lname': {'대경선|대구역': '대구', '대경선|동대구역': '동대구'}}, X.signs, X.hj, X.sub, {}, sch, geo)

# ── 전북 ── 제5차 국가철도망 구축계획(안)의 전북권 광역철도. 색은 임시, 역명판은 서울교통공사 양식(사용자 지정)
def jeonbuk():
    X = City(); c = '#BFAF9A'; L = '전북권 광역철도'
    one = [('', '군산', 'Gunsan', '群山', ''), ('', '대야', 'Daeya', '大野', ''), ('', '익산', 'Iksan', '益山', ''), ('', '동익산', 'Dongiksan', '東益山', ''), ('', '삼례', 'Samnye', '參禮', ''), ('', '동산', 'Dongsan', '東山', ''), ('', '전주', 'Jeonju', '全州', '')]
    two = [('', '수변도시', 'Subyeondosi', '水邊都市', '새만금신항'), ('', '공항', 'Airport', '空港', '군산공항'), ('', '남군산', 'Namgunsan', '南群山', '')]
    X.line(L, c, 'sm', one, plan='계획', k='pJ1'); X.line(L, c, 'sm', two, plan='계획', k='pJ2')
    X.fix('남군산', L, next=['대야']); X.fix('대야', L, prev=['군산', '남군산'])
    n1 = [v[1] for v in one]; n2 = [v[1] for v in two] + ['대야']
    S = {'군산': (-430, -150), '대야': (-230, 0), '익산': (0, 0), '동익산': (110, 50), '삼례': (230, 100), '동산': (370, 170), '전주': (460, 260), '남군산': (-430, 0), '공항': (-620, 0), '수변도시': (-760, 170)}
    L1 = [S['군산'], (-280, 0), (60, 0), (160, 100), (300, 100), S['전주']]; L2 = [S['대야'], (-700, 0), (-760, 60), S['수변도시']]
    rivers = [(30, spline([(-100, -900), (-290, -420), (-430, -230), (-620, -190), (-1200, -200)])), (16, spline([(900, 40), (520, 90), (330, 130), (140, 230), (-160, 180), (-480, 230), (-1200, 330)]))]
    order = n1 + n2[:-1]; pre = {'대야': 'b', '익산': 't', '동익산': 'tr'}
    pl = lambda a, b: [('pJ1', c, a, n1), ('pJ2', c, b, n2)]
    sch = svg({n: S[n] for n in order}, [], pl([rounded(L1)], [rounded(L2)]), rivers, [], [L1, L2], lambda n: n, pre)
    P = proj(35.93, 126.90, 24); f = railway([l for _, l in ways('h_jb.json', P, lambda t: t['name'] in ('전라선', '장항선', '호남선', '군산항선'))])
    pt = {n: P(la, lo) for n, la, lo in (('군산', 35.9994, 126.7603), ('대야', 35.9449, 126.8243), ('익산', 35.9413, 126.9459), ('동익산', 35.9205, 126.9569), ('삼례', 35.9039, 127.0659), ('동산', 35.8754, 127.0884), ('전주', 35.8501, 127.1624),
        ('남군산', 35.9455, 126.7356), ('공항', 35.939, 126.592), ('수변도시', 35.8035, 126.523))}  # 2단계 역은 계획 노선도에서 잰 근사치
    def path(ns):
        o = [pt[ns[0]]]
        for a, b in zip(ns, ns[1:]): o += f(pt[a], pt[b]) + [pt[b]]
        return simplify(o, .5)
    g1 = path(n1); g2 = dline(path(['대야', '남군산']), .1) + spline([pt['남군산'], pt['공항'], P(35.838, 126.585), pt['수변도시']])
    RW = {'금강': 26, '만경강': 14, '전주천': 6}; rv = [(RW[e['tags']['name']], dline(l, 1.5)) for e, l in ways('r_jb.json', P, lambda t: t['name'] in RW)] if (RAW / 'r_jb.json').exists() else []
    geo = svg({n: pt[n] for n in order}, [], pl([dline(g1, .1)], [g2]), rv, [], [g1, [pt['대야'], pt['남군산'], pt['공항'], pt['수변도시']]], lambda n: n)
    write('jb', {'title': '전북권 광역철도 노선도', 'n': 1, 'lines': [], 'planned': [['pJ1', L + ' 1단계', c, '계획 2033'], ['pJ2', '2단계', c, '계획 2036']], 'home': [-150, 30], 'homeg': [0, 0],
      'note': '제5차 국가철도망 구축계획(안) · 역 위치: <a href="https://www.openstreetmap.org/copyright">© OpenStreetMap 기여자</a>'}, X.signs, X.hj, X.sub, {}, sch, geo)

busan(); daegu(); jeonbuk()
