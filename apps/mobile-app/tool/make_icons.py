"""Draws Trippin's logo, the highway milestone, as every app icon file the platforms want.

    python tool/make_icons.py        (needs Pillow)

The numbers are the same as in lib/shared/milestone.dart. The Android adaptive icon, the splash and the
notification icon are vectors, written by hand in android/app/src/main/res/drawable*; change them too
when the logo changes.
"""
import json
from pathlib import Path

from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
TEAL, STONE, INK, CAP, LETTER = '#12B5A0', '#FFFFFF', '#08302C', '#FFD43B', '#00705F'
BIG = 2048


def milestone(d: ImageDraw.ImageDraw, cx: float, cy: float, height: float):
    """The stone, centred on (cx, cy). Its drawing is 30.5 wide and 39.5 high, outline included."""
    k = height / 39.5
    x = lambda v: cx + (v - 17) * k
    y = lambda v: cy + (v - 19.5) * k

    def arch(inset: float, bottom: float, colour: str):
        r = 15.25 - inset
        d.pieslice([x(17 - r), y(15 - r), x(17 + r), y(15 + r)], 180, 360, fill=colour)
        d.rectangle([x(17 - r), y(15), x(17 + r), y(bottom)], fill=colour)

    def dot(px: float, py: float):
        d.ellipse([x(px - 2), y(py - 2), x(px + 2), y(py + 2)], fill=LETTER)

    arch(0, 39.25, INK)
    arch(2.5, 36.75, STONE)
    arch(2.5, 18.25, INK)
    arch(2.5, 15.75, CAP)
    d.rectangle([x(10.5), y(21), x(23.5), y(25)], fill=LETTER)
    d.rectangle([x(15), y(23), x(19), y(33)], fill=LETTER)
    for p in ((10.5, 23), (23.5, 23), (17, 33)):
        dot(*p)


def icon(size: int, *, stone: float = .62, margin: float = 0, corner: float = 0, background=TEAL) -> Image.Image:
    """[stone] is the logo's height, [margin] the clear space round the tile and [corner] its radius, all
    as parts of the whole."""
    big = Image.new('RGBA', (BIG, BIG), (0, 0, 0, 0))
    d = ImageDraw.Draw(big)
    if background:
        m = BIG * margin
        d.rounded_rectangle([m, m, BIG - 1 - m, BIG - 1 - m], radius=BIG * corner, fill=background)
    milestone(d, BIG / 2, BIG / 2, BIG * stone)
    return big.resize((size, size), Image.LANCZOS)


def save(image: Image.Image, path: str, *, solid: bool = False):
    target = ROOT / path
    target.parent.mkdir(parents=True, exist_ok=True)
    (image.convert('RGB') if solid else image).save(target)
    print(path)


# The logo by itself.
save(icon(1024, stone=.94, background=None), 'assets/brand/logo.png')

# Android before 8: a rounded tile. (From 8 on, the adaptive icon in mipmap-anydpi-v26.)
for density, size in {'mdpi': 48, 'hdpi': 72, 'xhdpi': 96, 'xxhdpi': 144, 'xxxhdpi': 192}.items():
    save(icon(size, stone=.6, margin=.04, corner=.22), f'android/app/src/main/res/mipmap-{density}/ic_launcher.png')

# iPhone rounds the corners itself and wants no transparency.
ios = 'ios/Runner/Assets.xcassets/AppIcon.appiconset'
for entry in json.loads((ROOT / ios / 'Contents.json').read_text())['images']:
    if name := entry.get('filename'):
        points, scale = float(entry['size'].split('x')[0]), int(entry['scale'][0])
        save(icon(round(points * scale)), f'{ios}/{name}', solid=True)

for size in (16, 32, 64, 128, 256, 512, 1024):
    save(icon(size, stone=.52, margin=.09, corner=.19), f'macos/Runner/Assets.xcassets/AppIcon.appiconset/app_icon_{size}.png')

save(icon(32, stone=.98, background=None), 'web/favicon.png')
for size in (192, 512):
    save(icon(size), f'web/icons/Icon-{size}.png', solid=True)
    save(icon(size, stone=.5), f'web/icons/Icon-maskable-{size}.png', solid=True)

tile = icon(256, stone=.64, margin=.02, corner=.2)
tile.save(ROOT / 'windows/runner/resources/app_icon.ico', sizes=[(s, s) for s in (16, 32, 48, 256)])
print('windows/runner/resources/app_icon.ico')
