import json, os, sys
from anims import ANIMS
from render import Renderer, sheet, webp
os.makedirs('out/json', exist_ok=True); os.makedirs('out/sheets', exist_ok=True); os.makedirs('out/webp', exist_ok=True)
names = sys.argv[1:] or list(ANIMS)
full = '--webp' in names
names = [n for n in names if not n.startswith('--')] or list(ANIMS)
r = Renderer(512)
for n in names:
    a, scene = ANIMS[n]()
    data = a.lottie(scene)
    s = json.dumps(data, separators=(',', ':'))
    open('out/json/mama-%s.json' % n, 'w').write(s)
    fr = [round(i * a.op / 12) for i in range(12)]
    imgs = r.frames(data, fr)
    sheet(imgs, cols=6, cell=220, labels=fr).save('out/sheets/%s.png' % n)
    if full:
        allf = list(range(0, a.op, 2))
        webp(r.frames(data, allf), 'out/webp/mama-%s.webp' % n, fps=15)
    print(n, a.op, 'frames', len(s)//1024, 'KB')
r.close()
