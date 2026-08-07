"""Build the hero emblem assets from the source image.

Produces two PNGs in public/:
  hero-emblem.png     - full-res white-on-transparent mask (WebGL texture)
  hero-emblem-px.png  - chunky pre-pixelated mask (CSS fallback)

The source is a light image on a white background, so white is knocked out and
the subject is kept as a white mask whose alpha tracks source darkness. That
lets both the shader and the CSS mask tint it with the page accent colour.
"""

from PIL import Image

SRC = "/home/mcqueen/.hermes/cache/images/img_35e515061eaa.jpeg"
OUT = "/home/mcqueen/dp-dragonfly-demo/public/hero-emblem.png"
OUT_PX = "/home/mcqueen/dp-dragonfly-demo/public/hero-emblem-px.png"

im = Image.open(SRC).convert("RGBA")
w, h = im.size
px = im.load()

for y in range(h):
    for x in range(w):
        r, g, b, _ = px[x, y]
        lum = (r + g + b) / 3
        if lum > 238:
            px[x, y] = (0, 0, 0, 0)
        else:
            # boost contrast so the linework reads as a solid graphic shape
            a = (238 - lum) / 238
            a = min(1.0, a * 2.6)
            px[x, y] = (255, 255, 255, int(a * 255))

im.save(OUT)

# Chunky pixelation: downsample hard, then blow back up with NEAREST.
CELLS = 46
small = im.resize((CELLS, int(CELLS * h / w)), Image.BILINEAR)
# harden alpha into steps so cells are crisp squares, not a soft gradient
sp = small.load()
for y in range(small.size[1]):
    for x in range(small.size[0]):
        r, g, b, a = sp[x, y]
        a = 0 if a < 60 else (150 if a < 150 else 255)
        sp[x, y] = (255, 255, 255, a)
pixelated = small.resize((w * 2, h * 2), Image.NEAREST)
pixelated.save(OUT_PX)

for path, img in ((OUT, im), (OUT_PX, pixelated)):
    opaque = sum(1 for p in img.getdata() if p[3] > 10)
    total = img.size[0] * img.size[1]
    print(f"{path} {img.size} opaque={100*opaque/total:.1f}%")
