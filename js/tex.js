// Procedural textures and the shared world material. Nothing is downloaded: every surface is generated here.
const TAU = Math.PI * 2;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
const rand = (a = 1, b) => b === undefined ? Math.random() * a : a + Math.random() * (b - a);
const pick = a => a[Math.floor(Math.random() * a.length)];
function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

const LAYERS = ['plaster', 'woodfloor', 'panel', 'brick', 'tile', 'marble', 'carpet', 'concrete', 'steel', 'plank', 'snow', 'grass', 'asphalt', 'shingle', 'corrugated', 'fabric', 'plain', 'facade', 'wallpaper', 'log', 'stone', 'books', 'crate'];
const L = Object.fromEntries(LAYERS.map((n, i) => [n, i]));
// metres covered by one repeat, and surface roughness
const LSCALE = [2.5, 2, 1.5, 1.6, 1.25, 2.5, 1.5, 3, 1.25, 1.2, 4, 3, 4, 2, 1.2, .8, 2, 8, 1.2, 1.6, 2, 1.2, 1.1];
const LROUGH = [.95, .45, .5, .95, .25, .18, 1, .85, .42, .9, .9, 1, .92, .9, .55, 1, .6, .5, .9, .8, .9, .8, .85];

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

const TSIZE = 256;
let texArray = null;
async function makeTextures(progress) {
  const S = TSIZE, n = LAYERS.length, data = new Uint8Array(S * S * 4 * n);
  for (let l = 0; l < n; l++) {
    const f = TEX[LAYERS[l]]; let o = l * S * S * 4;
    for (let y = 0; y < S; y++)for (let x = 0; x < S; x++) { const c = f((x + .5) / S, (y + .5) / S); data[o++] = clamp(c[0], 0, 1) * 255; data[o++] = clamp(c[1], 0, 1) * 255; data[o++] = clamp(c[2], 0, 1) * 255; data[o++] = clamp(c[3], 0, 1) * 255; }
    progress((l + 1) / n); await new Promise(r => setTimeout(r, 0));
  }
  const t = new THREE.DataArrayTexture(data, S, S, n);
  t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true;
  texArray = t;
}

// ---- lighting shared by every material: a baked light grid, one page per floor
const LM = { value: null }, LMS = { value: new THREE.Vector4(1, 1, 1, 1) }, LMX = { value: 1 };
const LM_PARS = `uniform sampler2D uLM; uniform vec4 uLMS; varying vec3 vWP; varying vec3 vWN;
vec3 lightGrid(vec3 p){ float fl=smoothstep(3.02,3.18,p.y); vec2 q=clamp(p.xz*uLMS.xy,vec2(.004),vec2(.996)); vec3 a=texture2D(uLM,vec2(q.x,q.y*.5)).rgb; vec3 b=texture2D(uLM,vec2(q.x,q.y*.5+.5)).rgb; return mix(a,b,fl);}`;
const LM_LIGHT = `#include <lights_fragment_maps>
{ vec3 wn=normalize(vWN); vec3 g=lightGrid(vWP+wn*OFFS); float hy=mod(vWP.y,3.2); float ao=1.;
#ifdef WORLD
 ao=mix(.62,1.,smoothstep(0.,.45,hy)); ao*=mix(.75,1.,smoothstep(0.,.35,3.0-hy)); if(abs(wn.y)>.5) ao=1.; if(vWP.y>6.4) ao=1.;
#endif
 irradiance += g*3.14159*ao*(.82+.18*wn.y)*(.93+.07*wn.x); }`;
function patchLight(m, off = '.12') {
  m.onBeforeCompile = s => {
    s.uniforms.uLM = LM; s.uniforms.uLMS = LMS;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP; varying vec3 vWN;').replace('#include <project_vertex>', `#include <project_vertex>
 vec4 wp_=vec4(transformed,1.);
 #ifdef USE_INSTANCING
 wp_=instanceMatrix*wp_;
 #endif
 vWP=(modelMatrix*wp_).xyz; vWN=mat3(modelMatrix)*objectNormal;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n#define OFFS ' + off + '\n' + LM_PARS).replace('#include <lights_fragment_maps>', LM_LIGHT);
  };
  m.customProgramCacheKey = () => 'lm' + off; return m;
}
const flArr = a => a.map(v => v.toFixed(3)).join(',');
function makeWorldMaterial(inst) {
  const m = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0 });
  m.onBeforeCompile = s => {
    s.uniforms.uLM = LM; s.uniforms.uLMS = LMS; s.uniforms.uTex = { value: texArray };
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
 varying vec3 vWP; varying vec3 vWN; varying vec4 vTint; flat varying float vLayer;
 ${inst ? 'attribute vec4 iA; attribute vec4 iB; attribute float iAx;' : 'attribute vec4 aTint; attribute float aLayer;'}`).replace('#include <project_vertex>', `#include <project_vertex>
 vec4 wp_=vec4(transformed,1.);
 #ifdef USE_INSTANCING
 wp_=instanceMatrix*wp_;
 #endif
 vWP=(modelMatrix*wp_).xyz; vWN=objectNormal;
 ${inst ? `float sd= iAx<.5?objectNormal.x: iAx<1.5?objectNormal.z:objectNormal.y; if(sd>.5){vTint=vec4(iA.rgb,0.);vLayer=iA.a;} else if(sd<-.5){vTint=vec4(iB.rgb,0.);vLayer=iB.a;} else {vTint=vec4(.62,.5,.38,0.);vLayer=${L.plank}.;}` : 'vTint=aTint; vLayer=aLayer;'}`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
 #define WORLD
 #define OFFS .3
 precision highp sampler2DArray; uniform sampler2DArray uTex; varying vec4 vTint; flat varying float vLayer;
 const float LSC[${LAYERS.length}]=float[](${flArr(LSCALE)}); const float LRO[${LAYERS.length}]=float[](${flArr(LROUGH)});
 ${LM_PARS}`)
      .replace('#include <map_fragment>', `int li=int(vLayer+.5); vec3 an=abs(vWN); vec2 wuv=(an.x>.5?vWP.zy:an.z>.5?vWP.xy:vWP.xz)/LSC[li];
 vec4 tx=texture(uTex,vec3(wuv,float(li))); vec3 tc=pow(tx.rgb,vec3(2.2)); diffuseColor.rgb=tc*vTint.rgb;
 if(li==${L.snow}||li==${L.grass}||li==${L.asphalt}){ float big=texture(uTex,vec3(wuv*.13,${L.plaster}.)).a; diffuseColor.rgb*=.72+big*.5; }`)
      .replace('#include <roughnessmap_fragment>', `float roughnessFactor=LRO[li]; if(an.y>.5&&li==${L.asphalt}) roughnessFactor*=.6+.4*tx.a;`)
      .replace('#include <normal_fragment_maps>', `{ vec2 dx=dFdx(wuv),dy=dFdy(wuv); float h0=tx.a; vec2 dH=vec2(texture(uTex,vec3(wuv+dx,float(li))).a-h0,texture(uTex,vec3(wuv+dy,float(li))).a-h0)*.012;
 vec3 sx=dFdx(-vViewPosition),sy=dFdy(-vViewPosition); vec3 R1=cross(sy,normal),R2=cross(normal,sx); float det=dot(sx,R1)*faceDirection; vec3 gr=sign(det)*(dH.x*R1+dH.y*R2); vec3 nn=abs(det)*normal-gr; if(dot(nn,nn)>1e-12) normal=normalize(nn); }`)
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance+=vTint.rgb*vTint.a;')
      .replace('#include <lights_fragment_maps>', LM_LIGHT);
  };
  m.customProgramCacheKey = () => 'world' + inst; return m;
}

// ---- geometry batching. Colours are 0xRRGGBB, converted to linear.
const _col = new THREE.Color();
const lin = h => { _col.setHex(h); return [_col.r, _col.g, _col.b]; };
class Batch { // static world geometry with a texture layer and tint for each vertex
  constructor() { this.p = []; this.n = []; this.t = []; this.l = []; }
  quad(a, b, c, d, n, layer, tint, em = 0) { for (const v of [a, b, c, a, c, d]) { this.p.push(v[0], v[1], v[2]); this.n.push(n[0], n[1], n[2]); this.t.push(tint[0], tint[1], tint[2], em); this.l.push(layer); } }
  // faces: optional function(axis 0..5) returning [layer,tint] or null to skip. axis order +x -x +y -y +z -z
  box(x0, y0, z0, x1, y1, z1, layer, hex, em = 0, faces) {
    const t = typeof hex === 'number' ? lin(hex) : hex; const F = [[[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [1, 0, 0]], [[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [-1, 0, 0]], [[x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], [0, 1, 0]], [[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [0, -1, 0]], [[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [0, 0, 1]], [[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [0, 0, -1]]];
    F.forEach((f, i) => { let s = [layer, t]; if (faces) { s = faces(i); if (s === null) return; if (!s) s = [layer, t]; } this.quad(f[0], f[1], f[2], f[3], f[4], s[0], s[1], em); });
  }
  geo(g, mat4, layer, hex, em = 0) { const q = g.index ? g.toNonIndexed() : g.clone(); q.applyMatrix4(mat4); const t = lin(hex), P = q.attributes.position.array, N = q.attributes.normal.array; for (let i = 0; i < P.length; i++) { this.p.push(P[i]); this.n.push(N[i]); } for (let i = 0; i < P.length / 3; i++) { this.t.push(t[0], t[1], t[2], em); this.l.push(layer); } }
  cyl(x, y0, y1, z, r0, r1, layer, hex, seg = 10, em = 0) { const g = new THREE.CylinderGeometry(r1, r0, y1 - y0, seg); this.geo(g, new THREE.Matrix4().makeTranslation(x, (y0 + y1) / 2, z), layer, hex, em); }
  mesh(mat) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('aTint', new THREE.Float32BufferAttribute(this.t, 4)); g.setAttribute('aLayer', new THREE.Float32BufferAttribute(this.l, 1)); const m = new THREE.Mesh(g, mat); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; return m; }
}
class Geo { // small coloured models (guns, people, gadgets)
  constructor() { this.p = []; this.n = []; this.c = []; }
  add(g, hex, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) { const q = g.index ? g.toNonIndexed() : g.clone(); q.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(1, 1, 1))); const c = lin(hex), P = q.attributes.position.array, N = q.attributes.normal.array; for (let i = 0; i < P.length; i++) { this.p.push(P[i]); this.n.push(N[i]); } for (let i = 0; i < P.length / 3; i++)this.c.push(c[0], c[1], c[2]); return this; }
  box(w, h, d, hex, x, y, z, rx, ry, rz) { return this.add(new THREE.BoxGeometry(w, h, d), hex, x, y, z, rx, ry, rz); }
  cyl(r0, r1, h, hex, x, y, z, rx, ry, rz, s = 10) { return this.add(new THREE.CylinderGeometry(r0, r1, h, s), hex, x, y, z, rx, ry, rz); }
  cap(r, h, hex, x, y, z, rx, ry, rz) { return this.add(new THREE.CapsuleGeometry(r, h, 4, 9), hex, x, y, z, rx, ry, rz); }
  sph(r, hex, x, y, z) { return this.add(new THREE.SphereGeometry(r, 12, 9), hex, x, y, z); }
  limb(a, b, r0, r1, hex) { const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A), l = d.length(); const g = new THREE.CylinderGeometry(r1, r0, l, 9); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize())); const m = A.add(B).multiplyScalar(.5); this.add(g, hex, m.x, m.y, m.z); this.sph(r0, hex, ...a); this.sph(r1, hex, ...b); return this; }
  build() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); return g; }
}
