"""성경 원본을 data/<번역>/<책 번호>.json (장 배열 → 절 문자열 배열) 으로 바꿉니다.
사용: python3 -I scripts/convert_bible.py <원본 폴더> <WEB vpl.txt> data
원본 폴더: KJV.json, SpaRV.json (scrollmapper/bible_databases formats/json), krv/*.json (jungang-bulletin bible/krv)
"""
import json, os, re, sys

src, web_vpl, out = sys.argv[1:4]
CODES = ('GEN EXO LEV NUM DEU JOS JDG RUT 1SA 2SA 1KI 2KI 1CH 2CH EZR NEH EST JOB PSA PRO ECC SOL ISA JER LAM EZE DAN '
         'HOS JOE AMO OBA JON MIC NAH HAB ZEP HAG ZEC MAL MAT MAR LUK JOH ACT ROM 1CO 2CO GAL EPH PHI COL 1TH 2TH '
         '1TI 2TI TIT PHM HEB JAM 1PE 2PE 1JO 2JO 3JO JUD REV').split()

def load(name):
    with open(os.path.join(src, name), encoding='utf-8') as f:
        return json.load(f)

def from_scrollmapper(book, fix):
    return [[fix(v['text'].strip()) for v in c['verses']] for c in book['chapters']]

kjv, spa = load('KJV.json')['books'], load('SpaRV.json')['books']

def krv_file(name):
    name = name.replace('Revelation of John', 'Revelation')
    name = re.sub(r'^(III|II|I) ', lambda m: str(len(m[1])), name)
    return os.path.join('krv', name.replace(' ', '') + '.json')

web = [[] for _ in CODES]
with open(web_vpl, encoding='utf-8-sig') as f:
    for line in f:
        m = re.match(r'(\w{3}) (\d+):(\d+) ?(.*)', line.rstrip('\r\n'))
        if not m:
            continue
        chapters = web[CODES.index(m[1])]
        c, v = int(m[2]), int(m[3])
        while len(chapters) < c:
            chapters.append([])
        while len(chapters[c - 1]) < v:
            chapters[c - 1].append('')
        chapters[c - 1][v - 1] = m[4].strip()

versions = {
    'krv': [load(krv_file(b['name'])) for b in kjv],  # 개역한글: 본문을 고치지 않습니다
    'kjv': [from_scrollmapper(b, lambda t: t.replace('–', '-')) for b in kjv],
    'web': web,
    'rvr': [from_scrollmapper(b, lambda t: t) for b in spa],
}
for vid, books in versions.items():
    assert len(books) == 66, vid
    os.makedirs(os.path.join(out, vid), exist_ok=True)
    total = 0
    for i, chapters in enumerate(books):
        assert len(chapters) == len(kjv[i]['chapters']), (vid, i)
        total += sum(1 for c in chapters for t in c if t.strip())
        with open(os.path.join(out, vid, f'{i + 1}.json'), 'w', encoding='utf-8') as f:
            json.dump(chapters, f, ensure_ascii=False, separators=(',', ':'))
    print(vid, total, 'verses')
