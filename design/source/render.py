"""Render Lottie JSON with the real lottie-web player in headless Chrome."""
import base64, io, json, os, sys
from playwright.sync_api import sync_playwright
from PIL import Image

LOTTIE_JS = os.path.join(os.path.dirname(__file__), 'node/node_modules/lottie-web/build/player/lottie_canvas.min.js')

PAGE = """<!doctype html><html><head><style>html,body{margin:0;background:transparent}</style>
<script>%s</script></head><body><div id="c" style="width:%dpx;height:%dpx"></div></body></html>"""


class Renderer:
    def __init__(self, size=512):
        self.size = size
        self.p = sync_playwright().start()
        self.b = self.p.chromium.launch(executable_path=os.environ.get('CHROME_PATH') or None, args=['--no-sandbox'])
        self.pg = self.b.new_page()
        self.pg.on('console', lambda m: print('[console]', m.text) if m.type in ('error', 'warning') else None)
        self.pg.set_content(PAGE % (open(LOTTIE_JS).read(), size, size))

    def frames(self, data, frames):
        js = """([data, frames]) => {
          const el = document.getElementById('c'); el.innerHTML = '';
          const a = lottie.loadAnimation({container: el, renderer: 'canvas', loop: false, autoplay: false,
              animationData: data, rendererSettings: {clearCanvas: true, preserveAspectRatio: 'xMidYMid meet'}});
          const out = [];
          for (const f of frames) { a.goToAndStop(f, true); out.push(el.querySelector('canvas').toDataURL('image/png')); }
          a.destroy();
          return out;
        }"""
        urls = self.pg.evaluate(js, [data, frames])
        return [Image.open(io.BytesIO(base64.b64decode(u.split(',', 1)[1]))).convert('RGBA') for u in urls]

    def close(self):
        self.b.close()
        self.p.stop()


def sheet(imgs, cols=6, cell=200, bg=(255, 246, 234, 255), labels=None):
    rows = (len(imgs) + cols - 1) // cols
    out = Image.new('RGBA', (cols * cell, rows * cell), bg)
    for i, im in enumerate(imgs):
        t = im.resize((cell, cell), Image.LANCZOS)
        out.alpha_composite(t, ((i % cols) * cell, (i // cols) * cell))
    if labels:
        from PIL import ImageDraw
        d = ImageDraw.Draw(out)
        for i, l in enumerate(labels):
            d.text(((i % cols) * cell + 4, (i // cols) * cell + 2), str(l), fill=(90, 58, 44, 255))
    return out


def webp(imgs, path, fps, size=320, bg=None):
    fr = []
    for im in imgs:
        im = im.resize((size, size), Image.LANCZOS)
        if bg:
            b = Image.new('RGBA', im.size, bg)
            b.alpha_composite(im)
            im = b
        fr.append(im)
    fr[0].save(path, save_all=True, append_images=fr[1:], duration=int(1000 / fps), loop=0,
               quality=82, method=6, lossless=False, allow_mixed=True)
