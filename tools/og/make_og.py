"""
카카오톡·문자 링크 미리보기 이미지(apps/guest-web/public/og.jpg, 1200x630) 만들기.

정원 상단 배경(bg_top.webp) 위 단상 자리에 신랑·신부 대기 그림 첫 칸을 세우고, 단상 둘레를 1200x630 비율로 잘라 키운다.
배경이나 신랑·신부 그림을 바꾸면 다시 돌린다. 자리(x, 발 y)는 하객 화면 config.ts 의 COUPLE_SPOTS 와 같다.

    python tools/og/make_og.py
"""
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
ASSETS = ROOT / 'apps/guest-web/src/assets'
OUT = ROOT / 'apps/guest-web/public/og.jpg'

OG_SIZE = (1200, 630)  # 카카오톡·페이스북 권장 비율 1.91:1
CELL = 192  # 신랑·신부 시트 한 칸
COUPLE_SIZE = 210  # 배경 원본 좌표에서 그릴 크기 (미리보기는 작게 보여서 정원보다 조금 크게)
COUPLE_SPOTS = {'groom': 432, 'bride': 592}  # config.ts COUPLE_SPOTS 의 x
FEET_Y = 625  # config.ts COUPLE_SPOTS 의 y
CROP_TOP = 150  # 배경 원본에서 잘라 낼 위쪽 끝 (조명 ~ 단상 계단)


def main() -> None:
    bg = Image.open(ASSETS / 'backgrounds/bg_top.webp').convert('RGBA')
    for name, x in COUPLE_SPOTS.items():
        sheet = Image.open(ASSETS / f'couple/{name}-idle.webp').convert('RGBA')
        cell = sheet.crop((0, 0, CELL, CELL)).resize((COUPLE_SIZE, COUPLE_SIZE), Image.LANCZOS)
        bg.alpha_composite(cell, (x - COUPLE_SIZE // 2, FEET_Y - COUPLE_SIZE))

    height = round(bg.width * OG_SIZE[1] / OG_SIZE[0])
    og = bg.crop((0, CROP_TOP, bg.width, CROP_TOP + height)).resize(OG_SIZE, Image.LANCZOS).convert('RGB')
    og.save(OUT, quality=88)
    print(f'{OUT.relative_to(ROOT)} {og.size} {OUT.stat().st_size // 1024}KB')


if __name__ == '__main__':
    main()
