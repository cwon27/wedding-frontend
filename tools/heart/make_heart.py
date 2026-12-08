"""입장 화면 하트 픽셀 그림 만들기.

아래 글자 지도를 그대로 1칸 = 1픽셀 PNG 로 찍는다 (13x12). 하객 화면은 3배로 최근접 확대해 도트를 또렷하게 그린다
(CSS image-rendering: pixelated). 신랑·신부 그림과 맞춰 검정 외곽선 + 분홍 2~3단 명암 + 왼쪽 위 흰 하이라이트.
사이트 아이콘(파비콘)도 같은 하트로 만들어 하객·관리자 화면 public/ 에 넣는다 (favicon.svg · png · ico, apple-touch-icon).
모양이나 색을 바꾸려면 지도와 PALETTE 를 고치고 다시 실행한다:

    python tools/heart/make_heart.py

  #  외곽선 (거의 검정, 신랑·신부 외곽선과 같은 결)
  W  하이라이트 (흰색)      L  밝은 분홍      M  분홍      D  진한 분홍 (오른쪽 아래 그림자)
  .  투명

예전 하트는 매끈한 벡터(SVG, 분홍 그라데이션)라 도트 캐릭터 옆에서 혼자 매끈해 보였다.
"""
from pathlib import Path

from PIL import Image

PALETTE = {
    '#': (26, 16, 20, 255),
    'W': (255, 255, 255, 255),
    'L': (255, 158, 192, 255),
    'M': (242, 85, 127, 255),
    'D': (196, 58, 99, 255),
    '.': (0, 0, 0, 0),
}

HEART = [
    '..###...###..',
    '.#LLL#.#LLL#.',
    '#LWWLL#LLLLL#',
    '#LWLLLLLLLLM#',
    '#LLLLLLLLLLM#',
    '#MLLLLLLLLMM#',
    '.#MMLLLLLMD#.',
    '..#MMMMMMD#..',
    '...#MMMMD#...',
    '....#MMD#....',
    '.....#D#.....',
    '......#......',
]

OUT = Path(__file__).resolve().parents[2] / 'apps/guest-web/src/assets/ui'


def save(rows, name):
    width = len(rows[0])
    assert all(len(r) == width for r in rows), f'{name}: 줄 길이가 다릅니다'
    img = Image.new('RGBA', (width, len(rows)))
    img.putdata([PALETTE[c] for row in rows for c in row])
    OUT.mkdir(parents=True, exist_ok=True)
    img.save(OUT / name)
    print('saved', OUT / name, img.size)


save(HEART, 'heart.png')


def heart_image(scale, size, background=None):
    """하트를 정수 배(scale)로 최근접 확대해 size x size 가운데에 놓는다 (정수 배라야 칸이 고르게 보인다)"""
    small = Image.new('RGBA', (len(HEART[0]), len(HEART)))
    small.putdata([PALETTE[c] for row in HEART for c in row])
    big = small.resize((small.width * scale, small.height * scale), Image.NEAREST)
    canvas = Image.new('RGBA', (size, size), background or (0, 0, 0, 0))
    canvas.alpha_composite(big, ((size - big.width) // 2, (size - big.height) // 2))
    return canvas


def heart_svg():
    """칸 하나 = 네모 하나. crispEdges 라 어떤 크기로 보여도 칸이 번지지 않는다"""
    width, height = len(HEART[0]), len(HEART)
    rects = []
    for y, row in enumerate(HEART):
        for x, c in enumerate(row):
            if c == '.':
                continue
            r, g, b, _ = PALETTE[c]
            rects.append(f'<rect x="{x}" y="{y}" width="1" height="1" fill="#{r:02x}{g:02x}{b:02x}"/>')
    # 가로 13 x 세로 12 → 위아래 반 칸씩 띄워 정사각형 13 x 13
    head = f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 -0.5 {width} {width}" shape-rendering="crispEdges">'
    return '\n'.join([head, *rects, '</svg>']) + '\n'


APPS = Path(__file__).resolve().parents[2] / 'apps'
for app in ('guest-web', 'admin-web'):
    public = APPS / app / 'public'
    (public / 'favicon.svg').write_text(heart_svg(), encoding='utf-8')
    heart_image(4, 64).save(public / 'favicon.png')                        # 52x48 하트, 64 칸
    heart_image(4, 64).save(public / 'favicon.ico', sizes=[(64, 64)])      # PNG 를 담은 ico (일부 폰 브라우저가 직접 찾는다)
    heart_image(12, 180, (255, 255, 255, 255)).convert('RGB').save(public / 'apple-touch-icon.png')  # 아이폰 홈 화면: 흰 바탕
    print('saved favicons', public)
