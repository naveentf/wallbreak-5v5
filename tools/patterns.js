// The old generated patterns. tools/surfaces.py still uses a few of them and matches the photos to their average tone.
// Usage: node tools/patterns.js <output folder>
const TAU = Math.PI * 2, clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (a, b, t) => a + (b - a) * t;
function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const NS = 128, NT = new Float32Array(NS * NS);
{ const r = rng(7); for (let i = 0; i < NT.length; i++) NT[i] = r(); }
function vn(u, v, p) { // tileable value noise, period p
  const x = u * p, y = v * p, xi = Math.floor(x), yi = Math.floor(y); let fx = x - xi, fy = y - yi;
  fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
  const x0 = ((xi % p) + p) % p, x1 = (x0 + 1) % p, y0 = (((yi % p) + p) % p) * 1, y1 = (y0 + 1) % p, o = p * 13;
  const g = (a, b) => NT[((b + o) & 127) * NS + ((a + o * 3) & 127)];
  return lerp(lerp(g(x0, y0), g(x1, y0), fx), lerp(g(x0, y1), g(x1, y1), fx), fy);
}
const fbm = (u, v, p) => vn(u, v, p) * .5 + vn(u, v, p * 2) * .28 + vn(u, v, p * 4) * .22;
const hs = (a, b) => NT[((a * 17 + b * 57 + 31) & 127) * NS + ((a * 41 + b * 23 + 5) & 127)];

// each returns [r,g,b,height] in 0..1
const TEX = {
  plaster(u, v) { const n = fbm(u, v, 8), f = vn(u, v, 64); const c = .86 + n * .1 + f * .05; return [c, c, c * .985, .5 + f * .2 + n * .2]; },
  woodfloor(u, v) { const row = Math.floor(v * 8), off = hs(row, 3), k = u + off, col = Math.floor(k * 2), fx = k * 2 % 1, fy = v * 8 % 1; const g = vn(u * 1, v, 64) * .3 + vn(u, v * 8, 16) * .4; const t = .66 + hs(row, col & 1) * .3 + g * .22 - .12; const e = (fy < .035 || fx < .008) ? .45 : 1; return [t * e, t * .88 * e, t * .74 * e, e * .8 + g * .15]; },
  panel(u, v) { const n = 4, fx = u * n % 1, i = Math.floor(u * n), g = vn(u * 8, v, 8) * .4 + vn(u, v, 32) * .15; const t = .72 + hs(i, 9) * .12 + g * .2; const e = fx < .04 || fx > .96 ? .5 : 1; return [t * e, t * .91 * e, t * .8 * e, e * .8 + g * .1]; },
  brick(u, v) { const r = Math.floor(v * 16), o = r & 1 ? .5 : 0, x = u * 6 + o, i = Math.floor(x) % 6, fx = x % 1, fy = v * 16 % 1; const m = fx < .05 || fy < .13; const n = fbm(u, v, 16); if (m) { const c = .62 + n * .18; return [c, c * .97, c * .92, .15]; } const t = .55 + hs(i, r) * .3 + n * .25; return [t, t * .72, t * .62, .7 + n * .25]; },
  tile(u, v) { const fx = u * 4 % 1, fy = v * 4 % 1, m = fx < .035 || fy < .035; const n = vn(u, v, 16); if (m) return [.6, .6, .58, .1]; const t = .9 + hs(Math.floor(u * 4), Math.floor(v * 4)) * .07 + n * .03; return [t, t, t, .8]; },
  marble(u, v) { const x = Math.floor(u * 2), y = Math.floor(v * 2), fx = u * 2 % 1, fy = v * 2 % 1; const m = fx < .008 || fy < .008; const n = fbm(u, v, 6), w = Math.abs(Math.sin((n * 3 + vn(u, v, 4) * 2) * Math.PI)); let t = (x + y) & 1 ? .93 : .58; t += Math.pow(1 - w, 6) * ((x + y) & 1 ? -.22 : .2) + n * .05; if (m) t = .4; return [t, t * .985, t * .95, m ? .3 : .8]; },
  carpet(u, v) { const f = vn(u, v, 128), n = fbm(u, v, 8); const a = Math.abs((u * 3 % 1) - .5) + Math.abs((v * 3 % 1) - .5); const p = Math.abs(a - .36) < .035 ? .16 : 0; const t = .66 + f * .22 + n * .1 + p; return [t, t, t, f * .8]; },
  concrete(u, v) { const n = fbm(u, v, 6), f = vn(u, v, 100); const j = (u < .006 || v < .006) ? .7 : 1; const s = vn(u, v, 12) > .84 ? -.08 : 0; const t = (.68 + n * .28 + f * .07 + s) * j; return [t, t * .99, t * .965, .5 * j + f * .2]; },
  steel(u, v) { const fx = u * 2 % 1, fy = v * 3 % 1; const e = fx < .025 || fy < .035; const bx = Math.min(fx, 1 - fx), by = Math.min(fy, 1 - fy); const bolt = Math.hypot((bx - .08) * .75, (by - .12) * .55) < .02; const n = vn(u * 1, v, 64) * .08 + fbm(u, v, 8) * .22; const t = e ? .3 : bolt ? .85 : .56 + n; return [t, t * 1.01, t * 1.03, e ? .1 : bolt ? 1 : .6]; },
  plank(u, v) { const g = vn(u, v * 1, 32) * .3 + vn(u * 1, v * 8, 8) * .35 + vn(u, v, 100) * .15; const t = .62 + g * .45; return [t, t * .88, t * .74, .4 + g]; },
  snow(u, v) { const n = fbm(u, v, 5), f = vn(u, v, 120); const t = .86 + n * .11 + f * .04; return [t * .96, t * .985, t * 1.02, n * .8 + f * .2]; },
  grass(u, v) { const n = fbm(u, v, 6), f = vn(u, v, 120), h = vn(u, v, 50); const t = .4 + n * .3 + f * .28; return [t * .84, t * .87, t * .6 + h * .04, f]; },
  asphalt(u, v) { const f = vn(u, v, 128), n = fbm(u, v, 5); const t = .36 + f * .2 + n * .14; const c = Math.abs(vn(u, v, 7) - .5) < .012 ? .7 : 1; return [t * c, t * c, t * 1.03 * c, f * c]; },
  shingle(u, v) { const r = Math.floor(v * 10), x = u * 8 + (r & 1) * .5, fy = v * 10 % 1, fx = x % 1; const t = .5 + hs(Math.floor(x) % 8, r) * .28 + vn(u, v, 64) * .1; const e = fy < .12 || fx < .04 ? .55 : 1; return [t * e, t * e, t * e, 1 - fy]; },
  corrugated(u, v) { const s = Math.sin(u * TAU * 5), n = fbm(u, v, 8); const rust = clamp((vn(u, v, 9) * vn(u, v, 4) - .52) * 6, 0, .6); const t = .7 + s * .16 + n * .12; return [lerp(t, .5, rust), lerp(t, .28, rust), lerp(t, .16, rust), .5 + s * .5]; },
  fabric(u, v) { const w = (Math.sin(u * TAU * 40) * Math.sin(v * TAU * 40)) * .06, n = fbm(u, v, 6); const t = .8 + w + n * .12; return [t, t, t, .5 + w * 3]; },
  plain(u, v) { const t = .95 + vn(u, v, 24) * .05; return [t, t, t, .5]; },
  facade(u, v) { const x = Math.floor(u * 4), y = Math.floor(v * 4), fx = u * 4 % 1, fy = v * 4 % 1; const w = fx > .25 && fx < .75 && fy > .2 && fy < .8; const n = fbm(u, v, 12) * .12; if (w) { const l = hs(x + 3, y + 1); const t = l > .72 ? .8 : .22 + l * .14; return [t, t * .97, t * (l > .72 ? .7 : 1.15), .2]; } return [.68 + n, .66 + n, .62 + n, .6]; },
  wallpaper(u, v) { const s = (u * 6 % 1) < .5 ? .9 : .82, a = Math.hypot((u * 6 % 1) - .25, ((v * 6 % 1) - .5)) < .09 ? .08 : 0; const t = s + a + vn(u, v, 60) * .04; return [t, t, t * .98, .5]; },
  log(u, v) { const f = v * 5 % 1, i = Math.floor(v * 5), h = Math.sin(f * Math.PI), g = vn(u, v, 60) * .2 + vn(u, v * 1, 10) * .22; const t = (.42 + hs(i, 4) * .12 + g) * (.42 + h * .7); return [t * 1.05, t * .78, t * .54, h]; },
  stone(u, v) { const r = Math.floor(v * 5), o = r & 1 ? .5 : 0, x = u * 2.5 * .8 + o, i = Math.floor(x) % 2, fx = x % 1, fy = v * 5 % 1; const n = fbm(u, v, 10), f = vn(u, v, 90); const m = fx < .012 || fy < .035; const t = (.76 + hs(i, r) * .12 + n * .14 + f * .05) * (m ? .72 : 1); return [t, t * .985, t * .95, m ? .1 : .6 + f * .25]; },
  books(u, v) { const r = Math.floor(v * 3), fy = v * 3 % 1; if (fy < .09) return [.34, .22, .13, 1]; const x = u * 16, i = Math.floor(x), h = .62 + hs(i, r) * .32, fx = x % 1; if (fy > h) return [.1, .07, .05, 0]; const c = hs(i + 5, r + 2), e = fx < .1 ? .5 : 1; const P = [[.5, .16, .13], [.16, .27, .36], [.62, .5, .3], [.2, .32, .2], [.7, .66, .58], [.28, .16, .24]][Math.floor(c * 6)]; const b = Math.abs(fy - .3) < .02 ? 1.5 : 1; return [P[0] * e * b, P[1] * e * b, P[2] * e * b, .7]; },
  crate(u, v) { const b = Math.min(u, 1 - u, v, 1 - v), d = Math.abs(u - v); const p = TEX.plank(u, v); const s = (v * 6 % 1) < .05 ? .55 : 1; if (b < .1) return p.map((c, i) => i < 3 ? c * (b > .088 ? .5 : 1.12) : 1); if (d < .07) return p.map((c, i) => i < 3 ? c * (d > .06 ? .5 : 1.08) : .9); return [p[0] * .82 * s, p[1] * .82 * s, p[2] * .82 * s, .4 * s]; },
};

const fs = require('fs'), S = 512; for (const l in TEX) { const b = Buffer.alloc(S * S * 4); let o = 0; for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const c = TEX[l]((x + .5) / S, (y + .5) / S); for (let i = 0; i < 4; i++) b[o++] = clamp(c[i], 0, 1) * 255; } fs.writeFileSync(`${process.argv[2]}/proc_${l}.raw`, b); }
