"""중국어 화합본(和合本 1919, 간체, 퍼블릭 도메인)을 data/cuv/<책 번호>.json 으로 바꿉니다.
원본: https://github.com/scrollmapper/bible_databases sources/zh-hans/ChiUns.zip (CrossWire ChiUns 3.1, DistributionLicense=Public Domain)
사용: pip install pysword && python3 -I scripts/convert_cuv.py ChiUns.zip data
글자는 고치지 않습니다. 원문 번호 표시(Strong), 각주 태그, 낱말 사이 빈칸만 지웁니다.
"""
import json, os, re, sys

from pysword.modules import SwordModules

src, out = sys.argv[1:3]
modules = SwordModules(src)
modules.parse_modules()
bible = modules.get_bible_from_module('ChiUns')
testaments = bible.get_structure().get_books()
books = testaments['ot'] + testaments['nt']


def clean(raw):
    s = re.sub(r'<note.*?</note>', '', raw, flags=re.S)
    s = re.sub(r'<[^>]+>', '', s)
    s = s.replace('&lt;WAHb&gt;', '').replace('］', '')  # 원본에 잘못 남은 표시
    s = re.sub(r'\.{3,}', '……', s)
    s = re.sub('[．•・]', '·', s)  # 이름 가운뎃점이 세 가지로 섞여 있음
    s = re.sub(r'[ \r\n\t]+', '', s).strip('\u3000').replace('\u3000', ' ')  # 神 앞의 높임 빈칸은 남김
    return '' if s in ('a', '并入上节') else s  # 앞 절에 합쳐진 절


data = [[[clean(bible.get(books=[b.name], chapters=[c + 1], verses=[v + 1], clean=False)) for v in range(n)]
         for c, n in enumerate(b.chapter_lengths)] for b in books]

# 원본은 요 7:53 을 8:1 에 붙여 두었다. 다른 번역과 같은 자리로 나눈다.
head, tail = '于是各人都回家去了；', '耶稣却往橄榄山去，'
assert data[42][6][52] == '' and data[42][7][0] == head + tail
data[42][6][52], data[42][7][0] = head, tail

assert len(data) == 66
os.makedirs(os.path.join(out, 'cuv'), exist_ok=True)
for i, chapters in enumerate(data):
    with open(os.path.join(out, 'cuv', f'{i + 1}.json'), 'w', encoding='utf-8') as f:
        json.dump(chapters, f, ensure_ascii=False, separators=(',', ':'))
print('cuv', sum(1 for b in data for c in b for t in c if t), 'verses')
