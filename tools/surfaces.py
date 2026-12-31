"""Builds assets/surf_*.webp and assets/sky_*.webp from CC0 photo scans (Poly Haven and ambientCG).
Usage: python3 tools/surfaces.py <download cache> <folder with proc_<layer>.raw from tools/patterns.js>
Colour sheet: RGB, matched to the average tone the map colours were chosen for. Detail sheet: R,G = normal, B = roughness."""
import sys, os, glob, urllib.request, concurrent.futures as cf
import numpy as np
from PIL import Image
CACHE, PROC = sys.argv[1], sys.argv[2]; S = 512; N = 5
OUT = os.path.join(os.path.dirname(__file__), '..', 'assets')
RAW = 'https://raw.githubusercontent.com/zuujis-cc0/'
PH = {'brick-and-block-3': ['red_brick_03'], 'brick-and-block-4': ['sandstone_blocks_08'], 'wood-3': ['wood_floor'], 'wood-4': ['wooden_panels', 'wood_planks', 'wood_trunk_wall']}
ACG = {'painted-plaster': ['PaintedPlaster017'], 'tiles': ['Tiles012', 'Tiles036'], 'carpet': ['Carpet013', 'Carpet014'], 'concrete-2': ['Concrete034'], 'metal-plates': ['MetalPlates004'], 'metal': ['Metal009'], 'snow': ['Snow010A'], 'grass': ['Grass001'], 'asphalt-2': ['Asphalt031'], 'roofing-tiles': ['RoofingTiles003'], 'corrugated-steel': ['CorrugatedSteel005'], 'fabric-2': ['Fabric030'], 'facade': ['Facade018A'], 'rock-2': ['Rock030'], 'ground-2': ['Ground037']}
SRC = {}
for r, l in PH.items():
    for n in l: SRC[n] = [f'{RAW}polyhaven-textures-{r}/main/{n}/1k/{n}_{k}_1k.jpg' for k in ('diff', 'nor_gl', 'rough')]
for r, l in ACG.items():
    for n in l: SRC[n] = [f'{RAW}ambientcg-materials-{r}/main/{n}/1K-JPG/{n}_1K-JPG_{k}.jpg' for k in ('Color', 'NormalGL', 'Roughness')]
# layer: (photo, how much of the photo's own hue to keep, contrast, rotate)
LAYERS = ['plaster', 'woodfloor', 'panel', 'brick', 'tile', 'marble', 'carpet', 'concrete', 'steel', 'plank', 'snow', 'grass', 'asphalt', 'shingle', 'corrugated', 'fabric', 'plain', 'facade', 'wallpaper', 'log', 'stone', 'books', 'crate', 'rock', 'dirt']
USE = {'plaster': ('PaintedPlaster017', 0, 1.1), 'woodfloor': ('wood_floor', .3, 1), 'panel': ('wooden_panels', .1, 1), 'brick': ('red_brick_03', .5, 1), 'tile': ('Tiles036', 0, 1), 'marble': ('Tiles012', .4, 1), 'carpet': ('Carpet013', 0, .8), 'concrete': ('Concrete034', .3, 1.5), 'steel': ('MetalPlates004', 0, 1), 'plank': ('wood_planks', .3, 1), 'snow': ('Snow010A', 0, 1), 'grass': ('Grass001', .35, .9), 'asphalt': ('Asphalt031', 0, 1.1), 'shingle': ('RoofingTiles003', 0, 1), 'corrugated': ('CorrugatedSteel005', .2, 1), 'fabric': ('Fabric030', 0, 1), 'facade': ('Facade018A', .6, 1), 'log': ('wood_trunk_wall', .3, 1.1), 'stone': ('sandstone_blocks_08', .3, 1.2), 'rock': ('Rock030', .5, 1), 'dirt': ('Ground037', .8, 1)}
def get(n):
    for i, u in enumerate(SRC[n]):
        p = f'{CACHE}/{n}_{i}.jpg'
        if not os.path.exists(p): urllib.request.urlretrieve(u, p)
def img(n, i, rot=False):
    m = Image.open(f'{CACHE}/{n}_{i}.jpg').convert('RGB'); w, h = m.size
    if w != h: m = m.crop((0, 0, min(w, h), min(w, h)))
    a = np.asarray(m.resize((S, S), Image.LANCZOS)).astype(np.float32) / 255
    if rot: a = np.rot90(a)
    if rot and i == 1: a = np.stack([1 - a[..., 1], a[..., 0], a[..., 2]], -1)
    return a
proc = lambda l: np.frombuffer(open(f'{PROC}/proc_{l}.raw', 'rb').read(), np.uint8).reshape(S, S, 4)[::-1].astype(np.float32) / 255
def bump(h, k):  # a normal map from a height picture
    gx, gy = np.roll(h, 1, 1) - np.roll(h, -1, 1), np.roll(h, -1, 0) - np.roll(h, 1, 0)
    n = np.stack([gx * k, gy * k, np.ones_like(h)], -1); return n / np.linalg.norm(n, axis=-1, keepdims=True) * .5 + .5
with cf.ThreadPoolExecutor(8) as ex: list(ex.map(get, SRC))
C, D = np.zeros((N * S, N * S, 3), np.float32), np.zeros((N * S, N * S, 3), np.float32); C += .5
for i, l in enumerate(LAYERS):
    if l in USE:
        n, hue, con = USE[l]; c, nor, ro = img(n, 0, l == 'log') ** 2.2, img(n, 1, l == 'log'), img(n, 2, l == 'log')[..., 0]
        grey = c.mean(-1, keepdims=True); m = c.mean((0, 1)); g = m.mean()
        want = (proc(l)[..., :3] ** 2.2).mean((0, 1)) if l not in ('rock', 'dirt') else np.array({'rock': [.42, .4, .38], 'dirt': [.34, .3, .24]}[l])
        neutral = grey / g * want; own = c / g * want.mean(); c = neutral * (1 - hue) + own * hue; mean = c.mean((0, 1)); c = np.maximum(0, mean + (c - mean) * con)
        c = np.where(c > .8, .8 + (1 - np.exp(-(c - .8) * 5)) * .2, c)
    else:
        p = proc('plank' if l == 'crate' else l); c = p[..., :3] ** 2.2; ro = np.full((S, S), .6, np.float32); nor = bump(p[..., 3], 2.5)
        if l == 'plain': ro = img('Metal009', 2)[..., 0] * .5 + .4; nor = np.dstack([np.full((S, S), .5)] * 2 + [np.ones((S, S))])
        if l == 'wallpaper': nor = img('Carpet014', 1); ro = np.full((S, S), .85, np.float32)
        if l == 'crate':
            w = img('wood_planks', 0) ** 2.2; w = w / w.mean((0, 1)) * (proc('crate')[..., :3] ** 2.2).mean((0, 1)); wn = img('wood_planks', 1); ro = img('wood_planks', 2)[..., 0]
            y, x = np.mgrid[0:S, 0:S] / S; b = np.minimum.reduce([x, 1 - x, y, 1 - y]); d = np.abs(x - y); h = np.where(b < .1, 1, np.where(d < .07, .8, 0.)); rot = np.rot90(w); f = np.where((np.minimum(x, 1 - x) < .1)[..., None], rot, w)
            edge = np.clip(np.minimum(np.abs(b - .1), np.where(b < .1, 9, np.abs(d - .07))) / .014, .35, 1); c = np.where((h > 0)[..., None], f * 1.12, w * .8) * edge[..., None]; nor = np.clip((wn - .5) + (bump(h, 1.2) - .5), -.5, .5) + .5
    y, x = i // N * S, i % N * S; C[y:y + S, x:x + S] = np.clip(c, 0, 1) ** (1 / 2.2); D[y:y + S, x:x + S] = np.dstack([nor[..., :2], ro])
Image.fromarray((np.clip(C, 0, 1) * 255).astype(np.uint8)).save(f'{OUT}/surf_c.webp', quality=80, method=6)
Image.fromarray((np.clip(D, 0, 1) * 255).astype(np.uint8)).save(f'{OUT}/surf_n.webp', quality=82, method=6)
def hdr(p):
    f = open(p, 'rb')
    while f.readline().strip(): pass
    _, h, _, w = f.readline().split(); h, w = int(h), int(w); d = np.frombuffer(f.read(), np.uint8); o = np.zeros((h, w, 4), np.uint8); k = 0
    for y in range(h):
        k += 4
        for ch in range(4):
            x = 0
            while x < w:
                c = int(d[k]); k += 1
                if c > 128: o[y, x:x + c - 128, ch] = d[k]; k += 1; x += c - 128
                else: o[y, x:x + c, ch] = d[k:k + c]; k += c; x += c
    e = o[..., 3].astype(np.float32); return o[..., :3] * np.exp2(e - 136)[..., None]
for k, n in {'day': 'sunflowers_puresky', 'dusk': 'kloppenheim_06_puresky', 'mountain': 'kloofendal_38d_partly_cloudy_puresky', 'storm': 'overcast_soil_puresky'}.items():
    p = f'{CACHE}/{n}.hdr'
    if not os.path.exists(p): urllib.request.urlretrieve(f'{RAW}polyhaven-hdris-pure-skies/main/{n}/{n}_2k.hdr', p)
    a = hdr(p); lum = a.mean(-1); y, x = np.unravel_index(np.argmax(lum), lum.shape); top = a[:a.shape[0] // 2 + 16]; ex = .55 / np.median(top.mean(-1)); top = np.minimum(top * ex, 4)
    print(k, 'sun at u=%.4f, height %.1f degrees' % (x / a.shape[1], 90 - y / a.shape[0] * 180), 'horizon', (top[-40:-16].mean((0, 1))).round(3))
    Image.fromarray((np.sqrt(top / 4) * 255).astype(np.uint8)).save(f'{OUT}/sky_{k}.webp', quality=84, method=6)
