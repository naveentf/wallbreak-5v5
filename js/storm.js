// Weather. A storm at dusk (or snow in the mountains): rain, wet ground that mirrors the scene, fires, street lamps, lightning.
// It only changes what you see and hear, so each player can turn it off without affecting a match.
const WX = { wet: { value: 0 }, t: { value: 0 }, bolt: { value: 0 }, flick: { value: 1 }, roof: { value: null }, mir: { value: null }, mirM: { value: new THREE.Matrix4() }, mirOn: { value: 0 }, night: { value: 0 } };
const FIRE = [1.5, .52, .14];
const WX_PARS = `uniform sampler2D uRoof, uMir; uniform float uWet,uWT,uBolt,uFlick,uMirOn,uNight; uniform mat4 uMirM; uniform vec4 uLMS2;
float roofAt(vec2 p){ return texture2D(uRoof,clamp(p*uLMS2.xy,vec2(.001),vec2(.999))).r*12.; }`;
const wxUniforms = s => Object.assign(s.uniforms, { uWet: WX.wet, uWT: WX.t, uBolt: WX.bolt, uFlick: WX.flick, uRoof: WX.roof, uMir: WX.mir, uMirM: WX.mirM, uMirOn: WX.mirOn, uNight: WX.night, uLMS2: LMS });
const STORM_SKY = { img: 'storm', sunU: 0, sun: 0x9db6dc, sunI: .55, amb: [.17, .215, .3], fog: 0x1e2734, fogD: .0125, storm: 1, grade: [.17, .215, .3] };
const Storm = {
  on: false, black: null, next: 6,
  want() { return G.set.wx !== 'clear'; },
  skyFor(def) { return this.want() ? { ...def.sky, ...STORM_SKY, ...(def.storm || {}) } : def.sky; },
  init() {
    const px = new Uint8Array([0, 0, 0, 255]); this.black = new THREE.DataTexture(px, 1, 1); this.black.needsUpdate = true; WX.mir.value = this.black; WX.roof.value = this.black;
    const S = Engine.scene, tone = '\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n';
    // rain: short lines in a box that follows the camera. Drops under a roof are dropped.
    const N = 2600, g = new THREE.BufferGeometry(), P = new Float32Array(N * 6), E = new Float32Array(N * 2); for (let i = 0; i < N; i++) { const a = [Math.random(), Math.random(), Math.random()]; P.set(a, i * 6); P.set(a, i * 6 + 3); E[i * 2 + 1] = 1; } g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('end', new THREE.BufferAttribute(E, 1));
    const vs = snow => `attribute float end; varying float va; varying vec3 vc; uniform vec3 cam; uniform float h; ${LM_PARS}
void main(){ vec3 B=vec3(${snow ? '18.,9.,18.' : '20.,11.,20.'}); vec3 q=position*B; ${snow ? 'q+=vec3(uWT*1.1+sin(uWT*.7+position.y*40.)*.5,-uWT*(1.+position.x*.7),sin(uWT*.5+position.x*30.)*.6);' : 'q+=vec3(uWT*1.8,-uWT*(13.+position.x*4.),uWT*.7);'} q=mod(q-cam,B)-B*.5+cam+vec3(0.,1.5,0.);
 vWP=q; vWN=vec3(0.,1.,0.); float rf=roofAt(q.xz); vec3 L=lightGrid(q); float d=length(q-cam); ${snow ? '' : 'if(end>.5) q+=vec3(-.05,.42,-.02);'} vc=min(L*1.3+vec3(.05,.06,.08)+uBolt*.6,vec3(1.6)); va=${snow ? '.85' : '.2'}*smoothstep(.4,1.6,d)*(1.-smoothstep(6.,10.,d)); ${snow ? '' : 'va*=1.-end*.75;'}
 if(q.y<rf||q.y<0.) { gl_Position=vec4(2.,2.,2.,1.); return; } gl_Position=projectionMatrix*viewMatrix*vec4(q,1.); ${snow ? 'gl_PointSize=clamp(h*.017*(.5+position.z)/gl_Position.w,1.,13.);' : ''} }`;
    const U = () => { const s = { uniforms: { uLM: LM, uLMS: LMS, cam: { value: new THREE.Vector3() }, h: { value: 700 } } }; wxUniforms(s); return s.uniforms; };
    const mat = (snow) => new THREE.ShaderMaterial({ uniforms: U(), transparent: true, depthWrite: false, vertexShader: vs(snow), fragmentShader: `varying float va; varying vec3 vc; void main(){ float a=va; ${snow ? 'float r=length(gl_PointCoord-.5); a*=smoothstep(.5,.15,r);' : ''} gl_FragColor=vec4(vc,a);${tone}}` });
    this.rain = new THREE.LineSegments(g, mat(false)); this.snow = new THREE.Points(g, mat(true)); for (const m of [this.rain, this.snow]) { m.frustumCulled = false; m.renderOrder = 6; m.visible = false; S.add(m); }
    // drops bursting on open ground close by
    const K = 260, sg = new THREE.BufferGeometry(), sp = new Float32Array(K * 3); for (let i = 0; i < sp.length; i++) sp[i] = Math.random(); sg.setAttribute('position', new THREE.BufferAttribute(sp, 3));
    this.splash = new THREE.Points(sg, new THREE.ShaderMaterial({ uniforms: U(), transparent: true, depthWrite: false, vertexShader: `varying float va; varying vec3 vc; uniform vec3 cam; uniform float h; ${LM_PARS}
void main(){ float t=uWT*2.6+position.z*7., k=fract(t), n=floor(t); vec2 r=fract(sin(vec2(n*12.9+position.x*78.2,n*39.3+position.y*11.1))*43758.5); vec3 q=vec3(cam.x+(r.x-.5)*15.,.03+k*.05,cam.z+(r.y-.5)*15.); vWP=q; vWN=vec3(0.,1.,0.); vc=min(lightGrid(q)*1.5+.04+uBolt*.5,vec3(1.5)); va=(1.-k)*.55; if(roofAt(q.xz)>.5||cam.y>9.){ gl_Position=vec4(2.); return; } gl_Position=projectionMatrix*viewMatrix*vec4(q,1.); gl_PointSize=clamp(h*(.015+k*.05)/gl_Position.w,1.,40.); }`, fragmentShader: `varying float va; varying vec3 vc; void main(){ vec2 p=gl_PointCoord*2.-1.; p.y*=1.9; float r=length(p); float a=.6*va*smoothstep(1.,.8,r)*(.25+smoothstep(.45,.85,r)); gl_FragColor=vec4(vc,a);${tone}}` })); this.splash.frustumCulled = false; this.splash.renderOrder = 6; this.splash.visible = false; S.add(this.splash);
    // flames
    this.fireMat = new THREE.ShaderMaterial({ uniforms: { t: WX.t, fogK: { value: .012 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, vertexShader: `varying vec2 u; varying float s; varying float fd; void main(){ u=uv; vec4 o=modelMatrix*vec4(0.,0.,0.,1.); s=fract(o.x*.37+o.z*.71)*50.; vec3 f=cameraPosition-o.xyz; f.y=0.; f=normalize(f+vec3(1e-4)); vec3 r=normalize(cross(vec3(0.,1.,0.),f)); float sx=length(modelMatrix[0].xyz),sy=length(modelMatrix[1].xyz); vec3 p=o.xyz+r*position.x*sx+vec3(0.,(position.y+.5)*sy,0.)+f*.25*sx; fd=distance(p,cameraPosition); gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`,
      fragmentShader: `varying vec2 u; varying float s; varying float fd; uniform float t,fogK; float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5);} float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);} float fb(vec2 p){return n(p)*.5+n(p*2.1+3.)*.28+n(p*4.3+7.)*.15+n(p*8.7)*.07;}
void main(){ vec2 q=vec2(u.x*2.-1.,u.y); q.x+=(fb(vec2(q.x*1.5+s,q.y*2.-t*1.6))-.5)*.75*q.y; float w=mix(.95,.3,q.y); float f=fb(vec2(q.x*3.2+s,q.y*2.6-t*2.7)); float lick=fb(vec2(q.x*6.+s*2.,q.y*3.-t*4.)); float b=1.-smoothstep(w*.35,w,abs(q.x)); float a=b*smoothstep(q.y*1.05-.1,q.y*1.05+.32,f*1.25+lick*.25)*smoothstep(0.,.07,q.y)*smoothstep(1.,.75,q.y);
 vec3 c=mix(vec3(1.5,.2,.015),vec3(2.7,.85,.09),smoothstep(.2,.75,a)); c=mix(c,vec3(3.6,2.1,.55),smoothstep(.7,1.,a*(1.2-q.y))); gl_FragColor=vec4(c*a*exp(-fd*fogK*.7),1.);${tone}}` });
    this.flameG = new THREE.PlaneGeometry(1, 1);
    const cv = document.createElement('canvas'); cv.width = cv.height = 128; const x = cv.getContext('2d'), gr = x.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(.12, 'rgba(255,255,255,.45)'); gr.addColorStop(.4, 'rgba(255,255,255,.12)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = gr; x.fillRect(0, 0, 128, 128); this.halo = new THREE.CanvasTexture(cv);
    this.coneG = new THREE.CylinderGeometry(.12, 1.9, 3.7, 20, 1, true); this.coneG.translate(0, -1.85, 0); this.coneM = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { t: WX.t }, vertexShader: 'varying vec3 p; varying vec3 n; varying vec3 v; void main(){ p=position; n=normalize(normalMatrix*normal); vec4 m=modelViewMatrix*vec4(position,1.); v=normalize(-m.xyz); gl_Position=projectionMatrix*m; }', fragmentShader: `varying vec3 p; varying vec3 n; varying vec3 v; uniform float t; void main(){ float k=1.+p.y/3.7; float e=pow(abs(dot(n,v)),1.6); gl_FragColor=vec4(vec3(1.,.66,.3)*e*k*k*.34,1.);${tone}}` });
    // a lightning bolt far away
    this.boltG = new THREE.BufferGeometry(); this.boltG.setAttribute('position', new THREE.BufferAttribute(new Float32Array(26 * 18), 3)); this.boltM = new THREE.Mesh(this.boltG, new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 6, 9), fog: false, side: THREE.DoubleSide, transparent: true })); this.boltM.frustumCulled = false; this.boltM.visible = false; S.add(this.boltM);
    this.group = new THREE.Group(); S.add(this.group);
  },
  // ---- set up for a map, or after the setting changes
  apply(w) {
    const sky = w.sky = this.skyFor(w.def); this.on = !!sky.storm; this.w = w; this.isSnow = this.on && !!w.def.snow; WX.night.value = this.on ? 1 : 0; WX.wet.value = this.on && !w.def.snow ? 1 : 0; WX.bolt.value = 0;
    const W = w.W, H = w.H, d = new Uint8Array(W * H * 4); for (let i = 0; i < W * H; i++) { const r1 = w.room[1][i]; let h = r1 !== 0 ? 6.55 : w.canopy[i] ? 3.05 : 0; if (w.def.cover) h = Math.max(h, w.def.cover(w.cx(i), w.cz(i))); d[i * 4] = Math.round(h / 12 * 255); d[i * 4 + 3] = 255; } if (this.roofT) this.roofT.dispose(); this.roofT = new THREE.DataTexture(d, W, H); this.roofT.needsUpdate = true; WX.roof.value = this.roofT;
    this.group.clear(); this.fires = []; for (const l of w.glow) if (l.fire) this.fires.push(l);
    if (this.on) for (const l of w.glow) {
      if (l.fire) { l.m = []; for (const [dx, dz, w, h] of [[-.15, -.05, 1.9, 2.3], [.45, .35, 1.35, 1.6], [-.5, -.45, 1.3, 1.35]]) { const m = new THREE.Mesh(this.flameG, this.fireMat); m.position.set(l.x + dx * l.s, l.y - .12, l.z + dz * l.s); m.scale.set(l.s * w, l.s * h, 1); m.frustumCulled = false; m.renderOrder = 4; this.group.add(m); l.m.push(m); } this.halo2(l, l.x, l.y + .6, l.z, l.s * 7, [1, .42, .12], .5); }
      else if (l.car) { for (const p of l.pts) this.halo2(l, ...p, 1.5, [1, .85, .6], 1.6); }
      else { this.halo2(l, l.x, l.y, l.z, 5.5, [1, .62, .28], .6); this.halo2(l, l.x, l.y - .05, l.z, 1.1, [1, .8, .5], 3); const c = new THREE.Mesh(this.coneG, this.coneM); c.position.set(l.x, l.y - .06, l.z); c.renderOrder = 4; this.group.add(c); }
    }
  },
  halo2(l, x, y, z, s, c, k) { const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.halo, color: new THREE.Color(c[0] * k, c[1] * k, c[2] * k), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false })); m.position.set(x, y, z); m.scale.setScalar(s); m.renderOrder = 4; this.group.add(m); (l.m = l.m || []).push(m); },
  strike() {
    const c = Engine.cam.position, a = rand(TAU), r = rand(110, 170), X = c.x + Math.cos(a) * r, Z = c.z + Math.sin(a) * r, P = this.boltG.attributes.position, sx = -Math.sin(a), sz = Math.cos(a); let y = rand(75, 100), o = 0, k = 0; P.array.fill(0);
    for (let i = 0; i < 26; i++) { const o2 = o + rand(-7, 7), y2 = y - 4, w0 = .55 * (1 - i / 40), v = [X + sx * (o - w0), y, Z + sz * (o - w0), X + sx * (o + w0), y, Z + sz * (o + w0), X + sx * (o2 + w0), y2, Z + sz * (o2 + w0)]; P.array.set([...v, v[0], v[1], v[2], v[6], v[7], v[8], X + sx * (o2 - w0), y2, Z + sz * (o2 - w0)], k); k += 18; o = o2; y = y2; if (y < -2) break; }
    P.needsUpdate = true; this.bt = 0; this.pow = rand(.55, 1); const far = r / 340 + rand(.3, 1.4); this.thunderIn = far;
  },
  thunder(v) { const c = Snd.c; if (!c || c.state !== 'running') return; const o = Snd.dest(null, v * (this.inside ? .5 : 1)); if (!o) return; const t = c.currentTime; Snd.noise(o, t, .5, .5, 'lowpass', 900, 120); for (let i = 0; i < 4; i++) Snd.noise(o, t + .15 + i * rand(.3, .6), rand(1, 2.2), rand(.3, .7), 'lowpass', rand(120, 320), 40); },
  sound(dt) {
    const c = Snd.c; if (!c || c.state !== 'running' || !Snd.nb) return; if (!this.rs) { const s = c.createBufferSource(); s.buffer = Snd.nb; s.loop = true; const f = this.rf = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 3200; f.Q.value = .35; this.rg = c.createGain(); this.rg.gain.value = 0; s.connect(f); f.connect(this.rg); this.rg.connect(Snd.out); s.start(); this.rs = s; }
    const v = !this.on || !UI.inMatch ? 0 : this.isSnow ? .02 : this.inside ? .03 : .085; this.rg.gain.value = lerp(this.rg.gain.value, v, 1 - Math.exp(-3 * dt)); this.rf.frequency.value = lerp(this.rf.frequency.value, this.isSnow ? 500 : this.inside ? 700 : 3200, .05);
  },
  update(dt) {
    const w = this.w; if (!w) return; const c = Engine.cam.position, T = WX.t.value += dt; this.inside = w.inb(Math.floor(c.x / C), Math.floor(c.z / C)) && this.roofT.image.data[w.idx(Math.floor(c.x / C), Math.floor(c.z / C)) * 4] / 255 * 12 > c.y; this.sound(dt);
    const rain = this.on && !this.isSnow; this.rain.visible = rain; this.splash.visible = rain && Engine.quality !== 'low'; this.snow.visible = this.isSnow; for (const m of [this.rain, this.snow, this.splash]) { m.material.uniforms.cam.value.copy(c); m.material.uniforms.h.value = Engine.r.domElement.height; } this.rain.geometry.setDrawRange(0, Post.level > 1 ? 5200 : 3000);
    if (!this.on) { this.boltM.visible = false; return; }
    WX.flick.value = .82 + .13 * Math.sin(T * 11) * Math.sin(T * 7.3 + 1) + .1 * Math.sin(T * 23.7) + rand(.05);
    // fires smoke, spit sparks, and go out when what burns is destroyed
    for (const l of w.glow) { const on = !l.p || l.p.on; if (l.m && l.vis !== on) { l.vis = on; for (const m of l.m) m.visible = on; } if (!on || !l.fire) continue; l.e = (l.e || rand(.3)) - dt; if (l.e > 0 || Math.hypot(l.x - c.x, l.z - c.z) > 45) continue; l.e = Post.level ? .17 : .4; const s = l.s; Engine.smoke(l.x + rand(-.3, .3) * s, l.y + 1.5 * s, l.z + rand(-.3, .3) * s, { s0: .7 * s, s1: rand(2.4, 3.8) * s, a: .42, c: [.09, .08, .08], life: rand(2.6, 4), vx: .5, vy: rand(1.7, 2.4), vz: .2, drag: .25, lit: false }); if (Math.random() < .7) Engine.smoke(l.x + rand(-.5, .5) * s, l.y + rand(.5, 1.4) * s, l.z + rand(-.5, .5) * s, { s0: .05, s1: .02, a: 1, c: [6, 2.2, .5], life: rand(.8, 1.8), vx: rand(-.3, 1.2), vy: rand(1.5, 3.4), vz: rand(-.5, .8), drag: .3, lit: false }); }
    if (!this.isSnow) { this.next -= dt; if (this.next <= 0) { this.next = rand(11, 26); this.strike(); } }
    if (this.bt !== undefined && this.bt < .6) { this.bt += dt; const b = this.bt, e = (Math.exp(-b * 16) + .75 * Math.exp(-Math.abs(b - .17) * 26)) * this.pow; WX.bolt.value = e; this.boltM.visible = b < .26; this.boltM.material.opacity = Math.min(1, e * 2); } else { WX.bolt.value = 0; this.boltM.visible = false; }
    if (this.thunderIn > 0 && (this.thunderIn -= dt) <= 0) this.thunder(1.1 * this.pow);
  },
  // ---- the ground as a mirror: the scene drawn once more, small, from below
  mirror() {
    const cam = Engine.cam, r = Engine.r; WX.mirOn.value = 0; if (!Post.on || !this.w || cam.position.y < .05 || cam.position.y > 14) return; const s = r.getDrawingBufferSize(this._s || (this._s = new THREE.Vector2())), k = Post.level > 1 ? 2.5 : 4, w = Math.floor(s.x / k), h = Math.floor(s.y / k);
    if (!this.mrt || this.mrt.width !== w || this.mrt.height !== h) { if (this.mrt) this.mrt.dispose(); this.mrt = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }); this.vc = new THREE.PerspectiveCamera(); }
    cam.updateMatrixWorld(); const V = this.vc, e = cam.position, R = new THREE.Matrix4().extractRotation(cam.matrixWorld), look = new THREE.Vector3(0, 0, -1).applyMatrix4(R), up = new THREE.Vector3(0, 1, 0).applyMatrix4(R); V.position.set(e.x, -e.y, e.z); V.up.set(up.x, -up.y, up.z); V.lookAt(e.x + look.x, -e.y - look.y, e.z + look.z); V.updateMatrixWorld(); V.projectionMatrix.copy(cam.projectionMatrix); V.near = cam.near; V.far = cam.far;
    // near plane laid along the ground, so nothing below it is drawn
    const pl = new THREE.Plane().setFromNormalAndCoplanarPoint(new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, .015, 0)).applyMatrix4(V.matrixWorldInverse), cp = new THREE.Vector4(pl.normal.x, pl.normal.y, pl.normal.z, pl.constant), E = V.projectionMatrix.elements, q = new THREE.Vector4((Math.sign(cp.x) + E[8]) / E[0], (Math.sign(cp.y) + E[9]) / E[5], -1, (1 + E[10]) / E[14]); cp.multiplyScalar(2 / cp.dot(q)); E[2] = cp.x; E[6] = cp.y; E[10] = cp.z + 1; E[14] = cp.w; V.projectionMatrixInverse.copy(V.projectionMatrix).invert();
    WX.mirM.value.set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1).multiply(V.projectionMatrix).multiply(V.matrixWorldInverse); WX.mir.value = this.black; const vis = [this.rain.visible, this.splash.visible, this.snow.visible]; this.rain.visible = this.splash.visible = this.snow.visible = Engine.dec.visible = false; const sh = r.shadowMap.needsUpdate; r.shadowMap.needsUpdate = false; Engine.sky.position.copy(V.position);
    r.setRenderTarget(this.mrt); r.clear(); r.render(Engine.scene, V); r.shadowMap.needsUpdate = sh;[this.rain.visible, this.splash.visible, this.snow.visible] = vis; Engine.dec.visible = true; WX.mir.value = this.mrt.texture; WX.mirOn.value = 1;
  }
};
