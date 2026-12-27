"""대전·광주 노선도 자료를 만든다: <도시>/schem.svg, geo.svg, signs.json, meta.json, hanja.json, subname.json, tt.json

    python3 subway/tools/city.py <원자료 폴더>

원자료: OpenStreetMap(Overpass) 좌표·선형 json, 대전교통공사 열차운행시각표 xlsx(2026.3.30.).
도식 지도의 좌표는 아래에 손으로 적은 꼭짓점이다. 역은 'S' 표에 적은 자리에 그대로 놓는다.
"""
import re, html, math
from citylib import *

BIG.update(('천안', '서울역'))  # CTX와 수도권 전철
BIG.add('용두')  # 대전 1호선·충청권 광역철도

# ── 역 자료 ── (번호, 키, 영문, 한자, 부역명)
DJ1 = [(101,'판암','Panam','板岩','대전대'),(102,'신흥','Sinheung','新興',''),(103,'대동','Daedong','大洞','우송대'),
 (104,'대전역','Daejeon Station','大田驛',''),(105,'중앙로','Jungangno','中央路',''),(106,'중구청','Jung-gu District Office','中區廳',''),
 (107,'서대전네거리','Seodaejeon Negeori(Jct.)','西大田四街',''),(108,'오룡','Oryong','五龍',''),(109,'용문','Yongmun','龍汶',''),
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
BIG.clear()
# 2호선 2단계: 역명은 가칭. (번호, 키, 영문, 한자, 유덕부터의 누적 km)
GJ3 = [(220,'전남대',"Chonnam Nat'l Univ.",'全南大',17.2),(221,'용봉','Yongbong','龍鳳',18),(222,'오치','Ochi','梧峙',18.8),(223,'매곡','Maegok','梅谷',19.6),(224,'삼각','Samgak','三角',20.3),
 (225,'일곡','Ilgok','日谷',21.3),(226,'본촌산단','Bonchon Industrial Complex','本村産團',22.7),(227,'양산공원','Yangsan Park','陽山公園',23.5),(228,'양산','Yangsan','陽山',24.3),(229,'용두','Yongdu','龍頭',25),
 (230,'신용','Sinyong','臣龍',25.9),(231,'쌍암','Ssangam','雙岩',27.3),(232,'첨단','Cheomdan','尖端',28),(233,'응암공원','Eungam Park','鷹巖公園',28.7),(234,'장덕','Jangdeok','長德',30.9),(235,'수완','Suwan','水莞',32.2),(236,'신가','Singa','新街',33.4),(237,'운남','Unnam','雲南',34.3)]
# CTX(충청권 광역급행철도): 계획. 역은 확정 전이라 언론에 이름이 나온 곳만 적는다(충청투데이 2026-07-27: 대전 2·세종 5·충북 6곳). 색은 사용자가 준 노선 그림을 따랐다
CTX = [('정부청사',None,None,None),('반석',None,None,None),('대평동','Daepyeong-dong','大坪洞',(36.4690,127.2712)),('정부세종청사','Government Complex Sejong','政府世宗廳舍',(36.5040,127.2650)),
 ('한별동','Hanbyeol-dong','',(36.5250,127.2700)),('조치원','Jochiwon','鳥致院',(36.6010,127.2960)),('오송','Osong','五松',(36.6201,127.3276)),
 ('충북도청','Chungbuk Provincial Office','忠北道廳',(36.6358,127.4914)),('청주공항',"Cheongju Int'l Airport",'淸州空港',(36.7220,127.4959))]
# 서울행 지역간 열차: 조치원에서 경부선으로 들어가 천안을 거쳐 서울역까지 간다(계획. 정차역은 확정 전).
# 지형 지도에는 서울역이 너무 멀어 천안까지만 놓고 그 뒤는 방향만 그린다
CTX_N = [('천안', 'Cheonan', '天安', (36.8101, 127.1467)), ('서울역', 'Seoul Station', '', None)]
CTX_TO = {'정부청사': '서울역까지 바로 가는 열차도 계획 · 약 96분', '정부세종청사': '서울역까지 바로 가는 열차도 계획 · 약 85분', '조치원': '서울행 열차는 여기서 경부선으로 들어갈 계획'}
# 수도권 전철로 갈아타는 역: 역명판에 노선 이름표와 수도권 노선도로 가는 단추를 붙인다
CTX_X = {'천안': [['1호선', '#0052A4']], '서울역': [['1호선', '#0052A4'], ['4호선', '#00A5DE'], ['경의·중앙선', '#77C4A3'], ['공항철도', '#0090D2'], ['GTX-A', '#9A6292'], ['GTX-B 예정', '#02B5B8']]}
def to_metro(svg, a, b):
    """도식의 서울역(a)·천안(b)에 수도권 전철 색선. 서울역은 긴 알약 모양"""
    (x, y), (u, v) = a, b; P = lambda c, d, w=5: f'<path style="stroke-dasharray:none;stroke-width:{w}" stroke="{c}" d="{d}"/>\n'
    D = lambda x, y: f'M{x-15:.1f},{y+11:.1f} L{x+15:.1f},{y-11:.1f}'
    T = lambda t, c, x, y, a='end': f'<text style="fill:{c};font-style:normal;font-weight:700" x="{x:.1f}" y="{y:.1f}" text-anchor="{a}">{t}</text>\n'
    o = ''.join(P(c, D(x, y - 15 + i * 6)) for i, (_, c) in enumerate(CTX_X['서울역']))
    o += P('var(--ink)', f'M{x:.1f},{y-13:.1f} L{x:.1f},{y+13:.1f}', 16) + P('var(--paper)', f'M{x:.1f},{y-13:.1f} L{x:.1f},{y+13:.1f}', 11)
    for i, (t, c) in enumerate([('1', '#0052A4'), ('경의중앙', '#77C4A3'), ('공항', '#0090D2'), ('GTX-A', '#9A6292'), ('GTX-B', '#02B5B8')]): o += T(t, c, x - (32 if i == 0 else 21), y - 17 + i * 12)
    o += T('4', '#00A5DE', x - 21, y - 17) + P('#0052A4', D(u, v)) + T('1', '#0052A4', u - 18, v + 15)
    svg = re.sub(r'(<circle[^>]*data-n="서울역"[^>]*)/>', r'\1 style="stroke:none"/>', svg); svg = re.sub(r'(<text[^>]*data-n="서울역" x=")[^"]*', lambda m: f'{m[1]}{x+20:.1f}', svg)
    i = svg.index('</g>', svg.index('<g data-p="pCX"')); return svg[:i] + o + svg[i:]
def to_seoul(svg, a, b):
    """천안에서 서울 쪽으로 짧은 선과 글자"""
    t = f'<path stroke="{CX}" d="M{a[0]:.1f},{a[1]:.1f} L{b[0]:.1f},{b[1]:.1f}"/>\n<text x="{b[0]:.1f}" y="{b[1]-10:.1f}" text-anchor="middle">▲ 서울역 방면</text>\n'
    i = svg.index('</g>', svg.index('<g data-p="pCX"')); return svg[:i] + t + svg[i:]
C1, C2, CK, G1, G2, CX = '#007448', '#98C971', '#0054A6', '#009088', '#0471C3', '#45695A'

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
    cx = chain([r[0] for r in CTX]); cn = chain(['조치원'] + [r[0] for r in CTX_N]); cx['조치원'][1].append('천안'); cx.update({r[0]: cn[r[0]] for r in CTX_N})
    for n, en, h, _ in CTX + CTX_N:
        add(n, l='CTX', c=CX, op='etc', no='', prev=cx[n][0], next=cx[n][1], en=en or signs[n][0]['en'], plan='계획', k='pCX', **({'to': CTX_TO[n]} if n in CTX_TO else {}), **({'x': CTX_X[n], 'go': ['', n.replace('서울역', '서울')]} if n in CTX_X else {}))
        if h: hj[n] = h
    # 도식
    S = dict(zip(['반석','지족','노은','월드컵경기장','현충원'], [(-160, y) for y in (-310, -255, -200, -145, -90)]))
    S.update({'구암': (-80,0),'유성온천': (0,0),'갑천': (85,0),'월평': (180,0),'갈마': (270,0),'정부청사': (360,0),'시청': (420,60),'탄방': (480,120),'용문': (540,180),'용두': (600,240),'오룡': (660,300),
      '서대전네거리': (720,360),'중구청': (805,360),'중앙로': (890,360),'대전역': (990,360),'대동': (1150,360),'신흥': (1240,410),'판암': (1290,460),'식장산': (1340,510)})
    for n, y in zip(['상대','원골','대전시립박물관','도안','용계','대정','원앙네거리'], range(52, 420, 54)): S[n] = (0, y)
    S.update({'관저네거리': (0,450),'진잠네거리': (-110,450),'관저': (80,450),'가수원네거리': (160,450),'정림삼거리': (235,450),'도마·복수': (310,450),'도마네거리': (415,360),'버드내네거리': (480,360),'유천': (542,360),'서대전역': (600,360),
      '대사': (770,410),'보문산공원': (855,460),'인동': (990,425),'대전역(혁신도시)': (1050,285),'자양': (1240,215),'가양': (1240,110),'대전복합터미널': (1130,0),'용전': (960,0),'중리': (780,0),'오정': (600,0),'오정농수산물시장': (540,0),'둔산': (480,0),'샘머리공원': (420,0),
      '둔산선사유적지': (360,-75),'만년': (360,-145),'국립중앙과학관': (210,-210),'구성': (90,-210),'유성구청': (0,-140),'궁동': (0,-70),'동춘당': (960,-65),'법동': (960,-130),'읍내': (960,-195),'연축': (960,-260),
      '신탄진': (600,-290),'덕암': (600,-215),'회덕': (600,-140),'중촌': (600,120),'문화': (470,450),'가수원': (240,520),'흑석리': (120,590),'계룡': (0,590)})
    S.update({'대평동': (-160,-410),'정부세종청사': (-160,-570),'한별동': (-160,-640),'조치원': (-160,-710),'오송': (0,-790),'충북도청': (240,-790),'청주공항': (340,-890),'천안': (-300,-710),'서울역': (-440,-850)})
    ctx = [S['정부청사'],(50,-310),S['반석'],(-160,-730),(-100,-790),S['충북도청'],S['청주공항']]
    cnp = [S['조치원'], (-440,-710), S['서울역']]
    L1 = [S['반석'],(-160,-60),(-100,0),(360,0),(720,360),(1150,360),(1190,360),S['판암']]
    tr = [(0,450),(0,-210),(360,-210),(360,0),(1240,0),(1240,285),(1225,285),(1150,363),(1075,285),(990,285),(990,460),(820,460),(720,360),(400,360),(310,450),(0,450)]
    kr = [S['신탄진'],(600,400),(550,450),(310,450),(170,590),(0,590)]
    yl_, jj = [S['용전'], S['연축']], [S['관저네거리'], S['진잠네거리']]
    at = {tuple(v) for v in S.values()} - {tuple(S['현충원'])}
    lines = [L1, ctx, cnp, tr, kr, yl_, jj, [S['판암'], S['식장산']]]
    label = lambda n: n
    pre = {'정부청사':'bl','유성온천':'tr','용두':'l','서대전역':'tl','오정':'tr','대동':'b','대전역':'br','도마·복수':'tl','서대전네거리':'tr','관저네거리':'bl','오정농수산물시장':'b','샘머리공원':'t','둔산':'t','인동':'r','대전역(혁신도시)':'t','용전':'b','식장산':'r','천안':'b','서울역':'r'}
    rivers = [(20, spline([(-60,1100),(60,680),(130,540),(195,440),(150,250),(130,60),(140,-60),(230,-150),(300,-235),(430,-250),(500,-320),(540,-420)])),
              (15, spline([(380,1100),(400,680),(395,450),(435,350),(520,250),(570,180),(520,60),(510,-80),(440,-190),(430,-250)])),
              (11, spline([(1100,1100),(1010,680),(925,480),(940,360),(880,220),(740,120),(600,60),(515,30)])),
              (26, spline([(2300,-820),(1400,-560),(980,-420),(760,-350),(540,-400),(200,-440),(-300,-520),(-1300,-600)]))]
    st = [(0, C1, [rounded(L1, at=at)], names1)]
    P2 = loop + [r[1] for r in DJ2Y + DJ2J]
    pl = [('pD1', C1, [rounded([S['판암'], S['식장산']])], ['식장산', '판암']), ('pD2', C2, [rounded(tr, 22, at), rounded(yl_), rounded(jj)], P2), ('pCC', CK, [rounded(kr, at=at)], [r[0] for r in CC]), ('pCX', CX, [rounded(ctx, at=at), rounded(cnp, 60)], [r[0] for r in CTX + CTX_N])]
    order = names1 + [n for n in signs if n not in names1]
    sch = to_metro(svg({n: S[n] for n in order}, st, pl, rivers, [], lines, label, pre), S['서울역'], S['천안'])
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
    for n, _, _, q in CTX + CTX_N:
        if q: pt[n] = P(*q)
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
follow = railway(kl)
kg = [krpt[0]]
for a, b in zip(krpt, krpt[1:]): kg += follow(a, b) + [b]
kg = simplify(kg, 2.5)
pt['관저네거리'] = min(((math.dist(a, b), a) for a in flat(ring, 2) for b in flat(jb, 2)))[1]
north = (pt['천안'][0] - 250, pt['천안'][1] - 500)
geo = svg({n: pt[n] for n in order if n in pt}, [(0, C1, [spline(geo1)], names1)],
  [('pD1', C1, [dline([pt['판암'], pt['식장산']])], ['식장산', '판암']), ('pD2', C2, [dline(ring), dline(yb), dline(jb)], P2), ('pCC', CK, [dline(kg, .1)], [r[0] for r in CC]), ('pCX', CX, [spline([pt[r[0]] for r in CTX]), dline([pt['조치원'], pt['천안']])], [r[0] for r in CTX] + ['천안'])],
  [(RW[e['tags']['name']], dline(l, 3)) for e, l in rv], [], [geo1, simplify(ring, 1), simplify(yb, 1), jb, kg, [pt[r[0]] for r in CTX], [pt['조치원'], pt['천안'], north]], lambda n: n, {'천안': 'r'})
geo = to_seoul(geo, pt['천안'], north)
geo = re.sub(r'viewBox="(\S+) (\S+) (\S+) (\S+)"', lambda m: f'viewBox="{int(m[1])-250} {int(m[2])-520} {int(m[3])+250} {int(m[4])+520}"', geo, count=1)   # 서울역 방면 글자 자리
write('dj', {'title': '대전 도시철도 노선도', 'n': 4, 'last': {'1호선': {'정부청사': {'wk': '00:00', 'hol': '00:00'}}}, 'lines': [['1호선', C1]], 'planned': [['pD2', '2호선 트램', C2, '2030~2031'], ['pCC', '충청권 광역철도', CK, '2029'], ['pD1', '1호선 식장산', C1, '2027'], ['pCX', 'CTX', CX, '계획']], 'home': [540, 130], 'homeg': [0, 60], 'note': '역 위치: <a href="https://www.openstreetmap.org/copyright">© OpenStreetMap 기여자</a> · 시각표: 대전교통공사(2026-03-30)',
  'lname': {'2호선|대전역(혁신도시)': '대전역', '충청권 광역철도|서대전역': '서대전', '충청권 광역철도|도마·복수': '도마', 'CTX|정부청사': '정부대전청사'}}, signs, hj, sub, dj_tt(), sch, geo)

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
n3 = [r[1] for r in GJ3]; ch = chain(['중흥삼거리'] + n3 + ['유덕'])
for no, n, en, h, _ in GJ3:
    signs.setdefault(n, []).append(dict(l='2호선', c=G2, op='etc', no=str(no), prev=ch[n][0], next=ch[n][1], en=en, plan='2035', k='pG3')); hj[n] = h
signs['중흥삼거리'][0]['next'] = ['전남대']; signs['유덕'][0]['prev'] = ['운남']
S = {'평동': (-520,150),'도산': (-465,95),'광주송정역': (-410,40),'송정공원': (-340,0),'공항': (-250,0),'김대중컨벤션센터': (-130,0),'상무': (-20,0)}
for i, n in enumerate(['운천','쌍촌','화정','농성','돌고개','양동시장','금남로5가','금남로4가']): S[n] = (55 + 66*i, 0)
S.update({'문화전당': (600,58),'남광주': (650,190),'학동·증심사입구': (650,265),'소태': (650,330),'녹동': (650,395),
  '유덕': (-20,-195),'시청': (-20,-130),'치평': (-20,-65),'운천저수지': (-20,65),'금호': (-20,125),'풍금사거리': (-20,185),'월드컵경기장': (60,260),'풍암호수공원': (150,260),'금당산입구': (236,260),'무등시장': (314,260),'백운광장': (388,260),'기독병원입구': (464,260),'방림': (536,260),
  '조선대': (700,140),'법원입구': (755,50),'산수': (755,-30),'교대': (660,-120),'중흥삼거리': (560,-120)})
S.update({'전남대': (490,-170),'용봉': (440,-235),'오치': (440,-280),'매곡': (440,-325),'삼각': (440,-370),'일곡': (440,-415),'본촌산단': (340,-490),'양산공원': (270,-490),'양산': (200,-490),'용두': (130,-490),'신용': (60,-490),
  '쌍암': (-20,-490),'첨단': (-90,-490),'응암공원': (-160,-490),'장덕': (-290,-415),'수완': (-290,-365),'신가': (-290,-315),'운남': (-290,-265)})
L3 = [S['중흥삼거리'],(540,-120),(440,-220),(440,-430),(380,-490),(-230,-490),(-290,-430),(-290,-250),(-235,-195),S['유덕']]
L1 = [S['평동'],(-370,0),(542,0),(650,108),S['녹동']]
L2 = [S['유덕'],(-20,260),(580,260),(755,85),(755,-120),S['중흥삼거리']]
rivers = [(24, spline([(40,-900),(20,-490),(-30,-350),(-140,-220),(-170,-120),(-190,20),(-250,170),(-330,330),(-420,470),(-620,900)])),
          (11, spline([(-165,-130),(-20,-162),(150,-110),(300,-55),(418,0),(520,80),(590,160),(612,226),(690,300),(705,470),(720,900)])),
          (15, spline([(-760,-500),(-600,-120),(-540,20),(-492,123),(-430,230),(-330,330)]))]
pre = {'상무':'tr','남광주':'r','김대중컨벤션센터':'b','녹동':'r','중흥삼거리':'t'}
gorder = n1 + [n for n in n2 if n not in n1] + n3
sch = svg({n: S[n] for n in gorder}, [(0, G1, [rounded(L1)], n1)], [('pG2', G2, [rounded(L2, 40)], n2), ('pG3', G2, [rounded(L3)], n3 + ['중흥삼거리', '유덕'])], rivers, [], [L1, L2, L3], lambda n: n, pre)
P = proj(35.146, 126.86, 105); pt = {}
al = {'광주송정': '광주송정역', '김대중컨벤션센터(마륵)': '김대중컨벤션센터'}
for e in jl('o_gj.json'):
    t = e.get('tags', {}); n = al.get(t.get('name'), t.get('name')); q = e.get('center', e)
    if e['type'] == 'way' or 'lat' not in q: continue
    if n in n1 and t.get('station') == 'subway': pt[n] = P(q['lat'], q['lon'])
    elif n in n2 and n not in n3 and n not in n1 and n not in pt: pt[n] = P(q['lat'], q['lon'])
w = {e['id']: [P(g['lat'], g['lon']) for g in e['geometry']] for e in jl('g_gj.json')}
g3 = [pt['중흥삼거리']] + w[727511347] + w[545403844][1:] + w[705506750][1:] + w[1434887138][1:] + [pt['유덕']]
L = sum(math.dist(a, b) for a, b in zip(g3, g3[1:])); print('  2단계 길이 km', round(L / 105, 2), '(자료 20.9)')
for no, n, _, _, km in GJ3:
    t = (km - 16.2) / 20.9 * L
    for a, b in zip(g3, g3[1:]):
        d = math.dist(a, b)
        if t <= d: pt[n] = (a[0]+(b[0]-a[0])*t/d, a[1]+(b[1]-a[1])*t/d); break
        t -= d
print('  광주 좌표 없음', set(gorder) - set(pt))
rv = ways('r_gj.json', P, lambda t: t['name'] in ('영산강', '광주천', '황룡강')); RW = {'영산강': 26, '광주천': 10, '황룡강': 16}
geo1 = [pt[n] for n in n1]; geo2 = [pt[n] for n in n2]
geo = svg({n: pt[n] for n in gorder}, [(0, G1, [spline(geo1)], n1)], [('pG2', G2, [spline(geo2)], n2), ('pG3', G2, [dline(g3)], n3 + ['중흥삼거리', '유덕'])], [(RW[e['tags']['name']], dline(l, 3)) for e, l in rv], [], [geo1, geo2, simplify(g3, 1)], lambda n: n)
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
write('gj', {'title': '광주 도시철도 노선도', 'n': 2, 'lines': [['1호선', G1]], 'planned': [['pG2', '2호선 1단계', G2, '2028'], ['pG3', '2호선 2단계', G2, '2035']], 'home': [100, -40], 'homeg': [0, -60], 'note': '역 위치: <a href="https://www.openstreetmap.org/copyright">© OpenStreetMap 기여자</a> · 시각표: 광주교통공사', 'mid': {'1호선': {'소태': '평동'}}}, signs, hj, sub, tt, sch, geo)
