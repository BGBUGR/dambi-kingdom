"""원본 에셋 팩 → 앱용 파일. 사용: python3 tools/build_assets.py <팩 폴더> <assets 폴더> (Pillow 필요, 개발용)
그림은 다시 그리지 않고 용량 압축, 크기 조절, 늘어나는 프레임용 조각 나누기만 한다."""
import sys, os
from PIL import Image
P, O = sys.argv[1:3]
for d in ('bg', 'character', 'ui'): os.makedirs(f'{O}/{d}', exist_ok=True)
load = lambda p: Image.open(f'{P}/{p}').convert('RGBA')
for n, f in zip(('baby', 'student', 'bronze', 'silver', 'gold', 'king'), ('baby_royal', 'academy_student', 'bronze', 'silver', 'gold', 'king')):
    load(f'characters/{f}.png').save(f'{O}/character/{n}.webp', lossless=True)
for f in sorted(os.listdir(f'{P}/backgrounds')):
    Image.open(f'{P}/backgrounds/{f}').convert('RGB').save(f'{O}/bg/{f[:-4]}.webp', quality=86, method=6)
for f in os.listdir(f'{P}/ui/icons'):
    load(f'ui/icons/{f}').resize((112, 112), Image.LANCZOS).save(f'{O}/ui/{f[:-4]}.webp', quality=92, method=6)
def frame(name, out, l, r, top=0, orn=None, bottom=None):
    """가운데 장식을 뺀 양끝(l열 왼쪽, r열 오른쪽)만 이어 늘릴 수 있는 틀을 만들고, 장식은 따로 저장"""
    i = load(f'ui/frames/{name}.png'); a = i.crop((0, top, l, bottom or i.height)); b = i.crop((r, top, i.width, bottom or i.height))
    w = Image.new('RGBA', (a.width + b.width, a.height)); w.paste(a, (0, 0)); w.paste(b, (a.width, 0))
    if out == 'sheet': w.paste((0, 0, 0, 0), (140, 0, 154, 27))  # 이음새에 걸린 깃대 조각 제거(가운데 장식이 덮는다)
    w.save(f'{O}/ui/{out}.png', optimize=True); print(out, w.size)
    for n, box in (orn or {}).items(): i.crop(box).save(f'{O}/ui/{n}.png', optimize=True)
frame('primary-button', 'btn1', 128, 346, 46, {'btn1-top': (130, 0, 345, 68)})
frame('secondary-button', 'btn2', 128, 346, 46)
frame('quest-panel', 'sheet', 147, 273, 0, {'sheet-top': (146, 0, 274, 106)})
frame('speech-bubble', 'bubble', 146, 306, 0, {'bubble-tail': (188, 246, 266, 316)}, bottom=271)
frame('gauge-track', 'gauge', 70, 391, 57)
load('ui/frames/gauge-fill.png').crop((6, 0, 290, 34)).save(f'{O}/ui/gauge-fill.png')
