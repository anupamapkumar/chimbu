"""Writes assets/sprites.json: per-sprite facing, eye circles and head hit-zone.
Eye centres/radii were read off the extracted artwork by hand (native sprite pixels).
Edit this file if you swap in new artwork, then run: python3 tools/build_meta.py"""
import json, os
from PIL import Image

D = os.path.join(os.path.dirname(__file__), '..', 'assets')
# facing: 1 = head on the right, -1 = head on the left, 0 = frontal/neutral
# head = [cx, cy, radius] hit-zone ; eyes = [[cx, cy, r], ...]
M = {
 'sit':     dict(facing=0,  head=[120,80,75],  eyes=[[98,71,12],[143,71,12]]),
 'stand':   dict(facing=1,  head=[285,80,70],  eyes=[[267,71,13],[313,68,12]]),
 'walk':    dict(facing=1,  head=[285,85,65],  eyes=[[263,81,10]]),
 'run':     dict(facing=1,  head=[300,70,55],  eyes=[]),
 'leap':    dict(facing=1,  head=[240,75,65],  eyes=[]),
 'crouch':  dict(facing=1,  head=[270,120,70], eyes=[]),
 'loaf':    dict(facing=-1, head=[75,85,70],   eyes=[[48,78,13],[97,73,13]]),
 'sleep':   dict(facing=-1, head=[65,75,55],   eyes=[]),
 'stretch': dict(facing=-1, head=[65,190,55],  eyes=[]),
 'yawn':    dict(facing=0,  head=[118,75,75],  eyes=[]),
 'lick':    dict(facing=0,  head=[125,85,75],  eyes=[]),
 'scratch': dict(facing=0,  head=[105,90,75],  eyes=[]),
 'roll':    dict(facing=-1, head=[70,125,65],  eyes=[]),
 'held':    dict(facing=0,  head=[96,90,65],   eyes=[[73,84,10],[119,84,10]]),  # belly-up roll rotated 270° for pickup
 'paw':     dict(facing=-1,  head=[140,75,75],  eyes=[[137,72,13],[163,40,10]]),
 'tilt':    dict(facing=-1,  head=[115,95,85],  eyes=[[120,96,13],[158,64,11]]),
 'look':    dict(facing=-1,  head=[105,70,90],  eyes=[[84,60,8],[131,67,8]]),
 'happy':   dict(facing=0,  head=[120,80,75],  eyes=[[98,71,12],[143,71,12]]),
 'wink':    dict(facing=0,  head=[120,80,75],  eyes=[[98,71,12]]),
 'shy':     dict(facing=0,  head=[120,80,75],  eyes=[]),
 'blush':   dict(facing=0,  head=[120,80,75],  eyes=[[98,71,12],[143,71,12]]),
 'hearts':  dict(facing=0,  head=[120,80,75],  eyes=[]),
 'sleepy':  dict(facing=0,  head=[120,80,75],  eyes=[]),
}
TAIL = dict(sit=-1, stand=-1, walk=-1, run=-1, leap=-1, crouch=-1, loaf=1, sleep=1, stretch=1, yawn=-1,
            lick=1, scratch=1, roll=1, held=1, paw=-1, tilt=-1, look=1,
            happy=-1, wink=-1, shy=-1, blush=-1, hearts=-1, sleepy=-1)
# Extra poses from assets/poses_extra_sheet.jpg (see tools/extract_extra_poses.py)
extra_path = os.path.join(os.path.dirname(__file__), '_extra_meta.json')
if os.path.exists(extra_path):
    extra = json.load(open(extra_path))
    for k, v in extra.items():
        M[k] = dict(facing=v['facing'], head=v['head'], eyes=v.get('eyes') or [])
        TAIL[k] = v.get('tail', -1)
out = {}
for k, v in M.items():
    v = dict(v)
    v['tail'] = TAIL[k]
    im = Image.open(os.path.join(D, 'sprites', k + '.png'))
    out[k] = dict(w=im.width, h=im.height, **v)
json.dump(out, open(os.path.join(D, 'sprites.json'), 'w'), indent=1)
print('wrote', len(out), 'sprites')
