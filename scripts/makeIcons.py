# A4: the app icons (favicon.ico, pwa-192x192.png, pwa-512x512.png) as a simple generated mark: a planet ring and the
# station on it, on the theme colour. Re-run: python scripts/makeIcons.py  (writes into public/).
from PIL import Image, ImageDraw

BG, RING, DOT = (9, 9, 11, 255), (129, 140, 248, 255), (250, 250, 250, 255)

def mark(n: int) -> Image.Image:
    s = 8  # supersample, then shrink for smooth edges
    N = n * s
    im = Image.new('RGBA', (N, N), BG)
    d = ImageDraw.Draw(im)
    c, r, w = N / 2, N * 0.30, max(s, int(N * 0.075))
    d.ellipse([c - r, c - r, c + r, c + r], outline=RING, width=w)
    dr = N * 0.095  # the station, at the ring's upper right
    x, y = c + r * 0.7071, c - r * 0.7071
    d.ellipse([x - dr, y - dr, x + dr, y + dr], fill=DOT)
    return im.resize((n, n), Image.LANCZOS)

mark(192).save('public/pwa-192x192.png')
mark(512).save('public/pwa-512x512.png')
mark(256).save('public/favicon.ico', sizes=[(16, 16), (32, 32), (48, 48)])
print('icons written')
