"""Extract high-impact poses from the denser sticker sheet and scale to match sit.
Usage: python tools/extract_extra_poses.py
"""
import os
import json
import numpy as np
from PIL import Image
from scipy import ndimage as ndi

ROOT = os.path.join(os.path.dirname(__file__), '..')
ASSETS = os.path.join(ROOT, 'assets')
OUT = os.path.join(ASSETS, 'sprites')
SHEET = os.path.join(ASSETS, 'poses_extra_sheet.jpg')
SIT = os.path.join(OUT, 'sit.png')

# 5 cols x 6 rows — only NEW poses we want (locomotion already covered by hi-res sheet)
# name -> (row, col)
CELLS = {
    'angry': (2, 3),
    'shocked': (2, 4),
    'peek': (3, 3),
    'yarn': (4, 3),
    'reach': (4, 2),
    'box': (5, 0),
    'butterfly': (5, 2),
    'back': (5, 3),
    'wave': (5, 4),
}

COLS, ROWS = 5, 6


def fg_mask(rgb):
    r, g, b = rgb[..., 0].astype(int), rgb[..., 1].astype(int), rgb[..., 2].astype(int)
    chroma = np.abs(r - g) + np.abs(g - b) + np.abs(r - b)
    lum = (r + g + b) / 3.0
    m = (chroma > 18) | (lum < 175)
    m |= (chroma > 8) & (lum < 240) & (lum > 145)
    m = ndi.binary_closing(m, iterations=3)
    m = ndi.binary_opening(m, iterations=1)
    return m


def strip_fx(crop):
    """Drop floating emoji marks (anger veins, !!, hearts, Z) above the cat."""
    a = crop.copy()
    h, w = a.shape[:2]
    r, g, b, al = a[..., 0].astype(int), a[..., 1].astype(int), a[..., 2].astype(int), a[..., 3]
    # yellow !! / sparkles
    yellow = (r > 200) & (g > 160) & (b < 120) & (al > 40)
    # red anger marks / hearts (small, not fur)
    red = (r > 190) & (g < 110) & (b < 130) & (al > 40)
    # blue stress / tears
    blue = (b > 180) & (r < 120) & (g < 180) & (al > 40)
    fx = yellow | red | blue
    # only remove FX in the upper band or disconnected from body
    top = np.zeros(al.shape, dtype=bool)
    top[: int(h * 0.28), :] = True
    # keep red yarn ball (lower, large) — only strip small FX in top
    lab, n = ndi.label(fx)
    for i in range(1, n + 1):
        ys, xs = np.where(lab == i)
        if len(ys) == 0:
            continue
        cy = ys.mean() / h
        area = len(ys)
        # strip small marks mostly in upper half; keep yarn (~lower, larger red)
        if area < 900 and cy < 0.55:
            a[lab == i, 3] = 0
        elif (yellow | blue)[lab == i].any() and cy < 0.6 and area < 1500:
            a[lab == i, 3] = 0
    return a


def extract_cell(a, fg, row, col):
    h, w = a.shape[:2]
    cw, ch = w / COLS, h / ROWS
    x0, y0 = int(col * cw), int(row * ch)
    x1, y1 = int((col + 1) * cw), int((row + 1) * ch)
    # slight inset to avoid grid bleed
    pad = 2
    x0, y0, x1, y1 = x0 + pad, y0 + pad, x1 - pad, y1 - pad
    cell = a[y0:y1, x0:x1].copy()
    m = fg[y0:y1, x0:x1].copy()
    lab, n = ndi.label(m)
    if not n:
        return None
    sizes = ndi.sum(m, lab, range(1, n + 1))
    keep = 1 + int(np.argmax(sizes))
    m = lab == keep
    # expand into cream fur
    r, g, b = cell[..., 0].astype(int), cell[..., 1].astype(int), cell[..., 2].astype(int)
    chroma = np.abs(r - g) + np.abs(g - b) + np.abs(r - b)
    lum = (r + g + b) / 3.0
    pale = (chroma <= 22) & (lum > 160) & (lum < 250)
    grow = ndi.binary_dilation(m, iterations=5) & (m | pale | (lum < 170) | (chroma > 14))
    grow = ndi.binary_closing(grow, iterations=2)
    glab, gn = ndi.label(grow)
    if gn:
        best, best_ov = 0, 0
        for gi in range(1, gn + 1):
            ov = int(((glab == gi) & m).sum())
            if ov > best_ov:
                best_ov, best = ov, gi
        grow = glab == best
    ys, xs = np.where(grow)
    if len(ys) < 80:
        return None
    p = 2
    yy0, yy1 = max(0, ys.min() - p), min(grow.shape[0], ys.max() + 1 + p)
    xx0, xx1 = max(0, xs.min() - p), min(grow.shape[1], xs.max() + 1 + p)
    crop = cell[yy0:yy1, xx0:xx1].copy()
    mm = grow[yy0:yy1, xx0:xx1]
    crop[~mm, 3] = 0
    # kill leftover checker fringe
    cr, cg, cb = crop[..., 0].astype(int), crop[..., 1].astype(int), crop[..., 2].astype(int)
    near_bg = (np.abs(cr - cg) < 10) & (np.abs(cg - cb) < 10) & (cr > 225)
    crop[near_bg, 3] = 0
    crop = strip_fx(crop)
    # re-trim
    alpha = crop[..., 3]
    ys, xs = np.where(alpha > 40)
    if len(ys) == 0:
        return None
    crop = crop[ys.min(): ys.max() + 1, xs.min(): xs.max() + 1]
    return crop


def upscale_to_sit(crop, sit_h, mode='front'):
    """Scale so pose height is comparable to sit (front) or slightly smaller for props."""
    h = crop.shape[0]
    target = sit_h if mode == 'front' else int(sit_h * 0.92)
    if mode == 'wide':
        target = int(sit_h * 0.75)
    scale = target / max(h, 1)
    # don't shrink; only upscale
    scale = max(scale, 1.0)
    nh, nw = max(1, int(round(crop.shape[0] * scale))), max(1, int(round(crop.shape[1] * scale)))
    im = Image.fromarray(crop).resize((nw, nh), Image.LANCZOS)
    return np.array(im)


def estimate_meta(crop, facing=0):
    """Rough head + eye circles from yellow irises / upper mass."""
    h, w = crop.shape[:2]
    r, g, b, al = crop[..., 0].astype(int), crop[..., 1].astype(int), crop[..., 2].astype(int), crop[..., 3]
    # yellow-ish eyes
    eye = (r > 150) & (g > 120) & (b < 100) & (al > 150) & (r + g > 2 * b + 40)
    eyes = []
    if eye.any():
        lab, n = ndi.label(eye)
        blobs = []
        for i in range(1, n + 1):
            ys, xs = np.where(lab == i)
            if len(ys) < 8:
                continue
            blobs.append((int(xs.mean()), int(ys.mean()), int(max(6, (xs.max() - xs.min() + ys.max() - ys.min()) / 4))))
        blobs.sort(key=lambda t: t[0])
        # keep up to 2 largest-ish
        blobs = sorted(blobs, key=lambda t: t[2], reverse=True)[:2]
        blobs.sort(key=lambda t: t[0])
        eyes = [[cx, cy, max(8, rad)] for cx, cy, rad in blobs]
    # head: upper third of opaque pixels
    ys, xs = np.where(al > 40)
    if len(ys) == 0:
        return dict(facing=facing, head=[w // 2, h // 3, min(w, h) // 3], eyes=eyes, tail=-1 if facing >= 0 else 1)
    top = ys.min()
    band = (ys < top + max(20, h * 0.45))
    hx = int(xs[band].mean()) if band.any() else int(xs.mean())
    hy = int(ys[band].mean()) if band.any() else int(ys.min() + 20)
    if eyes:
        hx = int(np.mean([e[0] for e in eyes]))
        hy = int(np.mean([e[1] for e in eyes]))
    hr = int(max(w, h) * 0.28)
    hr = max(hr, 40)
    tail = -1 if facing >= 0 else 1
    if facing == 0:
        # back / box: guess tail side from dark mass
        left = al[:, : w // 3].sum()
        right = al[:, 2 * w // 3 :].sum()
        tail = -1 if left >= right else 1
    return dict(facing=facing, head=[hx, hy, hr], eyes=eyes, tail=tail)


def main():
    sit = Image.open(SIT)
    sit_h = sit.height
    im = Image.open(SHEET).convert('RGBA')
    a = np.array(im)
    fg = fg_mask(a[..., :3])

    facing = {
        'angry': 0, 'shocked': 0, 'peek': 0, 'yarn': 1, 'reach': 0,
        'box': 0, 'butterfly': 0, 'back': 0, 'wave': 0,
    }
    mode = {
        'angry': 'front', 'shocked': 'front', 'peek': 'wide', 'yarn': 'wide',
        'reach': 'front', 'box': 'front', 'butterfly': 'front', 'back': 'front', 'wave': 'front',
    }

    meta_extra = {}
    for name, (row, col) in CELLS.items():
        crop = extract_cell(a, fg, row, col)
        if crop is None:
            print('FAIL', name)
            continue
        crop = upscale_to_sit(crop, sit_h, mode[name])
        Image.fromarray(crop).save(os.path.join(OUT, f'{name}.png'))
        m = estimate_meta(crop, facing[name])
        meta_extra[name] = dict(w=int(crop.shape[1]), h=int(crop.shape[0]), **m)
        print(name, meta_extra[name]['w'], meta_extra[name]['h'], 'eyes', len(m['eyes']))

    # merge into sprites.json via build_meta pattern — write sidecar for build_meta to pick up
    side = os.path.join(os.path.dirname(__file__), '_extra_meta.json')
    json.dump(meta_extra, open(side, 'w'), indent=1)
    print('wrote', side, 'n=', len(meta_extra))


if __name__ == '__main__':
    main()
