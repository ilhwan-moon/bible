"""교회 유튜브 채널의 최근 설교 영상 → data/church/<id>-sermons.json  (오늘 화면 「주일 말씀 영상」)
유튜브 채널 RSS(키 필요 없음)에서 설교로 보이는 영상만 골라 최근 8개를 담습니다. 라이브(주일 예배 중계)도 RSS 에 들어 있습니다.
GitHub Actions(church-events.yml)가 3시간마다 돌리고 바뀌었을 때만 올립니다.
사용: python3 scripts/church/youtube.py"""
import datetime as dt, json, pathlib, re, urllib.request, xml.etree.ElementTree as ET
from zoneinfo import ZoneInfo

root = pathlib.Path(__file__).resolve().parent.parent.parent
# 교회 id → (유튜브 채널 id, 교회 시간대)
CHANNELS = {'lacc': ('UC3g04WOzL8r_g45tASh3xFw', 'America/Los_Angeles')}  # @jbchlacentral
NS = {'a': 'http://www.w3.org/2005/Atom', 'yt': 'http://www.youtube.com/xml/schemas/2015', 'm': 'http://search.yahoo.com/mrss/'}
SERMON = re.compile(r'(pastor|p\.\s|목사|전도사|sermon|설교|말씀|predica|serm[oó]n)', re.I)
NOT = re.compile(r'(promo|praise night|찬양의 밤|recap|trailer|teaser|shorts)', re.I)

def one(cid, channel, tz):
    url = 'https://www.youtube.com/feeds/videos.xml?channel_id=' + channel
    req = urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0'})
    with urllib.request.urlopen(req, timeout=60) as r:
        feed = ET.fromstring(r.read())
    items = []
    for e in feed.findall('a:entry', NS):
        vid = e.findtext('yt:videoId', '', NS)
        title = (e.findtext('a:title', '', NS) or e.findtext('m:group/m:title', '', NS)).strip()
        pub = e.findtext('a:published', '', NS)
        if not vid or not title or not pub or not SERMON.search(title) or NOT.search(title):
            continue
        at = dt.datetime.fromisoformat(pub.replace('Z', '+00:00')).astimezone(ZoneInfo(tz))
        items.append({'id': vid, 'title': title, 'date': at.strftime('%Y-%m-%d'), 'at': at.strftime('%Y-%m-%dT%H:%M'), 'sun': at.weekday() == 6})
    items.sort(key=lambda x: x['at'], reverse=True)
    items = items[:8]
    out = root / 'data' / 'church' / f'{cid}-sermons.json'
    old = json.loads(out.read_text()) if out.exists() else {}
    if old.get('videos') == items:
        print(cid, 'no change', len(items)); return
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps({'channel': channel, 'updated': dt.datetime.now(dt.timezone.utc).strftime('%Y-%m-%dT%H:%MZ'), 'videos': items}, ensure_ascii=False, indent=1) + '\n')
    print(cid, 'saved', len(items))

for cid, (channel, tz) in CHANNELS.items():
    try:
        one(cid, channel, tz)
    except Exception as err:  # 한 교회가 안 돼도 나머지는 계속
        print(cid, 'failed', err)
