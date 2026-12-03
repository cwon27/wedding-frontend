"""말풍선 픽셀 그림 만들기.

아래 글자 지도를 그대로 1칸 = 1픽셀 PNG 로 찍는다. 하객 화면은 이 작은 그림을 2배(최근접)로 키우고,
몸통은 나인 슬라이스(네 모서리는 그대로, 가장자리·가운데만 늘림)로 글자 크기에 맞춰 늘린다.
모양이나 색을 바꾸려면 지도와 PALETTE 를 고치고 다시 실행한다:

    python tools/bubble/make_bubble.py

  #  테두리 (거의 검정)      o  바탕 (흰색)      .  투명

처음 버전(코코아색 굵은 테두리 + 베이지 그림자 줄)은 무거워 보여서, 흰 바탕 + 얇은 테두리로 단순하게 바꿨다.
"""
from pathlib import Path

from PIL import Image

PALETTE = {
    '#': (43, 43, 43, 255),
    'o': (255, 255, 255, 255),
    '.': (0, 0, 0, 0),
}

# 몸통 10x10. 모서리는 2칸 계단. 나인 슬라이스 경계: 네 변 모두 3칸
BODY = [
    '..######..',
    '.#oooooo#.',
    '#oooooooo#',
    '#oooooooo#',
    '#oooooooo#',
    '#oooooooo#',
    '#oooooooo#',
    '#oooooooo#',
    '.#oooooo#.',
    '..######..',
]

# 말꼬리 5x5. 첫 줄이 몸통의 맨 아래 테두리 줄과 겹쳐 테두리를 열어 준다.
# 3줄짜리는 짧아 보여서, 가는 부분(o 한 칸)을 2줄 더 늘려 길쭉하게
TAIL = [
    '#ooo#',
    '.#o#.',
    '.#o#.',
    '.#o#.',
    '..#..',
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


save(BODY, 'bubble-body.png')
save(TAIL, 'bubble-tail.png')
