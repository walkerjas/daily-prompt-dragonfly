"""Build the hero emblem masks from the user's supplied image.

The source is a circular emblem on a white background. White is knocked out and
the subject kept as a white-on-transparent mask, so both the WebGL shader and
the CSS fallback can tint it with the page's accent colour.

Pixelation is FINE (small pixels) — the emblem has detailed linework, so a
coarse grid destroys it. CELLS controls the fallback grid; the shader does its
own quantisation at runtime.

Outputs:
  public/hero-emblem.png     - full-res mask (WebGL texture)
  public/hero-emblem-px.png  - finely pixelated mask (CSS fallback)
"""

from PIL import Image

SRC = "/home/mcqueen/.hermes/cache/images/img_35e515061eaa.jpeg"
OUT_DIR = "/home/mcqueen/dp-dragonfly-demo/public"

# Small pixels to match the finer WebGL grid: high cell count across the width.
CELLS = 300

im = Image.open(SRC).convert("RGBA")
w, h = im.size
px = im.load()

for y in range(h):
    for x in range(w):
        r, g, b, _ = px[x, y]
        lum = (r + g + b) / 3
        if lum > 240:
            px[x, y] = (0, 0, 0, 0)
        else:
            a = min(1.0, ((240 - lum) / 240) * 2.4)
            px[x, y] = (255, 255, 255, int(a * 255))

# Upscale the full-res mask so the shader has detail to sample.
im.resize((w * 2, h * 2), Image.LANCZOS).save(f"{OUT_DIR}/hero-emblem.png")

# Fine pixelation for the CSS fallback: downsample to CELLS wide, harden the
# alpha into steps, then blow back up with NEAREST so each cell is a crisp square.
small = im.resize((CELLS, max(1, int(CELLS * h / w))), Image.BILINEAR)
sp = small.load()
for y in range(small.size[1]):
    for x in range(small.size[0]):
        _, _, _, a = sp[x, y]
        sp[x, y] = (255, 255, 255, 0 if a < 45 else (140 if a < 150 else 255))
small.resize((w * 2, h * 2), Image.NEAREST).save(f"{OUT_DIR}/hero-emblem-px.png")

# ASCII preview so the shape can be verified without a vision model.
chars = " .:-=+*#%@"
prev = small.resize((56, 42))
pp = prev.load()
print("--- preview ---")
for y in range(42):
    print("".join(chars[min(9, pp[x, y][3] * 10 // 256)] for x in range(56)))

for name in ("hero-emblem.png", "hero-emblem-px.png"):
    img = Image.open(f"{OUT_DIR}/{name}")
    opaque = sum(1 for q in img.getdata() if q[3] > 10)
    total = img.size[0] * img.size[1]
    print(f"{name} {img.size} opaque={100*opaque/total:.1f}% cells={CELLS}")
