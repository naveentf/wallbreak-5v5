// Surfaces and the shared world material. The photos come from assets/, built by tools/surfaces.py from CC0 scans.
const TAU = Math.PI * 2;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
const rand = (a = 1, b) => b === undefined ? Math.random() * a : a + Math.random() * (b - a);
const pick = a => a[Math.floor(Math.random() * a.length)];
function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

const LAYERS = ['plaster', 'woodfloor', 'panel', 'brick', 'tile', 'marble', 'carpet', 'concrete', 'steel', 'plank', 'snow', 'grass', 'asphalt', 'shingle', 'corrugated', 'fabric', 'plain', 'facade', 'wallpaper', 'log', 'stone', 'books', 'crate', 'rock', 'dirt'];
const L = Object.fromEntries(LAYERS.map((n, i) => [n, i]));
// metres covered by one repeat
const LSCALE = [2.6, 2.2, 2.4, 1.7, 2, 2.4, 1.6, 3, 1.8, 1.5, 3, 3, 3, 2.2, 2.2, .7, 1.4, 14, 1.2, 1.8, 2.6, 1.2, 1.1, 2.6, 3];

// a fixed table of random numbers; bots use it to vary their routes
const NS = 128, NT = new Float32Array(NS * NS);
{ const r = rng(7); for (let i = 0; i < NT.length; i++) NT[i] = r(); }
const hs = (a, b) => NT[((a * 17 + b * 57 + 31) & 127) * NS + ((a * 41 + b * 23 + 5) & 127)];
let texArray = null, texDetail = null, skyTex = {};
const picture = (src, tries = 3) => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => tries > 1 ? setTimeout(() => picture(src, tries - 1).then(ok, no), 600) : no(new Error('Could not load ' + src)); i.src = src + '?v=8'; });
async function makeTextures(progress, base = '') {
  let got = 0; const step = async p => { const r = await p; progress(++got / 7); return r; }; const small = matchMedia('(pointer: coarse)').matches, S = small ? 256 : 512, n = LAYERS.length;
  const [c, d, ...sky] = await Promise.all(['surf_c', 'surf_n', 'sky_day', 'sky_dusk', 'sky_mountain', 'sky_storm'].map(f => step(picture(base + 'assets/' + f + '.webp'))));
  const cut = im => { const cv = document.createElement('canvas'); cv.width = cv.height = S; const x = cv.getContext('2d', { willReadFrequently: true }), out = new Uint8Array(S * S * 4 * n), q = im.width / 5; for (let i = 0; i < n; i++) { x.setTransform(1, 0, 0, -1, 0, S); x.drawImage(im, i % 5 * q, Math.floor(i / 5) * q, q, q, 0, 0, S, S); out.set(x.getImageData(0, 0, S, S).data, i * S * S * 4); } const t = new THREE.DataArrayTexture(out, S, S, n); t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = small ? 2 : 8; t.needsUpdate = true; return t; };
  texArray = cut(c); texArray.colorSpace = THREE.SRGBColorSpace; await new Promise(r => setTimeout(r)); texDetail = cut(d); ['day', 'dusk', 'mountain', 'storm'].forEach((k, i) => { const t = skyTex[k] = new THREE.Texture(sky[i]); t.wrapS = THREE.RepeatWrapping; t.minFilter = THREE.LinearFilter; t.generateMipmaps = false; t.needsUpdate = true; }); progress(1);
}

// ---- lighting shared by every material: a baked light grid, one page per floor
const LM = { value: null }, LMS = { value: new THREE.Vector4(1, 1, 1, 1) }, LMX = { value: 1 };
const LM_PARS = `uniform sampler2D uLM; uniform vec4 uLMS; varying vec3 vWP; varying vec3 vWN;
${WX_PARS}
vec3 lightGrid(vec3 p){ float fl=smoothstep(3.02,3.18,p.y); vec2 q=clamp(p.xz*uLMS.xy,vec2(.004),vec2(.996)); vec4 a=texture2D(uLM,vec2(q.x,q.y*.5)); vec4 b=texture2D(uLM,vec2(q.x,q.y*.5+.5)); a=mix(a,b,fl); return a.rgb+vec3(${FIRE.join()})*(a.a*uFlick);}`;
const LM_LIGHT = `#include <lights_fragment_maps>
{ vec3 wn=normalize(vWN); vec3 g=lightGrid(vWP+wn*OFFS); float hy=mod(vWP.y,3.2); float ao=1.;
#ifdef WORLD
 ao=mix(.76,1.,smoothstep(0.,.45,hy)); ao*=mix(.86,1.,smoothstep(0.,.35,3.0-hy)); if(abs(wn.y)>.5) ao=1.; if(vWP.y>6.4) ao=1.;
#endif
 if(uBolt>.01&&roofAt(vWP.xz+wn.xz*.7)<vWP.y+.1) g+=vec3(.9,1.1,1.5)*uBolt*(.55+.45*wn.y);
 irradiance += g*3.14159*ao*(.82+.18*wn.y)*(.93+.07*wn.x); }`;
function patchLight(m, off = '.12') {
  m.onBeforeCompile = s => {
    s.uniforms.uLM = LM; s.uniforms.uLMS = LMS; wxUniforms(s);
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
    s.uniforms.uLM = LM; s.uniforms.uLMS = LMS; wxUniforms(s); s.uniforms.uTex = { value: texArray }; s.uniforms.uTexN = { value: texDetail };
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
 varying vec3 vWP; varying vec3 vWN; varying vec4 vTint; flat varying float vLayer;
 ${inst ? 'attribute vec4 iA; attribute vec4 iB; attribute float iAx;' : 'attribute vec4 aTint; attribute float aLayer;'}`).replace('#include <project_vertex>', `#include <project_vertex>
 vec4 wp_=vec4(transformed,1.);
 #ifdef USE_INSTANCING
 wp_=instanceMatrix*wp_;
 #endif
 vWP=(modelMatrix*wp_).xyz; vWN=objectNormal;
 ${inst ? `float sd= iAx<.5?objectNormal.x: iAx<1.5?objectNormal.z:objectNormal.y; if(sd>.5){vTint=vec4(iA.rgb,0.);vLayer=iA.a;} else if(sd<-.5){vTint=vec4(iB.rgb,0.);vLayer=iB.a;} else if(iAx>1.5){vTint=vec4(.5,.47,.42,0.);vLayer=${L.concrete}.;} else {vTint=vec4(.62,.5,.38,0.);vLayer=${L.plank}.;} if(abs(sd)<.5) gl_Position=projectionMatrix*vec4(mvPosition.xyz+normalize(mvPosition.xyz)*.025,1.); /* cut edges sit a touch deeper, so no seams show between whole pieces */` : 'vTint=aTint; vLayer=aLayer;'}`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
 #define WORLD
 #define OFFS .3
 precision highp sampler2DArray; uniform sampler2DArray uTex, uTexN; varying vec4 vTint; flat varying float vLayer;
 const float LSC[${LAYERS.length}]=float[](${flArr(LSCALE)});
 ${LM_PARS}
vec2 ripple(vec2 p){ vec2 c=floor(p),f=fract(p)-.5; float h=fract(sin(dot(c,vec2(127.1,311.7)))*43758.5),t=fract(uWT*.9+h); vec2 o=(vec2(fract(h*17.),fract(h*31.))-.5)*.5; f-=o; float d=length(f),w=sin((d-t*.5)*46.)*smoothstep(.09,.0,abs(d-t*.5))*(1.-t); return d>.001?f/d*w:vec2(0.); }`)
      .replace('#include <map_fragment>', `int li=int(vLayer+.5); vec3 an=abs(vWN); vec2 wuv=(an.x>.5&&an.x>=an.z?vWP.zy:an.y>.707?vWP.xz:an.z>.3?vWP.xy:vWP.xz)/LSC[li];
 vec3 tc=texture(uTex,vec3(wuv,float(li))).rgb; vec3 td=texture(uTexN,vec3(wuv,float(li))).rgb;
 if(li==${L.snow}||li==${L.grass}||li==${L.asphalt}||li==${L.dirt}||li==${L.rock}){ vec3 t2=texture(uTex,vec3(wuv.yx*.31+.37,float(li))).rgb; tc=mix(tc,t2,mix(.42,.8,smoothstep(12.,70.,distance(vWP,cameraPosition)))); }
 float big=dot(texture(uTex,vec3(vWP.xz*.043+vWP.y*vec2(.05,.031),${L.concrete}.)).rgb,vec3(.8)); tc*=mix(1.,clamp(big*.95,.55,1.3),li==${L.plain}||li==${L.books}?.15:.55); diffuseColor.rgb=tc*vTint.rgb;
 float wetK=0.,pud=0.; if(uWet>0.){ float up=smoothstep(.6,.9,vWN.y); vec2 off=vWN.xz*.7; if(roofAt(vWP.xz+off)<vWP.y+.1){ wetK=mix(.45,1.,up); if(up>0.&&li!=${L.grass}){ float n1=dot(texture(uTex,vec3(vWP.xz*.031+.2,${L.concrete}.)).rgb,vec3(.8)),n2=dot(texture(uTex,vec3(vWP.zx*.011,${L.dirt}.)).rgb,vec3(1.)); pud=up*smoothstep(.62,.8,n1*.55+n2*.9-dot(tc,vec3(.2))); } } diffuseColor.rgb*=mix(1.,.5,wetK*(1.-.3*step(.5,float(li==${L.grass})))); diffuseColor.rgb*=mix(1.,.55,pud); }`)
      .replace('#include <roughnessmap_fragment>', `float roughnessFactor=clamp(td.b*mix(1.08,.9,big),.12,1.); roughnessFactor=mix(roughnessFactor,roughnessFactor*(li==${L.grass}?.8:.42),wetK); roughnessFactor=mix(roughnessFactor,.06,pud);`)
      .replace('#include <normal_fragment_maps>', `{ vec2 nm=(td.rg*2.-1.)*1.25*(1.-pud*.92); if(pud>.05&&distance(vWP,cameraPosition)<16.) nm+=(ripple(vWP.xz*2.2)+ripple(vWP.zx*3.1+4.))*pud*.35; vec3 T,B; if(an.x>.5&&an.x>=an.z){T=vec3(0.,0.,1.);B=vec3(0.,1.,0.);} else if(an.y>.707||an.z<=.3){T=vec3(1.,0.,0.);B=vec3(0.,0.,1.);} else {T=vec3(1.,0.,0.);B=vec3(0.,1.,0.);} normal=normalize((viewMatrix*vec4(normalize(vWN)+T*nm.x+B*nm.y,0.)).xyz); }`)
      .replace('#include <emissivemap_fragment>', `totalEmissiveRadiance+=vTint.rgb*vTint.a;
 if(uNight>.5&&li==${L.facade}&&an.y<.5){ vec2 wc=floor(wuv*vec2(7.,5.)); float hh=fract(sin(dot(wc+floor(vWP.xz*.03),vec2(41.3,289.1)))*4375.5); totalEmissiveRadiance+=vec3(1.5,.85,.35)*step(.76,hh)*smoothstep(.2,.05,dot(tc,vec3(.33)))*(.4+hh*.5); }
 if(uMirOn>.5&&vWN.y>.9&&vWP.y<.06){ vec3 wN=inverseTransformDirection(normal,viewMatrix),V=normalize(cameraPosition-vWP); float gl=1.-roughnessFactor,k=max(wetK,smoothstep(.55,.85,gl)*.8); if(k>.05){ vec4 m=uMirM*vec4(vWP.x,.0,vWP.z,1.); vec2 mu=m.xy/m.w+(wN.xz-vWN.xz*.0)*vec2(.09,.05); float fr=.05+.95*pow(1.-max(dot(vWN,V),0.),4.); vec3 rf=min(textureLod(uMir,mu,mix(4.2,.4,smoothstep(.45,.95,gl))).rgb,vec3(9.)); totalEmissiveRadiance+=rf*k*mix(fr*.55,min(1.,fr*1.25+.05),pud)*mix(.55,1.,gl); } }`)
      .replace('#include <lights_fragment_maps>', LM_LIGHT + `
{ float gl=1.-roughnessFactor; if(gl>.45&&vWP.y<6.4&&wetK<.1&&(uMirOn<.5||vWP.y>.06||vWN.y<.9)){ vec3 V=normalize(cameraPosition-vWP),N=inverseTransformDirection(normal,viewMatrix),R=reflect(-V,N); float F=.04+.5*gl*pow(1.-max(dot(N,V),0.),5.); radiance+=min(lightGrid(vWP+R*1.6),vec3(1.2))*smoothstep(.45,.8,gl)*F*5.; } }`);
  };
  m.customProgramCacheKey = () => 'world' + inst; return m;
}

// ---- geometry batching. Colours are 0xRRGGBB, converted to linear.
const _col = new THREE.Color();
const lin = h => { _col.setHex(h); return [_col.r, _col.g, _col.b]; };
// ---- natural shapes
const hash3 = (x, y, z) => { const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return s - Math.floor(s); };
function noise3(x, y, z) { const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z), f = t => t * t * (3 - 2 * t), u = f(x - X), v = f(y - Y), w = f(z - Z), h = (a, b, c) => hash3(X + a, Y + b, Z + c); return lerp(lerp(lerp(h(0, 0, 0), h(1, 0, 0), u), lerp(h(0, 1, 0), h(1, 1, 0), u), v), lerp(lerp(h(0, 0, 1), h(1, 0, 1), u), lerp(h(0, 1, 1), h(1, 1, 1), u), v), w); }
function boulder(seed) { const g = new THREE.IcosahedronGeometry(1, 3), P = g.attributes.position, n = []; for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i), q = .74 + noise3(x * 1.3 + seed, y * 1.3, z * 1.3) * .42 + Math.abs(noise3(x * 3 + seed, y * 3, z * 3) - .5) * .34 + noise3(x * 8, y * 8 + seed, z * 8) * .07; P.setXYZ(i, x * q, y * q, z * q); } g.computeVertexNormals(); // shared corners get one normal, so the stone looks weathered and not cut
  const sum = {}, key = i => [P.getX(i), P.getY(i), P.getZ(i)].map(v => v.toFixed(3)).join(), N = g.attributes.normal; for (let i = 0; i < P.count; i++) { const s = sum[key(i)] || (sum[key(i)] = [0, 0, 0]); s[0] += N.getX(i); s[1] += N.getY(i); s[2] += N.getZ(i); } for (let i = 0; i < P.count; i++) { const s = sum[key(i)], l = Math.hypot(...s) || 1; N.setXYZ(i, s[0] / l, s[1] / l, s[2] / l); } return g; }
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
  // a crown of single leaves facing outward around a centre; the shading follows the crown, not each leaf
  leaf(p, out, dir, len, wid, layer, tint, n) { const O = new THREE.Vector3(...out).normalize(), D = new THREE.Vector3(...dir).normalize(), S = D.clone().cross(O).normalize(), P = (a, b, c) => [p[0] + D.x * a + S.x * b + O.x * c, p[1] + D.y * a + S.y * b + O.y * c, p[2] + D.z * a + S.z * b + O.z * c]; this.quad(P(0, 0, 0), P(len * .45, wid, len * .06), P(len, 0, -len * .12), P(len * .45, -wid, len * .06), n || [O.x, O.y, O.z], layer, tint); }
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
