"""교회 공개 구글 캘린더(iCal) → data/church/<id>-events.json  (오늘 화면의 「교회 일정」)
오늘 기준 14일 전부터 180일 뒤까지만 담습니다. GitHub Actions(church-events.yml)가 3시간마다 돌리고 바뀌었을 때만 올립니다.
사용: pip install icalendar recurring-ical-events && python3 scripts/church/events.py"""
import datetime as dt, json, pathlib, urllib.parse, urllib.request
import icalendar, recurring_ical_events

root = pathlib.Path(__file__).resolve().parent.parent.parent
# 교회 id → 공개 구글 캘린더 id
CALENDARS = {'lacc': 'laccc0691@gmail.com'}

def one(cid, cal_id):
    url = 'https://calendar.google.com/calendar/ical/' + urllib.parse.quote(cal_id) + '/public/basic.ics'
    with urllib.request.urlopen(url, timeout=60) as r:
        cal = icalendar.Calendar.from_ical(r.read())
    tz = str(cal.get('X-WR-TIMEZONE') or 'America/Los_Angeles')
    today = dt.date.today()
    events = []
    for ev in recurring_ical_events.of(cal).between(today - dt.timedelta(days=14), today + dt.timedelta(days=180)):
        if str(ev.get('STATUS', '')).upper() == 'CANCELLED' or str(ev.get('CLASS', 'PUBLIC')).upper() != 'PUBLIC':
            continue
        s = ev['DTSTART'].dt
        e = ev.get('DTEND').dt if ev.get('DTEND') else None
        if isinstance(s, dt.datetime):  # 시간이 있는 일정: 교회 시간대의 날짜·시각으로
            from zoneinfo import ZoneInfo
            z = ZoneInfo(tz)
            s = s.astimezone(z); e = (e or s).astimezone(z)
            item = {'start': s.strftime('%Y-%m-%d'), 'end': e.strftime('%Y-%m-%d'), 'time': s.strftime('%H:%M'), 'until': e.strftime('%H:%M')}
        else:  # 종일: end 는 마지막 날(포함)로 바꿔 둡니다
            e = (e or s + dt.timedelta(days=1)) - dt.timedelta(days=1)
            item = {'start': s.isoformat(), 'end': max(s, e).isoformat()}
        item['title'] = str(ev.get('SUMMARY', '')).strip()
        loc = str(ev.get('LOCATION', '')).strip()
        if loc: item['location'] = loc
        if item['title']: events.append(item)
    events.sort(key=lambda x: (x['start'], x.get('time', ''), x['title']))
    out = root / 'data' / 'church' / f'{cid}-events.json'
    old = json.loads(out.read_text()) if out.exists() else {}
    if old.get('events') == events:
        print(cid, 'no change', len(events)); return
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps({'church': cid, 'timeZone': tz, 'updated': dt.datetime.now(dt.timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ'),
                               'events': events}, ensure_ascii=False, indent=0) + '\n')
    print(cid, 'updated', len(events))

for cid, cal_id in CALENDARS.items():
    one(cid, cal_id)
