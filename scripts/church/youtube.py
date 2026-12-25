"""교회 유튜브 채널의 최근 설교 영상 → data/church/<id>-sermons.json  (오늘 화면 「주일 말씀 영상」)
유튜브 채널 RSS(키 필요 없음)에서 설교로 보이는 영상만 골라 최근 8개를 담습니다. 라이브(주일 예배 중계)도 RSS 에 들어 있습니다.
GitHub Actions(church-events.yml)가 매시간 예약으로 돌리고(실제로는 하루 몇 번) 바뀌었을 때만 올립니다.
사용: python3 scripts/church/youtube.py"""
import datetime as dt, json, pathlib, re, sys, time, urllib.request, xml.etree.ElementTree as ET
from zoneinfo import ZoneInfo

root = pathlib.Path(__file__).resolve().parent.parent.parent
# 교회 id → (유튜브 채널 id, 교회 시간대)
CHANNELS = {'lacc': ('UC3g04WOzL8r_g45tASh3xFw', 'America/Los_Angeles')}  # @jbchlacentral
NS = {'a': 'http://www.w3.org/2005/Atom', 'yt': 'http://www.youtube.com/xml/schemas/2015', 'm': 'http://search.yahoo.com/mrss/'}
SERMON = re.compile(r'(pastor|p\.\s|목사|전도사|sermon|설교|말씀|predica|serm[oó]n)', re.I)
NOT = re.compile(r'(promo|praise night|찬양의 밤|recap|trailer|teaser|shorts)', re.I)

def fetch_feed(channel, tries=5, wait=10):
    """RSS 를 받아 파싱. 일시 오류(유튜브 503 등)는 제한된 횟수(기본 5번, 10·20·30·40초 간격)만 다시 시도하고, 끝내 안 되면 예외를 던집니다."""
    url = 'https://www.youtube.com/feeds/videos.xml?channel_id=' + channel
    req = urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0'})
    for n in range(1, tries + 1):
        try:
            with urllib.request.urlopen(req, timeout=60) as r:
                feed = ET.fromstring(r.read())
            if not feed.findall('a:entry', NS):
                raise ValueError('feed has no entries')  # 빈 응답을 정상으로 착각하지 않게
            return feed
        except Exception:
            if n == tries:
                raise
            time.sleep(wait * n)

def one(cid, channel, tz):
    feed = fetch_feed(channel)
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

def main():
    failed = 0
    for cid, (channel, tz) in CHANNELS.items():
        try:
            one(cid, channel, tz)
        except Exception as err:  # 한 교회가 안 돼도 나머지는 계속하되, 하나라도 실패하면 실행을 실패로 표시(알림)
            failed += 1
            print(cid, 'failed', err, file=sys.stderr)
    return 1 if failed else 0

if __name__ == '__main__':
    sys.exit(main())
