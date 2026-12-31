# Turns Jaineil Rana's AAA Weapon Pack (CC BY 4.0) into the game's gun files.
# Usage: python3 tools/guns.py <01_AAA_Weapons_PBR folder> <work folder>   then   node tools/guns.js <work folder>
import sys, json, numpy as np
from PIL import Image
P, OUT = sys.argv[1:3]; T = 1024
# name, texture folder, distance from the pack's origin to the grip, lift, rule for parts to leave out (the pack's own flip-up sights)
GUNS = [('rifle', 'AR7_Vanguard', 'assault_rifle', .080, .012, lambda lo, hi: lo[2] > .056),
        ('smg', 'VX45_Viper', 'smg', .056, .012, lambda lo, hi: lo[2] > .060 and (lo[1] > .05 or hi[1] < -.15)),
        ('shotgun', 'SG12_Breacher', 'shotgun', .135, .02, lambda lo, hi: lo[2] > .052 and lo[1] > -.05 or lo[2] > .05 and hi[1] - lo[1] < .035 and lo[1] > -.01),
        ('sniper', 'SR338_Longbow', 'sniper_rifle', .077, .03, lambda lo, hi: False), ('pistol', 'P9_Warden', 'pistol', .042, .02, lambda lo, hi: False)]
C = Image.new('RGB', (T * 3, T * 2), (40, 40, 40)); N = Image.new('RGB', (T * 3, T * 2), (128, 128, 255)); M = Image.new('RGB', (T * 3 // 2, T), (255, 128, 0)); meta = {}
for gi, (k, n, tex, grip, lift, drop) in enumerate(GUNS):
    V, VT, VN, F, ob = [], [], [], [], ''
    for l in open(f'{P}/OBJ/SM_{n}.obj'):
        s = l.split()
        if not s: continue
        if s[0] == 'v': V.append([float(x) for x in s[1:4]])
        elif s[0] == 'vt': VT.append([float(x) for x in s[1:3]])
        elif s[0] == 'vn': VN.append([float(x) for x in s[1:4]])
        elif s[0] == 'o': ob = s[1]
        elif s[0] == 'f':
            c = [tuple(int(y or 1) - 1 for y in x.split('/')) for x in s[1:]]; F.append((c, 'Glass' in ob))
    V, VT, VN = map(np.array, (V, VT, VN)); up = list(range(len(V)))
    def root(a):
        while up[a] != a: up[a] = up[up[a]]; a = up[a]
        return a
    for c, _ in F:
        for q in c[1:]: up[root(q[0])] = root(c[0][0])
    R = np.array([root(i) for i in range(len(V))]); gone = set()
    for r in np.unique(R):
        q = V[R == r]
        if drop(q.min(0), q.max(0)): gone.add(r)
    def tris(c): # ear clipping in the face's own plane
        if len(c) == 3: return [c]
        p = np.array([V[q[0]] for q in c]); nn = sum(np.cross(p[i], p[(i + 1) % len(p)]) for i in range(len(p))); a = int(np.abs(nn).argmax()); u, v = [(1, 2), (2, 0), (0, 1)][a]; sg = np.sign(nn[a]) or 1; Q = p[:, [u, v]]; I = list(range(len(c))); o = []
        cr = lambda A, B, D: ((B[0] - A[0]) * (D[1] - A[1]) - (B[1] - A[1]) * (D[0] - A[0])) * sg
        while len(I) > 3:
            for t in range(len(I)):
                i, j, m = I[t - 1], I[t], I[(t + 1) % len(I)]
                if cr(Q[i], Q[j], Q[m]) <= 1e-12: continue
                if any(cr(Q[i], Q[j], Q[z]) >= 0 and cr(Q[j], Q[m], Q[z]) >= 0 and cr(Q[m], Q[i], Q[z]) >= 0 for z in I if z not in (i, j, m)): continue
                break
            else: t = 0; i, j, m = I[-1], I[0], I[1]
            o.append([c[i], c[j], c[m]]); I.pop(t)
        return o + [[c[z] for z in I]]
    ids, vs, idx = {}, [], [[], []]
    for c, gl in F:
        if R[c[0][0]] in gone: continue
        for t in tris(c):
            for q in t:
                if q not in ids: ids[q] = len(vs); vs.append(q)
                idx[gl].append(ids[q])
    a = np.array(vs); p, t, m = V[a[:, 0]], VT[a[:, 1]].copy(), VN[a[:, 2]]
    pos = np.stack([-p[:, 0], p[:, 2] + lift, p[:, 1] - grip], 1).astype('f4'); nor = np.stack([-m[:, 0], m[:, 2], m[:, 1]], 1).astype('f4')
    cx, cy = gi % 3, gi // 3; t[:, 0] = (t[:, 0] + cx) / 3; t[:, 1] = (t[:, 1] + 1 - cy) / 2
    for nm, ar in (('p', pos), ('n', nor), ('t', t.astype('f4')), ('i', np.array(idx[0], 'u4')), ('g', np.array(idx[1], 'u4'))): ar.tofile(f'{OUT}/{k}.{nm}')
    print(k, len(vs), 'corners', len(idx[0]) // 3, 'triangles', len(idx[1]) // 3, 'glass, left out', len(gone), 'parts; box', pos.min(0).round(3), pos.max(0).round(3)); meta[k] = 1
    d = f'{P}/Textures/{tex}/T_{n}_'; b = np.asarray(Image.open(d + 'BaseColor.jpg').convert('RGB').resize((T, T), Image.LANCZOS)).astype('f4'); o = Image.open(d + 'ORM.jpg').convert('RGB'); oa = np.asarray(o.resize((T, T), Image.LANCZOS)).astype('f4') / 255
    print('   mean colour', b.mean((0, 1)).round(), 'orm', oa.mean((0, 1)).round(2)); b *= .45 + .55 * oa[..., :1]; C.paste(Image.fromarray(b.clip(0, 255).astype('u1')), (cx * T, cy * T)); N.paste(Image.open(d + 'Normal.png').convert('RGB').resize((T, T), Image.LANCZOS), (cx * T, cy * T)); M.paste(o.resize((T // 2, T // 2), Image.LANCZOS), (cx * T // 2, cy * T // 2))
C.save('assets/guns_c.webp', quality=84, method=6); N.save('assets/guns_n.webp', quality=86, method=6); M.save('assets/guns_m.webp', quality=82, method=6)
