"""서울 심야버스 노선도 만들기 → ../map.svg(도식), ../geo.svg(지형), ../data.json

쓰는 법: python3 build.py 서울시버스노선별정류소정보(날짜).xlsx
자료: 서울 열린데이터광장 OA-1095. 노선 순서와 정류소 이름은 모두 이 파일과 대조하고,
      어긋나면 멈춘다. 노선이 바뀌면 아래 ROUTES 와 POS 를 고치고 다시 돌리면 된다.
"""
import collections, html, itertools, json, math, random, re, sys
from pathlib import Path
import openpyxl

HERE = Path(__file__).resolve().parent; OUT = HERE.parent; SUB = OUT.parent / 'subway'
U = 40      # 격자 한 칸(px)
GAP = 5.2   # 나란히 가는 노선 사이
HUB = 20    # 한 정류소에 서는 서울 버스 노선이 이만큼이면 환승 거점

# 번호: (색, 운행 구간, 첫차~막차, 배차, 본선, [한 방향만 다니는 갈래]). ~는 서지 않고 지나는 곳
ROUTES = {
 'N13': ('#E4572E', '상계동 ↔ 장지동', '23:30~03:40', '20~30분', '상계주공7단지 노원 중계 하계 공릉 태릉입구 석계 돌곶이 한예종 외대앞 청량리 제기동 신설동 동묘앞 동대문 DDP 동대입구 약수 버티고개 한강진 한남오거리 신사 논현 강남 역삼 선릉 삼성 종합운동장 잠실새내 잠실 석촌 송파 가락시장 문정 장지 복정', []),
 'N15': ('#2E9E5B', '우이동 ↔ 남태령', '23:30~03:30', '15~30분', '우이동 방학사거리 쌍문 수유 미아 미아사거리 길음 미아리고개 성신여대입구 보문 신설동 동묘앞 동대문 종로5가 종로4가 종로3가 종로2가 을지로입구 숭례문 서울역 숙대입구 삼각지 신용산 노들섬 노들 노량진 장승배기 성대시장 신대방삼거리 당곡 신림 봉천 서울대입구 낙성대 사당 남태령', []),
 'N16': ('#2F6FDE', '도봉산 ↔ 온수동', '23:50~03:45', '20~30분', '도봉산 도봉 방학 쌍문 수유 미아 미아사거리 길음 미아리고개 성신여대입구 한성대입구 혜화 이화동 동대문 DDP 충무로 명동 회현 서울역 공덕 마포 여의도 영등포 신도림 구로 고척돔 개봉 오류동 온수', ['회현 숭례문 시청 서울역', '시청 광화문']),
 'N26': ('#D4148C', '개화동 ↔ 신내동', '00:00~03:25', '20~25분', '개화 개화산 공항시장 송정 마곡 발산 등촌 염창 선유도 당산 _양화대교 합정 홍대입구 동교동 신촌 이대 아현 충정로 서대문 경희궁 광화문 종각 종로2가 종로3가 종로4가 종로5가 동대문 동묘앞 신설동 제기동 청량리 중랑 상봉 망우 신내', []),
 'N30': ('#8A6D1D', '강일동 ↔ 서울역', '23:10~03:50', '30~35분', '강동공영차고지 상일동 고덕 명일 굽은다리 길동 강동 천호 광나루 아차산 군자 장한평 답십리 용두 신설동 동묘앞 동대문 DDP 을지로4가 을지로3가 을지로입구 숭례문 서울역', []),
 'N31': ('#0E9AA7', '강일동 ↔ 정릉동', '23:30~03:50', '35~40분', '강동공영차고지 상일동 고덕 암사 천호 강동구청 몽촌토성 잠실 잠실새내 종합운동장 삼성 선릉 역삼 강남 논현 신사 한남오거리 한강진 이태원 을지로입구 종로2가 종로3가 종로4가 혜화 한성대입구 성신여대입구 아리랑고개 정릉 국민대', ['종로4가 종로5가 혜화']),
 'N37': ('#7B4FD0', '진관동 ↔ 장지동', '00:00~03:10', '25~30분', '진관공영차고지 구파발 연신내 불광 녹번 홍제 무악재 독립문 영천시장 서대문 경희궁 광화문 종각 종로2가 명동성당 한남오거리 신사 논현 강남 뱅뱅사거리 양재 매봉 도곡 대치 대모산입구 일원 수서 가락시장 문정 장지 복정', []),
 'N51': ('#5B8C1A', '시흥동 ↔ 하계동', '23:40~03:45', '30분', '시흥동 시흥사거리 금천구청 구로디지털단지 대림 신도림 영등포 영등포시장 당산 _양화대교 합정 홍대입구 동교동 신촌 이대 아현 충정로 시청 광화문 경복궁 안국 창덕궁 이화동 동대문 동묘앞 신설동 안암오거리 고려대 종암 월곡 상월곡 돌곶이 북서울꿈의숲 인덕대 하계', ['충정로 숭례문 시청']),
 'N61': ('#C62839', '신정동 ↔ 상계동', '23:40~04:10', '10~30분', '양천공영차고지 서부트럭터미널 개봉 디지털단지오거리 난곡입구 신림 봉천 서울대입구 낙성대 사당 서울고 남부터미널 교대 강남 역삼 선릉 삼성 봉은사 청담 건대입구 어린이대공원 군자 중화 먹골 태릉입구 공릉 하계 중계 노원 상계주공7단지', []),
 'N62': ('#F08A00', '신정동 ↔ 면목동', '23:40~03:10', '15~20분', '양천공영차고지 신월시영 신정 목동 등촌 염창 선유도 _양화대교 합정 홍대입구 동교동 신촌 이대 아현 충정로 시청 을지로입구 종로2가 종로3가 종로4가 종로5가 DDP 신당 상왕십리 왕십리 한양대 뚝섬 성수 건대입구 어린이대공원 군자 중곡 용마산 면목동', ['충정로 숭례문 시청']),
 'N64': ('#1F8FE0', '개화동 ↔ 염곡동', '23:40~03:15', '30~35분', '개화 개화산 신방화 마곡나루 마곡 발산 우장산 화곡 까치산 신정 목동 오목교 영등포시장 영등포 신길 대방 노량진 장승배기 상도 숭실대입구 남성 이수 내방 서초 교대 강남 역삼 강남세브란스 구룡사', []),
 'N72': ('#B5479B', '수색동 ↔ 신내동', '23:30~03:45', '30~40분', '은평공영차고지 상암DMC 월드컵경기장 마포구청 망원시장 합정 홍대입구 동교동 신촌 서강대 대흥 공덕 효창공원앞 삼각지 녹사평 이태원 한강진 버티고개 약수 청구 동묘앞 신설동 제기동 청량리 서울시립대 사가정 면목 상봉 망우 양원 신내', []),
 'N73': ('#00877A', '구산동 ↔ 장지동', '23:30~03:35', '35분', '구산동 구산 응암 새절 증산 홍대입구 동교동 신촌 이대 아현 충정로 시청 을지로입구 을지로3가 을지로4가 DDP 신당 상왕십리 왕십리 한양대 뚝섬 성수 건대입구 자양동 잠실 송파나루 오금 개롱 거여 위례 복정', ['충정로 숭례문 시청']),
 'N75': ('#4A5BC4', '진관동 ↔ 신림동', '23:30~03:50', '25~30분', '진관공영차고지 구파발 연신내 구산 응암 명지대 가좌 동교동 신촌 이대 아현 충정로 서대문 경희궁 광화문 시청 숭례문 서울역 숙대입구 삼각지 녹사평 반포한강공원 고속터미널 반포 논현 강남 교대 남부터미널 서울고 사당 낙성대 서울대입구 봉천 신림 서원 서울대벤처타운 관악산입구', []),
 '심야A21': ('#7A8290', '합정역 ↔ 동대문역', '23:30~04:10', '70분', '합정 홍대입구 동교동 신촌 이대 아현 충정로 서대문 경희궁 광화문 종각 종로2가 종로3가 종로4가 종로5가 동대문', []),
 '새벽A148': ('#3E7C9E', '상계역 ↔ 고속터미널', '평일 03:30 상계역 출발 · 하루 한 번 왕복', '', '상계 노원구청 쌍문 수유 미아 미아사거리 종암 고려대 제기동 왕십리 서울숲 압구정 신사 논현 반포 고속터미널', []),
 '새벽A160': ('#B8430F', '도봉산역 ↔ 영등포역', '평일 03:30 도봉산역 출발 · 하루 한 번 왕복', '', '도봉산 도봉 방학 쌍문 수유 미아 미아사거리 길음 미아리고개 성신여대입구 한성대입구 혜화 종로4가 종로3가 종로2가 종각 광화문 경희궁 서대문 충정로 공덕 마포 여의도 영등포', ['종로4가 종로5가 혜화']),
 '새벽A504': ('#D1497A', '금천구청 ↔ 광화문', '평일 03:30 금천구청 출발 · 하루 한 번 왕복', '', '금천구청 난곡입구 신림 ~당곡 ~신대방삼거리 성대시장 ~장승배기 노량진 노들 ~노들섬 신용산 삼각지 숙대입구 서울역 ~숭례문 시청 광화문', []),
 '새벽A741': ('#8A7560', '구파발역 ↔ 양재역', '평일 03:30 구파발역 출발 · 하루 한 번 왕복', '', '구파발 연신내 불광 녹번 홍제 ~무악재 독립문 영천시장 ~서대문 경희궁 광화문 ~종각 종로2가 명동성당 한남오거리 신사 논현 강남 ~뱅뱅사거리 양재', []),
}
NOTE = {'심야A21': '자율주행버스. 토·일요일은 쉰다', '새벽A148': '자율주행버스', '새벽A160': '자율주행버스. 서서 탈 수 없다', '새벽A504': '자율주행버스. 서서 탈 수 없다', '새벽A741': '자율주행버스'}
DAWN = {k for k in ROUTES if k.startswith('새벽')}     # 가운데가 빈 선으로 그린다

# 자리(칸). 실제 방위를 지키되 선은 곧게 편다
POS = dict((n, (float(x), float(y))) for n, x, y in (l.split() for l in '''
합정 -18 0|홍대입구 -16 0|동교동 -14.2 0|신촌 -12.4 0|이대 -10.8 0|아현 -9.3 0|충정로 -7.8 0|서대문 -6 0|경희궁 -4.3 0|광화문 -2.6 0|종각 -.9 0|종로2가 .8 0|종로3가 2.4 0|종로4가 4 0|종로5가 5.6 0|동대문 7.6 0|동묘앞 9.6 0|신설동 11.6 0|제기동 13.6 0|청량리 15.2 0
시청 -2.6 2|숭례문 -2.6 4|서울역 -2.6 6|숙대입구 -2.6 7.7|삼각지 -2.6 9|신용산 -2.6 10.6|노들섬 -2.6 12.6|노들 -4.4 14.4|노량진 -6.6 14.4
을지로입구 .8 2|을지로3가 4.2 2|을지로4가 5.9 2|DDP 7.6 2|명동성당 3.4 3.5|충무로 4.6 5|명동 1.8 5|회현 -.4 5
녹사평 -.4 9|이태원 1.6 9|한강진 4.6 9|한남오거리 4.9 11|버티고개 5.8 7.4|약수 7.6 5.6|동대입구 7.6 3.8|청구 8.7 4.5
신사 4.9 14|논현 4.9 15.6|강남 4.9 18|역삼 6.7 18|선릉 8.5 18|삼성 10.4 18|종합운동장 12.6 18|잠실새내 14.7 18|잠실 17 18|석촌 18.3 19.3|송파 19.6 20.6|가락시장 21 22|문정 21 23.6|장지 21 25.2|복정 21 26.8
반포한강공원 -.4 13.8|고속터미널 -.4 15.6|반포 2.2 15.6|교대 1.9 18|서초 0 18|내방 -1.4 19.4|이수 -3.4 19.4|남성 -5.4 19.4|숭실대입구 -6.8 18|상도 -6.8 16.4|남부터미널 1.9 20|서울고 -.8 22
장승배기 -8.6 16.4|신대방삼거리 -10.2 18|당곡 -12 19.8|신림 -12 22|봉천 -10 22|서울대입구 -8 22|낙성대 -6 22|사당 -4 22|남태령 -4 23.8|서원 -12 23.6|서울대벤처타운 -12 25.2|관악산입구 -12 26.8
뱅뱅사거리 4.9 19.7|양재 4.9 21.5|매봉 6 21.5|도곡 8.8 21.5|대치 11.6 21.5|대모산입구 13.2 23.1|일원 15.2 23.1|수서 17.4 23.1|강남세브란스 6.7 19.9|구룡사 6.7 24
위례 24.6 25|거여 24.6 23|개롱 23.2 21.6|오금 21.8 20.2|송파나루 19.6 18|몽촌토성 18.4 16.6|강동구청 19.8 15.2|천호 21.2 13.8|강동 22.9 13.8|길동 24.4 13.8|굽은다리 25.8 12.4|명일 25.8 10.8|고덕 25.8 9|상일동 28 9|강동공영차고지 30 9|암사 22.6 11.4
광나루 19.6 9.8|아차산 19.2 7.6|군자 18 6.4|장한평 16.4 4.8|답십리 14.8 3.2|용두 13.9 2.3|어린이대공원 18 7.9|건대입구 17 9.2|성수 14.4 9.2|뚝섬 12.8 7.6|한양대 12.8 6|왕십리 12.8 4.4|상왕십리 11.6 3.2|신당 10.4 2|자양동 17 11.8|청담 11.8 14.4|봉은사 10.4 15.8
중곡 19.4 5|용마산 20.8 3.6|면목동 20.8 0|서울시립대 16.4 1.2|사가정 22.4 1.2|면목 22.4 -.7|상봉 22.4 -2.6|중랑 20.2 -2.6|망우 24.4 -2.6|양원 27 -2.6|신내 27 -4.6
중화 18 -4.2|먹골 18 -5.8|태릉입구 18 -7.6|공릉 18 -9.4|하계 18 -11.2|중계 18 -13|노원 18 -14.8|상계주공7단지 18 -16.6
외대앞 15.2 -2.2|한예종 15.2 -3.9|돌곶이 15.2 -5.6|석계 16.3 -7.6|안암오거리 11.6 -1.6|고려대 11.6 -3.1|종암 11.6 -4.6|월곡 12.6 -5.6|상월곡 13.9 -5.6|북서울꿈의숲 14 -8.2|인덕대 14 -10
경복궁 -1.2 -1.4|안국 .8 -1.4|창덕궁 2.8 -1.4|이화동 6.2 -1.4|혜화 5.2 -2.4|한성대입구 6.6 -3.8|성신여대입구 8 -5.2|보문 9.5 -2.1|미아리고개 8 -6.8|길음 8 -8.4|미아사거리 8 -10|미아 8 -11.6|수유 8 -13.2|쌍문 8 -14.8|방학 9.6 -16.4|도봉 9.6 -18|도봉산 9.6 -19.6|방학사거리 6.6 -16.2|우이동 5 -17.8|아리랑고개 6.6 -6.6|정릉 5.2 -8|국민대 3.4 -9.8
독립문 -6 -1.8|무악재 -6 -3.4|홍제 -6 -5|녹번 -7.4 -6.4|불광 -8.8 -7.8|연신내 -10.2 -9.2|구파발 -11.8 -10.8|진관공영차고지 -13.4 -12.4|구산 -12.8 -7.8|응암 -12.8 -6.2|명지대 -12.8 -4.2|가좌 -12.8 -2.4|구산동 -14.4 -9.4|새절 -14.2 -4.8|증산 -15.4 -3.6
망원시장 -19.4 -1.4|마포구청 -19.4 -3|월드컵경기장 -20.8 -4.4|상암DMC -22.2 -5.8|은평공영차고지 -22.2 -7.8
서강대 -12.4 2.2|대흥 -11 3.6|공덕 -8.3 6.3|효창공원앞 -6.9 7.7|마포 -9.6 7.6|여의도 -12.4 10.4|영등포 -14.6 14.4|신길 -12 14.4|대방 -9.4 14.4|영등포시장 -16.2 12.8|당산 -18 7|선유도 -19.6 5.4|_양화대교 -18 3.8|염창 -21.7 5.4|등촌 -23 5.4
발산 -27 1.4|마곡 -28.4 0|송정 -30.4 -2|공항시장 -30.4 -3.7|개화산 -30.4 -5.4|개화 -30.4 -7.2|마곡나루 -28.4 -1.7|신방화 -28.4 -3.3|우장산 -27 3.4|화곡 -27 5.2|까치산 -27 7|신정 -25 9|목동 -23 9|오목교 -20 9|신월시영 -27 11|양천공영차고지 -27 13.4|서부트럭터미널 -27 15.2|개봉 -25 17.2|고척돔 -22.6 17.2|구로 -20.2 17.2|신도림 -17.4 17.2|오류동 -26.8 19|온수 -28.6 20.8
상계 20.6 -15.6|노원구청 15.4 -13.9|서울숲 11.2 9|압구정 8 14|난곡입구 -14.4 22|성대시장 -9.4 17.2|영천시장 -6 -.9
디지털단지오거리 -21 21.2|대림 -17.4 18.8|구로디지털단지 -17.4 20.4|금천구청 -17.4 24|시흥사거리 -17.4 25.6|시흥동 -17.4 27.2
'''.strip().replace('\n', '|').split('|')))
# 두 정류소 사이에서 꺾이는 자리
BEND = {tuple(k.split('-')): [tuple(map(float, p.split(','))) for p in v.split()] for k, v in (l.split(':') for l in '''
충정로-시청:-5.8,2|충정로-숭례문:-7.8,1.7 -5.5,4|시청-서울역:-3.9,3 -3.9,5|숭례문-을지로입구:-.6,4|충무로-DDP:|회현-숭례문:-1.4,4|회현-서울역:-1.6,5|종로2가-명동성당:3.4,2.6|명동성당-한남오거리:3.4,9.5|한강진-한남오거리:4.9,9.3|을지로입구-이태원:.8,8.2
한강진-버티고개:4.6,8.6|청구-동묘앞:9.6,3.6|약수-청구:|서울고-남부터미널:-.1,22|수서-가락시장:19.9,23.1|복정-위례:22.8,26.8|천호-암사:22.6,12.4|암사-고덕:22.6,10.6 24.2,9|천호-광나루:19.6,12.2|광나루-아차산:19.6,8|어린이대공원-건대입구:18,8.2|서울시립대-사가정:|청량리-중랑:17.8,-2.6|망우-신내:26.4,-4.6
석계-돌곶이:15.2,-6.5|종암-월곡:|돌곶이-북서울꿈의숲:14,-6.8|인덕대-하계:15.2,-11.2|종로4가-혜화:4,-1.2|종로5가-혜화:5.6,-2|보문-성신여대입구:8,-3.6|연신내-구산:-11.4,-9.2|증산-홍대입구:-16,-3|가좌-동교동:-12.8,-1.4|효창공원앞-삼각지:-5.6,9|공덕-서울역:-8,6|충정로-공덕:-8.3,.5|쌍문-노원구청:9,-14.8 9.9,-13.9|노원구청-상계:18.9,-13.9|미아사거리-종암:11.6,-6.4|고려대-제기동:12.9,-3.1 13.6,-2.4|제기동-왕십리:13.6,3.6|왕십리-서울숲:11.2,6|서울숲-압구정:11.2,10.8|금천구청-난곡입구:-16.4,24|여의도-영등포:-14.6,12.6|영등포시장-당산:-16.2,8.8|선유도-_양화대교:|신방화-개화산:|디지털단지오거리-난곡입구:-20.2,22|서초-내방:|한성대입구-혜화:|노들섬-노들:
'''.strip().replace('\n', '|').split('|'))}

# 정류소 이름을 찾는 규칙. 적지 않은 곳은 '이름+역'
PAT = {k: v for k, v in (l.split('=') for l in '''
상계주공7단지=^상계주공7단지$|온수골사거리~한예종=한국예술종합학교~외대앞=^외대앞~청량리=청량리역환승센터~DDP=동대문역사문화공원$|동대문역사문화공원역|을지로6가~동대입구=동국대입구~한강진=한강진역|블루스퀘어~한남오거리=한남오거리|순천향대학병원~강남=강남역~잠실=잠실역~복정=복정역~제기동=제기동역|^경동시장~신설동=신설동역~동묘앞=^동묘앞|성동공업고등학교
우이동=우이동도선사입구~방학사거리=^방학사거리~길음=길음뉴타운~미아리고개=미아리고개~성신여대입구=성신여대입구~종로5가=종로5가역~종로4가=종로4가~종로3가=종로3가역~종로2가=^종로2가~을지로입구=을지로입구|^롯데백화점$|롯데영플라자|우리은행종로지점~숭례문=숭례문|북창동.남대문시장~서울역=서울역버스환승센터|서울역서부~숙대입구=숙대입구~삼각지=삼각지역|^전쟁기념관$~노들섬=노들섬~신림=신림사거리|신림역|신림동별빛거리입구~사당=사당역|사당1동상점가|대항병원~장승배기=장승배기역|동작구청
방학=방학역~한성대입구=한성대학교~혜화=혜화역~이화동=^이화동~여의도=여의도환승센터~고척돔=고척스카이돔~회현=회현역~시청=^시청|^서울광장|시청입구|소공동주민센터~광화문=광화문역~도봉=도봉역
신내=중랑공영차고지|신내역~선유도=선유도공원입구~합정=합정역~이대=^이대역~경희궁=서울역사박물관~서대문=서대문역
강동공영차고지=^강동공영차고지~상일동=상일동역~답십리=답십리역사거리~용두=동대문구청|용두역~몽촌토성=몽촌토성역|올림픽회관~강동구청=강동구청역~아리랑고개=^아리랑고개~국민대=^국민대앞~이태원=이태원역
진관공영차고지=^진관공영차고지~명동성당=명동성당|국가인권위~뱅뱅사거리=^뱅뱅사거리~대모산입구=대모산입구역~일원=일원본동주민센터~수서=수서역~문정=문정로데오~가락시장=가락시장
시흥동=범일운수종점~시흥사거리=^시흥사거리~금천구청=^금천구청~경복궁=^경복궁$~창덕궁=^창덕궁~안암오거리=^안암오거리~고려대=^고려대학교앞|^고대앞|^고려대역~종암=^종암경찰서|^종암동주민센터~북서울꿈의숲=^북서울꿈의숲~인덕대=^인덕대학교
양천공영차고지=^양천공영차고지~서부트럭터미널=서부트럭터미널~디지털단지오거리=^디지털단지오거리~서울고=^서울고등학교~남부터미널=^남부터미널~봉은사=봉은사~어린이대공원=어린이대공원역|어린이대공원앞|능동교회앞
신월시영=신월시영아파트~면목동=^중화중학교~성신여대=성신여대~강남세브란스=강남세브란스병원~구룡사=구룡사
은평공영차고지=은평공영차고지|은평권역공영차고지~상암DMC=누리꿈스퀘어|상암DMC홍보관~월드컵경기장=월드컵공원~마포구청=^마포구청~망원시장=^망원시장~신촌=신촌오거리|신촌로터리|신촌역~서강대=^서강대학교~청구=청구역~서울시립대=^서울시립대~양원=양원역~면목=면목역
노원구청=^노원구청~왕십리=^왕십리역|[.]왕십리역|^성동구청~서울숲=^뚝섬서울숲~난곡입구=^난곡입구~성대시장=^성대시장~영천시장=^영천시장
구산동=선진운수종점~자양동=자양동잠실대교북단~위례=^위례~동교동=^동교동삼거리~명지대=^명지대$~반포한강공원=한강시민공원입구~관악산입구=관악산입구~종각=종각역~구로=구로역~건대입구=건대입구역~종합운동장=^잠실종합운동장~신대방삼거리=^신대방삼거리~낙성대=^낙성대입구~한양대=^한양대정문~영등포시장=^영등포시장~고속터미널=^고속터미널~노량진=노량진역|^노량진수산시장~서초=서초역|^대법원앞~공덕=공덕역|^공덕시장
'''.strip().replace('\n', '~').split('~'))}
LABEL = {'여의도': '여의도환승센터', '선유도': '선유도공원', '고척돔': '고척스카이돔', '동교동': '동교동삼거리', '신월시영': '신월시영아파트',
         '강남세브란스': '강남세브란스병원', '구룡사': '염곡동·구룡사', '종암': '종암경찰서', '상암DMC': '상암 DMC', '면목동': '면목동 종점', '구산동': '구산동 종점', '시흥동': '시흥동 종점', '한예종': '한국예술종합학교', '서울고': '서울고등학교'}
# 이름 아래 작게 적는 랜드마크. 역 이름만으로 어딘지 알기 어려운 것만
MARK = {'종로4가': '종묘', '광화문': '세종문화회관', '시청': '덕수궁·서울광장', '숭례문': '남대문시장', '을지로입구': '롯데백화점', 'DDP': '동대문역사문화공원', '삼각지': '전쟁기념관', '한강진': '블루스퀘어', '한남오거리': '순천향대병원', '삼성': '코엑스',
        '잠실': '롯데월드', '몽촌토성': '올림픽공원', '장지': '가든파이브', '이화동': '이화장', '혜화': '대학로·마로니에공원', '경희궁': '서울역사박물관', '청량리': '환승센터', '서울역': '환승센터', '영등포': '타임스퀘어', '천호': '현대백화점', '가락시장': '가락몰', '제기동': '서울약령시', '종로5가': '광장시장',
        '종로3가': '탑골공원', '개화': '환승센터', '도봉산': '환승센터', '복정': '환승센터', '가좌': '모래내시장', '자양동': '잠실대교 북단', '신내': '중랑공영차고지', '안국': '인사동', '우이동': '도선사 입구', '마곡나루': '서울식물원', '상암DMC': 'MBC·YTN', '월드컵경기장': '월드컵공원', '아리랑고개': '아리랑시네센터', '관악산입구': '서울대'}
STN = {'서울숲': None, '서울역': '서울', 'DDP': '동대문역사문화공원', '우이동': '북한산우이', '상암DMC': None, '반포한강공원': None, '이화동': None, '한예종': None, '인덕대': None, '동교동': None, '고려대': '고려대', '관악산입구': '관악산'}
QUIET = {'DDP', '종로3가', '한강진'}   # 랜드마크를 지도에는 안 적고 눌렀을 때만 보여 줄 곳
SIDE = {'쌍문': 'l', '광화문': 'br', '시청': 'tl', '성대시장': 'tl', '신대방삼거리': 'br', '동묘앞': 'br', '종로3가': 't', '종로4가': 'b', '종로5가': 'tl', '염창': 't', '선유도': 'bl', '숙대입구': 'r', '숭례문': 'tr'}   # 이름표 자리를 못 박을 때: {'종각': 'b'}

# ── 자료 읽기 ──
rows = list(openpyxl.load_workbook(sys.argv[1], read_only=True).worksheets[0].iter_rows(values_only=True))
assert list(rows[0][:8]) == ['ROUTE_ID', '노선명', '순번', 'NODE_ID', 'ARS_ID', '정류소명', 'X좌표', 'Y좌표'], rows[0]
stops = collections.defaultdict(list); through = collections.defaultdict(set)
for r in rows[1:]:
    stops[r[1]].append((int(r[2]), str(r[3]), str(r[4]), r[5], float(r[6]), float(r[7]))); through[str(r[3])].add(r[1])
geo = (SUB / 'geo.svg').read_text(encoding='utf-8'); lines = json.loads((SUB / 'meta.json').read_text(encoding='utf-8'))['lines']
stn = {}
for t in re.findall(r'<circle[^>]*>', geo[geo.index('<g class="st">'):].split('</g>')[0]):
    stn[re.search('data-n="([^"]*)', t)[1]] = [int(i) for i in re.search('data-l="([^"]*)', t)[1].split()]

# ── 대조 ──
bad = 0; info = {}; used = set(); ll = collections.defaultdict(list)
def hit(n, name): return re.search(PAT.get(n, '^' + re.escape(n) + '역|[.]' + re.escape(n) + '역|호선' + re.escape(n) + '역'), name)
for k, (c, seg, hrs, hw, main, extra) in ROUTES.items():
    S = sorted(stops[k]); main = [n for n in main.split() if n[0] != '~']; ex = [e.split() for e in extra]; assert S, k
    ends = [[i for i, s in enumerate(S) if hit(main[j], s[3])] for j in (0, -1)]
    assert all(ends), (k, main[0], main[-1])
    mid = lambda L: min(abs(i - len(S) / 2) for i in L)
    far = 0 if mid(ends[0]) < mid(ends[1]) else 1; turn = min(ends[far], key=lambda i: abs(i - len(S) / 2))
    fwd = main if far else main[::-1]; info[k] = {}
    for n in dict.fromkeys(main + sum(ex, [])):
        if n[0] == '_': continue
        I = [i for i, s in enumerate(S) if hit(n, s[3])]
        if not I: print('없음', k, n); bad += 1; continue
        a, b = [i for i in I if i <= turn], [i for i in I if i >= turn]
        info[k][n] = [a, b]; ll[n] += [(S[i][4], S[i][5], S[i][1], S[i][3], k) for i in I]
    for half, seq in ((0, fwd), (1, fwd[::-1])):
        last = -1
        for n in seq[1:-1] if len(seq) > 2 else seq:
            I = info[k].get(n, [[], []])[half]
            if not I: continue
            if min(I) < last: print('순서', k, n, '정방향' if not half else '역방향', [S[i][3] for i in I]); bad += 1
            last = min(I)
    info[k]['_ends'] = (fwd[-1], fwd[0])
for n, L in ll.items():
    mx, my = sum(q[0] for q in L) / len(L), sum(q[1] for q in L) / len(L)
    w = max(math.hypot((q[0]-mx)*88.3, (q[1]-my)*111) for q in L)
    if w > .62: print('넓음', n, round(w, 2), sorted({q[3] for q in L}))
for n in POS:
    if n[0] != '_' and n not in ll: print('안 쓰는 자리', n); bad += 1
if bad: sys.exit(f'어긋난 곳 {bad}개')

# ── 그리기: 자리(POS)와 두 정류소 사이 길(pts)만 다르고 도식·지형이 똑같이 쓴다 ──
hub = {n: max(len(through[q[2]]) for q in L) for n, L in ll.items()}
serve = {n: [k for k in ROUTES if n in info[k]] for n in ll}
big = {n for n in ll if hub[n] >= HUB}
def draw(dest, POS, pts, under, SIDE, QUIET, via={}):
    edges = {}; walks = {}; skip = set()
    for k, v in ROUTES.items():
        skip |= {(k, n[1:]) for n in v[4].split() if n[0] == '~'}
        walks[k] = [v[4].replace('~', '').split()] + [e.split() for e in v[5]]
        for w in walks[k]:      # 같은 길로 가다 갈라지는 곳
            for i in range(len(w) - 1, 0, -1):
                m = via.get((w[i-1], w[i])) or via.get((w[i], w[i-1]))
                if m: w.insert(i, m)
        for w in walks[k]:
            for a, b in zip(w, w[1:]): edges.setdefault((a, b) if (b, a) not in edges else (b, a), set()).add(k)
    E_of = lambda a, b: (a, b) if (a, b) in edges else (b, a)
    # 이웃한 구간끼리 왼쪽·오른쪽이 이어지도록 구간 방향을 맞춘다
    pair = collections.Counter()
    for k, ws in walks.items():
        for w in ws:
            for a, b, c in zip(w, w[1:], w[2:]):
                e, f = E_of(a, b), E_of(b, c)
                if e != f and len(edges[e] & edges[f]) > 1: pair[(e, f, (e == (a, b)) == (f == (b, c)))] += 1
    par = {e: (e, True) for e in edges}
    def find(e):
        s = True
        while par[e][0] != e: s = s == par[e][1]; e = par[e][0]
        return e, s
    for (e, f, same), _ in pair.most_common():
        (re_, se), (rf, sf) = find(e), find(f)
        if re_ != rf: par[re_] = (rf, (se == sf) == same)
    flip = {e: not find(e)[1] for e in edges}
    def ang(a, b, at_start=True):
        P = pts(a, b); p, q = P[0], P[1]; return math.atan2(q[1]-p[1], q[0]-p[0])
    want = collections.Counter()   # (왼쪽에 둘 노선, 오른쪽, 묶음) 바람
    comp = {e: find(e)[0] for e in edges}
    for e, rs in edges.items():
        for a, b in (e, e[::-1]):       # b 쪽 끝에서 갈라지는 모양을 본다
            out = {}
            for k in rs:
                nx = [c for w in walks[k][:1] for i, x in enumerate(w) if x == b for c in w[max(0, i-1):i] + w[i+1:i+2] if c != a and (a in w[max(0, i-1):i+2])]
                if nx:
                    P = pts(a, b); base = math.atan2(P[-1][1]-P[-2][1], P[-1][0]-P[-2][0]); out[k] = (ang(b, nx[0]) - base + math.pi) % (2*math.pi) - math.pi
            for x, y in itertools.combinations(sorted(out), 2):
                d = out[x] - out[y]
                if abs(d) > .1:
                    l, r = (x, y) if d < 0 else (y, x)      # 화면에서 각이 작을수록 왼쪽
                    if ((a, b) == e) == flip[e]: l, r = r, l
                    want[(comp[e], l, r)] += 1
    order = {}
    for c in sorted(set(comp.values())):
        R = sorted({k for e in edges if comp[e] == c for k in edges[e]}); best = None; rnd = random.Random(7)
        W = [(l, r, n) for (cc, l, r), n in want.items() if cc == c]
        cost = lambda o: sum(n for l, r, n in W if o.index(l) > o.index(r))
        for _ in range(12 if W else 1):
            o = R[:]; rnd.shuffle(o); s = cost(o); go = True
            while go:
                go = False
                for i in range(len(o)):
                    for j in range(len(o)):
                        q = o[:]; q.insert(j, q.pop(i)); t = cost(q)
                        if t < s: o, s, go = q, t, True
            if best is None or s < best[0]: best = (s, o)
        order[c] = best[1]
    def shift(P, d):
        """꺾은선을 오른쪽으로 d 만큼 나란히 옮긴다"""
        N = [((-(b[1]-a[1])) / math.dist(a, b), (b[0]-a[0]) / math.dist(a, b)) for a, b in zip(P, P[1:])]
        o = [(P[0][0]+N[0][0]*d, P[0][1]+N[0][1]*d)]
        for p, m, n in zip(P[1:], N, N[1:]):
            c = max(.5, 1 + m[0]*n[0] + m[1]*n[1]); o.append((p[0]+(m[0]+n[0])/c*d, p[1]+(m[1]+n[1])/c*d))
        return o + [(P[-1][0]+N[-1][0]*d, P[-1][1]+N[-1][1]*d)]
    def lane(k, a, b):
        e = E_of(a, b); o = [x for x in order[comp[e]] if x in edges[e]]; d = (o.index(k) - (len(o)-1) / 2) * GAP
        if flip[e]: d = -d
        L = shift([(x*U, y*U) for x, y in pts(*e)], d); return L if e == (a, b) else L[::-1]
    def rounded(P, tight=(), R=20):
        """tight: 정류소가 놓인 꼭짓점. 선이 점에서 벗어나지 않게 조금만 굴린다"""
        Q = [P[0]]
        for p in P[1:]:
            if math.dist(p, Q[-1]) > .6: Q.append(p)
        d = f'M{Q[0][0]:.1f},{Q[0][1]:.1f}'
        for a, b, c in zip(Q, Q[1:], Q[2:]):
            def to(q):
                L = math.dist(b, q); t = min(r, L/2) / L; return b[0]+(q[0]-b[0])*t, b[1]+(q[1]-b[1])*t
            r = 7 if b in tight else R; u, v = to(a), to(c); d += f' L{u[0]:.1f},{u[1]:.1f} Q{b[0]:.1f},{b[1]:.1f} {v[0]:.1f},{v[1]:.1f}'
        return d + f' L{Q[-1][0]:.1f},{Q[-1][1]:.1f}'
    def joint(P, L, tight):
        """정류소에서 두 구간을 잇는다. 꺾이면 두 선이 만나는 점으로, 곧으면 점 밑에서 살짝 옮겨 탄다"""
        (ax, ay), (bx, by), (cx, cy), (dx, dy) = P[-2], P[-1], L[0], L[1]
        ux, uy, vx, vy = bx-ax, by-ay, dx-cx, dy-cy; lu, lv = math.hypot(ux, uy), math.hypot(vx, vy); ux, uy, vx, vy = ux/lu, uy/lu, vx/lv, vy/lv
        cr = ux*vy - uy*vx
        if abs(cr) > .3:
            t = ((cx-bx)*vy - (cy-by)*vx) / cr; p = (bx+ux*t, by+uy*t)
            if math.dist(p, (bx, by)) < 45 and math.dist(p, (cx, cy)) < 45: tight.add(p); return P[:-1] + [p], L[1:]
        if math.dist(P[-1], L[0]) < .6: return P[:-1], L if ux*vx + uy*vy < .9999 else L[1:]
        g = min(10, lu/3, lv/3); p, q = (bx-ux*g, by-uy*g), (cx+vx*g, cy+vy*g); tight |= {p, q}
        return P[:-1] + [p], [q] + L[1:]
    paths = []; ink = []; at = collections.defaultdict(list)
    for k, ws in walks.items():
        for i, w in enumerate(ws):
            P = []; tight = set()
            for a, b in zip(w, w[1:]):
                L = lane(k, a, b)
                for n, p in ((a, L[0]), (b, L[-1])):
                    if (k, n) not in skip: at[n].append(p)
                for p, q in zip(L, L[1:]):
                    m = max(1, int(math.dist(p, q) / 6)); ink += [(p[0]+(q[0]-p[0])*j/m, p[1]+(q[1]-p[1])*j/m) for j in range(m+1)]
                if P: P, L = joint(P, L, tight)
                P += L
            paths.append((k, i, rounded(P, tight)))

    # ── 정류소와 이름표 ──
    term = collections.defaultdict(list)
    for k, ws in walks.items():
        for n in (ws[0][0], ws[0][-1]): term[n].append(k)
    shape = {}
    for n in ll:
        x, y = POS[n][0]*U, POS[n][1]*U; best = (0, 0, 0)
        for p, q in itertools.combinations(at[n], 2):
            d = math.dist(p, q)
            if d > best[0]: best = (d, math.degrees(math.atan2(q[1]-p[1], q[0]-p[0])), 0)
        cx = sum(p[0] for p in at[n]) / len(at[n]); xs = [p[0] for p in at[n]]; ys = [p[1] for p in at[n]]
        shape[n] = (x, y, best[0], best[1], max(abs(p[0]-x) for p in at[n]), max(abs(p[1]-y) for p in at[n]))
    bw = lambda k: {3: 35, 5: 53}.get(len(k), 60)
    wid = lambda s, f: sum(f * (.92 if ord(c) > 0x2e80 else .34 if c in '·. ' else .6) for c in s)
    boxes = []; lab = {}; grid = collections.defaultdict(list)
    for p in ink: grid[(int(p[0]//40), int(p[1]//40))].append(p)
    def near(B): return [p for i in range(int(B[0]//40), int(B[2]//40)+1) for j in range(int(B[1]//40), int(B[3]//40)+1) for p in grid[(i, j)] if B[0] < p[0] < B[2] and B[1] < p[1] < B[3]]
    for n in sorted(ll, key=lambda n: (n not in SIDE, -len(serve[n]), n)):
        x, y, _, _, rx, ry = shape[n]; f = 15 if n in big else 13; t = LABEL.get(n, n); t = SIDE[n][2] if isinstance(SIDE.get(n), tuple) and len(SIDE[n]) > 2 else t; m = None if n in QUIET else MARK.get(n); w = max(*(wid(v, f) for v in t.split('\n')), wid(m, 10.5) if m else 0); h = f + (f+1)*t.count('\n') + (12 if m else 0); g = 10; best = None
        T = term.get(n, []); tw = 0
        if T: h += 19 * math.ceil(len(T) / 2); w = max(w, *(sum(bw(k) + 3 for k in T[i:i+2]) - 3 for i in range(0, len(T), 2)))
        for s, (cx, cy, an, c) in {'r': (x+rx+g, y-h/2, 'start', 0), 'l': (x-rx-g, y-h/2, 'end', .4), 't': (x, y-ry-g-h, 'middle', .6), 'b': (x, y+ry+g-1, 'middle', .5),
                  'tr': (x+rx*.6+g*.8, y-ry-g*.6-h, 'start', 1), 'br': (x+rx*.6+g*.8, y+ry+g*.6, 'start', 1), 'tl': (x-rx*.6-g*.8, y-ry-g*.6-h, 'end', 1.2), 'bl': (x-rx*.6-g*.8, y+ry+g*.6, 'end', 1.2)}.items():
            if isinstance(SIDE.get(n), tuple): cx, cy, an, c = x + SIDE[n][0], y + SIDE[n][1], 'middle', 0
            elif SIDE.get(n, s) != s: continue
            l = cx if an == 'start' else cx-w if an == 'end' else cx-w/2; B = (l-2, cy-1, l+w+2, cy+h+1)
            c += .9 * len(near((B[0]-3, B[1]-2, B[2]+3, B[3]+2)))
            c += .5 * sum(max(0, min(B[2], b[2])-max(B[0], b[0])) * max(0, min(B[3], b[3])-max(B[1], b[1])) for b in boxes)
            c += 30 * sum(B[0]-5 < POS[o][0]*U < B[2]+5 and B[1]-5 < POS[o][1]*U < B[3]+5 for o in ll if o != n)
            if best is None or c < best[0]: best = (c, s, cx, cy, an, B, f, t, m, T)
        if best[0] > 4: print(dest, '이름표 확인:', n, best[1], round(best[0], 1))
        boxes.append(best[5]); lab[n] = best
    e = html.escape; o = []
    X = [b[0] for b in boxes] + [b[2] for b in boxes]; Y = [b[1] for b in boxes] + [b[3] for b in boxes]; vb = (min(X)-50, min(Y)-50, max(X)-min(X)+100, max(Y)-min(Y)+100)
    o.append(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{" ".join(f"{v:.0f}" for v in vb)}">{under}<g class="ln">')
    o += [f'<path data-r="{k}"{" class=br" if i else ""} stroke="{ROUTES[k][0]}" d="{d}"/>'.replace('class=br', 'class="br"') + (f'<path class="in" data-r="{k}" d="{d}"/>' if k in DAWN and not i else '') for k, i, d in sorted(paths, key=lambda p: (list(ROUTES).index(p[0]), -p[1] if p[0] in DAWN else p[1]))] + ['</g><g class="st">']
    for n in ll:
        x, y, L, a, *_ = shape[n]; r = 6.5 if n in big else 5; cx = sum((min(p[0] for p in at[n]), max(p[0] for p in at[n]))) / 2; cy = sum((min(p[1] for p in at[n]), max(p[1] for p in at[n]))) / 2
        o.append(f'<g data-n="{e(n)}" class="{"hub" if n in big else ""}" tabindex="0" role="button" aria-label="{e(LABEL.get(n, n))}"><circle class="hit" cx="{x:.1f}" cy="{y:.1f}" r="22"/><rect x="{-L/2-r:.1f}" y="{-r}" width="{L+2*r:.1f}" height="{2*r}" rx="{r}" transform="translate({cx:.1f} {cy:.1f}) rotate({a:.1f})"/></g>')
    o.append('</g><g class="lbl">')
    for n, (_, s, cx, cy, an, B, f, t, m, T) in lab.items():
        *up, t = t.split('\n'); o.append(f'<g data-n="{e(n)}">')
        for v in up: o[-1] += f'<text class="{"i" if n in big else "r"}" x="{cx:.1f}" y="{cy+f*.86:.1f}" text-anchor="{an}">{e(v)}</text>'; cy += f + 1
        o[-1] += (f'<text class="{"i" if n in big else "r"}" x="{cx:.1f}" y="{cy+f*.86:.1f}" text-anchor="{an}">{e(t)}</text>' + (f'<text class="m" x="{cx:.1f}" y="{cy+f+10:.1f}" text-anchor="{an}">{e(m)}</text>' if m else ''))
        y0 = cy + f + (12 if m else 0) + 3
        for i, k in enumerate(T):
            row = T[i//2*2:i//2*2+2]; W = sum(bw(q) + 3 for q in row) - 3; l = cx if an == 'start' else cx-W if an == 'end' else cx-W/2; bx = l + (bw(row[0]) + 3 if i % 2 else 0); by = y0 + i//2*19
            o.append(f'<g class="bd" data-r="{k}"><rect x="{bx:.1f}" y="{by:.1f}" width="{bw(k)}" height="16" rx="4" fill="{ROUTES[k][0]}"/><text x="{bx+bw(k)/2:.1f}" y="{by+12:.1f}" text-anchor="middle">{k}</text></g>')
        o.append('</g>')
    o.append('</g></svg>'); (OUT / dest).write_text('\n'.join(o), encoding='utf-8')
    return vb

# 도식
def bends(a, b):
    P = BEND.get((a, b)); Q = BEND.get((b, a))
    return [POS[a]] + (P if P is not None else Q[::-1] if Q else []) + [POS[b]]
river = [(-36, -14), (-31, -10.2), (-28, -7.6), (-25, -4.6), (-21.6, -1), (-18, 2.1), (-14.6, 5.4), (-11, 9), (-7, 11.6), (-2.6, 12.6), (2, 12.5), (7, 12.4), (11, 13), (14, 12.3), (17, 14.3), (19.2, 13.2), (20.9, 11), (21.4, 8.2), (24, 6.2), (29, 5.8), (36, 4.5)]
q = [river[0]] + river + [river[-1]]; rd = f'M{river[0][0]*U:.0f},{river[0][1]*U:.0f}'
for a, b, c, d in zip(q, q[1:], q[2:], q[3:]): rd += ' C' + ' '.join(f'{px*U:.0f},{py*U:.0f}' for px, py in ((b[0]+(c[0]-a[0])/6, b[1]+(c[1]-a[1])/6), (c[0]-(d[0]-b[0])/6, c[1]-(d[1]-b[1])/6), c))
VB = draw('map.svg', POS, bends, f'<path class="rv" d="{rd}"/><text class="rvn" x="{6.2*U:.0f}" y="{12.6*U:.0f}">한강</text>', SIDE, QUIET)

# 지형: 전철 노선도 지형판(subway/geo.svg)의 좌표에 맞춘다. 이름이 같은 역들로 경위도 → 그 좌표의 식을 구한다
Z = 1.55    # 전철 노선도보다 이만큼 크게
where = {re.search('data-n="([^"]*)', t)[1]: tuple(float(re.search(c + '="([^"]*)', t)[1]) for c in ('cx', 'cy')) for t in re.findall(r'<circle[^>]*>', geo[geo.index('<g class="st">'):].split('</g>')[0])}
M = [(q[4], q[5], *where[m[1]]) for S in stops.values() for q in S for m in re.finditer(r'(?:^|[.])([^.\s]+?)역', q[3]) if m[1] in where]
def line(P):        # y = ax + b
    n = len(P); mx = sum(p[0] for p in P)/n; my = sum(p[1] for p in P)/n
    a = sum((p[0]-mx)*(p[1]-my) for p in P) / sum((p[0]-mx)**2 for p in P); return a, my - a*mx
for _ in range(10):
    (ax, bx), (ay, by) = line([(m[0], m[2]) for m in M]), line([(m[1], m[3]) for m in M])
    M = [m for m in M if math.hypot(ax*m[0]+bx-m[2], ay*m[1]+by-m[3]) < 40] if _ else [m for m in M if math.hypot(ax*m[0]+bx-m[2], ay*m[1]+by-m[3]) < 300]
print('지형 맞춤: 역', len(M), '곳, 평균 어긋남', round(sum(math.hypot(ax*m[0]+bx-m[2], ay*m[1]+by-m[3]) for m in M)/len(M)/abs(ay)*111000), 'm')
P_ = lambda lon, lat: ((ax*lon+bx)*Z/U, (ay*lat+by)*Z/U)
GPOS = {n: P_(sum(q[0] for q in L)/len(L), sum(q[1] for q in L)/len(L)) for n, L in ll.items()}
GPOS['_양화대교'] = P_(126.9005, 37.5405)
def thin(p, e):
    if len(p) < 3: return p
    a, b = p[0], p[-1]; L = math.dist(a, b) or 1e-9
    d = [abs((b[0]-a[0])*(a[1]-q[1]) - (a[0]-q[0])*(b[1]-a[1])) / L for q in p[1:-1]]; i = max(range(len(d)), key=d.__getitem__)
    return [a, b] if d[i] < e else thin(p[:i+2], e)[:-1] + thin(p[i+1:], e)
def spot(k, name):
    q = [t for t in stops[k] if re.search(name, t[3])]; assert q, name; return P_(sum(t[4] for t in q)/len(q), sum(t[5] for t in q)/len(q))
GPOS['_경찰청'] = spot('N62', '^경찰청')
road = {('_경찰청', '시청'): [GPOS['_경찰청'], spot('N62', '^염천교'), spot('N62', '^시청역8번'), GPOS['시청']]}
def real(a, b):
    """두 정류소 사이를 그 노선이 실제로 서는 중간 정류소들을 따라 잇는다"""
    if (a, b) in road: return road[a, b]
    if (b, a) in road: return road[b, a][::-1]
    best = None
    if '_' not in a + b:
        for k in ROUTES:
            if a not in info[k] or b not in info[k]: continue
            if not any((a, b) in zip(w, w[1:]) or (b, a) in zip(w, w[1:]) for w in [ROUTES[k][4].split()] + [e.split() for e in ROUTES[k][5]]): continue
            S = sorted(stops[k])
            for h in (0, 1):
                for i in info[k][a][h]:
                    for j in info[k][b][h]:
                        if i != j and (best is None or abs(i-j) < best[0]): best = (abs(i-j), [P_(S[t][4], S[t][5]) for t in (range(i+1, j) if i < j else range(i-1, j, -1))])
    A, B = GPOS[a], GPOS[b]; mid = [p for p in (best[1] if best else []) if min(math.dist(p, A), math.dist(p, B)) * U > 16]
    road[a, b] = thin([A] + mid + [B], 5/U); return road[a, b]
scale = lambda d: re.sub(r'-?[\d.]+', lambda m: f'{float(m[0])*Z:.0f}', d)
grab = lambda c: re.search('<path class="' + c + '" d="([^"]*)', geo)[1]
GB = ''.join('<path class="%s" d="%s"/>' % (c, scale(grab(c))) for c in ('sb', 'rv'))
GSIDE = {'명동성당': (-29.5, 7), '을지로3가': 'br', '영천시장': 'l', '종각': 't', '종로2가': 't', '종로3가': 'b', '종로4가': 't', '을지로입구': (-29.5, -45, '을지로\n입구'), '숭례문': (53, -24), '회현': (11, 6.5)}     # (가운데 가로, 위쪽 세로[, 줄을 나눈 이름])으로 자리를 직접 줄 수도 있다
GQUIET = {'DDP', '한강진', '종로3가', '을지로입구', '숭례문'}
GVB = draw('geo.svg', GPOS, real, GB, GSIDE, GQUIET, {('충정로', '시청'): '_경찰청', ('충정로', '숭례문'): '_경찰청'})

# ── 눌렀을 때 보여 줄 자료 ──
R = [dict(id=k, c=v[0], seg=v[1], hrs=v[2], hw=v[3], note=NOTE.get(k, ''), stops=v[4].split() and [n for n in v[4].split() if n[0] not in '_~'], n=len(stops[k])) for k, v in ROUTES.items()]
S = {}
for n in ll:
    by = []
    for k in serve[n]:
        a, b = info[k][n]; A, B = info[k]['_ends']; s = sorted(stops[k]); d = []
        def names(I):     # 가상 정류소는 실제로 서는 곳이 아니라 뺀다
            return list(map(list, dict.fromkeys((s[i][3], s[i][2]) for i in I if '(가상)' not in s[i][3])))
        if n in (A, B): d.append([LABEL.get(B if n == A else A, B if n == A else A), names(a + [i for i in b if i not in a])])
        else:
            if names(a): d.append([LABEL.get(A, A), names(a)])
            if names(b): d.append([LABEL.get(B, B), names(b)])
        by.append([k, d])
    st = STN.get(n, n); S[n] = dict(t=LABEL.get(n, n), m=MARK.get(n, ''), l=stn.get(st, []) if st else [], h=hub[n], r=by)
date = re.search(r'\((\d{4})(\d\d)(\d\d)\)', sys.argv[1]); date = '-'.join(date.groups()) if date else ''
(OUT / 'data.json').write_text(json.dumps(dict(date=date, hub=HUB, lines=lines, routes=R, stops=S), ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
print(len(ROUTES), '노선', len(ll), '곳, 환승 거점', len(big), sorted(big), [round(v) for v in VB], [round(v) for v in GVB])
