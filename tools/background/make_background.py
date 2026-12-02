"""배경 이미지 후처리: 상단 + 반복 타일을 이음새 없이 만든다.

사용법: python tools/background/make_background.py   (wedding-frontend 폴더에서)
입력:  source/top_full.jpg (단상 ~ 꽃길), source/middle_full.jpg (꽃길만, 반복용)
       폭이 달라도 WIDTH(1024px) 로 맞춘다 (하객 화면의 배경 좌표가 1024px 기준)
출력:  out/bg_top.png      상단 (단상 ~ 꽃길 시작)
       out/bg_repeat.png   위아래가 이어지는 반복 타일
       out/preview.png     상단 + 반복 3회 미리보기
       apps/guest-web/src/assets/backgrounds/*.webp   하객 화면에서 쓰는 파일
"""
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parent
SRC, OUT = ROOT / "source", ROOT / "out"
APP_ASSETS = ROOT.parent.parent / "apps" / "guest-web" / "src" / "assets" / "backgrounds"
WIDTH = 1024   # 하객 화면 BACKGROUND_SOURCE_WIDTH 와 같아야 한다
# 상단 → 반복 타일 연결 지점을 찾는 범위 (1024px 폭 기준 y). 단상의 바닥 반사가 끝나고
# 꽃길 모양이 반복 타일과 비슷해지는 구간. 배경 그림을 바꾸면 미리보기를 보고 다시 잡는다
JOIN_FROM, JOIN_TO = 1250, 1700
# 반복 타일은 중간 그림의 이 y(1024px 폭 기준) 아래에서만 고른다. 중간 그림 위쪽에는 양옆 벽·커튼이 있어서,
# 그 끝부분이 타일에 들어가면 타일마다 잘린 벽이 반복돼 보인다
LOOP_FROM = 1080
FADE = 64      # 이음새를 섞는 높이(px)
WINDOW = 8     # 이음새 비교에 쓰는 줄 수


def load(name):
    img = Image.open(SRC / name).convert("RGB")
    if img.width != WIDTH:
        img = img.resize((WIDTH, round(img.height * WIDTH / img.width)), Image.LANCZOS)
    return np.asarray(img).astype(np.float32)


def row_diff(a, b):
    return float(np.abs(a - b).mean())


def find_loop(m, min_len=500, margin=FADE, window=WINDOW):
    """m[a] 와 m[b] 가 가장 비슷한 (a, b) — 이 구간을 반복하면 이어진다.
    margin, window 는 m 의 크기 기준 (축소한 그림이면 같은 비율로 줄여서 넘긴다)."""
    h = m.shape[0]
    best = None
    for a in range(margin, h // 2):
        for b in range(a + min_len, h - window - margin):
            d = row_diff(m[a:a + window], m[b:b + window])
            if best is None or d < best[0]:
                best = (d, a, b)
    return best


def blend(top_part, bottom_part):
    """top_part 에서 bottom_part 로 서서히 바뀌는 FADE 줄."""
    w = np.linspace(0, 1, FADE, dtype=np.float32)[:, None, None]
    return top_part * (1 - w) + bottom_part * w


def make_tile(m, a, b):
    """m[a:b] 를 반복 타일로. 앞 FADE 줄을 m[b:] 와 섞어 끝→처음이 자연스럽게 이어지게 한다."""
    tile = m[a:b].copy()
    tile[:FADE] = blend(m[b:b + FADE], m[a:a + FADE])
    return tile


def find_join(top, tile, search_from, search_to):
    """상단 이미지의 y 줄과 타일의 p 줄이 가장 비슷한 지점."""
    h = tile.shape[0]
    ext = np.concatenate([tile, tile[:WINDOW + FADE]])  # 타일은 순환하므로 끝을 이어 붙여 비교
    best = None
    for y in range(search_from, search_to):
        for p in range(0, h, 2):
            d = row_diff(top[y:y + WINDOW], ext[p:p + WINDOW])
            if best is None or d < best[0]:
                best = (d, y, p)
    return best


def save(arr, name):
    Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8)).save(OUT / name)


def export_webp(name):
    """out/ 의 PNG 를 하객 화면 assets 로 webp 변환해 복사한다."""
    APP_ASSETS.mkdir(parents=True, exist_ok=True)
    dest = APP_ASSETS / f"{Path(name).stem}.webp"
    Image.open(OUT / name).save(dest, "WEBP", quality=90, method=6)
    return dest


def main():
    OUT.mkdir(exist_ok=True)
    top, mid = load("top_full.jpg"), load("middle_full.jpg")

    # 계산량을 줄이려고 1/4 크기에서 대략 찾고, 원본 크기에서 다듬는다
    floor = mid[LOOP_FROM:]  # 벽이 끝난 바닥 부분만
    small = floor[::4, ::4]
    _, a, b = find_loop(small, min_len=500 // 4, margin=FADE // 4, window=WINDOW // 4)
    _, a, b = min(
        (row_diff(floor[x:x + WINDOW], floor[y:y + WINDOW]), x, y)
        for x in range(max(0, a * 4 - 8), a * 4 + 9)
        for y in range(b * 4 - 8, min(len(floor) - WINDOW - FADE, b * 4 + 9))
    )
    a, b = a + LOOP_FROM, b + LOOP_FROM  # 중간 그림 전체 기준 위치로
    tile = make_tile(mid, a, b)
    print(f"반복 구간: middle {a}~{b} (높이 {b - a}px)")

    # 상단 → 타일 연결 지점. 상단 이미지는 원근 때문에 아래로 갈수록 꽃길이 넓어지므로
    # 꽃길 폭이 반복 타일과 비슷한 구간(JOIN_FROM~JOIN_TO)에서만 찾는다
    _, y, p = find_join(top[::2, ::2], tile[::2, ::2], search_from=JOIN_FROM // 2, search_to=JOIN_TO // 2)
    y, p = y * 2, p * 2
    tile = np.roll(tile, -p, axis=0)  # 연결 지점이 타일의 첫 줄이 되도록 회전(순환이라 이음새는 유지)
    head = top[:y + FADE].copy()
    head[y:] = blend(top[y:y + FADE], tile[:FADE])
    tile = np.concatenate([tile[FADE:], tile[:FADE]])  # 섞은 줄은 head 에 포함했으니 타일 순서 보정
    print(f"상단 잘라낸 위치: y={y} (+섞기 {FADE}px)")

    save(head, "bg_top.png")
    save(tile, "bg_repeat.png")
    save(np.concatenate([head, tile, tile, tile]), "preview.png")
    print("저장 완료:", ", ".join(str(OUT / n) for n in ["bg_top.png", "bg_repeat.png", "preview.png"]))
    for name in ["bg_top.png", "bg_repeat.png"]:
        print("하객 화면용:", export_webp(name))


if __name__ == "__main__":
    main()
