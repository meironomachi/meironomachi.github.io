"""대전·광주 노선도 자료를 만든다: <도시>/schem.svg, geo.svg, signs.json, meta.json, hanja.json, subname.json, tt.json

    python3 subway/tools/city.py <원자료 폴더>

원자료: OpenStreetMap(Overpass) 좌표·선형 json, 대전교통공사 열차운행시각표 xlsx(2026.3.30.).
도식 지도의 좌표는 아래에 손으로 적은 꼭짓점이다. 역은 'S' 표에 적은 자리에 그대로 놓는다.
"""
import json, math, re, sys, html
from pathlib import Path

RAW = Path(sys.argv[1]); OUT = Path(__file__).resolve().parents[1]
jl = lambda f: json.loads((RAW / f).read_bytes().decode('utf-8', 'replace'))['elements']
J = lambda o: json.dumps(o, ensure_ascii=False, separators=(',', ':'))

# ── 역 자료 ── (번호, 키, 영문, 한자, 부역명)
DJ1 = [(101,'판암','Panam','板岩','대전대'),(102,'신흥','Sinheung','新興',''),(103,'대동','Daedong','大洞','우송대'),
 (104,'대전역','Daejeon Station','大田驛',''),(105,'중앙로','Jungangno','中央路',''),(106,'중구청','Jung-gu Office','中區廳',''),
 (107,'서대전네거리','Seodaejeonnegeori(Jct.)','西大田네거리',''),(108,'오룡','Oryong','五龍',''),(109,'용문','Yongmun','龍汶',''),
 (110,'탄방','Tanbang','炭坊',''),(111,'시청','City Hall','市廳',''),(112,'정부청사','Government Complex Daejeon','政府廳舍','신협중앙회'),
 (113,'갈마','Galma','葛馬',''),(114,'월평','Wolpyeong','月坪','한국과학기술원·방위사업청'),(115,'갑천','Gapcheon','甲川',''),
 (116,'유성온천','Yuseong Spa','儒城溫泉','충남대·목원대'),(117,'구암','Guam','九岩','유성복합터미널'),(118,'현충원','National Cemetery','顯忠院','한밭대'),
 (119,'월드컵경기장','World Cup Stadium','월드컵競技場','노은도매시장'),(120,'노은','Noeun','老隱',''),(121,'지족','Jijok','智足','침신대'),(122,'반석','Banseok','盤石','칠성대')]
# 2호선 트램: 2025-10-27 고시. (번호, 키, 병기, 누적 km)
DJ2 = [(201,'서대전역','',0),(202,'서대전네거리','서대전공원',.48),(203,'대사','충남대병원',1.09),(204,'보문산공원','대전한화생명볼파크',2.285),
 (205,'인동','동부경찰서',3.34),(206,'대전역','중앙시장',4.168),(207,'대전역(혁신도시)','혁신도시',5.085),(208,'대동','하늘공원',5.885),
 (209,'자양','우송대·대전대',6.625),(210,'가양','동대전도서관·대전보건대·한국폴리텍대',7.815),(211,'대전복합터미널','',8.8),(212,'용전','대전문학관',9.43),
 (213,'중리','중리시장',10.14),(214,'오정','한남대',10.725),(215,'오정농수산물시장','',11.83),(216,'둔산','',12.815),(217,'샘머리공원','법원·검찰청·경찰청',13.59),
 (218,'정부청사','서구청·둔산경찰서·을지대병원',14.215),(219,'둔산선사유적지','방위사업청',14.874),(220,'만년','한밭수목원·예술의전당',15.608),
 (221,'국립중앙과학관','엑스포과학공원',16.39),(222,'구성','카이스트',18.016),(223,'유성구청','유림공원',19.229),(224,'궁동','충남대',20.144),
 (225,'유성온천','유성온천공원',21.149),(226,'상대','',21.822),(227,'원골','',22.378),(228,'대전시립박물관','',23.234),(229,'도안','목원대',23.845),
 (230,'용계','',24.673),(231,'대정','',25.416),(232,'원앙네거리','어린이재활병원',26.244),(233,'관저네거리','',27.099),(234,'관저','건양대병원',27.746),
 (235,'가수원네거리','',28.505),(236,'정림삼거리','정림공원',29.81),(237,'도마·복수','서부경찰서·대전과기대·배재대',30.81),(238,'도마네거리','도마큰시장',31.5),
 (239,'버드내네거리','',32.26),(240,'유천','유천시장',32.79)]
DJ2Y = [(241,'동춘당','법동시장·근로복지공단대전병원',.88),(242,'법동','대전지방국세청·대덕경찰서',1.7),(243,'읍내','계족산',2.17),(244,'연축','대덕구청·수자원공사',3.784)]
DJ2J = [(245,'진잠네거리','구봉산',1.143)]
DJ2_2031 = set('관저 가수원네거리 정림삼거리 도마·복수 도마네거리 버드내네거리 유천'.split())  # 2026-12-17 발표: 관저네거리~서대전역 6.6km 는 2031년
CC = [('신탄진','Sintanjin','新灘津'),('덕암','Deogam','德岩'),('회덕','Hoedeok','懷德'),('오정','Ojeong','梧井'),('중촌','Jungchon','中村'),
 ('용두','Yongdu','龍頭'),('서대전역','Seodaejeon','西大田'),('문화','Munhwa','文化'),('도마·복수','Doma','桃馬'),('가수원','Gasuwon','佳水院'),('흑석리','Heukseok-ri','黑石里'),('계룡','Gyeryong','鷄龍')]
GJ1 = [(100,'녹동','Nokdong','鹿洞',''),(101,'소태','Sotae','所台',''),(102,'학동·증심사입구','Hakdong·Jeungsimsa','鶴洞·證心寺入口',''),(103,'남광주','Namgwangju','南光州',''),
 (104,'문화전당','Asia Culture Center','文化殿堂','구도청'),(105,'금남로4가','Geumnamno 4(sa)-ga','錦南路4街','하나은행 광주금융센터'),(106,'금남로5가','Geumnamno 5(o)-ga','錦南路5街',''),
 (107,'양동시장','Yangdong Market','良洞市場',''),(108,'돌고개','Dolgogae','',''),(109,'농성','Nongseong','農城','한국건강관리협회'),(110,'화정','Hwajeong','花亭',''),
 (111,'쌍촌','Ssangchon','雙村',''),(112,'운천','Uncheon','雲泉',''),(113,'상무','Sangmu','尙武','스마트저축은행'),(114,'김대중컨벤션센터','Kim Daejung Convention Center','金大中컨벤션센터','마륵'),
 (115,'공항','Gwangju Airport','空港',''),(116,'송정공원','Songjeong Park','松汀公園',''),(117,'광주송정역','Gwangju Songjeong Station','光州松汀驛',''),(118,'도산','Dosan','道山',''),(119,'평동','Pyeongdong','平洞','')]
# 2호선 1단계: 2026-10-28 고시
GJ2 = [(238,'유덕','Yudeok','柳德',''),(201,'시청','City Hall','市廳',''),(202,'치평','Chipyeong','治平',''),(203,'상무','Sangmu','尙武',''),(204,'운천저수지','Uncheon Reservoir','雲泉貯水池',''),
 (205,'금호','Geumho','金湖',''),(206,'풍금사거리','Punggeumsageori','楓金사거리',''),(207,'월드컵경기장','World Cup Stadium','월드컵競技場',''),(208,'풍암호수공원','Pungam Lake Park','楓巖湖水公園',''),
 (209,'금당산입구','Geumdangsan','金堂山入口',''),(210,'무등시장','Mudeung Market','無等市場',''),(211,'백운광장','Baegun Square','白雲廣場',''),(212,'기독병원입구','Kwangju Christian Hospital','基督病院入口',''),
 (213,'방림','Bangnim','芳林','양림역사문화마을'),(214,'남광주','Namgwangju','南光州',''),(215,'조선대','Chosun Univ.','朝鮮大',''),(216,'법원입구','Court','法院入口',''),(217,'산수','Sansu','山水',''),
 (218,'교대',"Gwangju Nat'l Univ. of Education",'敎大',''),(219,'중흥삼거리','Jungheungsamgeori','中興삼거리','')]
C1, C2, CK, G1, G2 = '#007448', '#98C971', '#0054A6', '#009088', '#0471C3'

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
    for i, c, _, names in st:
        for n in names: on.setdefault(n, []).append((i, c))
    plan = {}
    for k, c, _, names in pl:
        for n in names: plan.setdefault(n, []).append((k, c))
    big = {n for n in pos if len({c for _, c in on.get(n, []) + plan.get(n, [])}) > 1 or n == '용두'}
    T, boxes = place(pos, big, lines, label, prefer); e = html.escape
    txt = lambda n, cls: f'<text class="{cls}" data-n="{e(n)}" x="{T[n][0]:.1f}" y="{T[n][1]:.1f}" text-anchor="{T[n][2]}">{e(label(n))}</text>'
    xs = [b[0] for b in boxes] + [b[2] for b in boxes] + [p[0] for p in pos.values()]; ys = [b[1] for b in boxes] + [b[3] for b in boxes] + [p[1] for p in pos.values()]
    x0, y0, x1, y1 = min(xs)-40, min(ys)-40, max(xs)+40, max(ys)+40
    o = [f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{x0:.0f} {y0:.0f} {x1-x0:.0f} {y1-y0:.0f}">']
    o += [f'<path class="rv" style="stroke-width:{w}" d="{d}"/>' for w, d in rivers]
    o += ['<g class="ln">'] + [f'<path data-l="{i}" stroke="{c}" stroke-width="{rail_w}" d="{d}"/>' for i, c, ds, _ in st for d in ds] + ['</g>', '<g id="pl" class="pl">']
    for k, c, ds, names in pl: o += [f'<g data-p="{k}">'] + [f'<path stroke="{c}" d="{d}"/>' for d in ds] + ['</g>']
    o += ['</g>', '<g class="st">']
    for n, (x, y) in pos.items():
        if n in on: o.append(f'<circle{" class=x" if False else ""} cx="{x:.1f}" cy="{y:.1f}" r="{5.6 if n in big else 4}" stroke="{"#1d1d1b" if n in big else on[n][0][1]}" data-n="{e(n)}" data-l="{" ".join(str(i) for i, _ in on[n])}" data-ps="{" ".join(k for k, _ in plan.get(n, []))}"/>')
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

# ── 대전 ──
KM = 135  # 지형 지도 1km
def daejeon():
    signs, hj, sub = {}, {}, {}
    add = lambda n, **k: signs.setdefault(n, []).append(k)
    names1 = [r[1] for r in DJ1]; ch = chain(names1)
    for no, n, en, h, s in DJ1:
        add(n, l='1호선', c=C1, op='dj', no=str(no), prev=ch[n][0], next=ch[n][1], en=en); hj[n] = h
        if s: sub.setdefault(n, {})['1호선'] = s
    add('식장산', l='1호선', c=C1, op='dj', no='100', prev=[], next=['판암'], en='Sikjangsan(Mt.)', plan='2027', k='pD1'); hj['식장산'] = '食藏山'
    add('용두', l='1호선', c=C1, op='dj', no='', prev=['오룡'], next=['용문'], en='Yongdu', plan='2029', k='pCC')
    loop = [r[1] for r in DJ2]; c2 = chain(loop, True)
    br = {'용전': ['동춘당'], '관저네거리': ['진잠네거리']}
    yl = chain(['용전'] + [r[1] for r in DJ2Y]); yl['진잠네거리'] = (['관저네거리'], [])
    for no, n, s, *_ in DJ2 + DJ2Y + DJ2J:
        a, b = c2.get(n) or yl[n]
        add(n, l='2호선', c=C2, op='etc', no=str(no), prev=a, next=b + br.get(n, []), en='', plan='2031' if n in DJ2_2031 else '2030', k='pD2')
        if s: sub.setdefault(n, {})['2호선'] = s
    c3 = chain([r[0] for r in CC])
    for n, en, h in CC:
        add(n, l='충청권 광역철도', c=CK, op='kr', no='', prev=c3[n][0], next=c3[n][1], en=en, plan='2029', k='pCC')
        if n != '도마·복수': hj['충청권 광역철도|'+n if n == '서대전역' else n] = h
    # 도식
    S = dict(zip(['반석','지족','노은','월드컵경기장','현충원'], [(-160, y) for y in (-310, -255, -200, -145, -90)]))
    S.update({'구암': (-80,0),'유성온천': (0,0),'갑천': (85,0),'월평': (180,0),'갈마': (270,0),'정부청사': (360,0),'시청': (420,60),'탄방': (480,120),'용문': (540,180),'용두': (600,240),'오룡': (660,300),
      '서대전네거리': (720,360),'중구청': (805,360),'중앙로': (890,360),'대전역': (990,360),'대동': (1150,360),'신흥': (1240,410),'판암': (1290,460),'식장산': (1340,510)})
    for n, y in zip(['상대','원골','대전시립박물관','도안','용계','대정','원앙네거리'], range(52, 420, 54)): S[n] = (0, y)
    S.update({'관저네거리': (0,450),'진잠네거리': (-110,450),'관저': (80,450),'가수원네거리': (160,450),'정림삼거리': (235,450),'도마·복수': (310,450),'도마네거리': (415,360),'버드내네거리': (480,360),'유천': (542,360),'서대전역': (600,360),
      '대사': (770,410),'보문산공원': (855,460),'인동': (990,425),'대전역(혁신도시)': (1050,285),'자양': (1240,215),'가양': (1240,110),'대전복합터미널': (1130,0),'용전': (960,0),'중리': (780,0),'오정': (600,0),'오정농수산물시장': (540,0),'둔산': (480,0),'샘머리공원': (420,0),
      '둔산선사유적지': (360,-75),'만년': (360,-145),'국립중앙과학관': (210,-210),'구성': (90,-210),'유성구청': (0,-140),'궁동': (0,-70),'동춘당': (960,-65),'법동': (960,-130),'읍내': (960,-195),'연축': (960,-260),
      '신탄진': (600,-290),'덕암': (600,-215),'회덕': (600,-140),'중촌': (600,120),'문화': (470,450),'가수원': (240,520),'흑석리': (120,590),'계룡': (0,590)})
    L1 = [S['반석'],(-160,-60),(-100,0),(360,0),(720,360),(1150,360),(1190,360),S['판암']]
    tr = [(0,450),(0,-210),(360,-210),(360,0),(1240,0),(1240,285),(1225,285),(1150,363),(1075,285),(990,285),(990,460),(820,460),(720,360),(400,360),(310,450),(0,450)]
    kr = [S['신탄진'],(600,400),(550,450),(310,450),(170,590),(0,590)]
    yl_, jj = [S['용전'], S['연축']], [S['관저네거리'], S['진잠네거리']]
    at = {tuple(v) for v in S.values()} - {tuple(S['현충원'])}
    lines = [L1, tr, kr, yl_, jj, [S['판암'], S['식장산']]]
    label = lambda n: n
    pre = {'정부청사':'bl','유성온천':'tr','용두':'l','서대전역':'tl','오정':'tr','대동':'b','대전역':'br','도마·복수':'tl','서대전네거리':'tr','관저네거리':'bl','오정농수산물시장':'b','샘머리공원':'t','둔산':'t','인동':'r','대전역(혁신도시)':'t','용전':'b','식장산':'r'}
    rivers = [(20, spline([(-60,1100),(60,680),(130,540),(195,440),(150,250),(130,60),(140,-60),(230,-150),(300,-235),(430,-250),(500,-320),(540,-420)])),
              (15, spline([(380,1100),(400,680),(395,450),(435,350),(520,250),(570,180),(520,60),(510,-80),(440,-190),(430,-250)])),
              (11, spline([(1100,1100),(1010,680),(925,480),(940,360),(880,220),(740,120),(600,60),(515,30)])),
              (26, spline([(1400,-560),(980,-420),(760,-350),(540,-400),(200,-440),(-300,-520)]))]
    st = [(0, C1, [rounded(L1, at=at)], names1)]
    P2 = loop + [r[1] for r in DJ2Y + DJ2J]
    pl = [('pD1', C1, [rounded([S['판암'], S['식장산']])], ['식장산', '판암']), ('pD2', C2, [rounded(tr, 22, at), rounded(yl_), rounded(jj)], P2), ('pCC', CK, [rounded(kr, at=at)], [r[0] for r in CC])]
    order = names1 + [n for n in signs if n not in names1]
    sch = svg({n: S[n] for n in order}, st, pl, rivers, [], lines, label, pre)
    # 지형
    P = proj(36.345, 127.385, KM); pt = {}
    for e in jl('o_dj.json'):
        t = e['tags']
        if t.get('railway') == 'station' and t['name'] in names1: pt[t['name']] = P(e['lat'], e['lon'])
    w = {e['id']: [P(g['lat'], g['lon']) for g in e['geometry']] for e in jl('g_dj.json')}
    ids = [1471622248,1471622252,1471622260,1471622253,1471622312,1471622313,1471622315,1471622324,1471622338,1471622339,1471622344,1383029340]
    ring = []
    for i in ids: ring += w[i] if not ring else w[i][1:]
    def along(line, km, scale=KM):
        t = km * scale
        for a, b in zip(line, line[1:]):
            L = math.dist(a, b)
            if t <= L: return a[0]+(b[0]-a[0])*t/L, a[1]+(b[1]-a[1])*t/L
            t -= L
        return line[-1]
    tot = sum(math.dist(a, b) for a, b in zip(ring, ring[1:])) / KM
    # 1호선과 만나는 역을 기준점으로 삼아 그 사이를 거리 비율로 나눈다
    cum = [0]
    for a, b in zip(ring, ring[1:]): cum.append(cum[-1] + math.dist(a, b) / KM)
    anc = [(0, 0)]
    for no, n, s, km in DJ2[1:]:
        if n in pt:
            j = min((j for j in range(len(ring)) if abs(cum[j]-km) < 1.2), key=lambda j: math.dist(ring[j], pt[n])); anc.append((km, cum[j])); print('  기준', n, km, round(cum[j], 2), '떨어짐 m', round(math.dist(ring[j], pt[n]) / KM * 1000))
    anc.append((33.55, tot)); print('  순환 길이', round(tot, 2))
    for no, n, s, km in DJ2:
        if n in pt: continue
        for (a, A), (b, B) in zip(anc, anc[1:]):
            if a <= km <= b: pt[n] = along(ring, A + (km-a)/(b-a)*(B-A)); break
    y = w[1375041182]; ly = sum(math.dist(a, b) for a, b in zip(y, y[1:])) / KM
    for no, n, s, km in DJ2Y: pt[n] = along(y, min(km/3.784, 1) * ly - (.1 if n == '연축' else 0))
    j_ = w[1463871033]; pt['진잠네거리'] = j_[0]
    rail = ways('h_dj.json', P, lambda t: True); allr = [q for _, l in rail for q in flat(l, 3)]
    ho = [q for e, l in rail if '호남선' in e['tags']['name'] for q in flat(l, 3)]
    for n, la, lo in [('신탄진',36.4496,127.4282),('덕암',36.432,127.4275),('회덕',36.4022,127.4213),('오정',36.3585,127.418),('중촌',36.343,127.410),('문화',36.3165,127.3955),('가수원',36.2993,127.3568),('흑석리',36.2557,127.3391),('계룡',36.2737,127.2650)]:
        if n == '오정': pt['오정_r'] = snap(P(la, lo), allr)
        else: pt[n] = snap(P(la, lo), allr)
    seg = flat([pt['오룡'], pt['용문']], 3); pt['용두'] = min(((math.dist(a, b), a) for a in ho for b in seg))[1]
    pt.pop('오정_r'); pt['식장산'] = P(36.3118, 127.4705)
    return signs, hj, sub, sch, pt, P, ring, y, j_, rail, names1, P2, order

def dj_tt():
    import openpyxl
    wb = openpyxl.load_workbook(RAW / 'tt/dj.xlsx', data_only=True); fx = {'대전': '대전역', '서대전4가': '서대전네거리', '서대전': '서대전네거리', '정부청사': '정부청사'}; tt = {}; seen = set()
    names = [r[1] for r in DJ1]
    for ws in wb:
        dr, day = ws.title.split('_'); k = 'wk' if day == '평일' else 'hol'; cur = None; T = {}
        for r in ws.iter_rows(min_row=5, values_only=True):
            if r[0]: cur = re.sub(r'\s', '', str(r[0])); cur = fx.get(cur, cur)
            if cur and str(r[1]).strip().isdigit():
                for m in r[2:]:
                    if m is not None and str(m).strip().isdigit(): h = int(r[1]); T.setdefault(cur, []).append(((h + 24 if h < 4 else h) * 60 + int(m)))
        seen |= set(T); dest = dr[:-1]; end = {}
        if dest == '판암':  # 밤 마지막 차(반석 23:42 출발)는 정부청사에서 끝난다: 갈마 다음, 정부청사 00:00 도착, 시청부터는 시각이 없다
            assert max(T['갈마']) == 23*60+58 and max(T['시청']) == 23*60+52
            T['정부청사'] = [t for t in T['정부청사'] if t < 24*60]; assert max(T['정부청사']) == 23*60+50
            end = {n: '정부청사' for n in names[names.index('갈마'):]}
        for n, v in T.items():
            f = lambda t: f'{t//60%24:02d}:{t%60:02d}'
            tt.setdefault(n, {}).setdefault('1호선', {}).setdefault(k, {})['up' if dest == '판암' else 'dn'] = [[f(min(v)), dest], [f(max(v)), end.get(n, dest)]]
    print('  시각표에 없는 역', set(names) - seen, '모르는 이름', seen - set(names)); return tt

signs, hj, sub, sch, pt, P, ring, yb, jb, rail, names1, P2, order = daejeon()
sway = {}
geo1 = [pt[n] for n in names1]
rv = ways('r_dj.json', P, lambda t: t['name'] in ('갑천', '유등천', '대전천', '금강', '갑동천') and t['name'] != '갑동천')
RW = {'금강': 26, '갑천': 18, '유등천': 13, '대전천': 9}
kl = [l for e, l in rail]
# 트램과 갈아타는 역은 두 선이 만나는 자리에 둔다
for n in ('서대전역', '도마·복수', '오정'):
    c = [(math.dist(a, b), a) for a in flat(ring, 4) if math.dist(a, pt[n]) < .7*KM for b in (snap(a, [q for l in kl for q in flat(l, 5)]),)]
    m = min(c); print('  갈아타는 자리', n, '선 사이 m', round(m[0]/KM*1000), '옮긴 m', round(math.dist(m[1], pt[n])/KM*1000)); pt[n] = m[1]
krpt = [pt[n] for n in ('신탄진','덕암','회덕','오정','중촌','용두','서대전역','문화','도마·복수','가수원','흑석리','계룡')]
# 광역철도는 실제 경부선·호남선 선로를 따라 최단 경로로 잇는다
import heapq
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
    if t not in D or D[t] > 1.8 * math.dist(a, b): print('  선로를 못 찾아 곧게 이음', [n for n in pt if pt[n] in (a, b)], round(D.get(t, -1)), round(math.dist(a, b))); return []
    o = [t]
    while o[-1] != s: o.append(pv[o[-1]])
    return o[::-1][1:-1]
kg = [krpt[0]]
for a, b in zip(krpt, krpt[1:]): kg += follow(a, b) + [b]
kg = simplify(kg, 2.5)
pt['관저네거리'] = min(((math.dist(a, b), a) for a in flat(ring, 2) for b in flat(jb, 2)))[1]
geo = svg({n: pt[n] for n in order}, [(0, C1, [spline(geo1)], names1)],
  [('pD1', C1, [dline([pt['판암'], pt['식장산']])], ['식장산', '판암']), ('pD2', C2, [dline(ring), dline(yb), dline(jb)], P2), ('pCC', CK, [dline(kg, .1)], [r[0] for r in CC])],
  [(RW[e['tags']['name']], dline(l, 3)) for e, l in rv], [], [geo1, simplify(ring, 1), simplify(yb, 1), jb, kg], lambda n: n)
write('dj', {'title': '대전 도시철도 노선도', 'last': {'1호선': {'정부청사': {'wk': '00:00', 'hol': '00:00'}}}, 'lines': [['1호선', C1]], 'planned': [['pD2', '2호선 트램', C2, '2030~2031'], ['pCC', '충청권 광역철도', CK, '2029'], ['pD1', '1호선 식장산', C1, '2027']], 'home': [540, 130], 'homeg': [0, 60], 'note': '역 위치: <a href="https://www.openstreetmap.org/copyright">© OpenStreetMap 기여자</a> · 시각표: 대전교통공사(2026-03-30)',
  'lname': {'2호선|대전역(혁신도시)': '대전역', '충청권 광역철도|서대전역': '서대전', '충청권 광역철도|도마·복수': '도마'}}, signs, hj, sub, dj_tt(), sch, geo)

# ── 광주 ──
signs, hj, sub = {}, {}, {}
n1 = [r[1] for r in GJ1]; n2 = [r[1] for r in GJ2]
for L, l, c, op, k in ((GJ1, '1호선', G1, 'gj', None), (GJ2, '2호선', G2, 'etc', 'pG2')):
    ch = chain([r[1] for r in L])
    for no, n, en, h, s in L:
        e = dict(l=l, c=c, op=op, no=str(no), prev=ch[n][0], next=ch[n][1], en=en)
        if k: e.update(plan='2028', k=k)
        signs.setdefault(n, []).append(e); hj[n] = h or hj.get(n, '')
        if s: sub.setdefault(n, {})[l] = s
S = {'평동': (-520,150),'도산': (-465,95),'광주송정역': (-410,40),'송정공원': (-340,0),'공항': (-250,0),'김대중컨벤션센터': (-130,0),'상무': (-20,0)}
for i, n in enumerate(['운천','쌍촌','화정','농성','돌고개','양동시장','금남로5가','금남로4가']): S[n] = (55 + 66*i, 0)
S.update({'문화전당': (600,58),'남광주': (650,190),'학동·증심사입구': (650,265),'소태': (650,330),'녹동': (650,395),
  '유덕': (-20,-195),'시청': (-20,-130),'치평': (-20,-65),'운천저수지': (-20,65),'금호': (-20,125),'풍금사거리': (-20,185),'월드컵경기장': (60,260),'풍암호수공원': (150,260),'금당산입구': (236,260),'무등시장': (314,260),'백운광장': (388,260),'기독병원입구': (464,260),'방림': (536,260),
  '조선대': (700,140),'법원입구': (755,50),'산수': (755,-30),'교대': (660,-120),'중흥삼거리': (560,-120)})
L1 = [S['평동'],(-370,0),(542,0),(650,108),S['녹동']]
L2 = [S['유덕'],(-20,260),(580,260),(755,85),(755,-120),S['중흥삼거리']]
rivers = [(24, spline([(420,-620),(130,-330),(-60,-260),(-170,-120),(-190,20),(-250,170),(-330,330),(-420,470),(-620,900)])),
          (11, spline([(-165,-130),(-20,-162),(150,-110),(300,-55),(418,0),(520,80),(590,160),(612,226),(690,300),(705,470),(720,900)])),
          (15, spline([(-760,-500),(-600,-120),(-540,20),(-492,123),(-430,230),(-330,330)]))]
pre = {'상무':'tr','남광주':'r','김대중컨벤션센터':'b','녹동':'r','중흥삼거리':'t'}
gorder = n1 + [n for n in n2 if n not in n1]
sch = svg({n: S[n] for n in gorder}, [(0, G1, [rounded(L1)], n1)], [('pG2', G2, [rounded(L2, 40)], n2)], rivers, [], [L1, L2], lambda n: n, pre)
P = proj(35.146, 126.86, 105); pt = {}
al = {'광주송정': '광주송정역', '김대중컨벤션센터(마륵)': '김대중컨벤션센터'}
for e in jl('o_gj.json'):
    t = e.get('tags', {}); n = al.get(t.get('name'), t.get('name')); q = e.get('center', e)
    if e['type'] == 'way' or 'lat' not in q: continue
    if n in n1 and t.get('station') == 'subway': pt[n] = P(q['lat'], q['lon'])
    elif n in n2 and n not in n1 and n not in pt: pt[n] = P(q['lat'], q['lon'])
print('  광주 좌표 없음', set(gorder) - set(pt))
g2 = ways('g_gj.json', P, lambda t: t.get('railway') == 'construction' and '2호선' in t.get('name', ''))
near = [(e['id'], len(l), min(math.dist(q, pt['유덕']) for q in l)) for e, l in g2]
rv = ways('r_gj.json', P, lambda t: t['name'] in ('영산강', '광주천', '황룡강')); RW = {'영산강': 26, '광주천': 10, '황룡강': 16}
geo1 = [pt[n] for n in n1]; geo2 = [pt[n] for n in n2]
geo = svg({n: pt[n] for n in gorder}, [(0, G1, [spline(geo1)], n1)], [('pG2', G2, [spline(geo2)], n2)], [(RW[e['tags']['name']], dline(l, 3)) for e, l in rv], [], [geo1, geo2], lambda n: n)
def rows(t):  # (역, 첫차 평동, 첫차 반대, 막차 평동, 막차 반대)
    return re.findall(r'(\S+) (\d\d:\d\d) (\d\d:\d\d) (\d\d:\d\d) (\d\d:\d\d)', t)
def page(f):
    t = re.sub(r'(?s)<(script|style).*?</\1>', '', (RAW / 'tt' / f).read_text(encoding='utf-8', errors='replace')); return rows(re.sub(r'\s+', ' ', html.unescape(re.sub(r'<[^>]+>', ' ', t))))
tt = {}; z = lambda t: '00:00' if t == '24:00' else t
so = {r[0].split('(')[0]: r[1:] for r in page('g1.html')}; nk = {r[0].split('(')[0]: r[1:] for r in page('g3.html')}
for n in n1:
    a, b = so.get(n), nk[n]; d = {}
    west = (a or b)
    if n != '평동': d['up'] = [[z(west[0]), '평동'], [z(west[2]), '평동']]
    # 첫차는 녹동행(05:30 평동 출발)이 소태행보다 늦지 않고, 막차는 소태행이 더 늦다
    if n == '소태': d['dn'] = [[b[1], '녹동'], [b[3], '녹동']]
    elif n != '녹동': d['dn'] = [[b[1], '녹동'], [z(a[3]), '소태']]
    if n == '녹동': d = {'up': [[b[0], '평동'], [b[2], '평동']]}
    tt[n] = {'1호선': {'wk': d}}
write('gj', {'title': '광주 도시철도 노선도', 'lines': [['1호선', G1]], 'planned': [['pG2', '2호선', G2, '2028']], 'home': [130, 60], 'homeg': [0, 60], 'note': '역 위치: <a href="https://www.openstreetmap.org/copyright">© OpenStreetMap 기여자</a> · 시각표: 광주교통공사', 'mid': {'1호선': {'소태': '평동'}}}, signs, hj, sub, tt, sch, geo)
