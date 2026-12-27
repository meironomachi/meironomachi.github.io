"""수도권 노선도의 개통 예정 노선: 역 차례(CHAIN)를 signs.json·meta.json·geo.svg에 넣고, 도식(schem.svg)의 선을 가로·세로·45도 선으로 놓는다. 다시 돌려도 결과가 같다.
기존 노선과 같은 길을 가는 구간은 그 선 옆에 나란히 두고, 겹치는 역 이름은 비켜 놓는다. CTX는 ctx.py가 맡는다.
실행: python3 subway/tools/plan.py   (shapely 필요)"""
import json, re
from shapely.geometry import LineString, Point
from shapely.ops import substring
from ctx import rd, wr, flat, leg, pos, GAP

# 새로 넣거나 역 이름을 바꾼 노선: 이름, 색, 개통, 역 차례, 새 역의 대강 위치(위도, 경도)
CHAIN = {
 'pIDT': ('동탄인덕원선', '#4E897D', '2028 이후', '인덕원 안양농수산물시장 호계 오전 고천 파장 수원야구장 수원월드컵경기장 아주대입구 원천 흥덕 영통 서천 나노시티 능동 메타 동탄'.split(),
   {'안양농수산물시장': (37.3868,126.9686), '호계': (37.3718,126.9597), '오전': (37.3558,126.9647), '고천': (37.3398,126.9697), '파장': (37.3198,126.9877), '수원야구장': (37.2998,127.0056),
    '수원월드컵경기장': (37.2880,127.0330), '아주대입구': (37.2798,127.0435), '원천': (37.2745,127.0580), '흥덕': (37.2700,127.0730), '서천': (37.2375,127.0740), '나노시티': (37.2240,127.0690),
    '능동': (37.2110,127.0640), '메타': (37.2035,127.0740)}),
 'pWP': ('경강선 월곶 연장', '#003DA5', '2029 이후', '월곶 장곡 시흥시청 광명 만안 안양 안양운동장 인덕원 청계 서판교 판교'.split(), {'장곡': '101정거장', '만안': '103정거장', '안양운동장': (37.4050,126.9470), '청계': (37.3945,127.0070), '서판교': (37.3925,127.0790)}),
 'pDB': ('동북선', '#941E34', '2027', '왕십리 동명초교 제기동 고려대 종암우체국 종암경찰서 미아사거리 장위 북서울꿈의숲 우이천 월계 하계 서울시립과학관 은행사거리 불암산 상계'.split(),
   {**{n: n for n in '동명초교 종암우체국 종암경찰서 장위 북서울꿈의숲 우이천'.split()}, '서울시립과학관': (37.6425,127.0765), '은행사거리': (37.6497,127.0778), '불암산': (37.6558,127.0775)}),   # 불암산은 4호선 불암산역과 이름만 같다
 'pSHN': ('서해선 운정 연장', '#8FC31F', '2028', '운정 야당 탄현 일산'.split(), {}),
 'pSHS': ('서해선 서화성 연장', '#8FC31F', '2027', '원시 국제테마파크 서화성'.split(), {'국제테마파크': (37.2620,126.7480), '서화성': (37.2205,126.7490)}),
 'pL1': ('1호선 동탄 연장', '#0052A4', '2029', '서동탄 동탄'.split(), {}),
 'pHM': ('신분당선 호매실 연장', '#D4003B', '2029', '광교중앙 수원월드컵경기장 수성중사거리 화서 구운 호매실'.split(), {'수성중사거리': (37.2935,127.0085), '구운': (37.2765,126.9740), '호매실': (37.2665,126.9560)}),
 'p9': ('9호선 4단계', '#BDB092', '2028', '중앙보훈병원 길동생태공원 한영외고 고덕 샘터공원'.split(), {'길동생태공원': '길동생태공원', '한영외고': '한영외고', '샘터공원': (37.5618,127.1642)}),
 'p9N': ('9호선 강동하남남양주선', '#BDB092', '2031', '샘터공원 신강일 신미사 지금 일패 왕숙 신월 내곡 풍양'.split(),
   {'신강일': (37.5665,127.1765), '신미사': (37.5720,127.1890), '지금': (37.6010,127.1690), '일패': (37.6075,127.1790), '왕숙': (37.6500,127.1610), '신월': (37.6690,127.1690),
    '내곡': (37.6860,127.1770), '풍양': (37.7030,127.1850)}),
}
# 새 역이 기존 노선에도 생기는 곳: 역명판에 적는다
AFTER = {'p9N': 'p9', 'pSHN': 'pSA', 'pSHS': 'pSA', 'pL1': 'pSBD', 'pHM': 'pSBD'}
TO = {('pDB', '불암산'): '4호선 불암산역과는 다른 역', ('p9N', '일패'): '경의·중앙선에도 역을 새로 지어 갈아탈 계획', ('p9N', '왕숙'): '경춘선에도 역을 새로 지어 갈아탈 계획', ('p9N', '풍양'): '4호선에도 역을 새로 지어 갈아탈 계획'}
# 위례선: 역번호·이름·영문 (108 위례역사공원에서 남위례 가는 지선이 갈린다). 역명판은 서울교통공사 양식
WR = [('101', '마천', 'Macheon'), ('102', '북위례', 'Bugwirye'), ('103', '위례솔', 'Wiryesol'), ('104', '덕수고등학교', 'Deoksu High School'), ('105', '위례호수공원', 'Wirye Lake Park'), ('106', '위례별', 'Wiryebyeol'),
      ('107', '위례중앙광장', 'Wirye Jungang Square'), ('108', '위례역사공원', 'Wirye History Park'), ('111', '위례스마트시티', 'Wirye Smart City'), ('112', '복정', 'Bokjeong')]
WR2 = [('109', '위례트램스퀘어', 'Wirye Tram Square'), ('110', '남위례', 'Namwirye')]
# 서해선 연장: 역번호가 알려진 역과 영문. vp·vn은 이음매 역의 역명판에만 쓰는 옆 역
SH = {'원시': ('S28', 'Wonsi'), '국제테마파크': ('S29', 'International Theme Park'), '서화성': ('S30', 'Seohwaseong'), '일산': ('S07', 'Ilsan'), '탄현': ('', 'Tanhyeon'), '야당': ('', 'Yadang'), '운정': ('', 'Unjeong')}
# 9호선 4단계·강동하남남양주선: 역명판은 서울교통공사 9호선 양식. 영문은 공식 표기가 나오기 전까지 쓰는 것
N9 = {'중앙보훈병원': 'VHS Medical Center', '길동생태공원': 'Gildong Ecological Park', '한영외고': 'Hanyoung Foreign Language High School', '고덕': 'Godeok', '샘터공원': 'Saemteo Park', '신강일': 'Singangil', '신미사': 'Sinmisa',
      '지금': 'Jigeum', '일패': 'Ilpae', '왕숙': 'Wangsuk', '신월': 'Sinwol', '내곡': 'Naegok', '풍양': 'Pungyang'}
# 신분당선 호매실 연장: 역명판은 신분당선 양식
HM = {'광교중앙': 'GwanggyoJungang', '수원월드컵경기장': 'Suwon World Cup Stadium', '수성중사거리': 'Suseong Middle School Intersection', '화서': 'Hwaseo', '구운': 'Guun', '호매실': 'Homaesil'}
# 동탄인덕원선·경강선 월곶 연장(월곶판교선)·신안산선 새 역의 영문(공식 표기가 나오기 전까지 쓰는 것). GTX-B·C, 1호선 동탄 연장과 두 노선은 한국철도공사가 운영하므로 역명판도 그 양식
IDT = {'안양농수산물시장': 'Anyang Agri-Marine Market', '호계': 'Hogye', '오전': 'Ojeon', '고천': 'Gocheon', '파장': 'Pajang', '수원야구장': 'Suwon Baseball Stadium', '아주대입구': 'Ajou Univ.', '원천': 'Woncheon',
       '흥덕': 'Heungdeok', '서천': 'Seocheon', '나노시티': 'Nano City', '능동': 'Neungdong', '메타': 'Meta',
       '장곡': 'Janggok', '만안': 'Manan', '안양운동장': 'Anyang Sports Complex', '청계': 'Cheonggye', '서판교': 'Seopangyo',
       '도림사거리': 'Dorimsageori', '대림삼거리': 'Daerimsamgeori', '신독산': 'Sindoksan', '시흥사거리': 'Siheungsageori', '목감': 'Mokgam', '성포': 'Seongpo', '호수': 'Hosu', '한양대에리카캠퍼스': 'Hanyang Univ. ERICA Campus', '매화': 'Maehwa'}
# 동북선 새 역의 영문(공식 표기가 나오기 전까지 쓰는 것). 역명판은 서울교통공사 양식
DB = {'동명초교': 'Dongmyeong Elementary School', '종암우체국': 'Jongam Post Office', '종암경찰서': 'Jongam Police Station', '장위': 'Jangwi', '북서울꿈의숲': 'Dream Forest', '우이천': 'Uicheon', '서울시립과학관': 'Seoul Science Center', '은행사거리': 'Eunhaengsageori'}
def js(f, fn):
    raw = rd(f); d = json.loads(raw); fn(d); wr(f, json.dumps(d, ensure_ascii=False, separators=(',', ':') if '": ' not in raw[:300] else None) + raw[len(raw.rstrip('\n')):])
def meta(d):
    P = d['planned']
    for k, (n, c, w, *_) in CHAIN.items():
        i = next((i for i, q in enumerate(P) if q[0] == k), None)
        if i is None: P.insert(next(i for i, q in enumerate(P) if q[0] == AFTER[k]) + 1, [k, n, c, w])
        else: P[i][1:4] = [n, c, w]
def signs(d):
    for n in list(d):
        d[n] = [e for e in d[n] if e.get('k') not in CHAIN and n != '왕숙']
        if not d[n]: del d[n]
    for k, (l, c, w, S, _) in CHAIN.items():
        for i, n in enumerate(S): d.setdefault(n, []).append(dict(l=l, c=c, op='etc', no='', prev=S[i-1:i], next=S[i+1:i+2], k=k, plan=w, **({'to': TO[k, n]} if (k, n) in TO else {})))
    for n, q in SH.items():
        for e in d[n]:
            if e.get('k') in ('pSHN', 'pSHS'): e.update(op='shr', no=q[0], en=q[1], **({'vp': ['시우']} if n == '원시' else {'vn': ['풍산']} if n == '일산' else {}))
    for n, en in N9.items():
        for e in d[n]:
            if e.get('k') in ('p9', 'p9N'): e.update(op='sm', en=en, **({'vp': ['둔촌오륜']} if n == '중앙보훈병원' else {'vp': ['고덕']} if (n, e['k']) == ('샘터공원', 'p9N') else {}))
            if e.get('k') == 'p9N': e.update(xp=['9호선 급행'], to=' · '.join(['신강일 방면은 급행열차만 운행' if n == '샘터공원' else '급행열차만 정차'] + [TO[x] for x in [('p9N', n)] if x in TO]))   # 일반열차는 샘터공원까지만
    for n, en in HM.items():
        next(e for e in d[n] if e.get('k') == 'pHM').update(op='sbd', en=en, **({'vp': ['상현']} if n == '광교중앙' else {}))
    M = [x[1] for x in WR]; B = ['위례역사공원'] + [x[1] for x in WR2]
    for no, n, en in WR + WR2:
        S = M if n in M else B; i = S.index(n)
        next(e for e in d[n] if e.get('k') == 'pWR').update(op='sm', no=no, en=en, prev=S[i-1:i], next=S[i+1:i+2] + ([B[1]] if n == B[0] else []))
    # 신안산선 지선은 원시에서 서해선과 선로를 함께 쓰며 서화성까지 간다
    d['송산'] = [e for e in d['송산'] if e.get('k') != 'pSA']; o = next(e for e in d['원시'] if e.get('k') == 'pSA'); S = ['원시', '국제테마파크', '서화성']; o['next'] = [S[1]]
    for i in (1, 2): d[S[i]] = [e for e in d[S[i]] if e.get('k') != 'pSA'] + [{**o, 'prev': [S[i-1]], 'next': S[i+1:i+2]}]
    # GTX-B는 별내와 평내호평 사이 왕숙에도 선다
    b = lambda n: next(e for e in d[n] if e.get('k') == 'pGTXB')
    b('별내')['next'] = ['왕숙']; b('평내호평')['prev'] = ['왕숙']
    # GTX-C가 서는 곳은 과천이 아니라 정부과천청사
    for e in [e for e in d['과천'] if e.get('k') == 'pGTXC']:
        d['과천'].remove(e); d['정부과천청사'].append(e)
        for n in ('양재', '인덕원'):
            for q in d[n]:
                if q.get('k') == 'pGTXC': q.update({w: ['정부과천청사' if x == '과천' else x for x in q[w]] for w in ('prev', 'next')})
    d['왕숙'] = [e for e in d['왕숙'] if e['k'] != 'pGTXB'] + [{**b('별내'), 'prev': ['별내'], 'next': ['평내호평']}]
    # 다른 노선에서 쓰는 영문을 따른다
    for n, L in d.items():
        for e in L:
            if e.get('k') in ('pGTXB', 'pGTXC', 'pIDT', 'pWP', 'pL1', 'pSA'): e.update(op='kr', en=IDT.get(n) or next(x['en'] for x in L if x.get('en') and x is not e), **({'no': 'P157-1', 'vp': ['병점']} if (n, e['k']) == ('서동탄', 'pL1') else {'no': 'K409', 'vn': ['성남']} if (n, e['k']) == ('판교', 'pWP') else {}))
            if e.get('k') == 'pDB': e.update(op='sm', en=DB.get(n) or next(x['en'] for x in L if x.get('en') and x is not e))
js('meta.json', meta); js('signs.json', signs)
# 지형: 역을 부드럽게 잇는다
g = rd('geo.svg'); (ax, ay), (bx, by) = pos(g, '서울'), pos(g, '천안')
ll = lambda la, lo: (ax + (lo - 126.9723) * (bx - ax) / (127.1467 - 126.9723), ay + (37.5547 - la) * (by - ay) / (37.5547 - 36.8101))
for k, (_, c, _, S, W) in CHAIN.items():
    old = re.search(r'<g data-p="%s">.*?</g>' % k, g, re.S); own = {}
    for n in S:
        if n in W: own[n] = ll(*W[n]) if isinstance(W[n], tuple) else pos(old[0], W[n] if W[n] in old[0] else n)
    P = [own.get(n) or pos(g, n) for n in S]; Q = [P[0]] + P + [P[-1]]; d = 'M%.1f,%.1f' % P[0]
    for a, b, e, f in zip(Q, Q[1:], Q[2:], Q[3:]): d += ' C%.1f,%.1f %.1f,%.1f %.1f,%.1f' % (b[0]+(e[0]-a[0])/6, b[1]+(e[1]-a[1])/6, e[0]-(f[0]-b[0])/6, e[1]-(f[1]-b[1])/6, *e)
    o = [f'<g data-p="{k}">', f'<path d="{d}" stroke="{c}"/>'] + [f'<circle cx="{x:.1f}" cy="{y:.1f}" r="3.4" stroke="{c}" data-n="{n}" data-pl="{k}"/>' for n, (x, y) in own.items()]
    o = '\n'.join(o + [f'<text x="{x+5.7:.1f}" y="{y+3.8:.1f}" text-anchor="start">{n}</text>' for n, (x, y) in own.items()] + ['</g>'])
    if old: g = g.replace(old[0], o)
    else: m = re.search(r'<g data-p="%s">.*?</g>\n' % AFTER[k], g, re.S); g = g[:m.end()] + o + '\n' + g[m.end():]
# 신안산선 지선(서해선 옆)
W = re.search(r'<g data-p="pSHS">\n<path d="([^"]*)"', g)[1]; W = re.sub(r'(-?[\d.]+),', lambda m: '%.1f,' % (float(m[1]) - 7), W)
q = re.search(r'<g data-p="pSA">.*?</g>', g, re.S)[0]; n = [l for l in q.split('\n') if '송산' not in l]; i = [i for i, l in enumerate(n) if '<path' in l]; assert len(i) == 3
n[i[2]] = f'<path d="{W}" stroke="#F04938"/>'; g = g.replace(q, '\n'.join(n))
# GTX-C는 과천이 아니라 정부과천청사를 지난다
(ax, ay), (bx, by) = pos(g, '과천'), pos(g, '정부과천청사')
def shift(m):
    v = [float(q) for q in re.findall(r'-?[\d.]+', m[0])]
    i = next((i for i in range(0, len(v), 2) if abs(v[i] - ax) + abs(v[i+1] - ay) < .3), None)
    if i is None: return m[0]
    for j in (i - 2, i, i + 2): v[j] += bx - ax; v[j+1] += by - ay
    return 'M%.1f,%.1f' % (v[0], v[1]) + ''.join(' C%.1f,%.1f %.1f,%.1f %.1f,%.1f' % tuple(v[k:k+6]) for k in range(2, len(v), 6))
q = re.search(r'<g data-p="pGTXC">.*?</g>', g, re.S)[0]; g = g.replace(q, re.sub(r'(?<= d=")[^"]*', shift, q))
# 개통 예정을 켰을 때만 환승역으로 보이는 역
PX = """탑석 인덕원 삼성 동탄 제기동 구로디지털단지 상계 미아사거리 영등포 광운대 월계 정부과천청사 석수 안양 의왕 화서 천안 광명 상록수 의정부 덕정
고덕 마천 고려대 하계 신풍 남위례 야당 운정 탄현 마석 평내호평 시흥시청 원시 영통 월곶 청라국제도시 인천대입구
국제테마파크 서화성 수원월드컵경기장 왕숙""".split()
def px(t):
    """원과 이름에 class="px"를 붙인다. 원 위에 가운데로 놓인 이름은 pu: 굵어지는 만큼 더 올린다"""
    t = re.sub(r'(<text class="[ri])[ pxu]+"', r'\1"', t); t = re.sub(r'(<(?:circle|text)) class="px[ pu]*"', r'\1', t)
    for n in PX:
        t, a = re.subn(r'<circle(?: class="px")?(?= cx="[^"]*" cy="[^"]*" r="(?:4.0|3.4)"[^>]*data-n="%s" data-p?l)' % n, '<circle class="px"', t); y = pos(t, n)[1]
        t, b = re.subn(r'<text(?: class="(r?)[ pxu]*")?( x="[^"]*" y="([^"]*)" text-anchor="(\w+)")>%s<' % n,
                       lambda m: '<text class="%s"%s>%s<' % (' '.join(filter(None, [m[1], 'px', 'pu' * (m[4] == 'middle' and float(m[3]) < y)])), m[2], n), t); assert (a, b) == (1, 1), (n, a, b)
    return t
wr('geo.svg', px(g))

T = rd('schem.svg')
for k, a in AFTER.items():
    if f'data-p="{k}"' not in T: T = T.replace(f'<g data-p="{a}">', f'<g data-p="{k}">\n</g>\n<g data-p="{a}">', 1)
META = dict(re.findall(r'"(p\w+)", ?"[^"]*", ?"(#\w+)"', rd('meta.json')))
BASE = T[:T.index('id="pl"')]; ST = T[T.index('<g class="st">'):]
at = lambda n: pos(ST, n)
q = re.search(r'<g data-p="pSA">.*?</g>\n', T, re.S)[0]; T = T.replace(q, '').replace('<g data-p="pSHN">', q + '<g data-p="pSHN">', 1)   # 서해선 연장의 역이 신안산선 위에 오게
def rnd(P, r=14):
    """꺾이는 곳을 둥글린 경로"""
    P = [at(p) if isinstance(p, str) else p for p in P]; o = 'M%.1f,%.1f' % P[0]
    for a, b, c in zip(P, P[1:], P[2:]):
        la, lc = (((b[0]-q[0])**2 + (b[1]-q[1])**2) ** .5 for q in (a, c)); k = min(r, la / 2, lc / 2)
        p = [b[i] + (a[i] - b[i]) * k / la for i in (0, 1)]; q = [b[i] + (c[i] - b[i]) * k / lc for i in (0, 1)]
        o += ' L%.1f,%.1f Q%.1f,%.1f %.1f,%.1f' % (*p, *b, *q)
    return o + ' L%.1f,%.1f' % P[-1]
def along(color, via, side):
    """기존 노선 옆으로 나란히. side: 가는 방향이 동쪽일 때 +가 아래, 남쪽일 때 +가 왼쪽"""
    L = [LineString(flat(d)) for d in re.findall(r'<path d="([^"]*)" stroke="%s"' % color, BASE)]; pts = []
    for a, b in zip(via, via[1:]):
        A, B = at(a), at(b); q = leg(min(L, key=lambda l: l.distance(Point(A)) + l.distance(Point(B))), A, B)
        pts += [A] * (not pts) + [p for p in q if min(Point(p).distance(Point(A)), Point(p).distance(Point(B))) > 16] + [B]   # 역 바로 옆의 꺾임은 버린다
    off = LineString(pts).simplify(.5).offset_curve(GAP * side, join_style=1).simplify(.2)
    if off.geom_type != 'LineString': off = max(off.geoms, key=lambda g: g.length)
    q = list(substring(off, 9, off.length - 9).coords); A, B = at(via[0]), at(via[-1])
    if Point(q[0]).distance(Point(A)) > Point(q[-1]).distance(Point(A)): q.reverse()
    return 'M' + ' L'.join('%.1f,%.1f' % p for p in [A] + q + [B])
R, L, U, D = 'R', 'L', 'U', 'D'
N1, N4, GJ, GC, IC = '#0052A4', '#00A5DE', '#77C4A3', '#0C8E72', '#7CA8D5'

PLAN = {
 'pGTXA': ([rnd(['서울', (256, 355), (366, 355), '삼성']), rnd(['삼성', (489, 379), '수서'])], {'창릉': (-436, -242, D)}),
 'pGTXB': ([along(IC, ['인천대입구', '부평'], -1),
            rnd(['부평', (-1025.5, 327.5), (-822.5, 327.5), '부천종합운동장'], 10),
            rnd(['부천종합운동장', (-485, 231), (-391, 325), '신도림'], 8),
            rnd(['신도림', (-385, 295), (-277, 187), '여의도'], 8),
            rnd(['여의도', (-241, 187), (-209, 155), (-177, 155), '용산'], 10),
            along(N1, ['용산', '서울'], 1),
            rnd(['서울', (-101, 0), (185, 0), (247, -62), (358, -62), (373, -77), '청량리'], 10),
            along(GJ, ['청량리', '상봉'], 1), along(GC, ['상봉', '마석'], 1)], {}),
 'pGTXC': ([along(N1, ['덕정', '의정부', '창동', '광운대', '청량리'], 1), along(GJ, ['청량리', '왕십리'], -1),
            rnd(['왕십리', (330, -10), (352, 12), (352, 341), '삼성']),
            rnd(['삼성', (378, 379), (273, 484), '양재'], 8),
            rnd(['양재', (191, 546), (-39, 546), (-101, 608), (-129, 636), (-288, 636), '금정']),
            along(N1, ['금정', '수원'], -1), along(N4, ['금정', '상록수'], -1)], {}),
 'pDB': ([rnd(['왕십리', (330, -124), '제기동']), rnd(['제기동', (311, -194), '고려대'], 8), rnd(['고려대', (296, -246), '미아사거리']),
          rnd(['미아사거리', (361, -304), '월계']), rnd(['월계', (424, -373), '하계', (478, -427), (478, -462), (454, -462), '상계'], 9)],
         {'동명초교': (330, -75, L), '종암우체국': (296.6, -238, R), '종암경찰서': (267, -275, R), '장위': (283, -304, U), '북서울꿈의숲': (331, -304, U),
          '우이천': (387, -330, R), '서울시립과학관': (478, -430, R), '은행사거리': (478, -448, R), '불암산': (458, -462, (455, -446, 'middle'))}),
 'pSA': ([rnd(['여의도', (-241, 187), (-329, 275), '영등포'], 5), rnd(['영등포', (-324, 292), '신풍', (-324, 380), '구로디지털단지'], 10),
          rnd(['구로디지털단지', (-414.6, 504.5), (-442.5, 532.4), (-442.5, 563), '광명']), rnd(['광명', (-451, 869), '중앙']), rnd(['중앙', (-495, 982)]),
          rnd(['광명', (-460, 572), (-585, 697), '시흥시청']), rnd(['원시', (-734.5, 1097.5), (-734.5, 1163), (-726, 1171.5)], 5)],
         {'도림사거리': (-324, 311, R), '대림삼거리': (-322.5, 378, R), '신독산': (-345, 434.9, R), '시흥사거리': (-382.5, 472.4, R), '목감': (-451, 655, L),
          '성포': (-451, 775, L), '호수': (-495, 948, R), '한양대에리카캠퍼스': (-495, 982, R), '매화': (-530, 642, (-537, 637, 'end'))}),
 'pSHS': ([rnd(['원시', (-726, 1171.5)])], {'국제테마파크': (-726, 1130, R), '서화성': (-726, 1171.5, R)}),
 'pSHN': ([along(GJ, ['일산', '운정'], 1)], {}),
 'pWR': ([rnd(['마천', (890, 494), (890, 525), (815, 525)]), rnd([(815, 525), (800, 525), '복정'], 6), rnd([(800, 525), (765, 525), '남위례'])],
         {'북위례': (812, 416, R), '위례솔': (835, 439, R), '덕수고등학교': (858, 462, R), '위례호수공원': (882, 486, R), '위례별': (890, 506, R),
          '위례중앙광장': (860, 525, D), '위례역사공원': (815, 525, (804, 517, 'start')), '위례스마트시티': (762, 487, R), '위례트램스퀘어': (780, 525, D)}),
 'p7C': ([rnd(['석남', (-1258, 143), (-1272, 129), (-1272, 48), '청라국제도시'], 8)],
         {'101정거장': (-1240, 143, U), '102정거장': (-1272, 113, R), '103정거장': (-1272, 95, R), '104정거장': (-1272, 77, R), '105정거장': (-1272, 59, R),
          '105-1정거장': (-1285, 35, R), '106정거장': (-1303, 17, R)}),
 'p7N': ([rnd(['장암', (469, -700), (735, -700), '탑석']), rnd(['탑석', (735, -990)])],
         {'고읍': (735, -815, R), '옥정': (735, -850, R), '201정거장': (735, -885, R), '202정거장': (735, -920, R), '203정거장': (735, -955, R), '포천': (735, -990, R)}),
 'p9': ([rnd(['중앙보훈병원', '고덕', (835.6, 0)])], {'길동생태공원': (762, 107, R), '한영외고': (799, 70, R), '샘터공원': (835.6, 0, L)}),
 'p9N': ([rnd([(835.6, 0), (835.6, -24.4), (731, -129), (731, -197), (749, -215), (749, -376), (725, -400), (677, -400), (593, -484)])],
         {'신강일': (822, -38, L), '신미사': (793, -67, L), '지금': (762, -98, L), '일패': (731, -182, (724, -172, 'end')), '왕숙': (749, -330, (757, -309, 'start')),
          '신월': (712, -400, U), '내곡': (650, -427, R), '풍양': (593, -484, (584, -466, 'middle'))}),
 'pSBD': ([rnd(['신사', (70, 136), (-128, 136), '용산'])], {'동빙고': (62, 136, U), '국립중앙박물관': (5, 136, U)}),
 'pL1': ([rnd(['서동탄', (271, 759), (346, 834), (346, 940), '동탄'], 10)], {}),
 'pHM': ([rnd(['광교중앙', (225, 668), (109, 668), (80, 697)], 8), rnd([(80, 697), (66, 711), (-86, 711), '화서'], 8), rnd(['화서', (-178, 803)])],
         {'수성중사거리': (0, 711, D), '구운': (-149, 774, L), '호매실': (-178, 803, L)}),
 'pIDT': ([rnd(['인덕원', (-168.2, 697), (221.6, 697), '영통']), rnd(['영통', (354.5, 829.9), (354.5, 948.5), '동탄'])],
          {'안양농수산물시장': (-168.2, 670, R), '호계': (-135, 697, U), '오전': (-94, 697, U), '고천': (-54, 697, U), '파장': (-14, 697, U), '수원야구장': (34, 697, U), '수원월드컵경기장': (80, 697, (83, 713, 'start')),
           '아주대입구': (128, 697, U), '원천': (169, 697, U), '흥덕': (201, 697, U), '서천': (285, 760.4, R), '나노시티': (315, 790.4, R), '능동': (354.5, 893, (371, 897, 'start')), '메타': (354.5, 920, (371, 924, 'start'))}),
 'pWP': ([rnd(['월곶', (-734.5, 726.5), (-734.5, 705.5), '시흥시청'], 6), rnd(['시흥시청', (-717.5, 706), (-581, 706), (-456, 581), '광명'], 10), rnd(['광명', (-365.2, 572), '안양'], 8),
          rnd(['안양', (-230, 565.4), '인덕원']), rnd(['인덕원', (-120, 580), (399, 580), '판교'])],
         {'장곡': (-840, 832, R), '만안': (-399, 572, D), '안양운동장': (-285, 565.4, U), '청계': (70, 580, D), '서판교': (250, 580, D)}),
}
for k, (paths, dots) in PLAN.items():
    c = META[k]; o = [f'<g data-p="{k}">'] + [f'<path d="{d}" stroke="{c}"/>' for d in paths]
    o += [f'<circle cx="{x:.1f}" cy="{y:.1f}" r="3.4" stroke="{c}" data-n="{n}" data-pl="{k}"/>' for n, (x, y, _) in dots.items()]
    for n, (x, y, s) in dots.items():
        a = {R: (x + 7, y + 3.8, 'start'), L: (x - 7, y + 3.8, 'end'), U: (x, y - 8, 'middle'), D: (x, y + 15.5, 'middle')}[s] if isinstance(s, str) else s
        o.append('<text x="%.1f" y="%.1f" text-anchor="%s">%s</text>' % (*a, n))
    T, n = re.subn(r'<g data-p="%s"[^>]*>.*?</g>' % k, lambda m: '\n'.join([re.match(r'<g[^>]*>', m[0])[0]] + o[1:] + ['</g>']), T, flags=re.S); assert n == 1, k

# 기존 역 이름 자리: 역에서 떨어진 거리와 정렬
LBL = {'광운대': (7, 4, 'start'), '석계': (11, 5, 'start'), '도봉': (0, 24, 'middle'), '의왕': (13, -9, 'start'), '성균관대': (0, 24, 'middle'), '화서': (0, -17, 'middle'), '군포': (19, 4, 'start'), '당정': (19, 4, 'start'),
 '금정': (-17, 5, 'end'), '안양': (8, -7, 'start'), '병점': (-4, 24, 'middle'), '평택지제': (-12, 24, 'end'), '남영': (-16, 4, 'end'), '용산': (-16, 5, 'end'), '신길': (8, 17, 'start'), '영등포': (10, 5, 'start'),
 '여의나루': (-7, 4, 'end'), '구로': (-12, -9, 'end'), '이태원': (0, 16, 'middle'), '신사': (12, 5, 'start'), '논현': (11, 5, 'start'), '상록수': (15, 4, 'start'), '제기동': (6, -8, 'start'), '고려대': (-4, 16, 'end'),
 '명동': (0, -8, 'middle'), '천마산': (0, 24, 'middle'), '갈매': (-3, -10, 'end'), '신내': (19, 5, 'start'), '망우': (0, 27, 'middle'), '중랑': (-11, 2, 'end'), '청량리': (13, 18, 'start'), '인덕원': (7, 25, 'start'),
 '매교': (0, 16, 'middle'), '망포': (0, -9, 'middle'), '서동탄': (8, 14, 'start'), '시흥시청': (8, -7, 'start'), '광명': (5, 17, 'start'), '광교중앙': (8, 14, 'start'), '영통': (5, -8, 'start'), '지식정보단지': (-15, 4, 'end'),
 '마천': (7, -3, 'start'), '신답': (3, -7, 'start'), '용두': (-7, 4, 'end'), '서울숲': (-7, 4, 'end'), '압구정로데오': (-7, 4, 'end'), '선정릉': (-8, 29, 'end'), '한양대': (9, 7, 'start'), '봉은사': (0, 16, 'middle'),
 '삼성중앙': (-9, -8, 'start'), '선릉': (11, 5, 'start'), '양재': (-11, 5, 'end'), '삼성': (8, 17, 'start'), '대공원': (15, 4, 'start'), '한남': (7, 4, 'start'), '서빙고': (0, 16, 'middle'), '청계산입구': (-14, -8, 'start'),
 '가천대': (-7, 8, 'end'), '석남': (-9, 17, 'end'), '청라국제도시': (-7, 4, 'end'), '고덕': (-6, -8, 'end'), '신논현': (9, -9, 'start'), '언주': (0, 16, 'middle'), '이촌': (-7, 18, 'end'), '보라매공원': (8, 1, 'start'),
 '상월곡': (7, 12, 'start'), '왕십리': (-18, -8, 'end'), '마장': (0, 16, 'middle'), '하계': (10, 3, 'start'), '월계': (12, 3, 'start'), '중계': (-7, 8, 'end'), '정부과천청사': (15, 4, 'start'), '과천': (15, 4, 'start'),
 '광교': (9, 8, 'start'), '직산': (-26, 4, 'end'), '대방': (9, 17, 'start'), '주안국가산단': (-7, -4, 'end'), '인천대입구': (-8, 15, 'end'), '남위례': (-9, -4, 'end'), '구로디지털단지': (-8, 8, 'end')}
for n, (dx, dy, a) in LBL.items():
    x, y = at(n); T, c = re.subn(r'(<text class="[ri][ pxu]*" )x="[^"]*" y="[^"]*" text-anchor="\w+">%s<' % re.escape(n), lambda m: f'{m[1]}x="{x+dx:.1f}" y="{y+dy:.1f}" text-anchor="{a}">{n}<', T); assert c == 1, (n, c)
wr('schem.svg', px(T))
