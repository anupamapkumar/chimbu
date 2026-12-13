"""Extract the 16 poses (+ the large hero sprite) from the user's sheets.
Usage: python3 -I tools/extract.py <sheet.png> <hero.png> <outdir>
Nothing is redrawn: every pixel comes from the supplied artwork."""
import sys, json, os
import numpy as np
from PIL import Image
from scipy import ndimage as ndi

sheet, hero, out = sys.argv[1:4]
os.makedirs(out, exist_ok=True)
im = Image.open(sheet).convert('RGBA')
a = np.array(im)
mask = a[..., 3] > 40

# Two lower-right poses touch vertically after dilation; the true gap is at y~760.
dil = ndi.binary_dilation(mask, iterations=6)
dil[760:766, 790:1500] = False   # empty rows between row 3 and row 4 (verified in the alpha channel)
lab, n = ndi.label(dil)
comps = []
for i, sl in enumerate(ndi.find_objects(lab)):
    if (lab[sl] == i + 1).sum() < 4000: continue
    comps.append((sl, i + 1))
assert len(comps) == 16, len(comps)
items = []
for sl, l in comps:
    region = (lab == l)
    m = region & mask            # only real pixels of this pose
    ys, xs = np.where(m)
    items.append(dict(y0=int(ys.min()), y1=int(ys.max())+1, x0=int(xs.min()), x1=int(xs.max())+1, m=m))
items.sort(key=lambda d: (d['y0'] + d['y1']) / 2)
rows = [sorted(items[r*4:(r+1)*4], key=lambda d: d['x0']) for r in range(4)]
items = [d for r in rows for d in r]

names = ['sit','stand','walk','run','leap','crouch','loaf','sleep',
         'stretch','yawn','lick','scratch','roll','paw','petted','tilt']
meta = {}
for name, d in zip(names, items):
    crop = a[d['y0']:d['y1'], d['x0']:d['x1']].copy()
    mm = d['m'][d['y0']:d['y1'], d['x0']:d['x1']]
    crop[~mm, 3] = 0
    if name == 'petted':
        # remove the owner's hand and the floating hearts (not part of the cat)
        h, w = crop.shape[:2]
        r, g, b = crop[..., 0].astype(int), crop[..., 1].astype(int), crop[..., 2].astype(int)
        skin = (r > 200) & (g > 140) & (g < 200) & (b > 110) & (b < 180) & (r - b > 40)
        heart = (r > 190) & (g < 120) & (b < 140)
        rm = (skin | heart)
        rm[int(h*0.28):, :] = rm[int(h*0.28):, :] & False  # hand/hearts live in the top band only
        rm[:, :int(w*0.0)] = rm[:, :int(w*0.0)]
        # dilate to take the outline pixels too, but only in the top band right of the ears
        rm = ndi.binary_dilation(rm, iterations=3)
        rm[int(h*0.30):, :] = False
        crop[rm, 3] = 0
        lab2, n2 = ndi.label(crop[..., 3] > 40)
        sizes = ndi.sum(crop[..., 3] > 40, lab2, range(1, n2+1))
        keep = 1 + int(np.argmax(sizes))
        crop[lab2 != keep, 3] = 0
        ys, xs = np.where(crop[..., 3] > 40)
        crop = crop[ys.min():ys.max()+1, xs.min():xs.max()+1]
    Image.fromarray(crop).save(f'{out}/{name}.png')
    meta[name] = dict(w=crop.shape[1], h=crop.shape[0])

# hero sprite (large sitting cat looking up) -> scaled to the same visual size as 'sit'
hi = Image.open(hero).convert('RGBA')
bbox = hi.getbbox(); hi = hi.crop(bbox)
sit_h = meta['sit']['h']
hh = int(sit_h * 1.02)
hi = hi.resize((int(hi.width * hh / hi.height), hh), Image.LANCZOS)
hi.save(f'{out}/look.png'); meta['look'] = dict(w=hi.width, h=hi.height)
json.dump(meta, open(f'{out}/sprites.json', 'w'), indent=1)
print(json.dumps(meta))
