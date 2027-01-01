// Materials and loading. One lighting model for everything: light baked into the map, a probe for things that move,
// plus a head lamp and two quick flash lights that are worked out live.
import * as THREE from 'three'
export const V3 = THREE.Vector3
const TL = new THREE.TextureLoader(), base = new URL('./', import.meta.url).href
export const G = { // shared by every material
  lampP: { value: new V3() }, lampD: { value: new V3(0, 0, -1) }, lampI: { value: 0 }, fp: { value: [new V3(), new V3()] }, fc: { value: [new V3(), new V3()] }, fogC: { value: new THREE.Color(.02, .02, .025) }, fogD: { value: .02 }, time: { value: 0 }
}
export const tex = {}
export async function loadTextures(aniso, tick) { // the texture objects exist at once, so materials made meanwhile can use them
  const n = ['conc', 'floor', 'paint', 'enamel', 'metal', 'wood', 'rock', 'gravel', 'cloth', 'camo', 'fur', 'plas', 'hick', 'forge']; let k = 0
  await Promise.all(n.flatMap(x => ['a', 'n'].map(s => new Promise((ok, no) => { const t = TL.load(`${base}../tex-a/${x}_${s}.webp`, () => { tick(++k / n.length / 2); ok() }, undefined, () => no(Error('picture ' + x))); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = aniso; t.flipY = false; if (s == 'a') t.colorSpace = THREE.SRGBColorSpace; tex[x + '_' + s] = t }))))
}
export const COMMON = `
uniform vec3 lampP,lampD,fogC;uniform float lampI,fogD;uniform vec3 fp[2];uniform vec3 fc[2];varying vec3 vW,vN;
vec3 bump(vec3 N,vec2 uv,vec3 t,float k){vec3 a=dFdx(vW),b=dFdy(vW);vec2 c=dFdx(uv),d=dFdy(uv);vec3 p=cross(b,N),q=cross(N,a);vec3 T=p*c.x+q*d.x,B=p*c.y+q*d.y;float m=inversesqrt(max(max(dot(T,T),dot(B,B)),1e-14));vec2 n=(t.xy*2.-1.)*k;return normalize(T*m*n.x+B*m*n.y+N);}
float ggx(vec3 N,vec3 V,vec3 L,float r){vec3 H=normalize(L+V);float a=r*r;a=max(a*a,.002);float h=max(dot(N,H),0.),d=h*h*(a-1.)+1.;return a/(d*d)*.25/max(.12,mix(1.,dot(L,H)*dot(L,H)*4.,.6));}
vec3 live(vec3 N,vec3 V,vec3 alb,float r,vec3 sp){vec3 o=vec3(0.);
 if(lampI>0.){vec3 l=lampP-vW;float d2=dot(l,l);vec3 L=l*inversesqrt(d2);float c=smoothstep(.72,.96,dot(-L,lampD)),n=max(dot(N,L),0.);o+=(alb+sp*ggx(N,V,L,r))*n*c*lampI/(d2+3.2)*vec3(1.,.93,.8);}
 for(int i=0;i<2;i++){vec3 l=fp[i]-vW;float d2=dot(l,l);if(d2<90.){vec3 L=l*inversesqrt(d2);o+=(alb+sp*ggx(N,V,L,r))*max(dot(N,L),0.)*fc[i]/(d2+.15);}}return o;}
vec3 fogged(vec3 c){float d=distance(vW,cameraPosition);return mix(fogC,c,exp(-d*fogD-d*d*fogD*fogD*.35));}`
export const TAIL = `
#include <tonemapping_fragment>
#include <colorspace_fragment>
`
const lit = (alb, r, sp, amb) => `float ndl=max(dot(N,D),0.),g0=max(dot(Ng,D),.0);float k=mix(1.,(ndl+.35)/(g0+.35),.85);vec3 c=${alb}*E*k;float s=ggx(N,V,D,max(${r},.12));vec3 R=reflect(-V,N);float fr=pow(1.-max(dot(N,V),0.),5.);
 c+=E*(${sp})*(s*(.35+.65*ndl)*.55+(.35+.9*fr)*(1.-${r})*(1.-${r}));c+=live(N,V,${alb},${r},${sp});`
export function surface(m, o = {}) {
  const rock = m == 'rock', metal = m == 'metal', paint = m == 'paint'; if (m == 'glow') return new THREE.ShaderMaterial({ vertexShader: `attribute vec4 col;varying vec3 vC;void main(){vC=col.rgb*(255./60.);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`, fragmentShader: `varying vec3 vC;void main(){gl_FragColor=vec4(vC,1.);${TAIL}}` })
  return new THREE.ShaderMaterial({ side: o.side || THREE.FrontSide, uniforms: { ...G, A: { value: tex[m + '_a'] }, B: { value: tex[m + '_n'] }, A2: { value: tex.gravel_a }, B2: { value: tex.gravel_n }, uE: { value: new V3(1, 1, 1) }, uD: { value: new V3(0, 1, 0) }, uC: { value: new V3(1, 1, 1) } },
    vertexShader: `${o.dyn ? 'uniform vec3 uE,uD,uC;' : 'attribute vec4 col,lt,dir;'}varying vec2 vU;varying vec3 vW,vN,vC,vE,vD;
#ifdef USE_INSTANCING
attribute vec3 iE,iD;
#endif
void main(){vU=uv;mat4 M=modelMatrix;
#ifdef USE_INSTANCING
M=M*instanceMatrix;
#endif
vec4 w=M*vec4(position,1.);vW=w.xyz;vN=mat3(M)*normal;${o.dyn ? 'vC=uC;vE=uE;vD=uD;' : 'vC=col.rgb*(255./200.);vE=lt.rgb*lt.rgb*16.;vD=dir.xyz;'}
#ifdef USE_INSTANCING
vE=iE;vD=iD;
#endif
gl_Position=projectionMatrix*viewMatrix*w;}`,
    fragmentShader: `uniform sampler2D A,B,A2,B2;varying vec2 vU;varying vec3 vC,vE,vD;${COMMON}
void main(){vec3 Ng=normalize(vN);${o.side ? 'if(!gl_FrontFacing)Ng=-Ng;' : ''}vec3 V=normalize(cameraPosition-vW),D=normalize(vD+vec3(0.,1e-3,0.)),E=vE;vec3 a=texture2D(A,vU).rgb,n=texture2D(B,vU).rgb;vec2 uv=vU;
${m == 'gravel' ? 'float ds=length(cameraPosition-vW),kk=smoothstep(3.,26.,ds)*.55+.25;vec2 u3=mat2(.8,.6,-.6,.8)*vU*.31+.37;vec3 a3=texture2D(A,u3).rgb,n3=texture2D(B,u3).rgb;float mm=texture2D(A,vU*.043).g;a=mix(a,a3,kk)*mix(.62,1.35,smoothstep(.05,.45,mm));a=mix(a,vec3(dot(a,vec3(.33))),.3);n=mix(n,n3,kk*.8);' : ''}${rock ? `float fl=smoothstep(.55,.86,Ng.y+(a.g-.18)*.5);vec2 u2=vW.xz/3.;vec3 a2=texture2D(A2,u2).rgb,n2=texture2D(B2,u2).rgb;vec3 N=normalize(mix(bump(Ng,uv,n,1.1),bump(Ng,u2,n2,1.),fl));a=mix(a,a2,fl);n.b=mix(n.b,n2.b,fl);` : `vec3 N=bump(Ng,uv,n,1.);`}
${paint ? 'float rs=clamp((a.r-a.b)*7.-1.2,0.,1.);a*=mix(vC,vec3(1.),rs);' : 'a*=vC;'}float r=n.b;
${lit(metal ? 'a*.55' : 'a', 'r', metal ? 'a*1.5' : 'vec3(.045)')}gl_FragColor=vec4(fogged(c),1.);${TAIL}}` })
}
export async function bytes(f, tick) { const r = await fetch(base + f); if (!r.ok) throw Error(f + ' ' + r.status); if (!r.body) return r.arrayBuffer(); const R = r.body.getReader(), c = []; let n = 0; for (;;) { const { done, value } = await R.read(); if (done) break; c.push(value); n += value.length; tick && tick(n) } const o = new Uint8Array(n); let p = 0; for (const x of c) { o.set(x, p); p += x.length } return o.buffer }
const header = b => { const n = new DataView(b).getUint32(0, true); return [JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n))), 4 + n] }
const geoOf = (buf, o, b) => { const g = new THREE.BufferGeometry(), at = (T, i, n) => new T(buf, o + b.o[i], n)
    g.setAttribute('position', new THREE.BufferAttribute(at(Float32Array, 0, b.n * 3), 3)); g.setAttribute('normal', new THREE.BufferAttribute(at(Int8Array, 1, b.n * 4), 4, true)); g.setAttribute('uv', new THREE.BufferAttribute(at(Float32Array, 2, b.n * 2), 2)); g.setAttribute('col', new THREE.BufferAttribute(at(Uint8Array, 3, b.n * 4), 4, true)); g.setAttribute('lt', new THREE.BufferAttribute(at(Uint16Array, 4, b.n * 4), 4, true)); g.setAttribute('dir', new THREE.BufferAttribute(at(Int8Array, 5, b.n * 4), 4, true)); g.setIndex(new THREE.BufferAttribute(at(b.n < 65536 ? Uint16Array : Uint32Array, 6, b.i), 1)); g.computeBoundingSphere(); return g }
export async function loadWorld(tick) {
  const buf = await bytes('world.bin', tick), [h, o] = header(buf), mats = {}, areas = [0, 1, 2, 3, 4].map(() => new THREE.Group())
  for (const b of h) { const g = geoOf(buf, o, b), m = new THREE.Mesh(g, mats[b.m] || (mats[b.m] = surface(b.m))); m.matrixAutoUpdate = false; areas[b.a].add(m) }
  return areas
}
// ---------- the lobby computer: sculpted and lit by tools/pc.mjs ----------
// One material for all of its parts. Dust sits in the corners, edges are rubbed, and the room is mirrored in it.
const ENV = { env: { value: null }, envK: { value: 0 } }, ROOM = `uniform samplerCube env;uniform float envK;vec3 room(vec3 R,float lod){vec3 a=(vec3(6.,3.2,5.)-vW)/R,b=(vec3(-6.,0.,-5.)-vW)/R,m=max(a,b);float t=min(min(m.x,m.y),m.z);vec3 q=vW+R*t-vec3(0.,1.25,.75);return textureLod(env,vec3(-q.x,q.y,q.z),lod).rgb*envK;}`
// things you carry leave the lobby, so their mirror image is only as bright as the place they are in
const AIR = `uniform samplerCube env;uniform float envK;vec3 room(vec3 R,float lod){return textureLod(env,vec3(-R.x,R.y,R.z),lod).rgb*envK*min(1.6,dot(vE,vec3(.5)));}`
const FINE = { plas: { r: 'mix(.34,.56,n.b)', dirt: 1, bump: .75 }, enamel: { r: 'n.b', dirt: 1, bump: 1 }, metal: { r: 'n.b*.85', dirt: .7, bump: 1, metal: 1 }, wood: { r: 'n.b', dirt: .6, bump: 1 }, cloth: { r: '.9', dirt: .6, bump: 1 }, decal: { r: '.5', dirt: .5, bump: 0 },
  hick: { r: 'n.b', dirt: .8, bump: 1 }, forge: { r: 'n.b', dirt: .5, bump: 1, metal: 1, edge: 'mix(a*1.6,vec3(.6,.59,.56),.45)' }, leath: { r: 'mix(.42,.6,n.b)', dirt: .8, bump: .9 }, paper: { r: '.75', dirt: .8, bump: .5 } }
export function fine(m, o = {}) { const f = FINE[{ paint2: 'plas', glow3: 'plas' }[m] || m], T = { decal: 'plas', leath: 'plas', paper: 'plas', paint2: 'plas', glow3: 'plas' }[m] || m; if (m == 'gloo') return gloo(); if (m == 'glow2') return surface('glow'); if (m == 'prop') return new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { time: G.time }, vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'void main(){gl_FragColor=vec4(.02,.02,.022,.2);}' }); if (m == 'paint2' || m == 'glow3') m = 'plas'
  return new THREE.ShaderMaterial({ transparent: m == 'decal', polygonOffset: m == 'decal', polygonOffsetFactor: -1, polygonOffsetUnits: -2, uniforms: { ...G, ...ENV, A: { value: o.map || tex[T + '_a'] }, B: { value: tex[T + '_n'] }, S: { value: tex.enamel_a }, uE: { value: new V3(1, 1, 1) }, uD: { value: new V3(0, 1, 0) } },
    vertexShader: `attribute vec4 col,dir;${o.dyn ? 'uniform vec3 uE,uD;' : 'attribute vec4 lt;'}${o.key ? 'attribute vec4 kt;attribute vec3 iE,iD;varying vec4 vKt;' : ''}varying vec2 vU;varying vec3 vW,vN,vE,vD;varying vec4 vC;varying float vX;void main(){vU=uv;mat4 M=modelMatrix;${o.key ? 'M=M*instanceMatrix;vKt=kt;' : ''}vec4 w=M*vec4(position,1.);vW=w.xyz;vN=mat3(M)*normal;vC=vec4(col.rgb*col.rgb,col.a);vX=dir.w;${o.key ? 'vE=iE;vD=iD;' : o.dyn ? 'vE=uE;vD=uD;' : 'vE=lt.rgb*lt.rgb*16.;vD=dir.xyz;'}gl_Position=projectionMatrix*viewMatrix*w;}`,
    fragmentShader: `uniform sampler2D A,B,S;varying vec2 vU;varying vec3 vE,vD;varying vec4 vC;varying float vX;${o.key ? 'varying vec4 vKt;' : ''}${COMMON}${o.dyn ? AIR : ROOM}
void main(){vec3 Ng=normalize(vN),V=normalize(cameraPosition-vW),D=normalize(vD+vec3(0.,1e-3,0.)),E=vE;float ao=vC.a;
${o.key ? 'vec2 u=vW.xz/.42+vKt.yz*3.7;bool top=vU.x>-.5;vec3 tx=texture2D(A,u).rgb,n=texture2D(B,u).rgb;vec3 a=vC.rgb*1.;vec3 kc=vKt.w<.5?vec3(.52,.475,.365):vKt.w<1.5?vec3(.14,.145,.14):vKt.w<2.5?vec3(.3,.055,.035):vec3(.06,.15,.075);a=kc*tx;if(top){vec4 l=texture2D(S,vKt.yz+vec2(vU.x,1.-vU.y)*.125);a=mix(a,l.rgb,l.a*.93);}E*=mix(.25,1.,ao);float fz=1.;' : m == 'decal' ? 'vec4 d=texture2D(A,vU);if(d.a<.02)discard;vec3 a=d.rgb,n=vec3(.5,.5,.6);' : `vec3 tx=texture2D(A,vU).rgb,n=texture2D(B,vU).rgb;vec3 a=vC.rgb*tx${m == 'cloth' || m == 'wood' ? '*1.6' : m == 'metal' ? '*1.5' : '*1.12'};`}
vec3 bl=texture2D(S,${o.key ? 'vec2(.0)' : 'vU*.31+.17'}).rgb;${o.key || m == 'decal' ? '' : 'a*=mix(vec3(1.),vec3(1.02,.97,.86)*(.55+.62*bl.g),.55);'}
float cav=1.-smoothstep(.12,.72,ao);float grit=smoothstep(.1,.75,cav+(.5-tx0(tx_))*.5);
a=mix(a,a*vec3(.42,.36,.28)+vec3(.006,.0045,.003),grit*${f.dirt.toFixed(2)}*.8);
${m == 'decal' ? '' : `float ed=smoothstep(.34,.72,vX+(n.b-.5)*.35)*smoothstep(.45,.8,ao);a=mix(a,${f.edge ? f.edge : m == 'enamel' ? 'vec3(.3,.29,.27)' : 'a*1.35+.012'},ed*${f.edge ? '.9' : m == 'enamel' ? '.6' : '.55'});`}
vec3 N=bump(Ng,vU,n,${o.key ? '0.' : f.bump.toFixed(2)});float r=clamp(${f.r}+grit*.25,.12,1.);
${lit(f.metal ? 'a*.35' : 'a', 'r', f.metal ? 'a*1.2' : 'vec3(.045)', '')}
vec3 Rf=reflect(-V,N);float fz2=pow(1.-max(dot(N,V),0.),5.);c+=room(Rf,1.+r*6.)*${f.edge ? '(a*.9+fz2*.12)' : f.metal ? '(a*1.1+fz2*.3)' : '(.035+.5*fz2*(1.-r))'}*smoothstep(.05,.7,ao);
${o.key ? 'c=c;' : ''}gl_FragColor=vec4(fogged(c),${m == 'decal' ? 'd.a' : '1.'});${TAIL}}`.replace('tx0(tx_)', m == 'decal' ? '.5' : 'tx.g') }) }
// the tube: phosphor behind curved glass that mirrors the shelter
export const tube = map => new THREE.ShaderMaterial({ uniforms: { ...G, ...ENV, map: { value: map } }, vertexShader: `attribute vec4 lt;varying vec2 vU;varying vec3 vW,vN,vE;void main(){vU=uv;vW=position;vN=normal;vE=lt.rgb*lt.rgb*16.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
  fragmentShader: `uniform sampler2D map;uniform float time;varying vec2 vU;varying vec3 vE;${COMMON}${ROOM}
void main(){vec3 N=normalize(vN),V=normalize(cameraPosition-vW);vec2 q=vU*2.-1.;vec2 b=abs(q)-vec2(.955,.94);float rc=length(max(b+.06,0.))-.06,edge=1.-smoothstep(-.012,.012,rc);
 vec2 px=vU*vec2(1.,345.);float w=fwidth(px.y),sl=mix(.5+.5*cos(px.y*6.2832),.5,smoothstep(.25,.6,w));vec3 t=texture2D(map,vU).rgb;
 float roll=.96+.05*smoothstep(.0,.12,fract(vU.y*.5+time*.11))*(.5+.5*sin(time*41.));float vg=1.-.28*dot(q*q,q*q*.5);
 vec3 c=vE*vec3(.02,.026,.022)*(1.-.5*edge)+(t*(.62+.6*sl)*1.5+vec3(.0018,.0075,.0045))*roll*vg*edge;
 float f=.035+.75*pow(1.-max(dot(N,V),0.),5.);vec3 R=reflect(-V,N);c+=room(R,1.2)*f*1.15+live(N,V,vec3(.0),.1,vec3(.05));gl_FragColor=vec4(fogged(c),1.);${TAIL}}` })
export async function loadPC() { const buf = await bytes('pc.bin'), [h, o] = header(buf), r = { keys: h[0].keys, g: {} }; for (const b of h) r.g[b.m] = geoOf(buf, o, b); return r }
export function mirrorRoom(ren, scene, hide) { const rt = new THREE.WebGLCubeRenderTarget(256, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }), c = new THREE.CubeCamera(.05, 30, rt), v = hide.map(x => x.visible); hide.forEach(x => { x.visible = false }); c.position.set(0, 1.25, .75); c.update(ren, scene); hide.forEach((x, i) => { x.visible = v[i] }); ENV.env.value = rt.texture; ENV.envK.value = 1 }
// ---------- things you hold: sculpted by tools/gear.mjs ----------
const gloo = () => new THREE.ShaderMaterial({ uniforms: { ...G, uE: { value: new V3(1, 1, 1) }, uD: { value: new V3(0, 1, 0) } }, vertexShader: `varying vec3 vW,vN,vL;void main(){vL=position;vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;vN=mat3(modelMatrix)*normal;gl_Position=projectionMatrix*viewMatrix*w;}`,
  fragmentShader: `uniform float time;uniform vec3 uE;varying vec3 vL;${COMMON}void main(){vec3 N=normalize(vN),V=normalize(cameraPosition-vW);float f=1.-abs(dot(N,V));vec3 q=vL*vec3(90.,90.,60.);float b=sin(q.x+time*.7+sin(q.z*1.3+time))*sin(q.y*1.1-time*.9)*sin(q.z+time*.5);float bub=smoothstep(.45,.5,abs(b));vec3 c=mix(vec3(.05,.42,.03),vec3(.32,1.05,.12),.5+.5*b)+bub*vec3(.25,.5,.15);c*=mix(1.,.35,f*f);c+=vec3(.5,.55,.5)*uE*pow(max(dot(reflect(-V,N),normalize(vec3(.3,.9,.2))),0.),40.)*1.5+pow(f,4.)*.25*uE;gl_FragColor=vec4(fogged(c),1.);${TAIL}}` })
const GEAR = {}
export async function loadGear(decal) { const buf = await bytes('gear.bin'), [h, o] = header(buf); for (const b of h) (GEAR[b.a] ||= []).push([b.m, geoOf(buf, o, b)]); GEAR.decal = decal }
export function gear(name) { const g = new THREE.Group(); for (const [m, q] of GEAR[name]) g.add(new THREE.Mesh(q, fine(m, { dyn: 1, map: m == 'decal' ? GEAR.decal : null }))); g.userData.gear = name; return g }
// a picture of a thing for a screen
export function photo(ren, g, w, h) { const rt = new THREE.WebGLRenderTarget(w, h, { type: THREE.UnsignedByteType, samples: 4 }), s = new THREE.Scene(), c = new THREE.PerspectiveCamera(24, w / h, .05, 9); g.rotation.set(0, 1.25, 0); const o = new THREE.Group(); o.add(g); o.rotation.set(.35, 0, .55); s.add(o); g.position.set(0, 0, 0); s.updateMatrixWorld(true); const b = new THREE.Box3().setFromObject(g), m = b.getCenter(new V3()); c.position.copy(m).add(new V3(0, 0, 1.75)); c.lookAt(m); g.traverse(q => { if (q.material) { q.material.uniforms.uE.value.set(1.1, 1.05, .95); q.material.uniforms.uD.value.set(.35, .75, .6).normalize() } }); const a = ren.getClearAlpha(), cc = ren.getClearColor(new THREE.Color()); ren.setClearColor(0, 0); ren.setRenderTarget(rt); ren.clear(); ren.render(s, c); const d = new Uint8Array(w * h * 4); ren.readRenderTargetPixels(rt, 0, 0, w, h, d); ren.setRenderTarget(null); ren.setClearColor(cc, a); rt.dispose()
  const k = document.createElement('canvas'); k.width = w; k.height = h; const x = k.getContext('2d'), I = x.createImageData(w, h); for (let y = 0; y < h; y++) for (let i = 0; i < w; i++) { const f = ((h - 1 - y) * w + i) * 4, t = (y * w + i) * 4; for (let q = 0; q < 3; q++) I.data[t + q] = Math.pow(d[f + q] / 255, 1 / 2.2) * 255; I.data[t + 3] = d[f + 3] } x.putImageData(I, 0, 0); return k }
export const MODELS = {}
export async function loadModels() {
  const buf = await bytes('ape.bin'), [h, o] = header(buf)
  for (const k in h) { const b = h[k], g = new THREE.BufferGeometry(), at = (T, i, n) => new T(buf, o + b.o[i], n); g.setAttribute('position', new THREE.BufferAttribute(at(Float32Array, 0, b.n * 3), 3)); g.setAttribute('normal', new THREE.BufferAttribute(at(Int8Array, 1, b.n * 4), 4, true)); g.setAttribute('kd', new THREE.BufferAttribute(at(Uint8Array, 2, b.n * 4), 4, true)); g.setAttribute('col', new THREE.BufferAttribute(at(Uint8Array, 3, b.n * 4), 4, true)); g.setAttribute('bn', new THREE.BufferAttribute(at(Uint8Array, 4, b.n * 4), 4)); g.setIndex(new THREE.BufferAttribute(at(Uint32Array, 5, b.i), 1)); g.boundingSphere = new THREE.Sphere(new V3(), 1e5); g.userData.g = b.g; MODELS[k] = g }
}
// Skins: change these colours (or swap tex.camo_a) to re-skin the soldier.
export const SKINS = [{ fur: [.036, .032, .032], skin: [1, 1, 1], band: [.75, .06, .04] }, { fur: [.075, .04, .022], skin: [1.15, .95, .85], band: [.04, .25, .8] }, { fur: [.12, .115, .11], skin: [.8, .8, .82], band: [.85, .55, .03] }, { fur: [.05, .026, .015], skin: [1.25, 1.05, .9], band: [.1, .6, .15] }]
export function character(kind = 'ape', skin = SKINS[0]) {
  const d = kind != 'ape', T = { ape: 'camo', mon: 'rock', bot: 'paint' }[kind], ts = { ape: '.42', mon: '.9', bot: '.8' }[kind]; const m = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { ...G, FA: { value: tex.fur_a }, FN: { value: tex.fur_n }, CA: { value: tex[T + '_a'] }, CN: { value: tex[T + '_n'] }, bones: { value: new Float32Array(240) }, uE: { value: new V3(.4, .4, .4) }, uD: { value: new V3(0, 1, 0) }, uF: { value: new V3(...skin.fur) }, uS: { value: new V3(...skin.skin) }, uB: { value: new V3(...skin.band) }, uK: { value: new V3(...(kind == 'mon' ? [1.5, 1.25, 1.6] : kind == 'bot' ? [.5, .42, .22] : [1, 1, 1])) }, glow: { value: 1 }, hurt: { value: 0 }, mine: { value: 0 } },
    vertexShader: `uniform mat4 bones[15];uniform vec3 uE,uD;attribute vec4 kd,col,bn;varying vec4 vK,vC;varying float vB;varying vec3 vW,vN,vL,vLn;void main(){mat4 M=bones[int(bn.x)]*(1.-bn.z/255.)+bones[int(bn.y)]*(bn.z/255.);vec4 w=modelMatrix*(M*vec4(position,1.));vW=w.xyz;vN=mat3(modelMatrix)*(mat3(M)*normal);vL=position;vLn=normal;vK=kd;vC=col;vB=bn.w;gl_Position=projectionMatrix*viewMatrix*w;}`,
    fragmentShader: `uniform sampler2D FA,FN,CA,CN;uniform vec3 uE,uD,uF,uS,uB,uK;uniform float hurt,mine,glow;varying float vB;varying vec4 vK,vC;varying vec3 vL,vLn;${COMMON}
void main(){if(mine>.5&&vL.y>.74&&distance(vW,cameraPosition)<.4)discard;vec3 Ng=normalize(vN),V=normalize(cameraPosition-vW);if(dot(Ng,V)<-.35)Ng=-Ng;vec3 D=uD,E=uE*(vC.a*.85+.15)*(.62+.38*clamp(dot(Ng,D)*1.4+.3,0.,1.6));vec3 w=abs(vLn);vec2 u=w.x>w.z?vL.zy:vL.xy;if(w.y>.8)u=vL.xz;
 float gear=vK.w,eye=max(0.,1.-vK.x-vK.y-vK.z-vK.w),band=smoothstep(.35,.65,vB);
 vec3 f=texture2D(FA,u/.28).rgb,fn=texture2D(FN,u/.28).rgb,cm=texture2D(CA,u/${ts}).rgb,kn=texture2D(CN,u/${ts}).rgb;
 vec3 fur=uF*(.35+1.9*f.r)*vC.rgb*(255./150.),skin=vC.rgb*vC.rgb*uS*1.0,clo=cm*uK*vC.rgb*(255./150.),ge=vC.rgb*vC.rgb*1.1;ge=mix(ge,uB*(.6+.5*kn.x),band);
 vec3 a=fur*vK.x+skin*vK.y+clo*vK.z+ge*clamp(gear+eye,0.,1.);vec3 n=mix(vec3(.5,.5,1.),fn,vK.x*.8);n=mix(n,kn,clamp(vK.z+band+gear*.35,0.,1.));vec3 N=bump(Ng,u,n,1.);float r=vK.x*.62+vK.y*.5+vK.z*.9+gear*.5+eye*.1;r=clamp(r,.08,1.);
 ${d ? '' : `if(eye>.5&&vL.y<1.5){float er=length(vec2(abs(vL.x)-.0355,vL.y-1.4495));a=er<.0042?vec3(.004):er<.0092?mix(vec3(.1,.036,.008),vec3(.03,.01,.004),smoothstep(.004,.0092,er)):vec3(.02,.013,.01);r=.2;}`}
 a=mix(a,vec3(${d ? '1.,1.,1.' : '1.,.12,.45'}),hurt*.5);${kind == 'bot' ? 'float rs=clamp((cm.r-cm.b)*7.-1.2,0.,1.);a=mix(a,cm*.6,rs*vK.z);r=mix(r,.42,vK.z*(1.-rs));' : ''}
 ${lit('a', 'r', 'vec3(.04+.1*eye)')}${d ? 'c=mix(c,vC.rgb*vC.rgb*glow*(1.6+.5*sin(vL.y*40.+vL.x*30.)),step(.5,eye));' : ''}float rim=pow(1.-abs(dot(Ng,V)),3.);c+=E*rim*vK.x*(uF*2.+.02)*(.4+f.r)*(.5+.5*dot(Ng,D));gl_FragColor=vec4(fogged(c),1.);${TAIL}}` })
  return m
}
export function bodyMesh(kind, skin) { const m = character(kind, skin), low = new THREE.Mesh(MODELS[kind + 'Low'], m), hi = new THREE.Mesh(MODELS[kind], m), g = new THREE.Group(); low.visible = false; g.add(hi, low); g.traverse(x => { x.frustumCulled = false }); return { g, hi, low, m, b: m.uniforms.bones.value } }
export function setProbe(m, p) { m.uniforms.uE.value.set(...p.c); m.uniforms.uD.value.set(...p.d) }
