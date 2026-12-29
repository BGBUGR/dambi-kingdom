"""앱 아이콘과 링크 미리보기 만들기: python3 tools/make_icons.py [썸네일 원본]  (Pillow 필요)
원본 그림(tools/icon-source.webp)은 고치지 않고 크기만 바꾼다. 안드로이드용(maskable)은 동그랗게 잘려도
왕관과 소매가 남도록 그림을 줄이고, 배경 가장자리만 같은 주황빛에 녹인다."""
import sys, os
from PIL import Image, ImageDraw, ImageFilter
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__))) + '/'
src = Image.open(R + 'tools/icon-source.webp').convert('RGB')
for n in (180, 192, 512): src.resize((n, n), Image.LANCZOS).save(R + f'assets/icons/icon-{n}.png', optimize=True)

N, k = 512, 404; o = (N - k) // 2; art = src.resize((k, k), Image.LANCZOS)
g = Image.radial_gradient('L').resize((N, N))  # 가운데 0 → 모서리 255
mix = lambda a, b: g.point(lambda v: round(a + (b - a) * v / 255))
out = Image.merge('RGB', (mix(250, 150), mix(125, 22), mix(8, 0)))
mask = Image.new('L', (k, k), 0); d = ImageDraw.Draw(mask); f = 13
d.rectangle((f, f, k - f, k - f), fill=255); mask = mask.filter(ImageFilter.GaussianBlur(5))
s = k / src.width; ImageDraw.Draw(mask).rectangle((round(562 * s), round(20 * s), round(692 * s), round(130 * s)), fill=255)  # 왕관 꼭대기는 흐리지 않는다
out.paste(art, (o, o), mask); out.save(R + 'assets/icons/icon-maskable.png', optimize=True)

if len(sys.argv) > 1:
    t = Image.open(sys.argv[1]).convert('RGB'); t.resize((1200, round(1200 * t.height / t.width)), Image.LANCZOS).save(R + 'assets/thumbnail.jpg', quality=88, optimize=True)
