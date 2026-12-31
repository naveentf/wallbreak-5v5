// Packs the guns into one small file, with a light version of each for guns seen in other players' hands.
// Usage: node tools/guns.js <work folder>   (needs the npm package meshoptimizer in that folder)
const fs = require('fs'), path = require('path'), W = path.resolve(process.argv[2]);
(async () => {
  const { MeshoptSimplifier: S } = await import(require.resolve('meshoptimizer', { paths: [W] })); await S.ready; const rd = (k, e, T) => { const b = fs.readFileSync(`${W}/${k}.${e}`); return new T(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)); };
  const head = {}, parts = []; let off = 0; const put = a => { const b = Buffer.from(a.buffer, a.byteOffset, a.byteLength), o = off; parts.push(b, Buffer.alloc((4 - b.length % 4) % 4)); off += b.length + (4 - b.length % 4) % 4; return o; };
  for (const k of ['rifle', 'smg', 'shotgun', 'sniper', 'pistol']) {
    let p = rd(k, 'p', Float32Array), n = rd(k, 'n', Float32Array), t = rd(k, 't', Float32Array), i = rd(k, 'i', Uint32Array), g = rd(k, 'g', Uint32Array);
    { const [q, e] = S.simplify(i, p, 3, Math.min(i.length, 9000 * 3), .0009, []); const m = new Map(), u = [], f = a => a.map(v => { if (!m.has(v)) { m.set(v, u.length); u.push(v); } return m.get(v); }), P = (A, c) => { const o = new Float32Array(u.length * c); u.forEach((v, z) => { for (let y = 0; y < c; y++) o[z * c + y] = A[v * c + y]; }); return o; }; const from = i.length / 3; i = f(q); g = f(g); p = P(p, 3); n = P(n, 3); t = P(t, 2); console.log(k, from, '->', i.length / 3, 'triangles, off by', e.toFixed(5)); } // drop what the eye cannot see
    const V = p.length / 3;
    const lo = [9, 9, 9], hi = [-9, -9, -9]; p.forEach((v, q) => { lo[q % 3] = Math.min(lo[q % 3], v); hi[q % 3] = Math.max(hi[q % 3], v); }); const sz = Math.max(...hi.map((v, q) => v - lo[q])); const P = new Uint16Array(V * 4), N = new Int8Array(V * 4), T = new Uint16Array(V * 2); for (let v = 0; v < V; v++) { for (let q = 0; q < 3; q++) { P[v * 4 + q] = Math.round((p[v * 3 + q] - lo[q]) / sz * 65535); N[v * 4 + q] = Math.round(n[v * 3 + q] * 127); } T[v * 2] = Math.round(t[v * 2] * 65535); T[v * 2 + 1] = Math.round(t[v * 2 + 1] * 65535); }
    const want = k === 'pistol' ? 900 : 2200; const s = S.simplifySloppy ? S.simplify(i, p, 3, want * 3, .02, ['Permissive', 'Prune']) : null; let [l, err] = s; console.log(k, V, 'corners', i.length / 3, 'triangles, light', l.length / 3, 'error', err.toFixed(4));
    // the light version keeps only the corners it uses
    const map = new Map(), use = []; const l2 = new Uint16Array(l.length); l.forEach((v, q) => { if (!map.has(v)) { map.set(v, use.length); use.push(v); } l2[q] = map.get(v); }); const pick = (A, c, X) => { const o = new X(use.length * c); use.forEach((v, q) => { for (let e = 0; e < c; e++) o[q * c + e] = A[v * c + e]; }); return o; };
    head[k] = { lo, sz, v: V, p: put(P), n: put(N), t: put(T), i: put(new Uint16Array(i)), ni: i.length, g: put(new Uint16Array(g)), ng: g.length, L: { v: use.length, p: put(pick(P, 4, Uint16Array)), n: put(pick(N, 4, Int8Array)), t: put(pick(T, 2, Uint16Array)), i: put(l2), ni: l2.length } };
  }
  let j = JSON.stringify(head); while ((j.length + 4) % 4) j += ' '; const h = Buffer.alloc(4); h.writeUInt32LE(j.length); fs.writeFileSync('assets/guns.bin', Buffer.concat([h, Buffer.from(j), ...parts])); console.log(fs.statSync('assets/guns.bin').size, 'bytes');
})();
