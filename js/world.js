// The level: rooms on a grid, walls on the edges between cells, everything made of breakable pieces.
const C = 1.25, FH = 3.2, WH = 3.0, DOOR_H = 2.2, SILL = .95; // cell size, floor-to-floor, wall height
const VOID = -1, STAIR = -2, PROP_ID = 100000;
const DX = [1, -1, 0, 0], DZ = [0, 0, 1, -1], OPP = [1, 0, 3, 2];
const MATS = { // hp, bullet damage factor, bullets pass through, blast factor
  soft: { hp: 48, bf: 1, pen: true, xf: 1 }, brick: { hp: 260, bf: .16, pen: false, xf: 1 }, plank: { hp: 34, bf: 1, pen: true, xf: 1 },
  rail: { hp: 90, bf: 1, pen: true, xf: 1 }, floor: { hp: 230, bf: .05, pen: false, xf: 1 }, steel: { hp: 900, bf: 0, pen: false, xf: 0 }
};
class World {
  constructor(def, scene) {
    this.def = def; this.scene = scene; this.group = new THREE.Group(); scene.add(this.group);
    const M = this.M = def.margin; this.W = def.bw + 2 * M; this.H = def.bh + 2 * M; const N = this.N = this.W * this.H;
    this.room = [new Int16Array(N), new Int16Array(N)]; this.stairOf = new Array(N).fill(null);
    this.rooms = [null]; this.byId = {}; this.edges = []; this.chunks = []; this.props = []; this.lamps = []; this.boxes = []; this.grid = Array.from({ length: N }, () => []);
    this.blocked = new Int16Array(N * 2); this.linkCut = new Set(); this.canopy = new Uint8Array(N); this.dirty = null; this.damaged = []; this.gadgetBoxes = new Set(); this.floorChunk = new Array(N).fill(null);
    this.R = rng(def.seed || 1); this.build();
  }
  idx(x, z) { return z * this.W + x; }
  inb(x, z) { return x >= 0 && z >= 0 && x < this.W && z < this.H; }
  cx(n) { return (n % this.N % this.W + .5) * C; } cz(n) { return (Math.floor(n % this.N / this.W) + .5) * C; }
  floorOf(y) { return y > FH - .9 ? 1 : 0; }
  nodeAt(x, y, z) { const a = clamp(Math.floor(x / C), 0, this.W - 1), b = clamp(Math.floor(z / C), 0, this.H - 1), i = this.idx(a, b); let f = this.floorOf(y); if (f && this.room[1][i] <= 0) f = 0; if (!f && this.stairOf[i]) return i; return f * this.N + i; }
  nodeY(n) { if (n >= this.N) return FH; const s = this.stairOf[n]; return s ? s.h : 0; }
  roomAt(x, y, z) { const i = this.nodeAt(x, y, z), f = i >= this.N ? 1 : 0; const r = this.room[f][i % this.N]; if (r > 0) return this.rooms[r]; const s = this.stairOf[i % this.N]; return s ? { name: 'Stairs', id: 's' } : null; }
  // ---- edges
  ekey(f, ax, x, z) { return ((f * 2 + ax) * (this.H + 1) + z) * (this.W + 1) + x; }
  edge(f, x, z, d) { return d === 0 ? this.E[this.ekey(f, 0, x + 1, z)] : d === 1 ? this.E[this.ekey(f, 0, x, z)] : d === 2 ? this.E[this.ekey(f, 1, x, z + 1)] : this.E[this.ekey(f, 1, x, z)]; }
  // ---- colliders
  addBox(x0, y0, z0, x1, y1, z1, o) { const b = { x0, y0, z0, x1, y1, z1, on: true, pen: false, see: false, ref: null, kind: '', ...o }; const a0 = clamp(Math.floor((x0 - .001) / C), 0, this.W - 1), a1 = clamp(Math.floor((x1 + .001) / C), 0, this.W - 1), c0 = clamp(Math.floor((z0 - .001) / C), 0, this.H - 1), c1 = clamp(Math.floor((z1 + .001) / C), 0, this.H - 1); b.cells = []; for (let z = c0; z <= c1; z++)for (let x = a0; x <= a1; x++) { const i = this.idx(x, z); this.grid[i].push(b); b.cells.push(i); } return b; }
  delBox(b) { for (const i of b.cells) { const g = this.grid[i], k = g.indexOf(b); if (k >= 0) g.splice(k, 1); } }
  // nearest solid along a ray. opts: skip(box) to ignore, sight: true ignores see-through boxes
  ray(ox, oy, oz, dx, dy, dz, max, skip, sight) {
    let x = Math.floor(ox / C), z = Math.floor(oz / C); const sx = dx > 0 ? 1 : -1, sz = dz > 0 ? 1 : -1; const ix = 1 / (dx || 1e-9), iy = 1 / (dy || 1e-9), iz = 1 / (dz || 1e-9);
    let tx = ((dx > 0 ? x + 1 : x) * C - ox) * ix, tz = ((dz > 0 ? z + 1 : z) * C - oz) * iz; const ddx = Math.abs(C * ix), ddz = Math.abs(C * iz); let best = max, hb = null, ax = 0, enter = 0;
    if (dy < 0) { const t = -oy * iy; if (t > 0 && t < best) { best = t; hb = World.GROUND; ax = 1; } }
    for (let k = 0; k < 140; k++) {
      if (this.inb(x, z)) for (const b of this.grid[this.idx(x, z)]) {
        if (!b.on || (sight && b.see) || (skip && skip(b))) continue;
        let t1 = (b.x0 - ox) * ix, t2 = (b.x1 - ox) * ix; let a = Math.min(t1, t2), c = Math.max(t1, t2), A = 0; if (c < 0) continue;
        t1 = (b.y0 - oy) * iy; t2 = (b.y1 - oy) * iy; let p = Math.min(t1, t2), q = Math.max(t1, t2); if (p > a) { a = p; A = 1; } if (q < c) c = q; if (a > c) continue;
        t1 = (b.z0 - oz) * iz; t2 = (b.z1 - oz) * iz; p = Math.min(t1, t2); q = Math.max(t1, t2); if (p > a) { a = p; A = 2; } if (q < c) c = q; if (a > c || c < 0) continue;
        if (a < 0) a = 0; if (a < best) { best = a; hb = b; ax = A; }
      }
      enter = Math.min(tx, tz); if (best <= enter || enter > max) break; if (tx < tz) { x += sx; tx += ddx; } else { z += sz; tz += ddz; }
      if (x < -2 || z < -2 || x > this.W + 1 || z > this.H + 1) break;
    }
    if (!hb) return null; const n = [0, 0, 0]; n[ax] = -(ax === 0 ? sx : ax === 1 ? Math.sign(dy) : sz); return { t: best, b: hb, x: ox + dx * best, y: oy + dy * best, z: oz + dz * best, n };
  }
  los(a, b, sight = true) { const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, d = Math.hypot(dx, dy, dz) || 1e-6; return !this.ray(a.x, a.y, a.z, dx / d, dy / d, dz / d, d - .05, null, sight); }
  free(x, y, z, r, h) { const a0 = Math.floor((x - r) / C), a1 = Math.floor((x + r) / C), c0 = Math.floor((z - r) / C), c1 = Math.floor((z + r) / C); for (let c = c0; c <= c1; c++)for (let a = a0; a <= a1; a++)if (this.inb(a, c)) for (const b of this.grid[this.idx(a, c)]) if (b.on && b.y0 < y + h && b.y1 > y + .02 && b.x0 < x + r && b.x1 > x - r && b.z0 < z + r && b.z1 > z - r) return false; return true; }
  // circle against boxes, with automatic step-up. Mutates p.x,p.z, returns ground height under it
  collide(p, r, h, step) {
    for (let it = 0; it < 3; it++) {
      let moved = false; const a0 = Math.floor((p.x - r) / C), a1 = Math.floor((p.x + r) / C), c0 = Math.floor((p.z - r) / C), c1 = Math.floor((p.z + r) / C);
      for (let c = c0; c <= c1; c++)for (let a = a0; a <= a1; a++) {
        if (!this.inb(a, c)) continue; for (const b of this.grid[this.idx(a, c)]) {
          if (!b.on || b.y1 <= p.y + step || b.y0 >= p.y + h) continue; const qx = clamp(p.x, b.x0, b.x1), qz = clamp(p.z, b.z0, b.z1); let dx = p.x - qx, dz = p.z - qz, d2 = dx * dx + dz * dz; if (d2 >= r * r) continue;
          if (d2 < 1e-8) { const l = p.x - b.x0, ri = b.x1 - p.x, n = p.z - b.z0, f = b.z1 - p.z, m = Math.min(l, ri, n, f); if (m === l) p.x = b.x0 - r; else if (m === ri) p.x = b.x1 + r; else if (m === n) p.z = b.z0 - r; else p.z = b.z1 + r; } else { const d = Math.sqrt(d2), k = (r - d + .0005) / d; p.x += dx * k; p.z += dz * k; } moved = true;
        }
      } if (!moved) break;
    }
    p.x = clamp(p.x, .6, this.W * C - .6); p.z = clamp(p.z, .6, this.H * C - .6); return this.ground(p, r, step);
  }
  ground(p, r, step) { let g = 0; r *= .8; const a0 = Math.floor((p.x - r) / C), a1 = Math.floor((p.x + r) / C), c0 = Math.floor((p.z - r) / C), c1 = Math.floor((p.z + r) / C); for (let c = c0; c <= c1; c++)for (let a = a0; a <= a1; a++)if (this.inb(a, c)) for (const b of this.grid[this.idx(a, c)]) if (b.on && b.y1 > g && b.y1 <= p.y + step + .001 && b.x0 < p.x + r && b.x1 > p.x - r && b.z0 < p.z + r && b.z1 > p.z - r) g = b.y1; return g; }
  // ---- building
  build() {
    const d = this.def, M = this.M, W = this.W, H = this.H, N = this.N;
    d.rooms.forEach(r => { const [f, id, name, x, z, w, h, th, o] = r; let R = this.byId[f + id]; if (!R) { R = { f, id, name, th: THEMES[th], open: false, cells: [], ...(o || {}) }; R.i = this.rooms.length; this.rooms.push(R); this.byId[f + id] = R; } for (let b = z; b < z + h; b++)for (let a = x; a < x + w; a++)if (!d.mask || d.mask(a, b, f, id)) this.room[f][this.idx(a + M, b + M)] = R.i; });
    (d.voids || []).forEach(v => { for (let b = v.z; b < v.z + v.h; b++)for (let a = v.x; a < v.x + v.w; a++)this.room[1][this.idx(a + M, b + M)] = VOID; });
    this.stairs = d.stairs.map(s => { const S = { ...s, x: s.x + M, z: s.z + M, cells: [] }; const n = s.dir < 2 ? s.w : s.h; S.n = n; for (let b = 0; b < s.h; b++)for (let a = 0; a < s.w; a++) { const i = this.idx(S.x + a, S.z + b); const k = s.dir === 0 ? a : s.dir === 1 ? n - 1 - a : s.dir === 2 ? b : n - 1 - b; S.styleRoom = S.styleRoom || this.rooms[this.room[0][i]]; this.room[0][i] = STAIR; this.room[1][i] = VOID; this.stairOf[i] = { S, k, h: (k + .5) / n * FH }; S.cells.push(i); } return S; });
    for (let f = 0; f < 2; f++)for (let i = 0; i < N; i++)if (this.room[f][i] > 0) this.rooms[this.room[f][i]].cells.push(f * N + i);
    // edges
    this.E = new Array(((1 * 2 + 1) * (H + 1) + H) * (W + 1) + W + 2);
    for (let f = 0; f < 2; f++)for (let ax = 0; ax < 2; ax++)for (let z = 0; z <= H; z++)for (let x = 0; x <= W; x++) {
      if (ax ? x >= W : z >= H) continue; const ax_ = ax ? x : x - 1, az = ax ? z - 1 : z; const A = this.inb(ax_, az) ? this.room[f][this.idx(ax_, az)] : 0, B = this.inb(x, z) ? this.room[f][this.idx(x, z)] : 0;
      const e = { id: this.edges.length, f, ax, x, z, A, B, na: this.inb(ax_, az) ? f * N + this.idx(ax_, az) : -1, nb: this.inb(x, z) ? f * N + this.idx(x, z) : -1, type: 'none', ch: [], planks: [], rein: null, wx: ax ? (x + .5) * C : x * C, wz: ax ? z * C : (z + .5) * C, y: f * FH };
      e.type = this.edgeType(e); this.edges.push(e); this.E[this.ekey(f, ax, x, z)] = e;
    }
    const run = (f, a, b) => { const R = this.byId[f + a], Q = b === '*' ? { i: 0 } : this.byId[f + b]; if (!R || !Q) throw Error('room ' + f + a + b); const es = this.edges.filter(e => e.f === f && (e.A === R.i && e.B === Q.i || e.A === Q.i && e.B === R.i) && /soft|brick/.test(e.type)); const g = {}; es.forEach(e => { const k = e.ax + ':' + (e.ax ? e.z : e.x); (g[k] = g[k] || []).push(e); }); return g; };
    this.runOf = run;
    const cut = (list, frac, w, type) => { list.sort((p, q) => p.ax ? p.x - q.x : p.z - q.z); const s = clamp(Math.round(frac * (list.length - w)), 0, Math.max(0, list.length - w)); for (let i = s; i < Math.min(list.length, s + w); i++) { list[i].base = list[i].type; list[i].type = type; list[i].wide = w; } };
    for (const [f, a, b, frac, w = 1] of d.doors) { const g = Object.values(run(f, a, b)).sort((p, q) => q.length - p.length)[0]; if (!g) throw Error('no wall ' + f + a + b); cut(g, frac, w, 'door'); }
    for (const [f, a, side, frac, w = 1, type = 'door'] of d.ext) { const R = this.byId[f + a]; const g = Object.entries(run(f, a, '*')).filter(([k, l]) => { const e = l[0], out = e.A === R.i ? 1 : -1; const s = e.ax ? (out > 0 ? 'S' : 'N') : (out > 0 ? 'E' : 'W'); return s === side; }).map(q => q[1]).sort((p, q) => q.length - p.length)[0]; if (!g) throw Error('no ext ' + f + a + side); cut(g, frac, w, type); }
    // windows wherever a room has a long enough outside wall
    for (const R of this.rooms) { if (!R || R.open || R.nowin) continue; for (const l of Object.values(run(R.f, R.id, '*'))) { l.sort((p, q) => p.ax ? p.x - q.x : p.z - q.z); let segs = [[]]; l.forEach(e => { const s = segs[segs.length - 1], q = s[s.length - 1]; if (q && Math.abs((e.ax ? e.x : e.z) - (q.ax ? q.x : q.z)) > 1) segs.push([e]); else s.push(e); }); for (const s of segs) { if (s.length < 2) continue; const n = Math.max(1, Math.floor(s.length / (R.wstep || 4))); for (let i = 0; i < n; i++) { const e = s[Math.floor((i + .5) / n * s.length)]; const k = this.neighDoor(e); if (e.type === 'brick' && !k) { e.base = 'brick'; e.type = 'window'; } } } } }
    this.colBatch = new Batch(); this.buildPieces(); this.buildStatic(); this.furnish(); d.deco && d.deco(this, this.colBatch); this.lampPosts(); this.finish(); this.sky = Storm.skyFor(d); this.bakeAll();
  }
  neighDoor(e) { const p = this.E[this.ekey(e.f, e.ax, e.x - (e.ax ? 1 : 0), e.z - (e.ax ? 0 : 1))], q = this.E[this.ekey(e.f, e.ax, e.x + (e.ax ? 1 : 0), e.z + (e.ax ? 0 : 1))]; return (p && p.type === 'door') || (q && q.type === 'door'); }
  edgeType(e) {
    const { A, B, f } = e; if (A === B && A >= 0) return 'none'; const ia = e.na % this.N, ib = e.nb % this.N; const RA = A > 0 ? this.rooms[A] : null, RB = B > 0 ? this.rooms[B] : null;
    if (f === 0) { const sa = e.na >= 0 && this.stairOf[ia], sb = e.nb >= 0 && this.stairOf[ib]; if (sa || sb) { if (sa && sb && sa.S === sb.S) return 'none'; const s = sa || sb, S = s.S; const low = s.k === 0 && (S.dir < 2) === !e.ax && (sa ? [1, 0, 3, 2][S.dir] === (e.ax ? 2 : 0) : [1, 0, 3, 2][S.dir] === (e.ax ? 3 : 1)); if (low) return 'none'; if (!A || !B) return 'brick'; return S.open ? 'step' : 'brick'; } }
    else {
      if (A === VOID && B === VOID) return 'none'; if (A === VOID || B === VOID) { const vi = A === VOID ? ia : ib, o = A === VOID ? B : A, s = this.stairOf[vi]; if (o === 0) return 'brick'; if (s) { const S = s.S; const top = s.k === S.n - 1 && (S.dir < 2) === !e.ax && (A === VOID ? S.dir === (e.ax ? 2 : 0) : S.dir === (e.ax ? 3 : 1)); if (top) return 'none'; return S.open ? 'rail' : 'brick'; } return 'rail'; }
    }
    if (!A || !B) { const R = RA || RB; return R.open ? (f ? 'rail' : 'none') : 'brick'; }
    if (RA.open && RB.open) return 'none'; if (RA.open || RB.open) return 'brick';
    const hard = (this.def.hard || []).some(h => h[0] === f && (h[1] === RA.id && h[2] === RB.id || h[2] === RA.id && h[1] === RB.id)); return hard ? 'brick' : 'soft';
  }
  piece(kind, x0, y0, z0, x1, y1, z1, a, b, axis, e, o = {}) { // one breakable piece
    const m = MATS[kind]; const c = { id: this.chunks.length, kind, x0, y0, z0, x1, y1, z1, a, b, axis, e, hp: m.hp, on: true, links: null, base: true, ...o }; c.box = this.addBox(x0, y0, z0, x1, y1, z1, { pen: m.pen, ref: c, kind }); if (o.ghost) c.box.on = false; this.chunks.push(c); return c;
  }
  sideStyle(room, e, other) { const d = this.def; if (room > 0) { const t = this.rooms[room]; if (t.open) return t.ext || d.extStyle; return t.th.wall; } if (room === 0) { const R = this.rooms[other]; return (R && R.ext) || d.extStyle; } if (room === STAIR || room === VOID) { const i = (e.A === room ? e.na : e.nb) % this.N, s = this.stairOf[i]; const R = s ? s.S.styleRoom : this.rooms[d.voidRoom ? this.byId['0' + d.voidRoom].i : 1]; return R.th.wall; } return [L.plaster, 0xffffff]; }
  buildPieces() {
    const st = s => [...lin(s[1]), s[0]]; this.posts = new Map();
    for (const e of this.edges) {
      const T = e.type; if (T === 'none' || T === 'step') continue; const A = st(this.sideStyle(e.A, e, e.B)), B = st(this.sideStyle(e.B, e, e.A)); const ext = !e.A || !e.B; const kind = T === 'rail' ? 'rail' : (T === 'door' || T === 'window') ? e.base : T; const th = (T === 'rail' ? .08 : kind === 'brick' ? (ext ? .3 : .22) : .14) / 2; e.th = th; const y = e.y;
      const P = (u0, u1, y0, y1, k = kind, t = th, a = B, b = A, o) => e.ax ? this.piece(k, (e.x + u0) * C, y + y0, e.wz - t, (e.x + u1) * C, y + y1, e.wz + t, a, b, 1, e, o) : this.piece(k, e.wx - t, y + y0, (e.z + u0) * C, e.wx + t, y + y1, (e.z + u1) * C, a, b, 0, e, o);
      if (T !== 'rail') { for (const q of [0, 1]) { const k = e.f + ':' + (e.ax ? e.x + q : e.x) + ':' + (e.ax ? e.z : e.z + q); const p = this.posts.get(k) || { f: e.f, x: e.ax ? e.x + q : e.x, z: e.ax ? e.z : e.z + q, n: 0, m: 0, t: 0, s: null }; p.n++; p.m |= 1 << e.ax; if (th > p.t) { p.t = th; } if (ext && !p.s) p.s = this.sideStyle(e.A ? e.B : e.A, e, e.A || e.B); p.in = p.in || this.sideStyle(e.A || e.B, e, 0); this.posts.set(k, p); } }
      if (T === 'rail') { P(0, 1, 0, .95, 'rail', .04, [...lin(0x9a7a55), L.panel], [...lin(0x9a7a55), L.panel]); continue; }
      if (T === 'door' || T === 'window') {
        const trim = [...lin(this.def.trim || 0x7a5636), L.plank], top = P(0, 1, DOOR_H, WH); top.links = []; e.lintel = top; const t2 = th + .03, tk = (u0, u1, a, b) => { const c = P(u0, u1, a, b, 'plank', t2, trim, trim, { trim: true, ghost: true }); top.links.push(c); };
        const jl = e.wide > 1 && this.sameNeighbour(e, -1), jr = e.wide > 1 && this.sameNeighbour(e, 1); tk(0, 1, DOOR_H - .06, DOOR_H + .02); if (!jl) tk(0, .06, T === 'window' ? SILL : 0, DOOR_H); if (!jr) tk(.94, 1, T === 'window' ? SILL : 0, DOOR_H);
        if (T === 'window') { P(0, .5, 0, SILL); P(.5, 1, 0, SILL); tk(0, 1, SILL - .03, SILL + .03); }
        const n = T === 'window' ? 4 : 7, y0 = T === 'window' ? SILL + .05 : .3, wd = [...lin(0xb88a58), L.plank]; for (let i = 0; i < n; i++) { const s = (DOOR_H - .06 - y0) / n, c = P(.04, .96, y0 + i * s, y0 + (i + .9) * s, 'plank', .035, wd, wd, { ghost: true, bar: true }); c.on = false; e.planks.push(c); }
        continue;
      }
      const cols = kind === 'soft' ? 4 : 2, rows = kind === 'soft' ? 8 : 4; for (let r = 0; r < rows; r++)for (let c = 0; c < cols; c++) { const q = P(c / cols, (c + 1) / cols, r * WH / rows, (r + 1) * WH / rows); q.col = c; q.row = r; e.ch.push(q); } e.cols = cols; e.rows = rows;
    }
    // breakable upper floor
    for (let i = 0; i < this.N; i++) { const r = this.room[1][i]; if (r <= 0) continue; const x = i % this.W, z = Math.floor(i / this.W), up = this.rooms[r].th.floor, dn = this.room[0][i] > 0 ? this.rooms[this.room[0][i]].th.ceil || 0xe8e4da : 0xd8d2c4; const c = this.piece('floor', x * C, WH, z * C, (x + 1) * C, FH, (z + 1) * C, [...lin(up[1]), up[0]], [...lin(dn), L.plaster], 2, null); c.cell = i; this.floorChunk[i] = c; }
  }
  sameNeighbour(e, s) { const q = this.E[this.ekey(e.f, e.ax, e.x + (e.ax ? s : 0), e.z + (e.ax ? 0 : s))]; return q && q.type === e.type && q.wide > 1; }
  stat(x0, y0, z0, x1, y1, z1, layer, hex, solid = true, em = 0) { this.colBatch.box(x0, y0, z0, x1, y1, z1, layer, hex, em); if (solid) this.addBox(x0, y0, z0, x1, y1, z1, { kind: 'static', layer }); }
  buildStatic() {
    const d = this.def, b = this.colBatch, W = this.W, H = this.H; const g = d.ground; const ext = 160, gc = lin(g[1]); b.quad([-ext, -.02, H * C + ext], [W * C + ext, -.02, H * C + ext], [W * C + ext, -.02, -ext], [-ext, -.02, -ext], [0, 1, 0], g[0], gc);
    for (const p of this.posts.values()) { if (p.m !== 3 && p.n !== 1) continue; const t = p.t + .012, x = p.x * C, z = p.z * C, y = p.f * FH; const s = p.s || p.in, y1 = y + (p.f ? WH : FH); const sty = (a, b) => { const r = this.inb(a, b) ? this.room[p.f][this.idx(a, b)] : 0; return r > 0 ? (this.rooms[r].open ? d.extStyle : this.rooms[r].th.wall) : r === 0 ? d.extStyle : p.in; };
      const pickS = (a, b) => { const q = a === d.extStyle ? b : a; return [q[0], lin(q[1])]; }; const F = [pickS(sty(p.x, p.z - 1), sty(p.x, p.z)), pickS(sty(p.x - 1, p.z - 1), sty(p.x - 1, p.z)), null, null, pickS(sty(p.x - 1, p.z), sty(p.x, p.z)), pickS(sty(p.x - 1, p.z - 1), sty(p.x, p.z - 1))];
      b.box(x - t, y, z - t, x + t, y1, z + t, s[0], s[1], 0, k => F[k] || undefined); this.addBox(x - t, y, z - t, x + t, y1, z + t, { kind: 'static', layer: s[0] }); }
    for (let i = 0; i < this.N; i++) {
      const x = i % W * C, z = Math.floor(i / W) * C, r0 = this.room[0][i], r1 = this.room[1][i];
      if (r0 > 0 || r0 === STAIR) { const R = r0 > 0 ? this.rooms[r0] : this.stairOf[i].S.styleRoom, f = R.th.floor; b.quad([x, 0, z + C], [x + C, 0, z + C], [x + C, 0, z], [x, 0, z], [0, 1, 0], f[0], lin(f[1])); if (r1 === 0) { this.canopy[i] = 1; const cc = R.roofCol || 0xb9b4a8; b.box(x, WH, z, x + C, WH + .14, z + C, R.roofLayer ?? L.corrugated, cc); this.addBox(x, WH, z, x + C, WH + .14, z + C, { kind: 'static', layer: L.corrugated }); } }
      if (r1 > 0 || r1 === VOID) { this.addBox(x, FH + WH, z, x + C, FH + WH + .3, z + C, { kind: 'static', layer: L.concrete }); b.box(x, FH + WH, z, x + C, FH + WH + .3, z + C, d.roof[0], d.roof[1], 0, k => k === 3 ? [L.plaster, lin(r1 > 0 ? this.rooms[r1].th.ceil || 0xe8e4da : 0xf0ead8)] : k === 2 ? [d.roof[0], lin(d.roof[1])] : [d.extStyle[0], lin(d.extStyle[1])]); }
    }
    for (const e of this.edges) { if (e.f !== 1 || (e.A && e.B) || e.type === 'none' || !d.parapet) continue; const t = .2, y = FH + WH + .3; e.ax ? b.box(e.x * C - t, y, e.wz - t, (e.x + 1) * C + t, y + .55, e.wz + t, d.extStyle[0], d.extStyle[1]) : b.box(e.wx - t, y, e.z * C - t, e.wx + t, y + .55, (e.z + 1) * C + t, d.extStyle[0], d.extStyle[1]); }
    for (const S of this.stairs) { const n = 11, len = S.n * C, w = (S.dir < 2 ? S.h : S.w) * C, st = S.styleRoom.th.stair || [L.concrete, 0xd8d2c6]; for (let i = 0; i < n; i++) { const a = i / n * len, c = (i + 1) / n * len, h = (i + 1) / n * FH - (i === n - 1 ? .001 : 0); const x = S.x * C, z = S.z * C; const q = S.dir === 0 ? [x + a, z, x + c, z + w] : S.dir === 1 ? [x + len - c, z, x + len - a, z + w] : S.dir === 2 ? [x, z + a, x + w, z + c] : [x, z + len - c, x + w, z + len - a]; this.stat(q[0], 0, q[1], q[2], h, q[3], st[0], st[1]); b.box(q[0], h - .03, q[1], q[2], h + .004, q[3], L.plain, 0x6b5a48); } }
  }
  // ---- props: any object that can be shot apart
  addProp(name, x, z, f, dir, o = {}) {
    const D = PROPS[name]; const b = this.colBatch, v0 = b.p.length; const y = f * FH; const cs = [[1, 0], [0, 1], [-1, 0], [0, -1]][dir], bx = []; // local x along wall, z out of the wall
    const tr = (lx, lz) => [x + lx * cs[0] - lz * cs[1], z + lx * cs[1] + lz * cs[0]];
    const p = { id: this.props.length, o, name, x, z, y, f, hp: D.hp, on: true, boxes: [], cells: [], hex: D.hex || 0x8a6a48, blast: D.blast };
    const api = { R: this.R, C, o, box: (x0, y0, z0, x1, y1, z1, l, h, em) => { const a = tr(x0, z0), c = tr(x1, z1); b.box(Math.min(a[0], c[0]), y + y0, Math.min(a[1], c[1]), Math.max(a[0], c[0]), y + y1, Math.max(a[1], c[1]), l, h, em); }, col: (x0, y0, z0, x1, y1, z1, see) => { const a = tr(x0, z0), c = tr(x1, z1); bx.push([Math.min(a[0], c[0]), y + y0, Math.min(a[1], c[1]), Math.max(a[0], c[0]), y + y1, Math.max(a[1], c[1]), see]); }, cyl: (lx, y0, y1, lz, r0, r1, l, h, s, em) => { const a = tr(lx, lz); b.cyl(a[0], y + y0, y + y1, a[1], r0, r1, l, h, s, em); }, sph: (lx, ly, lz, r, l, h) => { const a = tr(lx, lz); b.geo(new THREE.SphereGeometry(r, 8, 6), new THREE.Matrix4().makeScale(1, .8, 1).setPosition(a[0], y + ly, a[1]), l, h); } };
    api.poly = (lx, ly, lz, sx, sy, sz, l, h) => { const a = tr(lx, lz); b.geo(boulder(x * 3.1 + z), new THREE.Matrix4().makeRotationY(this.R() * 6).scale(new THREE.Vector3(sx, sy, sz)).setPosition(a[0], y + ly, a[1]), l, h); };
    { const q = rng(Math.round(x * 71 + z * 1931)); api.V = q; api.leaf = (P, out, dir, len, wid, l, h, both) => { const a = tr(P[0], P[2]), t = typeof h === 'number' ? lin(h) : h; b.leaf([a[0], y + P[1], a[1]], out, dir, len, wid, l, t); if (both) b.leaf([a[0], y + P[1] - .004, a[1]], out.map(v => -v), dir, len, wid, l, t, out); }; }
    api.hull = (pts, x0, x1, l, h, bev = .05) => { const s = new THREE.Shape(); pts.forEach(([z, y], i) => i ? s.lineTo(z, y) : s.moveTo(z, y)); const g = new THREE.ExtrudeGeometry(s, { depth: x1 - x0 - bev * 2, bevelEnabled: bev > 0, bevelSize: bev, bevelThickness: bev, bevelSegments: 2 }); const m = new THREE.Matrix4().makeTranslation(x, y, z).multiply(new THREE.Matrix4().makeBasis(new THREE.Vector3(-cs[1], 0, cs[0]), new THREE.Vector3(0, 1, 0), new THREE.Vector3(cs[0], 0, cs[1]))).multiply(new THREE.Matrix4().makeTranslation(0, 0, x0 + bev)); g.index || 0; const q = g.toNonIndexed ? g : g; if (m.determinant() < 0) { const P = q.attributes.position.array, N = q.attributes.normal.array; for (let i = 0; i < P.length; i += 9) for (let k = 0; k < 3; k++) { [P[i + 3 + k], P[i + 6 + k]] = [P[i + 6 + k], P[i + 3 + k]]; [N[i + 3 + k], N[i + 6 + k]] = [N[i + 6 + k], N[i + 3 + k]]; } } b.geo(q, m, l, h); }; api.wheel = (lx, ly, lz, r, w) => { const a = tr(lx, lz), m = new THREE.Matrix4().makeRotationY(-Math.atan2(cs[1], cs[0])).setPosition(a[0], y + ly, a[1]).multiply(new THREE.Matrix4().makeRotationZ(Math.PI / 2)); b.geo(new THREE.CylinderGeometry(r, r, w, 18), m, L.plain, 0x141416); b.geo(new THREE.CylinderGeometry(r * .58, r * .58, w + .02, 12), m, L.steel, 0x9aa0a4); }; api.lamps = pts => { p.lights = pts.map(([lx, ly, lz]) => { const a = tr(lx, lz); return [a[0], y + ly, a[1]]; }); p.out = [-cs[1], cs[0]]; };
    D.fn(api); p.v0 = v0 / 3; p.v1 = b.p.length / 3; for (const q of bx) p.boxes.push(this.addBox(q[0], q[1], q[2], q[3], q[4], q[5], { ref: p, kind: 'prop', pen: !D.solid, see: !!q[6], prop: true })); p.h = Math.max(.3, ...bx.map(q => q[4] - y)); this.props.push(p); return p;
  }
  // street lamps on the corners of floor cells, where nobody's path runs, and the light of burning things
  lampPosts() {
    this.glow = []; const b = this.colBatch, M = this.M; for (const [x, z, dir = 0] of this.def.lampPosts || []) { const X = (x + M) * C, Z = (z + M) * C, s = [[1, 0], [0, 1], [-1, 0], [0, -1]][dir], lx = X + s[0] * .75, lz = Z + s[1] * .75, I = 0x23272b; b.cyl(X, 0, .5, Z, .13, .1, L.plain, I, 10); b.cyl(X, .5, 4.15, Z, .06, .045, L.plain, I, 8); b.cyl(X, .5, .58, Z, .12, .12, L.plain, I, 10); b.box(Math.min(X, lx) - .025, 4.05, Math.min(Z, lz) - .025, Math.max(X, lx) + .025, 4.1, Math.max(Z, lz) + .025, L.plain, I); b.cyl(lx, 3.9, 4.08, lz, .3, .07, L.plain, I, 14); b.cyl(lx, 3.84, 3.9, lz, .13, .2, L.plain, 0xffd9a0, 12, 1.4); this.addBox(X - .07, 0, Z - .07, X + .07, 4, Z + .07, { kind: 'static', layer: L.steel }); this.glow.push({ x: lx, y: 3.8, z: lz, c: [1.25, .78, .38], k: 1.15, f: .15 }); }
    for (const p of this.props) { const B = p.boxes[0]; if (!B) continue; const x = (Math.min(...p.boxes.map(q => q.x0)) + Math.max(...p.boxes.map(q => q.x1))) / 2, z = (Math.min(...p.boxes.map(q => q.z0)) + Math.max(...p.boxes.map(q => q.z1))) / 2; if (p.o.fire) this.glow.push({ p, fire: 1, x, y: p.h * (p.name === 'drum' ? .95 : .62), z, s: p.o.fire, k: 1.1 + p.o.fire * .5, f: .1 }); if (p.o.lights) { const s = p.lights; if (!s) continue; const cx = (s[0][0] + s[1][0]) / 2 + p.out[0] * 1.6, cz = (s[0][2] + s[1][2]) / 2 + p.out[1] * 1.6; this.glow.push({ p, car: 1, x: cx, y: .6, z: cz, pts: s, c: [1.1, .95, .7], k: 1.2, f: .22 }); } }
  }
  furnish() {
    const N = this.N; this.reserve = new Set();
    this.sites = this.def.sites.map(s => ({ name: s.name, f: s.f, rooms: s.rooms.map(r => this.byId[s.f + r]), bombs: s.rooms.map(r => { const R = this.byId[s.f + r]; let cx = 0, cz = 0; R.cells.forEach(n => { cx += this.cx(n); cz += this.cz(n); }); cx /= R.cells.length; cz /= R.cells.length; const n = R.cells.slice().sort((a, b) => Math.hypot(this.cx(a) - cx, this.cz(a) - cz) - Math.hypot(this.cx(b) - cx, this.cz(b) - cz))[0]; this.reserve.add(n); return n; }) }));
    for (const R of this.rooms) {
      if (!R || !R.cells.length) continue; const cells = new Set(R.cells), y = R.f * FH, th = R.th;
      // lamps
      const xs = R.cells.map(n => n % N % this.W), zs = R.cells.map(n => Math.floor(n % N / this.W)), x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs); const nx = Math.max(1, Math.round((x1 - x0 + 1) / 4.2)), nz = Math.max(1, Math.round((z1 - z0 + 1) / 4.2));
      if (th.light) for (let a = 0; a < nx; a++)for (let b = 0; b < nz; b++) { const lx = Math.floor(x0 + (a + .5) / nx * (x1 - x0 + 1)), lz = Math.floor(z0 + (b + .5) / nz * (z1 - z0 + 1)); const n = R.f * N + this.idx(lx, lz); if (!cells.has(n)) continue; const p = this.addProp(th.lamp || 'lamp', this.cx(n), this.cz(n), R.f, 0, { col: th.light }); p.lamp = { n, f: R.f, x: this.cx(n), z: this.cz(n), c: lin(th.light).map(v => v * (th.power || 1)) }; this.lamps.push(p); }
      const nearOpen = n => { const f = R.f, x = n % N % this.W, z = Math.floor(n % N / this.W); for (let d = 0; d < 4; d++) { const e = this.edge(f, x, z, d); if (e.type === 'door' || e.type === 'window') return true; const o = d < 2 ? this.idx(x + DX[d], z) : this.idx(x, z + DZ[d]); if (e.type === 'none' && !cells.has(f * N + o)) return true; } return false; };
      for (const [name, count] of th.props || []) {
        const D = PROPS[name]; for (let k = 0; k < count; k++) for (let t = 0; t < 26; t++) {
          const n = R.cells[Math.floor(this.R() * R.cells.length)], x = n % N % this.W, z = Math.floor(n % N / this.W); let dir = Math.floor(this.R() * 4); // dir: which way is "out of the wall"
          const out = [2, 1, 3, 0][dir], back = OPP[out]; const e = this.edge(R.f, x, z, back); if (D.wall && !/brick|soft/.test(e.type)) continue; if (D.wall && e.type === 'soft' && this.R() < .5) continue; if (!D.wall && !D.any && [0, 1, 2, 3].some(q => this.edge(R.f, x, z, q).type !== 'none')) continue;
          const ux = out < 2 ? 0 : 1, uz = out < 2 ? 1 : 0, sg = dir === 0 || dir === 1 ? 1 : -1; const foot = []; let ok = true; for (let a = 0; a < D.w && ok; a++)for (let b = 0; b < D.d && ok; b++) { const cx = x + ux * a * sg + DX[out] * b, cz = z + uz * a * sg + DZ[out] * b, m = R.f * N + this.idx(cx, cz); if (!cells.has(m) || this.blocked[m] || this.reserve.has(m) || nearOpen(m)) ok = false; if (ok && b === 0 && D.wall && !/brick|soft/.test(this.edge(R.f, cx, cz, back).type)) ok = false; foot.push(m); }
          if (!ok) continue; foot.forEach(m => this.blocked[m]++); if (!this.connected(R)) { foot.forEach(m => this.blocked[m]--); continue; }
          const wallOff = D.wall ? this.edge(R.f, x, z, back).th || .1 : .1; const mx = (x + .5) * C + ux * sg * (D.w - 1) / 2 * C - DX[out] * (C / 2 - wallOff), mz = (z + .5) * C + uz * sg * (D.w - 1) / 2 * C - DZ[out] * (C / 2 - wallOff); const p = this.addProp(name, mx, mz, R.f, dir, { hex: th.accent }); p.cells = foot; break;
        }
      }
      for (const name of th.flat || []) { const n = R.cells.filter(q => !this.blocked[q])[0]; if (n === undefined) continue; const mx = (x0 + x1 + 1) / 2 * C, mz = (z0 + z1 + 1) / 2 * C; if (cells.has(R.f * N + this.idx(Math.floor(mx / C), Math.floor(mz / C)))) this.addProp(name, mx, mz, R.f, 0, { w: (x1 - x0 + 1) * C * .55, d: (z1 - z0 + 1) * C * .55, hex: th.accent }); }
      if (th.art) for (const e of this.edges) if (e.f === R.f && (e.type === 'brick' || e.type === 'soft') && (e.A === R.i || e.B === R.i) && this.R() < .16) { const s = e.A === R.i ? -1 : 1; const dir = e.ax ? (s > 0 ? 0 : 2) : (s > 0 ? 3 : 1); this.addProp('art', e.wx + (e.ax ? 0 : s * (e.th + .005)), e.wz + (e.ax ? s * (e.th + .005) : 0), R.f, dir, {}).edge = e; }
    }
    for (const a of this.def.items || []) { const [name, x, z, f, dir, o] = a; const p = this.addProp(name, (x + this.M) * C, (z + this.M) * C, f, dir, o || {}); for (const b of p.boxes) for (const i of b.cells) { const X = (i % this.W + .5) * C, Z = (Math.floor(i / this.W) + .5) * C; if (b.x0 - .2 < X && b.x1 + .2 > X && b.z0 - .2 < Z && b.z1 + .2 > Z) { this.blocked[f * N + i]++; p.cells.push(f * N + i); } } }
  }
  connected(R) { const free = R.cells.filter(n => !this.blocked[n]); if (!free.length) return false; const s = new Set(free), q = [free[0]]; s.delete(free[0]); while (q.length) { const n = q.pop(), x = n % this.N % this.W; for (const m of [n + 1, n - 1, n + this.W, n - this.W]) if (s.has(m) && Math.abs(m % this.N % this.W - x) < 2) { s.delete(m); q.push(m); } } return s.size === 0; }
  finish() {
    this.staticMesh = this.colBatch.mesh(makeWorldMaterial(false)); this.group.add(this.staticMesh); const n = this.chunks.length, g = new THREE.BoxGeometry(1, 1, 1); const A = new Float32Array(n * 4), B = new Float32Array(n * 4), X = new Float32Array(n);
    this.inst = new THREE.InstancedMesh(g, makeWorldMaterial(true), n); this.staticMesh.layers.enable(1); this.inst.layers.enable(1); this.inst.frustumCulled = false; this.inst.castShadow = this.inst.receiveShadow = true;
    this.chunks.forEach((c, i) => { A.set(c.a, i * 4); B.set(c.b, i * 4); X[i] = c.axis === 0 ? 0 : c.axis === 1 ? 1 : 2; this.place(c); }); g.setAttribute('iA', new THREE.InstancedBufferAttribute(A, 4)); g.setAttribute('iB', new THREE.InstancedBufferAttribute(B, 4)); g.setAttribute('iAx', new THREE.InstancedBufferAttribute(X, 1)); this.iA = g.attributes.iA; this.iB = g.attributes.iB; this.group.add(this.inst); this.pos0 = this.staticMesh.geometry.attributes.position.array.slice();
    this.bombsMesh = [];
  }
  place(c) { const m = this.inst.instanceMatrix.array, o = c.id * 16; m.fill(0, o, o + 16); if (c.on) { const q = c.trim ? 0 : .012; m[o] = c.x1 - c.x0 + (c.axis !== 0 ? q : 0); m[o + 5] = c.y1 - c.y0 + (c.axis !== 2 ? q : 0); m[o + 10] = c.z1 - c.z0 + (c.axis !== 1 ? q : 0); } m[o + 12] = (c.x0 + c.x1) / 2; m[o + 13] = (c.y0 + c.y1) / 2; m[o + 14] = (c.z0 + c.z1) / 2; m[o + 15] = 1; this.inst.instanceMatrix.needsUpdate = true; }
  reset() { // everything whole again for the next round
    for (const c of this.chunks) { const on = !c.bar; c.on = on; c.falling = false; c.hp = MATS[c.kind].hp; c.box.on = on && !c.trim; c.box.pen = MATS[c.kind].pen; this.place(c); } for (const e of this.edges) if (e.rein) { this.group.remove(e.rein.mesh); this.delBox(e.rein.box); e.rein = null; }
    const P = this.staticMesh.geometry.attributes.position; P.array.set(this.pos0); P.needsUpdate = true; for (const p of this.props) if (!p.on) { p.on = true; for (const b of p.boxes) b.on = true; for (const c of p.cells) this.blocked[c]++; } for (const p of this.props) p.hp = PROPS[p.name].hp; this.damaged = []; this.bakeAll();
  }
  // ---- state changes, run on every player's machine
  breakIds(ids, fx) {
    let x0 = 1e9, z0 = 1e9, x1 = -1, z1 = -1; const mark = (x, z) => { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); };
    for (const id of ids) {
      if (id >= PROP_ID) { const p = this.props[id - PROP_ID]; if (!p || !p.on) continue; p.on = false; for (const b of p.boxes) b.on = false; for (const c of p.cells) this.blocked[c]--; const P = this.staticMesh.geometry.attributes.position; for (let i = p.v0 * 3; i < p.v1 * 3; i++)P.array[i] = 0; P.needsUpdate = true; if (p.lamp || p.o.fire || p.o.lights) mark(p.x, p.z); fx && fx(p.x, p.y + p.h / 2, p.z, p.hex, p.lamp ? 4 : 12, .5, p); }
      else { const c = this.chunks[id]; if (!c || !c.on) continue; c.on = false; c.box.on = false; this.place(c); if (c.links) for (const l of c.links) { l.on = false; this.place(l); } const mx = (c.x0 + c.x1) / 2, my = (c.y0 + c.y1) / 2, mz = (c.z0 + c.z1) / 2; if (c.kind !== 'floor') mark(mx, mz); fx && fx(mx, my, mz, c, c.kind === 'soft' ? 2 : c.kind === 'plank' ? 3 : 6, .3, c); if (c.e) { for (const p of this.props) if (p.edge === c.e && p.on) this.breakIds([PROP_ID + p.id], fx); if (c.e.type === 'brick' && c.row !== undefined) { const above = c.e.ch.filter(q => q.on && q.col === c.col && q.row === c.row + 1); void above; } } if (c.kind === 'floor') for (const p of this.props) if (p.on && p.f === 1 && p.cells.includes(this.N + c.cell)) this.breakIds([PROP_ID + p.id], fx); }
    }
    if (x1 >= 0) { const q = this.dirty; this.dirty = q ? [Math.min(q[0], x0), Math.min(q[1], z0), Math.max(q[2], x1), Math.max(q[3], z1)] : [x0, z0, x1, z1]; }
  }
  setBarricade(e, on) { for (const p of e.planks) { p.on = on; p.hp = MATS.plank.hp; p.box.on = on; this.place(p); } this.touch(e); }
  barred(e) { return e.planks.some(p => p.on); }
  // groups of wall pieces near a break that no longer reach the floor, a corner post or a frame
  loose(ids) {
    const start = new Set(), out = []; for (const id of ids) if (id < PROP_ID) { const c = this.chunks[id]; if (c.kind === 'floor') { const x = c.cell % this.W, z = Math.floor(c.cell / this.W); for (let d = 0; d < 4; d++) { const e = this.edge(1, x, z, d); if (e && e.ch.length) start.add(e); } } else if (c.e && c.e.ch.length) start.add(c.e); }
    const seen = new Set(); for (const s of start) { if (seen.has(s)) continue; const line = []; const wall = e => e && e.ch.length && e.cols; const step = (e, k) => this.E[this.ekey(e.f, e.ax, e.x + (e.ax ? k : 0), e.z + (e.ax ? 0 : k))]; const post = (e, k) => { const p = this.posts.get(e.f + ':' + (e.ax ? e.x + k : e.x) + ':' + (e.ax ? e.z : e.z + k)); return p && (p.m === 3 || p.n === 1); };
      let a = s; while (!post(a, 0) && wall(step(a, -1))) a = step(a, -1); for (let e = a; ; e = step(e, 1)) { line.push(e); seen.add(e); if (post(e, 1) || !wall(step(e, 1))) break; }
      const cs = []; line.forEach((e, i) => { const lo = i === 0, hi = i === line.length - 1; for (const c of e.ch) if (c.on) { const u = i + c.col / e.cols, w = 1 / e.cols; cs.push({ c, u0: u, u1: u + w, held: !!e.rein || c.row === 0 && this.footing(e) || lo && c.col === 0 || hi && c.col === e.cols - 1 }); } });
      const q = cs.filter(k => k.held); while (q.length) { const k = q.pop(); for (const m of cs) if (!m.held && m.u0 <= k.u1 + .001 && m.u1 >= k.u0 - .001 && m.c.y0 <= k.c.y1 + .001 && m.c.y1 >= k.c.y0 - .001 && ((m.u0 < k.u1 - .001 && m.u1 > k.u0 + .001) || (m.c.y0 < k.c.y1 - .001 && m.c.y1 > k.c.y0 + .001))) { m.held = true; q.push(m); } }
      const g = cs.filter(k => !k.held).map(k => k.c); if (g.length) out.push(g); }
    return out;
  }
  footing(e) { if (!e.f) return true; const below = this.E[this.ekey(0, e.ax, e.x, e.z)]; if (below && below.type !== 'none' && below.type !== 'step' && (below.lintel ? below.lintel.on : below.ch.some(c => c.on && c.y1 > WH - .01))) return true; const i = this.inb(e.x, e.z) ? this.idx(e.x, e.z) : -1, j = e.ax ? (e.z > 0 ? this.idx(e.x, e.z - 1) : -1) : e.x > 0 ? this.idx(e.x - 1, e.z) : -1; return [i, j].some(k => k >= 0 && this.floorChunk[k] && this.floorChunk[k].on) || ![i, j].some(k => k >= 0 && this.floorChunk[k]); }
  intact(e) { return e.ch.length && e.ch.filter(c => c.on).length > e.ch.length * .75; }
  reinforce(e) { if (e.rein || e.type !== 'soft') return; const t = .1, y = e.y; const b = e.ax ? [e.x * C, y, e.wz - t, (e.x + 1) * C, y + WH, e.wz + t] : [e.wx - t, y, e.z * C, e.wx + t, y + WH, (e.z + 1) * C]; const g = new Batch(); g.box(...b, L.steel, 0xc9d2d8); const m = g.mesh(World.rm || (World.rm = makeWorldMaterial(false))); this.group.add(m); e.rein = { mesh: m, box: this.addBox(...b, { kind: 'steel' }) }; for (const c of e.ch) c.box.on = false; const hung = this.props.filter(p => p.edge === e && p.on).map(p => PROP_ID + p.id); if (hung.length) this.breakIds(hung); this.touch(e); }
  unreinforce(e) { if (!e.rein) return; this.group.remove(e.rein.mesh); this.delBox(e.rein.box); e.rein = null; for (const c of e.ch) c.box.on = c.on; this.touch(e); }
  touch(e) { const q = this.dirty; this.dirty = q ? [Math.min(q[0], e.wx), Math.min(q[1], e.wz), Math.max(q[2], e.wx), Math.max(q[3], e.wz)] : [e.wx, e.wz, e.wx, e.wz]; }
  // ---- damage, decided by the host only. Broken ids are gathered and sent out together
  hit(b, dmg, blast) { const r = b.ref; if (!r || !r.on) return; const id = b.prop ? PROP_ID + r.id : r.id; let k = 1; if (!b.prop) { const m = MATS[r.kind]; k = blast ? m.xf : m.bf; if (r.e && r.e.rein && r.e.ch.includes(r)) return; } r.hp -= dmg * k; if (r.hp <= 0 && !this.damaged.includes(id)) this.damaged.push(id); }
  blast(x, y, z, r, dmg) { const a0 = Math.floor((x - r) / C), a1 = Math.floor((x + r) / C), c0 = Math.floor((z - r) / C), c1 = Math.floor((z + r) / C), seen = new Set(); for (let c = c0; c <= c1; c++)for (let a = a0; a <= a1; a++)if (this.inb(a, c)) for (const b of this.grid[this.idx(a, c)]) { if (!b.on || !b.ref || seen.has(b)) continue; seen.add(b); const qx = clamp(x, b.x0, b.x1), qy = clamp(y, b.y0, b.y1), qz = clamp(z, b.z0, b.z1), d = Math.hypot(x - qx, y - qy, z - qz); if (d < r) this.hit(b, dmg * (1 - d / r), true); } }
  // ---- navigation
  gap(e) { // can a person walk through this wall now?
    if (e.rein) return false; if (e.walk !== undefined && e.wn === this.gapV) return e.walk; let ok = false; if (e.ch.length) { const cols = e.cols, need = cols === 4 ? 2 : 1; let run = 0; for (let c = 0; c < cols; c++) { let clear = true; for (const q of e.ch) if (q.on && q.col === c && q.y0 < e.y + 1.7 && q.y1 > e.y + .45) { clear = false; break; } run = clear ? run + 1 : 0; if (run >= need) ok = true; } } return ok;
  }
  gapAt(e) { let s = 0, n = 0; for (let c = 0; c < e.cols; c++) { if (!e.ch.some(q => q.on && q.col === c && q.y0 < e.y + 1.7 && q.y1 > e.y + .45)) { s += (c + .5) / e.cols; n++; } } const u = n ? s / n : .5; return e.ax ? [(e.x + u) * C, e.wz] : [e.wx, (e.z + u) * C]; }
  walkable(n) { const f = n >= this.N ? 1 : 0, i = n % this.N; if (this.blocked[n]) return false; const r = this.room[f][i]; if (f) return r > 0 && this.floorChunk[i].on; return r !== VOID; }
  // cb(node, cost, edge, kind)
  links(n, who, cb) {
    const N = this.N, f = n >= N ? 1 : 0, i = n % N, x = i % this.W, z = Math.floor(i / this.W); const freeDir = [false, false, false, false]; const st = !f && this.stairOf[i];
    for (let d = 0; d < 4; d++) {
      const a = x + DX[d], b = z + DZ[d]; if (!this.inb(a, b)) continue; const j = this.idx(a, b), m = f * N + j, e = this.edge(f, x, z, d), T = e.type;
      if (T === 'none') { const s2 = !f && this.stairOf[j]; if (st && s2 && Math.abs(st.k - s2.k) > 1) continue; if (f && this.room[1][j] === VOID) { const s = this.stairOf[j]; if (s && s.k === s.S.n - 1 && !this.blocked[n]) cb(j, 1, e, 'walk'); continue; } if (this.walkable(m) && !this.linkCut.has(n * 4 + d)) { cb(m, 1, e, 'walk'); if (!st && !s2) freeDir[d] = true; } }
      else if (T === 'door') { if (this.walkable(m)) cb(m, this.barred(e) ? 4 : 1.2, e, 'door'); }
      else if (T === 'window') { if (this.walkable(m)) { cb(m, this.barred(e) ? 7 : 5, e, 'window'); } else if (f && !this.room[1][j]) { if (!this.canopy[j] && this.walkable(j) && this.room[0][j] === 0) cb(j, 9, e, 'climb'); } }
      else if (T === 'soft' || T === 'brick') { if (!this.walkable(m)) continue; if (this.gap(e)) cb(m, 1.3, e, 'gap'); else if (who && who.breach && (T === 'soft' ? !e.rein || who.thermal : 0)) cb(m, 12, e, 'breach'); }
    }
    if (st && st.k === st.S.n - 1) { const D = st.S.dir, j = this.idx(x + DX[D], z + DZ[D]); if (this.walkable(N + j)) cb(N + j, 1, null, 'walk'); }
    if (!f && this.room[0][i] === 0 && !this.canopy[i]) for (let d = 0; d < 4; d++) { const a = x + DX[d], b = z + DZ[d]; if (!this.inb(a, b)) continue; const j = this.idx(a, b); const e = this.edge(1, x, z, d); if (e.type === 'window' && this.walkable(N + j)) cb(N + j, 10, e, 'climb'); }
    for (const [p, q] of [[0, 2], [0, 3], [1, 2], [1, 3]]) if (freeDir[p] && freeDir[q]) { const j = this.idx(x + DX[p], z + DZ[q]), m = f * N + j; if (this.walkable(m) && !this.stairOf[j] && this.edge(f, x + DX[p], z, q).type === 'none' && this.edge(f, x, z + DZ[q], p).type === 'none' && !this.linkCut.size) cb(m, 1.42, null, 'walk'); }
  }
  path(from, to, who, bias) {
    if (from === to) return []; const N2 = this.N * 2; const g = this._g || (this._g = new Float32Array(N2)), came = this._c || (this._c = new Int32Array(N2)), kind = this._k || (this._k = new Array(N2)), ed = this._e || (this._e = new Array(N2)), done = this._d || (this._d = new Uint8Array(N2)); g.fill(1e9); done.fill(0); const heap = [[0, from]]; g[from] = 0; came[from] = -1; const tx = this.cx(to) / C, tz = this.cz(to) / C, tf = to >= this.N ? 1 : 0;
    const push = v => { heap.push(v); let i = heap.length - 1; while (i) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break;[heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } }, pop = () => { const t = heap[0], l = heap.pop(); if (heap.length) { heap[0] = l; let i = 0; for (; ;) { let c = i * 2 + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++; if (heap[i][0] <= heap[c][0]) break;[heap[c], heap[i]] = [heap[i], heap[c]]; i = c; } } return t; };
    while (heap.length) { const [, n] = pop(); if (n === to) break; if (done[n]) continue; done[n] = 1; this.links(n, who, (m, c, e, k) => { if (done[m]) return; const q = g[n] + c + (bias ? bias(m) : 0); if (q < g[m]) { g[m] = q; came[m] = n; kind[m] = k; ed[m] = e; push([q + Math.max(Math.abs(this.cx(m) / C - tx), Math.abs(this.cz(m) / C - tz)) + (((m >= this.N) ? 1 : 0) !== tf ? 3 : 0), m]); } }); }
    if (g[to] >= 1e9) return null; const out = []; let n = to; while (n !== from) { out.push({ n, k: kind[n], e: ed[n], from: came[n] }); n = came[n]; } return out.reverse();
  }
  nearestFree(n) { if (this.walkable(n)) return n; const f = n >= this.N ? 1 : 0, i = n % this.N, x = i % this.W, z = Math.floor(i / this.W); let best = -1, bd = 1e9; for (let r = 1; r < 5 && best < 0; r++)for (let b = z - r; b <= z + r; b++)for (let a = x - r; a <= x + r; a++) { if (!this.inb(a, b)) continue; const m = f * this.N + this.idx(a, b); if (!this.walkable(m)) continue; const d = Math.hypot(a - x, b - z); if (d < bd) { bd = d; best = m; } } return best < 0 ? n : best; }
  // ---- baked light
  passes(e) { switch (e.type) { case 'none': case 'step': case 'rail': return 1; case 'door': case 'window': return this.barred(e) ? .18 : 1; default: if (e.rein) return 0; if (!e.ch.length) return 1; { let k = 0; for (const c of e.ch) if (!c.on) k++; k /= e.ch.length; return k > .08 ? Math.min(1, k * 1.6) : 0; } } }
  vis2(f, x0, z0, x1, z1) { let v = 1, x = Math.floor(x0 / C), z = Math.floor(z0 / C); const ex = Math.floor(x1 / C), ez = Math.floor(z1 / C), dx = x1 - x0, dz = z1 - z0, sx = dx > 0 ? 1 : -1, sz = dz > 0 ? 1 : -1; let tx = dx ? ((dx > 0 ? x + 1 : x) * C - x0) / dx : 1e9, tz = dz ? ((dz > 0 ? z + 1 : z) * C - z0) / dz : 1e9; const ax = dx ? Math.abs(C / dx) : 1e9, az = dz ? Math.abs(C / dz) : 1e9; for (let i = 0; i < 40 && (x !== ex || z !== ez); i++) { let e; if (tx < tz) { e = this.edge(f, x, z, sx > 0 ? 0 : 1); x += sx; tx += ax; } else { e = this.edge(f, x, z, sz > 0 ? 2 : 3); z += sz; tz += az; } if (!e) return v; v *= this._pv[e.id] ?? 1; if (v < .02) return 0; } return v; }
  bakeAll() { const K = this.K = 3; const w = this.W * K, h = this.H * K; if (!this.lmData) { this.lmData = new Uint16Array(w * h * 2 * 4); this.lmF = new Float32Array(w * h * 2 * 3); this.lmTex = new THREE.DataTexture(this.lmData, w, h * 2, THREE.RGBAFormat, THREE.HalfFloatType); this.lmTex.minFilter = this.lmTex.magFilter = THREE.LinearFilter; } this.bake(0, 0, this.W - 1, this.H - 1); LM.value = this.lmTex; LMS.value.set(1 / (this.W * C), 1 / (this.H * C), 0, 0); this.dirty = null; }
  bake(cx0, cz0, cx1, cz1) {
    const K = this.K, w = this.W * K, h = this.H * K, N = this.N, sky = this.sky.amb, night = !!this.sky.storm, glow = night ? this.glow.filter(g => !g.p || g.p.on) : []; this._pv = this._pv || new Float32Array(this.edges.length); for (const e of this.edges) this._pv[e.id] = this.passes(e);
    const em = [[], []]; for (const g of glow) em[0].push([g.x, g.z, g.fire ? FIRE.map(v => v * g.k * .8) : g.c.map(v => v * g.k), 0, 0, .14]); for (const p of this.lamps) if (p.on) em[p.lamp.f].push([p.x, p.z, p.lamp.c.map(v => v * 1.15), 0, 0, .17]); for (const e of this.edges) { if (!e.f && e.type === 'none' && !(e.A > 0 ^ e.B > 0)) continue; const oa = !e.A || (e.A > 0 && this.rooms[e.A].open), ob = !e.B || (e.B > 0 && this.rooms[e.B].open); if (oa === ob || e.A === STAIR || e.B === STAIR) continue; const p = this._pv[e.id]; if (!p) continue; const s = oa ? 1 : -1, q = (e.type === 'window' ? .55 : .85) * p; em[e.f].push([e.wx + (e.ax ? 0 : s * .1), e.wz + (e.ax ? s * .1 : 0), sky.map(v => v * q), e.ax ? 0 : s, e.ax ? s : 0, .35]); }
    for (let f = 0; f < 2; f++)for (let cz = cz0; cz <= cz1; cz++)for (let cx = cx0; cx <= cx1; cx++) {
      const i = this.idx(cx, cz), r = this.room[f][i], R = r > 0 ? this.rooms[r] : null; const out = r === 0, st = this.stairOf[i];
      let near = null; if (!out) { near = em[f].filter(l => Math.hypot(l[0] - (cx + .5) * C, l[1] - (cz + .5) * C) < 9.5); }
      const base = R ? lin(R.th.light || 0xffffff) : [1, .95, .85];
      for (let b = 0; b < K; b++)for (let a = 0; a < K; a++) {
        const px = (cx + (a + .5) / K) * C, pz = (cz + (b + .5) / K) * C; let c, fa = 0; if (out) { let k = 1; if (this.canopy[i]) k = .7; c = [sky[0] * k, sky[1] * k, sky[2] * k]; if (this.def.shade) { const q = this.def.shade(px, pz, f); c = c.map(v => v * q); } if (night) for (const g of glow) { const dx = px - g.x, dz = pz - g.z, d2 = dx * dx + dz * dz; if (d2 > 170) continue; let q = g.k * (f ? .45 : 1) * Math.max(0, 1 / (1 + g.f * d2) - .022 / (1 + g.f)); if (q < .01) continue; q *= this.vis2(0, g.x, g.z, px, pz); if (g.fire) fa += q; else { c[0] += g.c[0] * q; c[1] += g.c[1] * q; c[2] += g.c[2] * q; } } } else {
          c = R && R.open ? [sky[0] * .55, sky[1] * .55, sky[2] * .55] : base.map(v => v * .3); if (st && !f) { c = c.map(v => v * 1.6); }
          for (const l of near) { const dx = px - l[0], dz = pz - l[1], d2 = dx * dx + dz * dz; let k = 1 / (1 + l[5] * d2); if (l[3] || l[4]) { const d = Math.sqrt(d2) || 1; k *= clamp((dx * l[3] + dz * l[4]) / d, 0, 1) * 1.1; } if (k < .015) continue; k *= this.vis2(f, l[0], l[1], px, pz); c[0] += l[2][0] * k; c[1] += l[2][1] * k; c[2] += l[2][2] * k; }
        }
        const o = ((f * h + cz * K + b) * w + cx * K + a); this.lmF[o * 3] = c[0] + fa * FIRE[0]; this.lmF[o * 3 + 1] = c[1] + fa * FIRE[1]; this.lmF[o * 3 + 2] = c[2] + fa * FIRE[2]; this.lmData[o * 4] = THREE.DataUtils.toHalfFloat(c[0]); this.lmData[o * 4 + 1] = THREE.DataUtils.toHalfFloat(c[1]); this.lmData[o * 4 + 2] = THREE.DataUtils.toHalfFloat(c[2]); this.lmData[o * 4 + 3] = THREE.DataUtils.toHalfFloat(fa);
      }
    }
    this.lmTex.needsUpdate = true;
  }
  tickLight(dt) { this._lt = (this._lt || 0) - dt; if (this.dirty && this._lt <= 0) { const q = this.dirty; this.dirty = null; this._lt = .25; const r = 5; this.bake(clamp(Math.floor(q[0] / C) - r, 0, this.W - 1), clamp(Math.floor(q[1] / C) - r, 0, this.H - 1), clamp(Math.floor(q[2] / C) + r, 0, this.W - 1), clamp(Math.floor(q[3] / C) + r, 0, this.H - 1)); return true; } return false; }
  lightAt(p) { const K = this.K, f = p.y > 3.1 ? 1 : 0, x = clamp(Math.floor(p.x / C * K), 0, this.W * K - 1), z = clamp(Math.floor(p.z / C * K), 0, this.H * K - 1), o = ((f * this.H * K + z) * this.W * K + x) * 3; return [this.lmF[o], this.lmF[o + 1], this.lmF[o + 2]]; }
  dispose() { this.scene.remove(this.group); this.group.traverse(o => { if (o.geometry) o.geometry.dispose(); }); this.lmTex.dispose(); }
}
World.GROUND = { kind: 'ground', pen: false, ref: null, on: true, y1: 0 };
