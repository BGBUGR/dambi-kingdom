"""개역한글 요한계시록 데이터 생성기.
사용: python3 -I build_data.py <bible.sqlite> <출력 .js>
원본: github.com/crizin/bible-db 릴리스의 bible.sqlite (source='krv')
본문은 어떤 글자도 고치지 않고 그대로 옮기며, 장별 절 수가 다르면 중단한다."""
import sqlite3, sys, json, hashlib
EXPECT = [20,29,22,11,14,17,17,13,21,11,19,17,18,20,8,21,18,24,21,15,27,21]
db = sqlite3.connect(sys.argv[1])
book = db.execute("select book from verses where source='krv' and text like '예수 그리스도의 계시라%'").fetchone()[0]
rows = db.execute("select chapter,verse,text from verses where source='krv' and book=? order by chapter,verse", (book,)).fetchall()
chapters = [[] for _ in EXPECT]
for c, v, t in rows:
    chapters[c-1].append(' '.join(t.split()))
    assert len(chapters[c-1]) == v, (c, v)
assert [len(c) for c in chapters] == EXPECT and sum(map(len, chapters)) == 404
assert all(t for c in chapters for t in c)
body = json.dumps(chapters, ensure_ascii=False, indent=1)
sha = hashlib.sha256('\n'.join(t for c in chapters for t in c).encode()).hexdigest()
open(sys.argv[2], 'w', encoding='utf-8').write(
 "// 자동 생성 파일 (tools/build_data.py). 직접 수정하지 마세요.\n"
 "// 본문: 성경전서 개역한글판 (대한성서공회, 1961) 요한계시록 1~22장 404절\n"
 f"export const SHA256 = '{sha}';\nexport const CHAPTERS = {body};\n")
print(sha)
