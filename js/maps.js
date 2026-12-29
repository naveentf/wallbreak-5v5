// The two named maps. Exteriors echo the real places from public views; every interior layout is invented.
function signTex(lines, bg, fg, w = 1024, h = 256, border) { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); g.fillStyle = bg; g.fillRect(0, 0, w, h); if (border) { g.strokeStyle = border; g.lineWidth = 12; g.strokeRect(12, 12, w - 24, h - 24); } g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle'; const n = lines.length; lines.forEach((l, i) => { let s = h / n * .72; do { g.font = `700 ${s}px "Nirmala UI","Noto Sans Tamil","Noto Sans Devanagari",Archivo,Arial,sans-serif`; s -= 3; } while (g.measureText(l).width > w * .92 && s > 10); g.fillText(l, w / 2, h * (i + .53) / n); }); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; }
function sign(world, tex, x, y, z, w, h, ry = 0, glow = .25) { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: tex, roughness: .7, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: glow, side: THREE.DoubleSide })); patchLight(m.material); m.position.set(x, y, z); m.rotation.y = ry; world.group.add(m); return m; }
const MAPS = {
  parliament: {
    title: 'Parliament', place: 'New Delhi', seed: 11, bw: 24, bh: 24, margin: 12, ground: [L.grass, 0xe8e0c0], extStyle: [L.stone, 0xffe6c4], roof: [L.concrete, 0xe8d4b0], trim: 0x6b4426, parapet: false, voidRoom: 'CH',
    sky: { top: 0x3f83c4, mid: 0xb8d4e4, low: 0xf4e4c4, sun: 0xfff0d4, sunI: 2.6, dir: [-.55, .72, .42], amb: [.62, .68, .78], fog: 0xd8dcd4, fogD: .0045 },
    mask: (x, z) => Math.hypot(x + .5 - 12, z + .5 - 12) < 12.1,
    rooms: [
      [0, 'NW', 'Committee Room', 0, 0, 7, 7, 'office'], [0, 'NE', 'Press Room', 17, 0, 7, 7, 'studio'], [0, 'SW', 'Records Room', 0, 17, 7, 7, 'store'], [0, 'SE', 'Security Office', 17, 17, 7, 7, 'server'],
      [0, 'NF', 'North Foyer', 7, 0, 10, 8, 'gallery'], [0, 'LB', 'Library', 7, 16, 10, 8, 'library'], [0, 'LH', 'Green Chamber', 0, 7, 8, 10, 'green'], [0, 'UH', 'Red Chamber', 16, 7, 8, 10, 'red'], [0, 'CH', 'Central Hall', 8, 8, 8, 8, 'hall'],
      [1, 'NW', 'Archive', 0, 0, 7, 7, 'store'], [1, 'NE', 'Translators', 17, 0, 7, 7, 'studio'], [1, 'SW', 'Canteen', 0, 17, 7, 7, 'canteen'], [1, 'SE', 'Server Room', 17, 17, 7, 7, 'server'],
      [1, 'NG', 'North Gallery', 7, 0, 10, 7, 'gallery'], [1, 'SG', 'South Gallery', 7, 17, 10, 7, 'gallery'], [1, 'CO', "Chair's Office", 0, 7, 7, 5, 'chief'], [1, 'ML', 'Members Lounge', 0, 12, 7, 5, 'library'], [1, 'CR', 'Cabinet Room', 17, 7, 7, 5, 'meeting'], [1, 'BS', 'Broadcast Studio', 17, 12, 7, 5, 'studio'], [1, 'GR', 'Hall Balcony', 7, 7, 10, 10, 'gallery'],
    ],
    voids: [{ x: 8, z: 8, w: 8, h: 8 }],
    stairs: [{ x: 8, z: 2, w: 2, h: 5, dir: 3, open: true }, { x: 14, z: 17, w: 2, h: 5, dir: 2, open: true }],
    hard: [[0, 'NF', 'CH'], [0, 'LB', 'CH'], [1, 'NW', 'NG'], [1, 'SE', 'SG']],
    doors: [[0, 'NF', 'CH', .5, 2], [0, 'LB', 'CH', .4, 2], [0, 'LH', 'CH', .5, 2], [0, 'UH', 'CH', .5, 2], [0, 'NW', 'NF', .6], [0, 'NE', 'NF', .6], [0, 'SW', 'LB', .4], [0, 'SE', 'LB', .4], [0, 'NW', 'LH', .6], [0, 'NE', 'UH', .4], [0, 'SW', 'LH', .6], [0, 'SE', 'UH', .4],
    [1, 'NG', 'GR', .8, 2], [1, 'SG', 'GR', .2, 2], [1, 'CO', 'GR', .5], [1, 'ML', 'GR', .5], [1, 'CR', 'GR', .5], [1, 'BS', 'GR', .5], [1, 'NW', 'NG', .6], [1, 'NE', 'NG', .6], [1, 'SW', 'SG', .4], [1, 'SE', 'SG', .4], [1, 'CO', 'ML', .4], [1, 'CR', 'BS', .6], [1, 'NW', 'CO', .5], [1, 'SE', 'BS', .5]],
    ext: [[0, 'NF', 'N', .5, 2], [0, 'LB', 'S', .4, 2], [0, 'LH', 'W', .5, 2], [0, 'UH', 'E', .5, 2]],
    sites: [{ name: 'Green Chamber and Committee Room', f: 0, rooms: ['LH', 'NW'] }, { name: 'Cabinet Room and Broadcast Studio', f: 1, rooms: ['CR', 'BS'] }, { name: 'Library and Records Room', f: 0, rooms: ['LB', 'SW'] }],
    spawns: [{ name: 'North gate', x: 12, z: -9, yaw: Math.PI }, { name: 'East lawn', x: 32, z: 12, yaw: Math.PI / 2 }, { name: 'South drive', x: 12, z: 32, yaw: 0 }],
    items: [
      ['dais', .4, 12, 0, 3, { hex: 0x2f6b40 }], ['bench', 4.1, 9.9, 0, 1, { hex: 0x2f6b40 }], ['bench', 4.1, 14.1, 0, 1, { hex: 0x2f6b40 }], ['bench', 6.1, 9.9, 0, 1, { hex: 0x2f6b40 }], ['bench', 6.1, 14.1, 0, 1, { hex: 0x2f6b40 }],
      ['dais', 23.6, 12, 0, 1, { hex: 0x8a2329 }], ['bench', 19.9, 9.9, 0, 3, { hex: 0x8a2329 }], ['bench', 19.9, 14.1, 0, 3, { hex: 0x8a2329 }], ['bench', 17.9, 9.9, 0, 3, { hex: 0x8a2329 }], ['bench', 17.9, 14.1, 0, 3, { hex: 0x8a2329 }],
      ['bench', 10.5, 10, 0, 0, { hex: 0x7a3a30 }], ['bench', 13.5, 14, 0, 2, { hex: 0x7a3a30 }], ['rug', 12, 12, 0, 0, { w: 4.4, d: 4.4, hex: 0x8a2f2a }],
      ['car', 5, -6.5, 0, 3, {}], ['car', 20, 31, 0, 1, {}], ['car', 29, 4, 0, 0, { hex: 0x2a2c2e }], ['barrier', 9, -4, 0, 0], ['barrier', 15, -4, 0, 0], ['barrier', 28, 9, 0, 1], ['barrier', 28, 15, 0, 1], ['barrier', 9, 28, 0, 0], ['barrier', 15, 28, 0, 0], ['barrier', -4, 12, 0, 1],
      ...[[-6, -6], [-8, 3], [-7, 20], [-6, 30], [30, -6], [32, 20], [30, 30], [2, 32], [24, -8], [-9, 11], [-1, -8]].map(p => ['tree', p[0], p[1], 0, 0]),
    ],
    shade(x, z) { const d = Math.hypot(x - 24 * C, z - 24 * C); return d < 16.6 ? .72 : d < 19 ? .95 : 1.05; },
    deco(w, b) {
      const cx = 24 * C, cz = 24 * C, Rr = 17.2, n = 48, S = 0xffe2bc, S2 = 0xd89a72; // round colonnade, red sandstone base, low dome
      const near = [];
      for (let i = 0; i < n; i++) { const t = (i + .5) / n * TAU, x = cx + Math.cos(t) * Rr, z = cz + Math.sin(t) * Rr; b.cyl(x, 0, .3, z, .34, .34, L.stone, S2, 12); b.cyl(x, .3, 6, z, .25, .21, L.concrete, 0xffe8c4, 12); b.cyl(x, 5.8, 6.2, z, .22, .36, L.concrete, S, 12); w.addBox(x - .2, 0, z - .2, x + .2, 6.2, z + .2, { kind: 'static', layer: L.concrete }); near.push([x, z]); }
      for (let i = 0; i < w.N; i++) { const X = w.cx(i), Z = w.cz(i); for (const [x, z] of near) { if (Math.hypot(X - x, Z - z) < .56) { w.blocked[i]++; break; } } }
      for (let i = 0; i < w.N; i++) { const X = w.cx(i), Z = w.cz(i); if (Math.abs(Math.hypot(X - cx, Z - cz) - Rr) > 1.6) continue; for (let d = 0; d < 4; d++) { const X2 = X + DX[d] * C, Z2 = Z + DZ[d] * C; for (const [x, z] of near) { const t = clamp(((x - X) * (X2 - X) + (z - Z) * (Z2 - Z)) / (C * C), 0, 1); if (Math.hypot(X + (X2 - X) * t - x, Z + (Z2 - Z) * t - z) < .5) { w.linkCut.add(i * 4 + d); break; } } } }
      const ring = (r0, r1, y0, y1, l, h) => { const m = 96; for (let i = 0; i < m; i++) { const a = i / m * TAU, c = (i + 1) / m * TAU, p = (r, t, y) => [cx + Math.cos(t) * r, y, cz + Math.sin(t) * r], k = (a + c) / 2, o = [Math.cos(k), 0, Math.sin(k)], T = lin(h); b.quad(p(r1, c, y0), p(r1, a, y0), p(r1, a, y1), p(r1, c, y1), o, l, T); if (r0 > 0) b.quad(p(r0, a, y0), p(r0, c, y0), p(r0, c, y1), p(r0, a, y1), [-o[0], 0, -o[2]], l, T); b.quad(p(r1, a, y1), p(r0, a, y1), p(r0, c, y1), p(r1, c, y1), [0, 1, 0], l, T); b.quad(p(r1, c, y0), p(r0, c, y0), p(r0, a, y0), p(r1, a, y0), [0, -1, 0], l, T); } };
      ring(0, 17.9, 6.5, 6.75, L.concrete, S); ring(17.35, 17.75, 6.75, 7.4, L.stone, S); ring(17.3, 17.95, 7.4, 7.55, L.stone, S2); ring(11, 17.8, -.02, .012, L.stone, S2); ring(11, 17.95, 6.21, 6.5, L.stone, S2);
      ring(0, 6.6, 6.75, 8, L.stone, S); ring(6.2, 6.8, 8, 8.2, L.stone, S2); for (let i = 0; i < 24; i++) { const t = i / 24 * TAU; b.cyl(cx + Math.cos(t) * 6.62, 6.8, 8, cz + Math.sin(t) * 6.62, .12, .12, L.concrete, 0xffe8c4, 8); }
      b.geo(new THREE.SphereGeometry(6.4, 40, 14, 0, TAU, 0, Math.PI / 2), new THREE.Matrix4().makeScale(1, .55, 1).setPosition(cx, 8.1, cz), L.concrete, 0xf0dcb8); b.cyl(cx, 11.5, 12.4, cz, .7, .5, L.stone, S, 12); b.cyl(cx, 12.4, 17, cz, .05, .03, L.plain, 0xdadada, 6);
      const F = (y0, y1, c) => b.box(cx + .05, y0, cz - .015, cx + 2.4, y1, cz + .015, L.plain, c); F(16.3, 16.8, 0xff9a33); F(15.8, 16.3, 0xffffff); F(15.3, 15.8, 0x138a28); b.geo(new THREE.CylinderGeometry(.2, .2, .05, 16), new THREE.Matrix4().makeRotationX(Math.PI / 2).setPosition(cx + 1.22, 16.05, cz), L.plain, 0x14308a);
      // paths, hedge and boundary wall
      const W = w.W * C, H = w.H * C, P = (x0, z0, x1, z1, l, h, y = .0) => b.box(x0, y - .02, z0, x1, y + .004, z1, l, h); P(cx - 3, 0, cx + 3, cz - 16, L.concrete, 0xe8b890); P(cx - 3, cz + 16, cx + 3, H, L.concrete, 0xe8b890); P(cx + 16, cz - 3, W, cz + 3, L.concrete, 0xe8b890); P(0, cz - 3, cx - 16, cz + 3, L.concrete, 0xe8b890); ring(17.9, 21.5, -.02, .008, L.concrete, 0xe8b890);
      boundary(b, W, H, L.stone, S2, 1.5); for (let i = 0; i < 26; i++) { const t = i / 26 * TAU, r = 55 + w.R() * 20, x = cx + Math.cos(t) * r, z = cz + Math.sin(t) * r; for (let k = 0; k < 3; k++){ const g = new THREE.SphereGeometry(2.6 + w.R() * 1.6, 8, 6); b.geo(g, new THREE.Matrix4().makeScale(1, .85, 1).setPosition(x + w.R() * 6, 4 + w.R() * 2.5, z + w.R() * 6), L.grass, 0x7f9a58); } }
      const far = lin(S); void far; for (const s of [-1, 1]) { b.box(cx + s * 70 - 14, 0, cz - 90, cx + s * 70 + 14, 11, cz - 76, L.facade, 0xf0c898); b.cyl(cx + s * 70, 11, 15, cz - 83, 5, 5, L.stone, S, 20); b.geo(new THREE.SphereGeometry(5, 20, 10, 0, TAU, 0, Math.PI / 2), new THREE.Matrix4().setPosition(cx + s * 70, 15, cz - 83), L.concrete, 0xe8d0a8); }
    }
  },
  station: {
    title: 'Coimbatore Junction', place: 'Coimbatore', seed: 23, bw: 28, bh: 22, margin: 11, ground: [L.asphalt, 0xd8d0c8], extStyle: [L.plaster, 0xf4e6c4], roof: [L.concrete, 0xd8d0c0], trim: 0x7a3228, parapet: true, voidRoom: 'TH',
    sky: { top: 0x4a7fae, mid: 0xe8c79a, low: 0xf6b878, sun: 0xffd09a, sunI: 2.4, dir: [.62, .42, .5], amb: [.6, .56, .56], fog: 0xe4c8a4, fogD: .006 },
    rooms: [
      [0, 'P2', 'Platform 2', 0, 0, 28, 3, 'platform', { open: true }], [0, 'P1', 'Platform 1', 0, 8, 28, 4, 'platform', { open: true }], [0, 'TR', 'Express Coach', 3, 4, 20, 2, 'coach', { ext: [L.plain, 0x2f5f9a], roofCol: 0x9aa8b0, roofLayer: L.steel, wstep: 2 }],
      [0, 'PO', 'Parcel Office', 0, 12, 4, 10, 'parcel'], [0, 'WR', 'Waiting Hall', 4, 12, 6, 5, 'waiting'], [0, 'CL', 'Cloak Room', 4, 17, 6, 5, 'cloak'], [0, 'TH', 'Ticket Hall', 10, 12, 8, 10, 'ticket'], [0, 'RF', 'Refreshments', 18, 12, 6, 5, 'canteen'], [0, 'SM', 'Station Master', 24, 12, 4, 5, 'chief'], [0, 'RO', 'Reservation Office', 18, 17, 10, 5, 'office'],
      [1, 'FB', 'Footbridge', 12, 1, 3, 11, 'platform', { open: true }], [1, 'SR', 'Staff Room', 0, 12, 4, 10, 'canteen'], [1, 'RR', 'Retiring Room', 4, 12, 6, 5, 'dorm'], [1, 'DM', 'Dormitory', 4, 17, 6, 5, 'dorm'], [1, 'UC', 'Upper Concourse', 10, 12, 8, 10, 'waiting'], [1, 'CR', 'Control Room', 18, 12, 10, 5, 'signal'], [1, 'SG', 'Signal Equipment', 18, 17, 10, 5, 'server'],
    ],
    stairs: [{ x: 15, z: 15, w: 2, h: 5, dir: 3, open: true }, { x: 0, z: 14, w: 2, h: 5, dir: 3, open: true }, { x: 7, z: 1, w: 5, h: 2, dir: 0, open: true }],
    hard: [[0, 'TH', 'RF'], [0, 'PO', 'WR'], [1, 'UC', 'SG']],
    doors: [[0, 'PO', 'WR', .7], [0, 'PO', 'CL', .5], [0, 'WR', 'TH', .5], [0, 'CL', 'TH', .6], [0, 'WR', 'CL', .3], [0, 'TH', 'RF', .5], [0, 'TH', 'RO', .6], [0, 'RF', 'SM', .5], [0, 'RF', 'RO', .5], [0, 'SM', 'RO', .5], [0, 'P1', 'TH', .4, 2], [0, 'P1', 'WR', .5], [0, 'P1', 'RF', .5], [0, 'P1', 'PO', .8],
    [1, 'FB', 'UC', .5, 2], [1, 'SR', 'RR', .6], [1, 'SR', 'DM', .6], [1, 'RR', 'UC', .5], [1, 'DM', 'UC', .7], [1, 'RR', 'DM', .5], [1, 'UC', 'CR', .4], [1, 'UC', 'SG', .7], [1, 'CR', 'SG', .7]],
    ext: [[0, 'TH', 'S', .5, 2], [0, 'RO', 'E', .5], [0, 'PO', 'W', .9], [0, 'TR', 'S', .3], [0, 'TR', 'S', .95], [0, 'TR', 'N', .3], [0, 'TR', 'N', .95]],
    sites: [{ name: 'Control Room and Signal Equipment', f: 1, rooms: ['CR', 'SG'] }, { name: 'Reservation Office and Refreshments', f: 0, rooms: ['RO', 'RF'] }, { name: 'Waiting Hall and Cloak Room', f: 0, rooms: ['WR', 'CL'] }],
    spawns: [{ name: 'State Bank Road', x: 14, z: 30, yaw: 0 }, { name: 'Goods yard', x: -7, z: 10, yaw: -Math.PI / 2 }, { name: 'North tracks', x: 22, z: -7, yaw: Math.PI }],
    items: [
      ['auto', 6, 26, 0, 1], ['auto', 9, 28, 0, 1], ['auto', 21, 27, 0, 3], ['auto', 23.5, 29, 0, 3], ['car', 3, 29, 0, 3, { hex: 0xf0e8d8 }], ['car', 27, 25, 0, 0, { hex: 0x7a2a26 }], ['barrier', 11, 26, 0, 0], ['barrier', 17, 26, 0, 0], ['kiosk', 5, 9, 0, 0], ['kiosk', 23, 9, 0, 0], ['trolley', 9, 9.5, 0, 0], ['trolley', 19, 10, 0, 0], ['trolley', 18, .8, 0, 0], ['kiosk', 23, .3, 0, 0],
      ['crate', -4, 14, 0, 0], ['crate', -5, 15, 0, 0], ['barrier', -4, 5, 0, 1], ['crate', 31, 14, 0, 0], ['auto', 31, 8, 0, 0], ['trolley', 30, 18, 0, 1], ['crate', 20, -4, 0, 0], ['barrier', 14, -5, 0, 0], ['crate', 6, -4, 0, 0],
      ...[[-6, 24], [-3, 30], [33, 28], [34, 20], [0, 25]].map(p => ['palm', p[0], p[1], 0, 0]), ...[[33, 2], [-8, -6], [34, -6]].map(p => ['tree', p[0], p[1], 0, 0]),
    ],
    deco(w, b) {
      const M = w.M, X = x => (x + M) * C, W = w.W * C, H = w.H * C; const MAROON = 0x9a3a2c;
      // tracks, sleepers and a goods train on the far line
      b.box(0, -.02, X(3), W, .004, X(7) + C, L.stone, 0xa89a88); for (const z of [4.55, 5.45, 6.8, 7.5]) b.box(0, 0, X(z) - .04, W, .07, X(z) + .04, L.steel, 0x8a7a6a); for (let x = 0; x < W; x += .7) b.box(x, 0, X(6.55), x + .24, .035, X(7.75), L.concrete, 0x9a9488);
      // coach livery and ends
      for (const z of [4, 6]) { const s = z === 4 ? -1 : 1, q = X(z) + s * .16; b.box(X(3), 2.5, Math.min(q, q + s * .012), X(23), 2.62, Math.max(q, q + s * .012), L.plain, 0xe8e4d8); b.box(X(3), .7, Math.min(q, q + s * .012), X(23), .8, Math.max(q, q + s * .012), L.plain, 0xe8e4d8); } b.box(X(3) - .3, .1, X(4.2), X(3) - .16, 2.8, X(5.8), L.plain, 0x24486f); b.box(X(23) + .16, .1, X(4.2), X(23) + .3, 2.8, X(5.8), L.plain, 0x24486f);
      // footbridge legs and canopy posts
      const post = (x, z, h, r = .12) => { b.cyl(x, 0, h, z, r, r, L.plain, 0x5a6a72, 8); w.addBox(x - r, 0, z - r, x + r, h, z + r, { kind: 'static', layer: L.plain }); };
      for (const x of [2, 7, 12, 15, 21, 26]) { post(X(x), X(8) + .15, 3); if (x < 5 || x > 12) post(X(x), X(3) - .15, 3); } post(X(12) + .1, X(3.4), 3.2); post(X(15) - .1, X(3.4), 3.2);
      // front: maroon bands, porch, arches and the name board
      const zf = X(22) + .16; b.box(X(0), 3, zf, X(28), 3.3, zf + .06, L.plain, MAROON); b.box(X(0), 6.3, zf, X(28), 6.6, zf + .08, L.plain, MAROON); for (const x of [0, 4, 10, 18, 23, 28]) b.box(X(x) - .18, 0, zf, X(x) + .18, 7, zf + .1, L.plaster, 0xfff4dc);
      for (const x of [10.4, 17.6]) for (const z of [24.2]) { b.box(X(x) - .22, 0, X(z) - .22, X(x) + .22, 3.1, X(z) + .22, L.plaster, 0xfff4dc); w.addBox(X(x) - .22, 0, X(z) - .22, X(x) + .22, 3.1, X(z) + .22, { kind: 'static', layer: L.plaster }); } b.box(X(10), 3.1, zf, X(18), 3.4, X(24.5), L.plaster, 0xf4e6c4); b.box(X(10) - .03, 3.16, zf, X(18) + .03, 3.34, X(24.5) + .03, L.plain, MAROON); w.addBox(X(10), 3.1, zf, X(18), 3.4, X(24.5), { kind: 'static', layer: L.plaster }); for (let i = 10; i < 18; i++) for (let k = 22; k < 25; k++)w.canopy[w.idx(i + M, k + M)] = 1;
      b.box(X(12.2), 6.5, X(20.5), X(15.8), 9.6, X(22) + .05, L.plaster, 0xf4e6c4); b.box(X(12.1), 9.6, X(20.4), X(15.9), 9.85, X(22) + .12, L.plain, MAROON); b.geo(new THREE.CylinderGeometry(.85, .85, .06, 28), new THREE.Matrix4().makeRotationX(Math.PI / 2).setPosition(X(14), 8.2, X(22) + .08), L.plain, 0xffffff, .3); b.box(X(14) - .03, 8.2, X(22) + .11, X(14) + .03, 8.85, X(22) + .13, L.plain, 0x181818); b.box(X(14), 8.17, X(22) + .11, X(14) + .45, 8.23, X(22) + .13, L.plain, 0x181818);
      const nm = signTex(['கோயம்புத்தூர் சந்திப்பு', 'कोयंबत्तूर जंक्शन', 'COIMBATORE JUNCTION'], '#f5c518', '#111', 1024, 400, '#111'); sign(w, nm, X(14), 4.35, X(24.5) + .06, 6.4, 1.7); b.box(X(14) - 3.25, 3.42, X(24.5) - .06, X(14) + 3.25, 5.25, X(24.5) + .04, L.plain, 0x181818);
      const pl = signTex(['கோயம்புத்தூர்', 'कोयंबत्तूर', 'COIMBATORE JN'], '#f5c518', '#111', 700, 420, '#111'); for (const [x, z] of [[1.6, 9.2], [26.4, 9.2], [1.6, 1.4]]) { sign(w, pl, X(x), 1.75, X(z), 1.9, 1.15, Math.PI / 2 * (x < 10 ? 1 : -1)); for (const s of [-.8, .8]) b.cyl(X(x), 0, 2.4, X(z) + s, .04, .04, L.plain, 0x3a3a3a, 6); }
      const p1 = signTex(['1', 'PLATFORM'], '#1c4f8a', '#fff', 256, 256); sign(w, p1, X(14), 2.55, X(9), .8, .8, 0, .6); sign(w, signTex(['TICKETS  •  டிக்கெட்'], '#7a1f1a', '#ffe8b8', 800, 130), X(14), 2.65, X(17), 2.6, .42, 0, .7);
      boundary(b, W, H, L.brick, 0xe8c0a0, 1.7); const cs = [0xe8d0b0, 0xc8d4d0, 0xe0b8a0, 0xd8d8c0, 0xb8c8d8]; for (let i = 0; i < 24; i++) { const t = i / 24 * TAU, r = 58 + w.R() * 18, x = W / 2 + Math.cos(t) * r * 1.1, z = H / 2 + Math.sin(t) * r, h = 7 + w.R() * 13, q = 6 + w.R() * 5; b.box(x - q, 0, z - q, x + q, h, z + q, L.facade, cs[i % 5]); }
      for (let i = 0; i < 7; i++) b.cyl(-150 + i * 50, 0, 26 + w.R() * 22, -150, 48, 3, L.grass, 0x8a9aa0, 7); // the Western Ghats beyond the city
    }
  }
};
function boundary(b, W, H, l, h, y) { b.box(-.4, 0, -.4, W + .4, y, 0, l, h); b.box(-.4, 0, H, W + .4, y, H + .4, l, h); b.box(-.4, 0, 0, 0, y, H, l, h); b.box(W, 0, 0, W + .4, y, H, l, h); for (let x = 0; x <= W; x += 5) for (const z of [-.2, H + .2]) b.box(x - .28, 0, z - .28, x + .28, y + .35, z + .28, l, h); }
