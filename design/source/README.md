# Mama rig

Mama is drawn once, as a rig of vector parts (`mama.py`), and every pose is choreography on that rig (`anims.py`). `rig.py` turns the scene graph into Lottie JSON and SVG; `render.py` plays the result in the real `lottie-web` player in headless Chromium to check it and export WebP previews. Edit here instead of touching the JSON by hand, so every pose keeps the same proportions.

| File | What |
| --- | --- |
| `rig.py` | Shapes, groups, keyframes; Lottie and SVG emitters |
| `mama.py` | Art palette (design system v2), geometry, face switches (eyes, mouth, brows), two-bone arm IK, assembly |
| `anims.py` | The 16 poses |
| `meta.py` | Pose catalogue (name, plays once or loops, app moment, Hebrew line, poster frame) |
| `logos.py` | App icon, adaptive foreground, login lockup, wordmark |
| `build.py` | Writes `out/json/mama-<pose>.json` and a contact sheet per pose; `--webp` adds previews |

## Run

```sh
cd design/source
npm --prefix node install lottie-web@5.12.2 @fontsource/playpen-sans-hebrew@5.3.0
pip install playwright pillow fonttools
python3 -m playwright install chromium   # or set CHROME_PATH to a local Chrome
python3 build.py stir wave               # some poses; no names = all
python3 build.py --webp                  # all poses plus WebP previews
python3 logos.py                         # logos into out/logos (needs rsvg-convert)
```

Copy what changed from `out/` into `design/mama/` and `design/logos/`.

## Adding a pose

1. Add a function decorated with `@anim` in `anims.py`. Key channels with `a.key(t, ease, **channels)`, arms with `key_arm(a, t, side, ik(side, target, ...))`, faces with `a.switch(t, 'eyes'|'mouth'|'brows', variant)`.
2. Start and end on the rest pose so it loops seamlessly.
3. Add it to `meta.py`, run `python3 build.py <pose>` and look at `out/sheets/<pose>.png`.
