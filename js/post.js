// The finishing pass: contact shadows (ambient occlusion), glow around bright light, film-style colour and sharpening.
// Level 2 has everything, 1 leaves out contact shadows, 0 draws straight to the screen for weak graphics cards.
const Post = {
  level: 2, ok: false,
  init(r) {
    this.r = r; this.gl = r.getContext(); if (!r.capabilities.isWebGL2 || !(r.extensions.has('EXT_color_buffer_float') || r.extensions.has('EXT_color_buffer_half_float'))) return; this.ok = true; this.size = new THREE.Vector2();
    this.scene = new THREE.Scene(); this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); this.quad.frustumCulled = false; this.scene.add(this.quad);
    const V = 'varying vec2 u; void main(){ u=uv; gl_Position=vec4(position.xy,0.,1.); }', mk = (f, U) => new THREE.ShaderMaterial({ vertexShader: V, fragmentShader: 'varying vec2 u;\n' + f, uniforms: Object.fromEntries(Object.entries(U).map(([k, v]) => [k, { value: v }])), depthTest: false, depthWrite: false, toneMapped: false });
    this.ao = mk(`uniform sampler2D tD; uniform vec2 px; uniform vec4 pr; // pr: near, far, tan(fov/2)*aspect, tan(fov/2)
float dep(vec2 q){ float z=texture2D(tD,q).x; return pr.x*pr.y/(pr.y-z*(pr.y-pr.x)); }
vec3 at(vec2 q){ float d=dep(q); return vec3((q*2.-1.)*pr.zw*d,-d); }
void main(){ float raw=texture2D(tD,u).x; float d=dep(u); if(d>60.||raw<.021){ gl_FragColor=vec4(1.,min(d,60.)/60.,0.,1.); return; } vec3 p=at(u);
 vec3 r=at(u+vec2(px.x,0.))-p,l=p-at(u-vec2(px.x,0.)),t=at(u+vec2(0.,px.y))-p,b=p-at(u-vec2(0.,px.y)); vec3 n=normalize(cross(abs(r.z)<abs(l.z)?r:l,abs(t.z)<abs(b.z)?t:b));
 float R=clamp(.42/d/pr.w*.5,px.y*3.,.11); vec2 g=floor(u/px); float a=mod(g.x*.7548776+g.y*.5698403,1.)*6.2832,o=0.; for(int i=0;i<9;i++){ float k=(float(i)+.6)/9.; vec2 q=u+vec2(cos(a),sin(a)*pr.z/pr.w)*vec2(pr.w/pr.z,1.)*vec2(1.,pr.w/pr.z)*R*k; vec3 v=at(q)-p; float m=dot(v,v); float s=max(0.,dot(v,n)-.012-d*.0015)/(m+.012); o+=s*smoothstep(.55,.12,sqrt(m)); a+=2.39996; }
 gl_FragColor=vec4(clamp(1.-o*.105,0.,1.),d/60.,0.,1.); }`, { tD: null, px: new THREE.Vector2(), pr: new THREE.Vector4() });
    this.aoB = mk(`uniform sampler2D tA; uniform vec2 px; void main(){ vec4 c=texture2D(tA,u); float s=0.,w=0.; for(int y=-1;y<3;y++) for(int x=-1;x<3;x++){ vec4 q=texture2D(tA,u+(vec2(float(x),float(y))-.5)*px); float k=max(.001,1.-abs(q.y-c.y)*60./(.05+c.y*4.)); s+=q.x*k; w+=k; } gl_FragColor=vec4(s/w,c.y,0.,1.); }`, { tA: null, px: new THREE.Vector2() });
    this.down = mk(`uniform sampler2D tA; uniform vec2 px; uniform float cut; void main(){ vec3 c=vec3(0.); for(int i=0;i<4;i++){ vec2 o=vec2(i<2?-1.:1.,mod(float(i),2.)*2.-1.); vec3 q=min(texture2D(tA,u+o*px).rgb,vec3(12.)); c+=q/(1.+dot(q,vec3(.25))*cut); } c*=.25; if(cut>0.){ float l=max(c.r,max(c.g,c.b)); c*=max(0.,l-1.05)/max(l,.001)*1.6; } gl_FragColor=vec4(c,1.); }`, { tA: null, px: new THREE.Vector2(), cut: 0 });
    this.up = mk(`uniform sampler2D tA,tB; uniform vec2 px; void main(){ vec3 c=texture2D(tA,u).rgb*2.; for(int i=0;i<4;i++){ vec2 o=vec2(i<2?-1.:1.,mod(float(i),2.)*2.-1.); c+=texture2D(tA,u+o*px).rgb; } gl_FragColor=vec4(texture2D(tB,u).rgb*.6+c/6.*.8,1.); }`, { tA: null, tB: null, px: new THREE.Vector2() });
    this.fin = mk(`uniform sampler2D tC,tA,tG; uniform vec2 px; uniform float ao,t,ex,hurt,aa;
vec3 tone(vec3 v){ v*=ex; mat3 A=mat3(.59719,.07600,.02840,.35458,.90834,.13383,.04823,.01566,.83777),B=mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602); v=A*v; vec3 a=v*(v+.0245786)-.000090537,b=v*(.983729*v+.4329510)+.238081; return clamp(B*(a/b),0.,1.); }
float lum1(vec3 c){ float l=dot(c,vec3(.3,.6,.1)); return l/(1.+l); }
vec3 smooth_(vec2 p){ vec3 m=texture2D(tC,p).rgb; if(aa<.5) return m; float M=lum1(m),a=lum1(texture2D(tC,p+vec2(-1.,-1.)*px).rgb),b=lum1(texture2D(tC,p+vec2(1.,-1.)*px).rgb),c=lum1(texture2D(tC,p+vec2(-1.,1.)*px).rgb),d=lum1(texture2D(tC,p+px).rgb); float lo=min(M,min(min(a,b),min(c,d))),hi=max(M,max(max(a,b),max(c,d))); if(hi-lo<max(.02,hi*.09)) return m; vec2 D=vec2(-((a+b)-(c+d)),(a+c)-(b+d)); float k=1./(min(abs(D.x),abs(D.y))+max((a+b+c+d)*.03,.008)); D=clamp(D*k,-8.,8.)*px; vec3 A=.5*(texture2D(tC,p-D/6.).rgb+texture2D(tC,p+D/6.).rgb),B=A*.5+.25*(texture2D(tC,p-D*.5).rgb+texture2D(tC,p+D*.5).rgb); float l=lum1(B); return l<lo||l>hi?A:B; }
void main(){ vec3 c=smooth_(u); vec3 n=(texture2D(tC,u+vec2(px.x,0.)).rgb+texture2D(tC,u-vec2(px.x,0.)).rgb+texture2D(tC,u+vec2(0.,px.y)).rgb+texture2D(tC,u-vec2(0.,px.y)).rgb)*.25; float lc=dot(c,vec3(.3,.6,.1)),ln=dot(n,vec3(.3,.6,.1)); c*=clamp(1.+(lc-ln)/(max(lc,ln)+.05)*.55,.75,1.35);
 float k=ao>0.?texture2D(tA,u).x:1.; float lum=dot(c,vec3(.3,.6,.1)); c*=mix(mix(vec3(k),vec3(k,k*.985+.015*k*k,k),.5),vec3(1.),smoothstep(1.2,3.5,lum)*.7); c+=texture2D(tG,u).rgb*.5; c=tone(c);
 float l=dot(c,vec3(.2126,.7152,.0722)); c=mix(vec3(l),c,.94); c=mix(c,c*c*(3.-2.*c),.22); c*=mix(vec3(.965,1.,1.03),vec3(1.025,1.,.965),smoothstep(.1,.75,l));
 vec2 q=u-.5; c*=1.-dot(q,q)*.62; c=mix(c*12.92,1.055*pow(max(c,vec3(.0031)),vec3(1./2.4))-.055,step(.0031308,c)); float g=fract(sin(dot(floor(u/px)+t*61.,vec2(12.9898,78.233)))*43758.5453); c+=(g-.5)*.016; gl_FragColor=vec4(c,1.); }`, { tC: null, tA: null, tG: null, px: new THREE.Vector2(), ao: 1, t: 0, ex: 1, hurt: 0, aa: 0 });
  },
  fit() {
    const s = this.r.getDrawingBufferSize(new THREE.Vector2()); if (this.rt && s.x === this.size.x && s.y === this.size.y) return; this.size.copy(s); for (const t of [this.rt, this.a0, this.a1, ...(this.g || []), ...(this.h || [])]) if (t) { if (t.depthTexture) t.depthTexture.dispose(); t.dispose(); }
    const rt = (w, h, o = {}) => new THREE.WebGLRenderTarget(Math.max(1, Math.floor(w)), Math.max(1, Math.floor(h)), { type: THREE.HalfFloatType, depthBuffer: false, ...o }); const dt = new THREE.DepthTexture(s.x, s.y, THREE.UnsignedIntType); dt.minFilter = dt.magFilter = THREE.NearestFilter;
    this.rt = rt(s.x, s.y, { depthBuffer: true, depthTexture: dt, samples: this.msaa ?? 4 });
    const L = { type: THREE.UnsignedByteType }; this.a0 = rt(s.x / 2, s.y / 2, L); this.a1 = rt(s.x / 2, s.y / 2, L); this.g = [4, 8, 16, 32].map(k => rt(s.x / k, s.y / k)); this.h = [4, 8, 16].map(k => rt(s.x / k, s.y / k));
  },
  pass(m, to, set) { for (const k in set) { const v = m.uniforms[k]; if (Array.isArray(set[k])) v.value.set(...set[k]); else v.value = set[k]; } this.quad.material = m; this.r.setRenderTarget(to); this.r.render(this.scene, this.cam); },
  begin() { this.on = this.ok && this.level > 0; if (!this.on) { this.r.setRenderTarget(null); return; } this.fit(); this.r.setRenderTarget(this.rt); },
  end(cam, t) {
    if (!this.on) return; const { r, rt, a0, a1, g, h } = this, W = this.size.x, H = this.size.y, D = rt.depthTexture; let ao = null; const sh = r.shadowMap.needsUpdate; r.shadowMap.needsUpdate = false;
    if (this.level > 1) { const f = Math.tan(cam.fov * Math.PI / 360) / cam.zoom; this.pass(this.ao, a0, { tD: D, px: [1 / a0.width, 1 / a0.height], pr: [cam.near, cam.far, f * cam.aspect, f] }); this.pass(this.aoB, a1, { tA: a0.texture, px: [1 / a0.width, 1 / a0.height] }); ao = a1.texture; }
    let s = rt.texture, w = W, q = H; g.forEach((o, i) => { this.pass(this.down, o, { tA: s, px: [i ? 1 / w : 1 / w, i ? 1 / q : 1 / q], cut: i ? 0 : 1 }); s = o.texture; w = o.width; q = o.height; }); let b = g[3]; for (let i = 2; i >= 0; i--) { this.pass(this.up, h[i], { tA: b.texture, tB: g[i].texture, px: [1 / b.width, 1 / b.height] }); b = h[i]; }
    this.pass(this.fin, null, { tC: rt.texture, tA: ao || g[0].texture, tG: b.texture, px: [1 / W, 1 / H], ao: ao ? 1 : 0, t: t % 1, ex: r.toneMappingExposure / .6, aa: (this.msaa ?? 4) ? 0 : 1 }); r.shadowMap.needsUpdate = sh;
  }
};
