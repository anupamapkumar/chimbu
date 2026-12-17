"""Create extra cute-expression sprites from the sheet + sit pose.
Run: python tools/make_cute_poses.py
"""
import os, math
import numpy as np
from PIL import Image, ImageDraw

ROOT = os.path.join(os.path.dirname(__file__), '..')
ASSETS = os.path.join(ROOT, 'assets', 'sprites')
SHEET = os.path.join(ROOT, '..', 'Pixel Cat Pose Sprite Sheet.png')
SIT = os.path.join(ASSETS, 'sit.png')

# sit.png eye centres from sprites.json
EYES = [(98, 71, 12), (143, 71, 12)]
INK = (42, 30, 34, 255)
FUR = (232, 214, 196, 255)
PINK = (232, 120, 150, 210)
HEART = (232, 86, 106, 255)
WHITE = (255, 255, 255, 255)


def extract_happy():
    """Sheet is 4x4; cell (3,2) is the petted / happy-eyes pose."""
    im = Image.open(SHEET).convert('RGBA')
    w, h = im.size
    # Approximate grid from the sheet layout
    cell_w, cell_h = w // 4, h // 4
    col, row = 2, 3
    pad = 8
    box = (col * cell_w + pad, row * cell_h + pad, (col + 1) * cell_w - pad, (row + 1) * cell_h - pad)
    crop = im.crop(box)
    a = np.array(crop)
    r, g, b, al = a[..., 0].astype(int), a[..., 1].astype(int), a[..., 2].astype(int), a[..., 3]
    # drop near-black background
    a[(r < 28) & (g < 28) & (b < 28), 3] = 0
    # drop hand (skin) and hearts in the top band
    skin = (r > 200) & (g > 140) & (g < 200) & (b > 110) & (b < 180) & (r - b > 40)
    heart = (r > 190) & (g < 120) & (b < 140) & (al > 40)
    top = np.zeros(al.shape, dtype=bool)
    top[: int(a.shape[0] * 0.32), :] = True
    a[top & (skin | heart), 3] = 0
    out = Image.fromarray(a)
    bb = out.split()[-1].getbbox()
    if bb:
        out = out.crop(bb)
    out.save(os.path.join(ASSETS, 'happy.png'))
    print('happy', out.size)
    return out.size


def cover_eye(draw, cx, cy, r, mode):
    # paint fur disc then expression
    for rad in range(int(r * 1.25), 0, -1):
        a = 255 if rad < r * 0.9 else int(255 * (1 - (rad - r * 0.9) / (r * 0.35)))
        draw.ellipse([cx - rad, cy - rad, cx + rad, cy + rad], fill=(FUR[0], FUR[1], FUR[2], a))
    if mode == 'happy':
        # ^  happy closed
        pts = []
        for t in np.linspace(math.pi * 1.15, math.pi * 1.85, 12):
            pts.append((cx + math.cos(t) * r * 0.85, cy + r * 0.15 + math.sin(t) * r * 0.75))
        if len(pts) > 1:
            draw.line(pts, fill=INK, width=max(2, int(r * 0.28)))
    elif mode == 'closed':
        pts = []
        for t in np.linspace(math.pi * 0.15, math.pi * 0.85, 12):
            pts.append((cx + math.cos(t) * r * 0.85, cy - r * 0.2 + math.sin(t) * r * 0.7))
        if len(pts) > 1:
            draw.line(pts, fill=INK, width=max(2, int(r * 0.28)))
    elif mode == 'heart':
        s = r * 0.55
        hx, hy = cx, cy + 1
        # simple heart
        draw.ellipse([hx - s, hy - s * 0.55, hx, hy + s * 0.45], fill=HEART)
        draw.ellipse([hx, hy - s * 0.55, hx + s, hy + s * 0.45], fill=HEART)
        draw.polygon([(hx - s, hy + s * 0.1), (hx + s, hy + s * 0.1), (hx, hy + s * 1.15)], fill=HEART)
        draw.ellipse([hx - 2, hy - 2, hx + 1, hy + 1], fill=WHITE)


def blush(draw, cx, cy, r):
    draw.ellipse([cx - r, cy - r * 0.55, cx + r, cy + r * 0.55], fill=PINK)


def from_sit(name, fn):
    im = Image.open(SIT).convert('RGBA')
    overlay = Image.new('RGBA', im.size, (0, 0, 0, 0))
    d = ImageDraw.Draw(overlay)
    fn(d, im)
    out = Image.alpha_composite(im, overlay)
    path = os.path.join(ASSETS, name + '.png')
    out.save(path)
    print(name, out.size)
    return out.size


def make_wink(d, im):
    cx, cy, r = EYES[1]  # wink right eye
    cover_eye(d, cx, cy, r, 'happy')


def make_shy(d, im):
    for cx, cy, r in EYES:
        cover_eye(d, cx, cy, r, 'happy')
    blush(d, EYES[0][0] - 10, EYES[0][1] + 18, 9)
    blush(d, EYES[1][0] + 10, EYES[1][1] + 18, 9)


def make_blush(d, im):
    blush(d, EYES[0][0] - 11, EYES[0][1] + 18, 10)
    blush(d, EYES[1][0] + 11, EYES[1][1] + 18, 10)


def make_hearts(d, im):
    for cx, cy, r in EYES:
        cover_eye(d, cx, cy, r, 'heart')
    blush(d, EYES[0][0] - 10, EYES[0][1] + 18, 8)
    blush(d, EYES[1][0] + 10, EYES[1][1] + 18, 8)


def make_sleepy(d, im):
    for cx, cy, r in EYES:
        cover_eye(d, cx, cy, r, 'closed')


if __name__ == '__main__':
    extract_happy()
    from_sit('wink', make_wink)
    from_sit('shy', make_shy)
    from_sit('blush', make_blush)
    from_sit('hearts', make_hearts)
    from_sit('sleepy', make_sleepy)
    print('done')
