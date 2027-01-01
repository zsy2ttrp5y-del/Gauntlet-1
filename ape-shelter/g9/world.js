// The map: rooms, solid props and lights, as one distance field (used for hands, bodies, bullets and light baking),
// plus the mesh builder that tools/bake.mjs runs once to make world.bin.
export const clamp = (x, a, b) => x < a ? a : x > b ? b : x, mix = (a, b, t) => a + (b - a) * t
export const smooth = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x) }
export const rng = s => () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 }
const h3 = (x, y, z) => { let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(z, 1274126177) | 0; n = Math.imul(n ^ n >>> 13, 1274126177); return ((n ^ n >>> 16) >>> 0) / 4294967295 }
export function noise(x, y, z) {
  const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z); x -= X; y -= Y; z -= Z
  x = x * x * (3 - 2 * x); y = y * y * (3 - 2 * y); z = z * z * (3 - 2 * z)
  const l = (a, b, t) => a + (b - a) * t
  return l(l(l(h3(X, Y, Z), h3(X + 1, Y, Z), x), l(h3(X, Y + 1, Z), h3(X + 1, Y + 1, Z), x), y), l(l(h3(X, Y, Z + 1), h3(X + 1, Y, Z + 1), x), l(h3(X, Y + 1, Z + 1), h3(X + 1, Y + 1, Z + 1), x), y), z) * 2 - 1
}
// ---------- the mine: 133 m long, running along -x from MX ----------
export const MX = -33.5, MLEN = 133
const bump = (s, c, w) => Math.exp(-(((s - c) / w) ** 2))
export const mineZ = s => -1 + (5.5 * Math.sin(s * .047) + 2.2 * Math.sin(s * .11 + 1)) * smooth(3, 26, s) - 1.85 * smooth(3, 26, s) * .6
export const mineY = s => -.075 * Math.max(0, s - 5) * smooth(4, 14, s) - .5 * Math.sin(s * .13) * smooth(8, 20, s) + 2.2 * bump(s, 70, 10) - 2.7 * bump(s, 98, 5) + 1.15 * bump(s, 108, 3.4) // the last two make the flooded bowl and its rim
export const mineW = s => (2.5 + .5 * Math.sin(s * .21) + 5.2 * bump(s, 72, 9) + 1.6 * bump(s, 34, 5) + 2.4 * bump(s, 98, 6) + 3.4 * bump(s, 122, 8)) * Math.sqrt(clamp((MLEN - s) / 5, 0, 1))
export const mineH = s => (3.3 + .3 * Math.sin(s * .17 + 2) + 5 * bump(s, 72, 9) + 1.4 * bump(s, 34, 5) + 3.1 * bump(s, 98, 5.2) - .9 * bump(s, 108, 3.4) + 2.6 * bump(s, 122, 8)) * Math.sqrt(clamp((MLEN - s) / 5, .02, 1))
// standing water: a flat surface between two shores. wet() says how far under it a point is (negative: above)
export const WATER = { y: -7.32, s0: 92.2, s1: 107.4 }
export const wet = (x, y, z) => { const s = MX - x; return s > WATER.s0 && s < WATER.s1 ? WATER.y - y : -9 }
// the powder store: a side cave behind a plug of rubble, off the wide part at 34 m
export const CAVE = { s: 34, v0: 3.4, v1: 11.8 }
const caveW = v => 1.35 + 1.9 * bump(v, 9, 1.7), caveH = v => 2.6 + 1.3 * bump(v, 9, 1.8)
export function caveF(x, y, z) {
  const a = x - (MX - CAVE.s), v = z - mineZ(CAVE.s); if (v < CAVE.v0 - .5 || v > CAVE.v1 + .3 || Math.abs(a) > 4.4) return -9
  const w = caveW(v), h = caveH(v), fy = mineY(CAVE.s), b = y - fy - h * .42, hh = b > 0 ? h * .58 : h * .62, rho = Math.hypot(a / w, b / hh), n = noise(x * .55, y * .6, z * .55) * .3 + noise(x * 1.35 + 9, y * 1.5, z * 1.35) * .17 + Math.abs(noise(x * 2.9, y * 3.3 + 5, z * 2.9)) * .09
  return Math.min((1 - rho) * Math.min(w, hh) * .85 + (n - .1) * .8, y - fy - noise(x * .8, 3, z * .8) * .07 - noise(x * 2.3, 7, z * 2.3) * .025, CAVE.v1 + n * .8 - v, v - CAVE.v0 + .5)
}
export const mineF = (x, y, z) => { const d = mainF(x, y, z), s = MX - x; return s > 29.4 && s < 38.6 ? Math.max(d, caveF(x, y, z)) : d }
export function mainF(x, y, z) {
  const s = MX - x; if (s < 0) return s; if (s > MLEN) return MLEN - s
  const w = mineW(s), h = mineH(s), fy = mineY(s), a = z - mineZ(s), b = y - fy - h * .42
  const hh = b > 0 ? h * .58 : h * .62, rho = Math.hypot(a / (w + .01), b / hh)
  const n = noise(x * .55, y * .6, z * .55) * .38 + noise(x * 1.35 + 9, y * 1.5, z * 1.35) * .17 + Math.abs(noise(x * 2.9, y * 3.3 + 5, z * 2.9)) * .09
  const amp = smooth(0, 2.5, s) * Math.min(1, w / 2)
  const wall = (1 - rho) * Math.min(w, hh) * .85 + (n - .1) * amp
  const fl = y - fy - (noise(x * .8, 3, z * .8) * .07 + noise(x * 2.3, 7, z * 2.3) * .025) * smooth(0, 3, s)
  return Math.min(wall, fl)
}
// ---------- the front: an open battlefield east of the shop, 110 m long ----------
export const FX = { x0: 59, x1: 172, z0: -46, z1: 44 }, SUN = { d: [-.52, .46, .36].map(v => v / Math.hypot(.52, .46, .36)), c: [2.7, 1.95, 1.25] }
const CRAT = [[84, 9, 3.4, 1.1], [93, -14, 4.2, 1.4], [101, 4, 3, 1], [108, -7, 5, 1.6], [117, 16, 3.6, 1.2], [122, -3, 3.2, 1], [129, -18, 4.6, 1.5], [134, 8, 4, 1.3], [143, -6, 3.2, 1], [97, 27, 4.5, 1.4], [88, -30, 4, 1.3], [137, 28, 4.2, 1.3], [112, -31, 3.6, 1.1], [77, 22, 3, .9], [150, 18, 3.4, 1.1], [152, -24, 3.6, 1.2]]
export const frontZ = x => -1 + (3.4 * Math.sin((x - 60) * .075) + 1.6 * Math.sin((x - 60) * .17)) * smooth(70, 86, x) * (1 - smooth(146, 160, x))
const zig = z => 1.1 * Math.sin(z * .28) + .5 * Math.sin(z * .61)
export const TR = [65, 161] // the two trenches, across the field
export const HOLES = (() => { const r = rng(77), o = []; while (o.length < 34) { const x = 72 + r() * 82, z = -30 + r() * 58, q = 1.9 + r() * 1.7; if (Math.abs(z - frontZ(x)) < 3.4 + q || o.some(h => Math.hypot(h[0] - x, h[1] - z) < h[2] + q + .6) || [[72, 11], [103, 10], [121, -24], [136, -12], [96, 7.5], [126, -10], [150, 11], [84, -16], [87, 19], [106, -21], [131, 18], [118, 27], [141, -24]].some(h => Math.hypot(h[0] - x, h[1] - z) < 5.2 + q)) continue; o.push([x, z, q, .45 + r() * .55]) } return o })()
export function groundY(x, z) { let y = 1.65 + noise(x * .045, 3, z * .045) * 1.5 + noise(x * .16, 7, z * .16) * .34 + noise(x * .7, 1, z * .7) * .05
  for (const [cx, cz, r, d] of CRAT) { const q = Math.hypot(x - cx, z - cz) / r; if (q < 1.9) y += q < 1 ? -d * (1 - q * q) + .22 * q * q : .22 * Math.exp(-(((q - 1) / .3) ** 2)) }
  const edge = Math.max(smooth(FX.z0 + 13, FX.z0 + 2, z), smooth(FX.z1 - 13, FX.z1 - 2, z), smooth(FX.x1 - 6, FX.x1, x)); y += edge * (7 + noise(x * .09, 9, z * .09) * 3.4)
  for (const [cx, cz, r, d] of HOLES) { const l = Math.hypot(x - cx, z - cz) / r; if (l < 1.5) y += l < 1 ? -d * (1 - l * l) * (1 - l * l) + d * .22 * l * l * l : d * .22 * (1 - smooth(1, 1.5, l)) }
  const road = (1 - edge) * Math.exp(-(((z - frontZ(x)) / 2.6) ** 2)); y = mix(y, 1.5 + noise(x * .05, 3, 0) * .8, road * .75)
  for (const [i, tx] of TR.entries()) { const a = Math.abs(x - tx - zig(z)), w = 1.35, inT = (z > -25 && z < 23) ? 1 : 0, e = smooth(-27, -24, z) * (1 - smooth(21, 24, z)); if (a < 4.5 && e > 0) { const t = 1 - smooth(w - .1, w + .12, a); y = mix(y, 0, t * e); if (a > w) y += .28 * Math.exp(-(((a - w - .7) / .55) ** 2)) * e } }
  // the bay outside the little door, and a ramp a bot can walk up
  const bay = smooth(70.5, 66.5, x) * smooth(4.2, 3.6, Math.abs(z + 1)); y = mix(y, 0, smooth(64.4, 63.6, x) * smooth(4.2, 3.9, Math.abs(z + 1))); if (Math.abs(z + 1) < 2.2 && x > 62 && x < 77) y = Math.min(y, mix(0, 1.7, smooth(66, 76, x)) + .02); if (Math.abs(z + 1) < 2.2 && x > 149 && x < 165) y = mix(0, 1.7, smooth(160, 150, x))
  if (x < 61.5 && Math.abs(z + 1) > 3.9) y = Math.max(y, 7 * smooth(63.2, 59.5, x)); return y }
const GS = .5, GX = FX.x0 - 1, GZ = FX.z0 - 1, GNX = Math.ceil((FX.x1 - GX + 2) / GS), GNZ = Math.ceil((FX.z1 - GZ + 2) / GS); let GH = null
export function groundAt(x, z) { if (!GH) { GH = new Float32Array(GNX * GNZ); for (let j = 0; j < GNZ; j++) for (let i = 0; i < GNX; i++) GH[j * GNX + i] = groundY(GX + i * GS, GZ + j * GS) } const u = clamp((x - GX) / GS, 0, GNX - 1.001), v = clamp((z - GZ) / GS, 0, GNZ - 1.001), i = u | 0, j = v | 0, a = u - i, b = v - j, k = j * GNX + i; return (GH[k] * (1 - a) + GH[k + 1] * a) * (1 - b) + (GH[k + GNX] * (1 - a) + GH[k + GNX + 1] * a) * b }
// how steep the ground is close by (half a metre) and further out (a metre and a half): turns height above ground into a true distance
let SL = null; const steep = () => { const N = GNX * GNZ, a = new Float32Array(N), run = (src, r) => { const t = new Float32Array(N), o = new Float32Array(N); for (let j = 0; j < GNZ; j++) for (let i = 0; i < GNX; i++) { let m = 0; for (let k = Math.max(0, i - r); k <= Math.min(GNX - 1, i + r); k++) m = Math.max(m, src[j * GNX + k]); t[j * GNX + i] = m } for (let j = 0; j < GNZ; j++) for (let i = 0; i < GNX; i++) { let m = 0; for (let k = Math.max(0, j - r); k <= Math.min(GNZ - 1, j + r); k++) m = Math.max(m, t[k * GNX + i]); o[j * GNX + i] = m } return o }; for (let j = 0; j < GNZ - 1; j++) for (let i = 0; i < GNX - 1; i++) { const q = j * GNX + i, u = Math.max(Math.abs(GH[q + 1] - GH[q]), Math.abs(GH[q + GNX + 1] - GH[q + GNX])) / GS, v = Math.max(Math.abs(GH[q + GNX] - GH[q]), Math.abs(GH[q + GNX + 1] - GH[q + 1])) / GS; a[q] = Math.hypot(u, v) } const L = v => v.map(q => Math.hypot(1, q)); SL = [L(run(a, 1)), L(run(a, 4))] }
const frontF = (x, y, z) => { const e = Math.min(x - FX.x0, FX.x1 - x, z - FX.z0, FX.z1 - z, 90 - y); if (e < -2) return e; const g = y - groundAt(x, z); if (g > 6) return Math.min(g * .6, e); if (!SL) steep(); const u = clamp((x - GX) / GS, 0, GNX - 1.001), v = clamp((z - GZ) / GS, 0, GNZ - 1.001), i = u | 0, j = v | 0, q = j * GNX + i, a = u - i, b = v - j, S = SL[0], l = (S[q] * (1 - a) + S[q + 1] * a) * (1 - b) + (S[q + GNX] * (1 - a) + S[q + GNX + 1] * a) * b; return Math.min(g < .4 ? g / l : Math.max(.4 / l, g / SL[1][q], g > 2.5 ? g * .5 : 0), e) }
// ---------- rooms (boxes of air) ----------
const R = (n, x0, x1, y0, y1, z0, z1, area) => ({ n, c: [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2], h: [(x1 - x0) / 2, (y1 - y0) / 2, (z1 - z0) / 2], area })
export const SH = { x0: -6, x1: 6, z0: -5, z1: 5, h: 3.2 }, CO = { x0: -32.8, x1: -6.8, z0: -5.5, z1: 3.5, h: 10 }, SP = { x0: 6.8, x1: 48, z0: -3.2, z1: 1.2, h: 3.2 }
export const HALLS = [[16, -1], [24, 1], [32, -1], [40, 1]].map(([x, d]) => ({ x, d, x0: x - 1.8, x1: x + 1.8, z0: d < 0 ? -12.2 : 1.2, z1: d < 0 ? -3.2 : 10.2 }))
export const rooms = [R('shelter', SH.x0, SH.x1, 0, SH.h, SH.z0, SH.z1, 0), R('p1', -7.4, -5.4, 0, 2.4, -2, 0, 0), R('container', CO.x0, CO.x1, 0, CO.h, CO.z0, CO.z1, 1), R('p2', -34.3, -32.2, 0, 3, -2.5, .5, 1),
  R('p3', 5.4, 7.4, 0, 2.4, -2, 0, 0), R('shop', SP.x0, SP.x1, 0, SP.h, SP.z0, SP.z1, 3), ...HALLS.map(h => R('hall', h.x0, h.x1, 0, SP.h, h.d < 0 ? h.z0 : h.z0 - .7, h.d < 0 ? h.z1 + .7 : h.z1, 3)), R('hatch', -.75, .75, 2.9, 3.75, -4.65, -3.15, 0), R('a1', 47.3, 49.4, 0, 1.8, -1.55, -.45, 3), R('armory', 48.7, 58, 0, 3.1, -4.6, 2.6, 3), R('a2', 57.3, 60, 0, 1.8, -1.55, -.45, 4)]
export const AREAS = ['shelter', 'container', 'mine', 'shop', 'front']
export const areaAt = (x, z) => x < MX + .3 ? 2 : x < -6.4 ? 1 : x > 58.5 ? 4 : x > 6.4 ? 3 : 0
// ---------- solids ----------
export const solids = [], doors = [], lights = [], signs = [], ores = [], spots = {}
const rotM = (rx, ry, rz) => { const a = Math.cos(rx), b = Math.sin(rx), c = Math.cos(ry), d = Math.sin(ry), e = Math.cos(rz), f = Math.sin(rz); return [c * e, -c * f, d, a * f + b * e * d, a * e - b * f * d, -b * c, b * f - a * e * d, b * e + a * f * d, a * c] }
export function solid(p, s, r, o) {
  const m = rotM(...(r || [0, 0, 0])), h = [s[0] / 2, s[1] / 2, s[2] / 2], q = { p: [...p], h, m, id: !r || !(r[0] || r[1] || r[2]), ...o }
  q.e = [0, 1, 2].map(i => Math.abs(m[i * 3]) * h[0] + Math.abs(m[i * 3 + 1]) * h[1] + Math.abs(m[i * 3 + 2]) * h[2]); solids.push(q); return q
}
const sdBox = (q, x, y, z) => {
  x -= q.p[0]; y -= q.p[1]; z -= q.p[2]; if (!q.id) { const m = q.m, a = m[0] * x + m[3] * y + m[6] * z, b = m[1] * x + m[4] * y + m[7] * z; z = m[2] * x + m[5] * y + m[8] * z; x = a; y = b }
  x = Math.abs(x) - q.h[0]; y = Math.abs(y) - q.h[1]; z = Math.abs(z) - q.h[2]; const a = Math.max(x, 0), b = Math.max(y, 0), c = Math.max(z, 0)
  return Math.sqrt(a * a + b * b + c * c) + Math.min(Math.max(x, y, z), 0)
}
let grid = new Map(); const key = (x, y, z) => (x + 512) * 4194304 + (y + 256) * 2048 + z + 512
export function index() {
  grid = new Map(); for (const q of solids) { const l = [0, 1, 2].map(i => Math.floor(q.p[i] - q.e[i] - 1)), u = [0, 1, 2].map(i => Math.floor(q.p[i] + q.e[i] + 1))
    for (let x = l[0]; x <= u[0]; x++) for (let y = l[1]; y <= u[1]; y++) for (let z = l[2]; z <= u[2]; z++) { const k = key(x, y, z); let g = grid.get(k); g || grid.set(k, g = []); g.push(q) } }
}
export function air(x, y, z) {
  let d = x < MX + .8 ? mineF(x, y, z) : x > 58.9 ? frontF(x, y, z) : -9
  for (const r of rooms) { const a = r.h[0] - Math.abs(x - r.c[0]); if (a <= d) continue; const c = r.h[2] - Math.abs(z - r.c[2]); if (c <= d) continue; const b = r.h[1] - Math.abs(y - r.c[1]); if (b > d) d = Math.min(a, b, c) }
  return d
}
export let hit = null // the solid the last call was closest to (null: wall, floor or rock)
export function dist(x, y, z) {
  let d = air(x, y, z), g = grid.get(key(Math.floor(x), Math.floor(y), Math.floor(z))); hit = null
  if (g) for (const q of g) { if (q.off) continue; const e = sdBox(q, x, y, z); if (e < d) { d = e; hit = q } }
  if (d > 1 && !hit) d = 1; return d
}
export function normal(x, y, z, o = [0, 0, 0], e = .012) {
  let a = dist(x + e, y, z) - dist(x - e, y, z), b = dist(x, y + e, z) - dist(x, y - e, z), c = dist(x, y, z + e) - dist(x, y, z - e); const l = Math.hypot(a, b, c) || 1; o[0] = a / l; o[1] = b / l; o[2] = c / l; return o
}
export function ray(ox, oy, oz, dx, dy, dz, max, eps = .006) { let t = 0; for (let i = 0; i < 160 && t < max; i++) { const d = dist(ox + dx * t, oy + dy * t, oz + dz * t); if (d < eps) return t; t += d * .92 } return t < max ? t : max + 1 }
export function shadow(x, y, z, dx, dy, dz, l) { let t = .03, r = 1; for (let i = 0; i < 40 && t < l - .12; i++) { const d = dist(x + dx * t, y + dy * t, z + dz * t); if (d < .004) return 0; r = Math.min(r, 14 * d / t + .02); t += Math.max(d * .9, .02) } return r }
// Light on something that moves, at a point: colour and main direction.
export function probe(x, y, z, o) {
  let r = 0, g = 0, b = 0, X = 0, Y = .15, Z = 0; const a = areaAt(x, z), A = AMB[a]
  for (const L of lights) { if (Math.abs(L.a - a) > (L.a == 3 || a == 3 ? 0 : 1)) continue; const dx = L.p[0] - x, dy = L.p[1] - y, dz = L.p[2] - z, d2 = dx * dx + dy * dy + dz * dz; if (d2 > L.r * L.r) continue
    const d = Math.sqrt(d2), w = fall(L, d, dy) * (.12 + .88 * shadow(x, y, z, dx / d, dy / d, dz / d, d)); r += L.c[0] * w; g += L.c[1] * w; b += L.c[2] * w; const l = w * (L.c[0] + L.c[1] + L.c[2]) / d; X += dx * l; Y += dy * l; Z += dz * l }
  if (a === 4) { const t = ray(x, y, z, ...SUN.d, 40, .02) > 40 ? .55 : 0, u = ray(x, y, z, 0, 1, 0, 12, .02) > 12 ? 1 : .6; r += SUN.c[0] * t; g += SUN.c[1] * t; b += SUN.c[2] * t; X += SUN.d[0] * t * 5; Y += SUN.d[1] * t * 5; Z += SUN.d[2] * t * 5; o.c = [r * .75 + A[0] * u, g * .75 + A[1] * u, b * .75 + A[2] * u]; const n = Math.hypot(X, Y, Z) || 1; o.d = [X / n, Y / n, Z / n]; return o }
  const n = Math.hypot(X, Y, Z) || 1; o.c = [r * .75 + A[0], g * .75 + A[1], b * .75 + A[2]]; o.d = [X / n, Y / n, Z / n]; return o
}
export const AMB = [[.10, .10, .095], [.09, .10, .115], [.034, .031, .033], [.12, .125, .135], [.42, .46, .56]]
export const fall = (L, d, dy) => { const w = clamp(1 - (d / L.r) ** 4, 0, 1); return L.i * w * w / (d * d + .12) * (L.dn ? .04 + .96 * smooth(-.12, .3, dy / d) : 1) }
// ---------- building ----------
export const TILE = { conc: 3, floor: 3, paint: 3.3, enamel: 1.4, metal: 1.2, wood: 1.6, rock: 4, gravel: 3, cloth: .6 }
export const batches = new Map()
let area = 0
const bat = m => { const k = area + '|' + m; let b = batches.get(k); b || batches.set(k, b = { area, m, pos: [], nrm: [], uv: [], col: [], idx: [] }); return b }
const V = (b, p, n, u, v, c) => { b.pos.push(p[0], p[1], p[2]); b.nrm.push(n[0], n[1], n[2]); b.uv.push(u, v); b.col.push(c[0], c[1], c[2]); return b.pos.length / 3 - 1 }
const W1 = [1, 1, 1]
// grid patch: f(i,j)->[p,n,u,v]
function patch(m, nu, nv, f, c = W1, skip, flip) {
  const b = bat(m), id = []; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const q = f(i, j); id.push(V(b, q[0], q[1], q[2], q[3], q[4] || c)) }
  const w = nu + 1; for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { if (skip && skip(i, j)) continue; const a = id[j * w + i], d = id[j * w + i + 1], e = id[(j + 1) * w + i], g = id[(j + 1) * w + i + 1]; flip ? b.idx.push(a, e, d, d, e, g) : b.idx.push(a, d, e, d, g, e) }
}
const cuts = (a, b, st, ex = []) => { const s = [a, b, ...ex.filter(x => x > a + 1e-4 && x < b - 1e-4)].sort((x, y) => x - y), o = [s[0]]; for (let i = 1; i < s.length; i++) { const n = Math.max(1, Math.round((s[i] - s[i - 1]) / st)); for (let k = 1; k <= n; k++) o.push(mix(s[i - 1], s[i], k / n)) } return o }
let seed = 1, oy = 0 // oy lowers a group of props
export function box(m, p, s, o = {}) { p = [p[0], p[1] + oy, p[2]]
  const r = o.r || [0, 0, 0], M = rotM(...r), h = [s[0] / 2, s[1] / 2, s[2] / 2], bv = o.flat ? 0 : Math.min(o.b ?? .012, h[0] * .45, h[1] * .45, h[2] * .45), st = o.t || .4, T = TILE[m] || 1, off = (seed = seed * 7.13 % 97), c = o.c || W1
  if (o.solid !== false) solid(p, s, r, { climb: o.climb, snd: o.snd || m, tag: o.tag })
  const b = bat(m)
  for (let ax = 0; ax < 3; ax++) for (const sg of [1, -1]) {
    if (o.skip && o.skip.includes((sg > 0 ? '+' : '-') + 'xyz'[ax])) continue
    let u = (ax + 1) % 3, v = (ax + 2) % 3; const L = i => { const a = cuts(-h[i] + bv, h[i] - bv, st); return o.flat ? a : [-h[i], ...a, h[i]] }, U = L(u), Q = L(v), sw = s[v] > s[u]
    const id = []; for (const q of Q) for (const w of U) {
      const l = [0, 0, 0]; l[ax] = sg * h[ax]; l[u] = w; l[v] = q; const k = l.map((x, i) => clamp(x, -h[i] + bv, h[i] - bv)); let n = l.map((x, i) => x - k[i]); const z = Math.hypot(...n) || 1; n = n.map(x => x / z); if (o.flat) { n = [0, 0, 0]; n[ax] = sg } const e = k.map((x, i) => x + n[i] * bv)
      const tr = a => [M[0] * a[0] + M[1] * a[1] + M[2] * a[2], M[3] * a[0] + M[4] * a[1] + M[5] * a[2], M[6] * a[0] + M[7] * a[1] + M[8] * a[2]], P = tr(e); id.push(V(b, [P[0] + p[0], P[1] + p[1], P[2] + p[2]], tr(n), ((sw ? q : w) + off) / T, ((sw ? w : q) + off * .37 + ax * .31) / T, c)) }
    const w = U.length; for (let j = 0; j < Q.length - 1; j++) for (let i = 0; i < w - 1; i++) { const a = id[j * w + i], d = id[j * w + i + 1], e = id[(j + 1) * w + i], g = id[(j + 1) * w + i + 1]; sg > 0 ? b.idx.push(a, d, e, d, g, e) : b.idx.push(a, e, d, d, e, g) }
  }
}
// surface of revolution: prof [[r,y]..] around axis through p
export function lathe(m, p, prof, o = {}) { p = [p[0], p[1] + oy, p[2]]
  const M = rotM(...(o.r || [0, 0, 0])), n = o.n || 18, T = TILE[m] || 1, c = o.c || W1; let len = 0
  const tr = a => [M[0] * a[0] + M[1] * a[1] + M[2] * a[2] + p[0], M[3] * a[0] + M[4] * a[1] + M[5] * a[2] + p[1], M[6] * a[0] + M[7] * a[1] + M[8] * a[2] + p[2]], tn = a => { const q = tr(a); return [q[0] - p[0], q[1] - p[1], q[2] - p[2]] }
  for (let k = 0; k < prof.length - 1; k++) { const [r0, y0] = prof[k], [r1, y1] = prof[k + 1], dl = Math.hypot(r1 - r0, y1 - y0) || 1e-6, nr = (y1 - y0) / dl, ny = -(r1 - r0) / dl, st = Math.max(1, Math.round(Math.abs(y1 - y0) / (o.t || .4))), L0 = len; len += dl
    patch(m, n, st, (i, j) => { const a = i / n * Math.PI * 2, C = Math.cos(a), S = Math.sin(a), t = j / st, r = mix(r0, r1, t); return [tr([C * r, mix(y0, y1, t), S * r]), tn([C * nr, ny, S * nr]), i / n * Math.max(r0, r1) * 6.283 / T, (L0 + dl * t) / T] }, c, null, true) }
}
const cyl = (m, p, r, h, o = {}) => { const b = Math.min(.012, r * .3, h * .2); lathe(m, p, [[0, -h / 2], [r - b, -h / 2], [r, -h / 2 + b], [r, h / 2 - b], [r - b, h / 2], [0, h / 2]], o); if (o.solid) solid(p, [r * 1.8, h, r * 1.8], o.r, { snd: o.snd || m, climb: o.climb, tag: o.tag }) }
const rod = (m, a, b, r, o = {}) => { a = [a[0], a[1] + oy, a[2]]; b = [b[0], b[1] + oy, b[2]]; const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...d), ry = Math.atan2(d[0], d[2]), rx = Math.acos(clamp(d[1] / l, -1, 1)); // rotate y onto d
  const M = rotM(0, ry, 0), q = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2]; const n = o.n || 10, T = TILE[m] || 1, C = Math.cos(rx), S = Math.sin(rx)
  const tr = v => { const y = v[1] * C - v[2] * S, z = v[1] * S + v[2] * C, x = v[0]; return [M[0] * x + M[2] * z, y, M[6] * x + M[8] * z] }
  const st = Math.max(1, Math.round(l / .5)); patch(m, n, st, (i, j) => { const t = i / n * 6.28318, c = [Math.cos(t), 0, Math.sin(t)], p = tr([c[0] * r, (j / st - .5) * l, c[2] * r]); return [[p[0] + q[0], p[1] + q[1], p[2] + q[2]], tr(c), i / n * r * 6.283 / T, j / st * l / T] }, o.c || W1, null, true) }
// flat or corrugated wall from a to b (xz), facing the room on its right-hand side
function wall(m, a, b, y0, y1, o = {}) {
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]), dx = (b[0] - a[0]) / L, dz = (b[1] - a[1]) / L, nx = -dz, nz = dx, holes = o.holes || [], T = TILE[m]; let us = [], dep = []
  if (o.corr) { const P = o.corr, n = Math.round(L / P), q = L / n; for (let i = 0; i < n; i++) { const s = i * q; us.push(s, s + q * .36, s + q * .5, s + q * .86); dep.push(0, 0, 1, 1) } us.push(L); dep.push(0)
    for (const h of holes) for (const e of [h[0], h[1]]) { let i = us.findIndex(x => x >= e - 1e-6); if (Math.abs(us[i] - e) > 1e-4) { const t = (e - us[i - 1]) / (us[i] - us[i - 1]), d = mix(dep[i - 1], dep[i], t); us.splice(i, 0, e); dep.splice(i, 0, d) } } }
  else { us = cuts(0, L, o.t || .2, holes.flatMap(h => [h[0], h[1]])); dep = us.map(() => 0) }
  const vs = cuts(y0, y1, o.tv || o.t || .2, holes.map(h => h[2])), D = o.dep || .045, c = o.c || W1, P = (u, v, d) => [a[0] + dx * u - nx * d * D, v, a[1] + dz * u - nz * d * D]
  const inh = (u, v) => holes.some(h => u > h[0] && u < h[1] && v < h[2])
  if (!o.corr) return patch(m, us.length - 1, vs.length - 1, (i, j) => [P(us[i], vs[j], 0), [nx, 0, nz], us[i] / T + (o.u || 0), vs[j] / T], c, (i, j) => inh((us[i] + us[i + 1]) / 2, (vs[j] + vs[j + 1]) / 2), false)
  for (let i = 0; i < us.length - 1; i++) { const du = us[i + 1] - us[i], dd = (dep[i + 1] - dep[i]) * D, l = Math.hypot(du, dd), n0 = [nx * du + dx * dd, 0, nz * du + dz * dd].map(x => x / l)
    patch(m, 1, vs.length - 1, (k, j) => [P(us[i + k], vs[j], dep[i + k]), n0, us[i + k] / T + (o.u || 0), vs[j] / T], c, (k, j) => inh((us[i] + us[i + 1]) / 2, (vs[j] + vs[j + 1]) / 2), false) }
}
function slab(m, x0, x1, z0, z1, y, up, o = {}) { const xs = cuts(x0, x1, o.t || .2, o.hole ? [o.hole[0], o.hole[1]] : []), zs = cuts(z0, z1, o.t || .2, o.hole ? [o.hole[2], o.hole[3]] : []), T = TILE[m]
  patch(m, xs.length - 1, zs.length - 1, (i, j) => [[xs[i], y, zs[j]], [0, up, 0], xs[i] / T, zs[j] / T], o.c || W1, o.hole && ((i, j) => { const x = (xs[i] + xs[i + 1]) / 2, z = (zs[j] + zs[j + 1]) / 2; return x > o.hole[0] && x < o.hole[1] && z > o.hole[2] && z < o.hole[3] }), up > 0) }
const light = (a, p, c, i, r, dn) => lights.push({ a, p, c, i, r, dn })
const glow = (p, s, c, r) => box('glow', p, s, { c, solid: false, b: .01, r })
const sign = (k, p, ry, w, h, o) => signs.push({ k, p, ry, w, h, area, ...o })
const OLIVE = [.33, .36, .2], STEEL = [.75, .77, .78], DARK = [.22, .23, .24], WARM = [1, .74, .44], COOL = [.82, .93, 1]
function doorway(x, z, w, h, dir, c) { // frame on both faces of a wall crossing x
  for (const s of [-.46, .46]) { box('metal', [x + s, h / 2, z - w / 2 - .07], [.16, h + .14, .16], { c, solid: false }); box('metal', [x + s, h / 2, z + w / 2 + .07], [.16, h + .14, .16], { c, solid: false }); box('metal', [x + s, h + .07, z], [.16, .16, w + .3], { c, solid: false }) }
  for (const q of [-1, 1]) { const zz = z + q * w / 2; patch('conc', 3, 10, (i, j) => [[x - .42 + i * .28, j / 10 * h, zz], [0, 0, -q], i * .1, j * .08], W1, null, q > 0) }
  patch('conc', 3, 8, (i, j) => [[x - .42 + i * .28, h, z - w / 2 + j / 8 * w], [0, -1, 0], i * .1, j * .1], W1, null, false); slab('floor', x - .42, x + .42, z - w / 2, z + w / 2, 0, 1)
}
function lamp(a, x, y, z, top, c, i, r) { // hanging lamp with a tin shade
  rod('metal', [x, y + .2, z], [x, top, z], .008, { c: DARK, n: 6 }); lathe('metal', [x, y, z], [[.03, .24], [.05, .2], [.07, .15], [.24, .03], [.25, 0]].reverse(), { c: [.25, .34, .28], n: 20 }); lathe('glow', [x, y, z], [[.235, .005], [.05, .13]], { c: c.map(v => v * .35), n: 16 })
  lathe('glow', [x, y + .05, z], [[0, -.05], [.035, -.035], [.045, 0], [.03, .05]], { c: c.map(v => v * 4), n: 12 }); light(a, [x, y - .06, z], c, i * 1.25, r, 1) }
function ladder(x, z, y0, y1, ry, c = DARK) { solid([x, (y0 + y1) / 2, z], [.46, y1 - y0, .03], [0, ry, 0], { climb: 1, snd: 'metal', nb: 1 }); const q = Math.cos(ry), s = Math.sin(ry), w = .24; for (const k of [-w, w]) box('metal', [x + k * q, (y0 + y1) / 2, z - k * s], [.05, y1 - y0, .05], { c, climb: 1, r: [0, ry, 0] }); for (let y = y0 + .22; y < y1; y += .28) box('metal', [x, y, z], [w * 2, .04, .04], { c, climb: 1, r: [0, ry, 0], b: .01 }) }
function crate(x, y, z, s, ry, c = [.95, .85, .7]) { box('wood', [x, y + s / 2, z], [s * .96, s * .96, s * .96], { r: [0, ry, 0], c, t: .3 }); const C = Math.cos(ry), S = Math.sin(ry), k = c.map(v => v * .8), q = (a, b, d) => [x + a * C + d * S, y + b, z - a * S + d * C], h = s / 2 - .03
  for (const a of [-1, 1]) for (const b of [-1, 1]) { box('wood', q(a * h, s / 2, b * h), [.09, s, .09], { r: [0, ry, 0], c: k, solid: false }); box('wood', q(0, a > 0 ? s - .045 : .045, b * h), [s - .1, .09, .085], { r: [0, ry, 0], c: k, solid: false }); box('wood', q(b * h, a > 0 ? s - .045 : .045, 0), [.085, .09, s - .1], { r: [0, ry, 0], c: k, solid: false }) } }
const barrel = (x, z, c, y = 0) => { lathe('paint', [x, y, z], [[0, 0], [.28, 0], [.29, .02], [.285, .28], [.3, .3], [.285, .32], [.285, .58], [.3, .6], [.285, .62], [.29, .86], [.27, .88], [.26, .86], [0, .86]], { c, n: 22 }); solid([x, y + .44, z], [.5, .88, .5], null, { snd: 'metal' }) }
export function build(meshes = true) {
  // ===== shelter =====
  area = 0; const H = SH.h, d1 = [4 - .0, 6, 2.4] // z from -2 to 0 on the x walls
  wall('conc', [6, 5], [-6, 5], 0, H, { t: .17 }); wall('conc', [-6, -5], [6, -5], 0, H, { t: .17, u: .3 })
  wall('conc', [-6, 5], [-6, -5], 0, H, { t: .17, holes: [[5, 7, 2.4]] }); wall('conc', [6, -5], [6, 5], 0, H, { t: .17, holes: [[3, 5, 2.4]] })
  slab('floor', -6, 6, -5, 5, 0, 1, { t: .17 }); slab('conc', -6, 6, -5, 5, H, -1, { t: .17, hole: [-.75, .75, -4.65, -3.15], c: [.9, .9, .9] })
  for (const x of [-4, -1.45, 1.45, 4]) box('conc', [x, H - .13, 0], [.3, .27, 10], { t: .25, b: .02 }) // ceiling beams
  doorway(-6.4, -1, 2, 2.4, 0, [.7, .55, .15]); doorway(6.4, -1, 2, 2.4, 0, [.15, .5, .62])
  // storm hatch, its shaft and the ladder
  wall('metal', [.75, -3.15], [-.75, -3.15], H, 3.7, { c: DARK }); wall('metal', [-.75, -4.65], [.75, -4.65], H, 3.7, { c: DARK }); wall('metal', [-.75, -3.15], [-.75, -4.65], H, 3.7, { c: DARK }); wall('metal', [.75, -4.65], [.75, -3.15], H, 3.7, { c: DARK })
  box('paint', [0, 3.68, -3.9], [1.46, .12, 1.46], { c: [.72, .62, .16] }); for (const [x, z, w, d] of [[-.86, -3.9, .2, 1.94], [.86, -3.9, .2, 1.94], [0, -3.04, 1.92, .2], [0, -4.76, 1.92, .2]]) box('paint', [x, 3.14, z], [w, .16, d], { c: [.72, .62, .16] })
  for (let i = 0; i < 12; i++) { const a = i / 12 * 6.283; rod('metal', [Math.cos(a) * .3, 3.56, -3.8 + Math.sin(a) * .3], [Math.cos(a + .524) * .3, 3.56, -3.8 + Math.sin(a + .524) * .3], .022, { c: [.6, .15, .1] }) } for (let i = 0; i < 3; i++) { const a = i * 1.047; rod('metal', [Math.cos(a) * .3, 3.56, -3.8 + Math.sin(a) * .3], [-Math.cos(a) * .3, 3.56, -3.8 - Math.sin(a) * .3], .018, { c: [.6, .15, .1] }) }
  solid([0, 3.56, -3.8], [.6, .05, .6], null, { climb: 1, snd: 'metal' }); for (const x of [-.5, .5]) box('metal', [x, 3.55, -4.3], [.14, .14, .4], { c: DARK, climb: 1 })
  ladder(0, -4.86, 0, 3.05, 0); sign('hatch', [0, 2.55, -4.99], 0, 0, 0, { none: 1 }); signs.pop()
  // beds
  const bed = (x, z, ry, k) => { const C = Math.cos(ry), S = Math.sin(ry), q = (a, y, b) => [x + a * C + b * S, y, z - a * S + b * C], r = [0, ry, 0], F = [.3, .33, .25]
    for (const a of [-.98, .98]) { for (const b of [-.42, .42]) box('metal', q(a, a < 0 ? .5 : .4, b), [.05, a < 0 ? 1 : .8, .05], { r, c: F }); for (const y of a < 0 ? [.98, .72] : [.78, .58]) box('metal', q(a, y, 0), [.045, .045, .86], { r, c: F, climb: 1 }) }
    for (const b of [-.42, .42]) box('metal', q(0, .36, b), [1.94, .06, .04], { r, c: F }); box('cloth', q(0, .46, 0), [1.88, .17, .8], { r, c: [.72, .7, .6], b: .06, t: .2 }); box('cloth', q(.24, .485, 0), [1.42, .16, .86], { r, c: k ? [.42, .45, .26] : [.4, .36, .24], b: .06, t: .15 }); box('cloth', q(-.44, .555, 0), [.16, .06, .84], { r, c: [.78, .76, .68], b: .025, solid: false }); box('cloth', q(-.72, .6, 0), [.36, .13, .6], { r: [0, ry + .06 * k, 0], c: [.85, .83, .76], b: .06, t: .1 }) }
  bed(-3.4, -4.4, 0, 1); bed(3.4, -4.4, Math.PI, 0); bed(-3.1, 4.4, Math.PI, 0); bed(-.4, 4.4, Math.PI, 1); bed(3.6, 4.4, 0, 1)
  // shelves with supplies
  const rn = rng(5), shelf = (x, z, ry, L) => { const C = Math.cos(ry), S = Math.sin(ry), q = (a, y, b) => [x + a * C + b * S, y, z - a * S + b * C], r = [0, ry, 0]
    for (const a of [-L / 2, L / 2]) for (const b of [-.22, .22]) box('metal', q(a, 1.05, b), [.045, 2.1, .045], { r, c: [.5, .53, .55], climb: 1 })
    for (const y of [.18, .72, 1.26, 1.82]) { box('metal', q(0, y, 0), [L + .04, .035, .5], { r, c: [.55, .58, .6], climb: 1 }); let a = -L / 2 + .14
      while (a < L / 2 - .16) { const k = rn(); if (k < .4) { const n = 1 + (rn() * 2 | 0), c = [[.75, .2, .14], [.82, .7, .3], [.3, .45, .28], [.7, .72, .74]][rn() * 4 | 0]; for (let i = 0; i < n; i++) for (const b of [-.1, .08]) lathe('enamel', q(a, y + .02 + i * .13, b + rn() * .02), [[0, 0], [.05, 0], [.052, .01], [.05, .02], [.05, .11], [.052, .12], [.045, .125], [0, .12]], { c, n: 14 }); a += .125 }
        else if (k < .7) { const w = .22 + rn() * .16, h = .16 + rn() * .16; box('cloth', q(a + w / 2 - .06, y + .02 + h / 2, 0), [w, h, .34], { r, c: [.62, .5, .34], b: .006, solid: false }); a += w + .04 }
        else if (k < .85) { lathe('enamel', q(a + .06, y + .02, 0), [[0, 0], [.1, 0], [.11, .02], [.11, .22], [.09, .27], [.035, .3], [.035, .34], [0, .34]], { c: [.45, .62, .75], n: 16 }); a += .26 } else { box('enamel', q(a + .08, y + .1, 0), [.24, .16, .3], { r, c: OLIVE, b: .015, solid: false }); a += .32 } } }
    solid(q(0, 1, 0), [L * .96, 1.6, .3], r, { snd: 'metal', nb: 1 }) }
  shelf(-5.68, 2.6, Math.PI / 2, 2.4); shelf(5.68, 2.5, -Math.PI / 2, 2.6); shelf(5.68, -3.55, -Math.PI / 2, 1.8)
  // pipes, boxes, clutter
  for (const [z, r] of [[4.86, .05], [4.7, .035]]) { rod('metal', [-6, 2.75, z], [6, 2.75, z], r, { c: [.55, .3, .2] }) } solid([0, 2.75, 4.8], [12, .1, .24], null, { climb: 1, snd: 'metal' })
  rod('metal', [-5.88, 0, -3], [-5.88, 3.2, -3], .06, { c: [.4, .5, .42] }); solid([-5.88, 1.6, -3], [.12, 3.2, .12], null, { climb: 1, snd: 'metal' })
  box('enamel', [-5.9, 1.5, -3.7], [.16, .7, .5], { c: [.6, .62, .6] }); crate(-5.3, 0, -4.4, .7, .1); crate(1.7, 0, 4.35, .55, .3); box('paint', [2.35, .2, 4.4], [.45, .4, .2], { c: [.5, .16, .12] })
  for (let i = 0; i < 7; i++) for (let j = 0; j < 3; j++) box('cloth', [2.1 - (j % 2) * .2 + i * .0 + 2.75, .11 + j * .19, .55 + i * .42 - 6 + (j % 2) * .2 + 5.6], [.3, .2, .44], { c: [.66, .58, .42], b: .08, t: .15, solid: false, r: [0, 0, 0] }); solid([4.85, .3, 1.8], [.3, .58, 2.9], null, { snd: 'cloth' })
  // the computer: this is only what hands and bullets feel. tools/pc.mjs sculpts and lights what you see (game/pc.bin)
  oy = 0; spots.pc = { scr: [0, .96, -.036], sw: 1, sh: .68 }
  { const P = (p, s, r, snd = 'enamel') => solid(p, s, r, { snd, tag: 'pc' }); P([0, .405, 0], [2, .05, 1.05]); for (const x of [-.74, .74]) P([x, .2, 0], [.44, .39, .96], null, 'metal'); P([0, .235, -.44], [1.06, .3, .03], null, 'metal'); P([0, .97, -.1], [1.24, 1, .15]); P([0, .945, -.25], [1, .74, .2]); P([0, .925, -.4], [.8, .6, .2]); P([0, .455, -.27], [.6, .05, .6])
    P([0, .475, .335], [1.17, .05, .47], [.22, 0, 0]); P([-.81, .56, -.16], [.3, .24, .29], null, 'metal'); P([.82, .478, .3], [.085, .096, .085]) }
  oy = 0; lamp(0, 0, 2.35, 1.4, 2.95, WARM, 3.4, 9); lamp(0, -3.4, 2.4, -2.6, 2.95, WARM, 2.6, 8); lamp(0, 3.4, 2.4, -2.6, 2.95, WARM, 2.6, 8); lamp(0, -3, 2.4, 2.9, 2.95, WARM, 2.2, 8); lamp(0, 3.2, 2.4, 2.9, 2.95, WARM, 2.2, 8)
  glow([1.25, 2.7, -4.93], [.16, .12, .1], [4, .3, .15]); light(0, [1.25, 2.68, -4.75], [1, .12, .06], .8, 4); light(0, [0, 1.16, .16], [.25, 1, .55], .2, 3)
  // Mags's corner: a stool, and the radio she keeps running
  box('wood', [-1.95, .21, -.62], [.42, .42, .42], { c: [.5, .38, .26], t: .5 }); box('cloth', [-1.95, .435, -.62], [.4, .05, .4], { c: [.4, .2, .14], b: .02, t: .2, solid: false }); { const X = -2.72, Z = -.7; box('wood', [X, .6, Z], [.62, .05, .5], { c: [.46, .36, .26], t: .6 }); for (const a of [-.27, .27]) for (const b of [-.21, .21]) box('wood', [X + a, .29, Z + b], [.05, .58, .05], { c: [.4, .31, .22], solid: false }); solid([X, .3, Z], [.6, .58, .48], null, { snd: 'wood', nb: 1 }); box('enamel', [X, .79, Z - .04], [.52, .32, .3], { c: [.24, .28, .2], b: .018, t: .3 }); box('enamel', [X, .79, Z + .112], [.48, .28, .012], { c: [.12, .13, .12], solid: false }); glow([X - .09, .85, Z + .12], [.22, .07, .006], [3.2, 2.1, .8]); glow([X + .2, .9, Z + .12], [.016, .016, .01], [3, .3, .15]); for (const [a, b, r] of [[.1, .84, .024], [.18, .82, .03], [-.17, .72, .022], [-.1, .72, .022]]) lathe('metal', [X + a, b, Z + .118], [[0, .03], [r, .028], [r * 1.1, 0]].reverse(), { c: [.55, .52, .45], r: [Math.PI / 2, 0, 0], n: 18 }); for (let i = 0; i < 6; i++) box('metal', [X + .09, .69 + i * .016, Z + .12], [.2, .006, .008], { c: [.4, .4, .38], solid: false }); rod('metal', [X + .2, .94, Z - .12], [X + .3, 1.66, Z - .2], .006, { c: [.6, .6, .6], n: 6 }); rod('metal', [X - .33, .625, Z + .16], [X - .33, .72, Z + .16], .02, { c: [.5, .5, .5], n: 10 }); light(0, [X - .05, .85, Z + .3], [1, .6, .25], .35, 2.4); spots.radio = [X, .82, Z] }
  sign('mines', [-5.96, 2.78, -1], Math.PI / 2, 2.5, .56); sign('shop', [5.96, 2.78, -1], -Math.PI / 2, 2, .56); sign('minespost', [-3.9, 1.35, .75], .5, 1.25, .46); box('wood', [-3.93, .62, .69], [.08, 1.24, .08], { c: [.6, .46, .32], r: [0, .5, 0] }); box('wood', [-3.915, 1.35, .72], [1.3, .5, .04], { c: [.6, .46, .32], r: [0, .5, 0] })
  sign('storm', [2.1, 1.9, -4.96], 0, .9, 1.2); sign('rules', [-1.9, 1.8, -4.96], 0, .8, 1.06)
  // ===== big container =====
  area = 1; const K = CO, blue = [.09, .2, .29], CR = .3
  wall('paint', [K.x1, K.z1], [K.x0, K.z1], 0, K.h, { corr: CR, tv: .5, c: blue }); wall('paint', [K.x0, K.z0], [K.x1, K.z0], 0, K.h, { corr: CR, tv: .5, c: blue, u: .4 })
  wall('paint', [K.x1, K.z0], [K.x1, K.z1], 0, K.h, { corr: CR, tv: .5, c: blue, holes: [[3.5, 5.5, 2.4]] }); wall('paint', [K.x0, K.z1], [K.x0, K.z0], 0, K.h, { corr: CR, tv: .5, c: blue, holes: [[3, 6, 3]] })
  slab('wood', K.x0, K.x1, K.z0, K.z1, 0, 1, { t: .3, c: [.52, .44, .36] }); slab('paint', K.x0, K.x1, K.z0, K.z1, K.h, -1, { t: .5, c: blue })
  for (let x = K.x0 + 1.3; x < K.x1; x += 2.6) { box('metal', [x, K.h - .1, -1], [.14, .2, 9], { c: [.2, .26, .32], climb: 1 }) } for (const z of [K.z0 + .1, K.z1 - .1]) { box('paint', [-19.8, .12, z], [26, .24, .18], { c: [.12, .22, .32], t: .5 }); box('paint', [-19.8, 9.9, z], [26, .2, .18], { c: [.12, .22, .32], t: .6 }) }
  for (const x of [K.x0 + .1, K.x1 - .1]) for (const z of [K.z0 + .1, K.z1 - .1]) box('paint', [x, 5, z], [.22, 10, .22], { c: [.12, .22, .32], climb: 1 })
  doorway(-33.15, -1, 3, 3, 0, [.7, .55, .15])
  // machine
  oy = -.3; const M = spots.mc = { scr: [-18.75, 1.42, -4.33], sw: 1.3, sh: 1.0, buy: [-18.75, .56, -4.12], hop: [-16.85, 1.02, -4.72] }, G = [.22, .34, .22]
  box('enamel', [-18, .55, -4.85], [3.5, 1.1, 1.1], { c: G, t: .2, b: .03 }); box('enamel', [-18.75, 1.72, -4.85], [1.9, 1.5, .98], { c: G, t: .2, b: .05 }); box('metal', [-18.75, 2.5, -4.85], [2, .08, 1.06], { c: DARK })
  box('glow', [-18.75, 1.72, -4.352], [1.32, 1.02, .02], { c: [.01, .012, .01], solid: false }); for (const [x, y, w, h] of [[-18.75, 2.28, 1.5, .1], [-18.75, 1.16, 1.5, .1], [-19.45, 1.72, .1, 1.2], [-18.05, 1.72, .1, 1.2]]) box('metal', [x, y, -4.33], [w, h, .08], { c: STEEL, solid: false })
  for (const x of [-19.6, -16.4]) for (const y of [.12, .98]) lathe('metal', [x, y, -4.3], [[0, .03], [.025, .025], [.035, 0]].reverse(), { r: [Math.PI / 2, 0, 0], c: STEEL, n: 8 }); box('enamel', [-18, .1, -4.27], [3.5, .16, .04], { c: [.75, .6, .1], solid: false })
  // grinder: hopper with rollers, top right
  const hp = M.hop; for (const [dx, dz, sx, sz, rx, rz] of [[-.42, 0, .04, .86, 0, .35], [.42, 0, .04, .86, 0, -.35], [0, -.38, .84, .04, -.35, 0], [0, .38, .84, .04, .35, 0]]) box('metal', [hp[0] + dx, 1.32, hp[2] + dz], [sx, .5, sz], { c: [.8, .5, .2], r: [rx, 0, rz], b: .008 })
  box('metal', [hp[0], 1.12, hp[2]], [.7, .06, .7], { c: DARK }); for (const s of [-1, 1]) { rod('metal', [hp[0] - .3, 1.2, hp[2] + s * .1], [hp[0] + .3, 1.2, hp[2] + s * .1], .075, { c: STEEL, n: 12 }); for (let i = 0; i < 6; i++) for (let k = 0; k < 6; k++) { const a = k * 1.047 + i * .5; box('metal', [hp[0] - .25 + i * .1, 1.2 + Math.sin(a) * .085, hp[2] + s * .1 + Math.cos(a) * .085], [.035, .05, .035], { r: [-a, 0, 0], c: STEEL, solid: false, b: .004 }) } }
  for (let k = 0; k < 2; k++) { lathe('metal', [-17.55 + k * .35, 2.2, -5.1], [[.09, 0], [.09, 1.6], [.12, 1.62], [.12, 1.7], [.07, 1.7]], { c: [.4, .3, .22], n: 14 }); rod('metal', [-17.55 + k * .35, 1.1, -5.1], [-17.55 + k * .35, 2.3, -5.1], .09, { c: [.4, .3, .22] }) }
  rod('metal', [-16.3, .8, -5.0], [-16.3, 1.6, -5.0], .05, { c: [.5, .2, .14] }); box('metal', [-18, .42, -4.24], [.7, .5, .12], { c: DARK, solid: false }); box('metal', [-18, .18, -4.08], [.8, .05, .34], { c: STEEL })
  oy = 0 // cargo to climb
  crate(-9, 0, 2.3, 1.2, .1); crate(-10.6, 0, 2.5, 1.1, -.15); crate(-9.7, 1.18, 2.45, 1, .3); crate(-13, 0, 2.6, .9, .2); crate(-30.4, 0, 2.4, 1.3, 0); crate(-30.3, 1.3, 2.4, 1, .25); crate(-28.8, 0, 2.6, .9, .1); barrel(-12, -4.8, [.62, .16, .1]); barrel(-12.7, -4.9, [.62, .16, .1]); barrel(-12.3, -4.2, [.2, .35, .5]); barrel(-27, -4.9, [.75, .6, .12]); barrel(-26.3, -4.8, [.62, .16, .1]); barrel(-23, 2.9, [.2, .35, .5])
  ladder(-24.5, 3.38, 0, 7.6, 0); box('metal', [-24.5, 7.6, 2.2], [9, .1, 2.4], { c: [.4, .42, .42], climb: 1, t: .4 }); for (const x of [-28.9, -26.7, -22.3, -20.1]) box('metal', [x, 8.1, 1.05], [.05, 1, .05], { c: [.75, .6, .12], climb: 1 }); box('metal', [-24.5, 8.6, 1.05], [9, .05, .05], { c: [.75, .6, .12], climb: 1 }); for (const x of [-28.5, -20.5]) box('metal', [x, 7.2, 3.1], [.1, .9, .1], { r: [.8, 0, 0], c: DARK })
  crate(-27.9, 7.65, 2.6, .8, .2); barrel(-21, 2.7, [.62, .16, .1], 7.65)
  // storm rails: something to hold on to when the wind comes
  spots.rails = [[-14.6, 3.5, -1], [-17.8, 3.5, -1], [-27.6, 3.5, -1], [-9.4, -5.5, 1], [-14.2, -5.5, 1], [-23.4, -5.5, 1], [-30.2, -5.5, 1]]; for (const [x, z, k] of spots.rails) { for (const y of [.5, .98, 1.46]) box('metal', [x, y, z + k * .2], [2.1, .06, .06], { c: [.8, .6, .08], climb: 1, b: .02 }); for (const e of [-.95, .95]) { box('metal', [x + e, .98, z + k * .2], [.07, 1.15, .07], { c: [.8, .6, .08], climb: 1, b: .02 }); for (const y of [.55, 1.4]) box('metal', [x + e, y, z + k * .11], [.05, .05, .2], { c: DARK, solid: false }) } solid([x, .98, z + k * .2], [2.1, 1, .04], null, { climb: 1, snd: 'metal', nb: 1 }) }
  for (const [x, z] of [[-10, -1], [-16.5, -1], [-23, -1], [-29.5, -1]]) lamp(1, x, 7.4, z, 9.9, COOL, 20, 15); lamp(1, -17.6, 3.2, -3.4, 9.9, WARM, 4, 7); light(1, [-18.75, 1.42, -3.95], [.9, .85, .5], .25, 3)
  sign('mines2', [-32.74, 3.75, -1], Math.PI / 2, 3.2, .8); sign('stencil', [-20, 6, -5.44], 0, 9, 2.2); sign('grind', [-16.85, .36, -4.285], 0, .9, .42)
  // ===== mine =====
  area = 2; const rs = rng(77)
  if (meshes) { const NS = 340, NA = 60, T = TILE.rock
    const sv = s => Math.min(s, MLEN - .02), pt = (s, a) => { const x = MX - sv(s), w = mineW(sv(s)), h = mineH(sv(s)), cz = mineZ(sv(s)), cy = mineY(sv(s)) + Math.max(.02, h * .38), da = Math.cos(a), db = Math.sin(a); let lo = 0, hi = Math.max(w, h) * 1.6 + 1; let r = 0; while (r < hi && mainF(x, cy + db * r, cz + da * r) > 0) r += .06; lo = Math.max(0, r - .06); hi = r; for (let i = 0; i < 12; i++) { const m = (lo + hi) / 2; mainF(x, cy + db * m, cz + da * m) > 0 ? lo = m : hi = m } return [x, cy + db * lo, cz + da * lo, lo] }
    for (let ch = 0; ch < 10; ch++) { const s0 = ch * NS / 10; batches.set('2|rock' + ch, { area: 2, m: 'rock', pos: [], nrm: [], uv: [], col: [], idx: [] })
      const A = batches.get('2|rock' + ch), P = [], N = []
      for (let j = 0; j <= NS / 10; j++) for (let i = 0; i <= NA; i++) { const s = (s0 + j) / NS * MLEN, q = pt(s, i / NA * 6.28318), e = .05, g = (a, b, c) => mainF(q[0] + a, q[1] + b, q[2] + c); let n = [g(e, 0, 0) - g(-e, 0, 0), g(0, e, 0) - g(0, -e, 0), g(0, 0, e) - g(0, 0, -e)]; if (s < .1) n[0] = 0; const l = Math.hypot(...n) || 1; n = n.map(x => x / l); P.push(q); N.push(n) }
      const w = NA + 1; { const B = A; const map = new Map(), vid = k => { let v = map.get(k); if (v === undefined) { const q = P[k], n = N[k], i = k % w, j = (k - i) / w, sh = .75 + .25 * noise(q[0] * .3, q[1] * .3, q[2] * .3), t = [sh, sh * .97, sh * .92]; v = V(B, q, n, i / NA * 6, (s0 + j) / NS * MLEN / T, t); map.set(k, v) } return v }
        for (let j = 0; j < NS / 10; j++) for (let i = 0; i < NA; i++) { const a = j * w + i, b = a + 1, c = a + w, d = c + 1; if ([a, b, c, d].every(k => caveF(...P[k].slice(0, 3)) > -.02)) continue; B.idx.push(vid(a), vid(c), vid(b), vid(b), vid(c), vid(d)) } } }
    { batches.set('2|rockS', { area: 2, m: 'rock', pos: [], nrm: [], uv: [], col: [], idx: [] }); const B = batches.get('2|rockS'), NV = 44, NB = 46, X = MX - CAVE.s, Z0 = mineZ(CAVE.s), id = [], at = []
      for (let j = 0; j <= NV; j++) for (let i = 0; i <= NB; i++) { const v = Math.min(CAVE.v1 + .25, mix(CAVE.v0 - .4, CAVE.v1 + .3, j / NV)), a = i / NB * 6.28318, da = Math.cos(a), db = Math.sin(a), cy = mineY(CAVE.s) + caveH(v) * .38; let r = 0; while (r < 5 && caveF(X + da * r, cy + db * r, Z0 + v) > 0) r += .05; let lo = Math.max(0, r - .05), hi = r; for (let k = 0; k < 12; k++) { const m = (lo + hi) / 2; caveF(X + da * m, cy + db * m, Z0 + v) > 0 ? lo = m : hi = m } const q = [X + da * lo, cy + db * lo, Z0 + v], e = .05, g = (x, y, z) => caveF(q[0] + x, q[1] + y, q[2] + z); let n = [g(e, 0, 0) - g(-e, 0, 0), g(0, e, 0) - g(0, -e, 0), g(0, 0, e) - g(0, 0, -e)]; const l = Math.hypot(...n) || 1; n = n.map(x => x / l); const sh = .75 + .25 * noise(q[0] * .3, q[1] * .3, q[2] * .3); at.push(q); id.push(V(B, q, n, i / NB * 4, v / T, [sh, sh * .97, sh * .92])) }
      for (let j = 0; j < NV; j++) for (let i = 0; i < NB; i++) { const a = j * (NB + 1) + i, b = a + 1, c = a + NB + 1, d = c + 1; if ([a, b, c, d].every(k => mainF(...at[k]) > .03)) continue; B.idx.push(id[a], id[c], id[b], id[b], id[c], id[d]) } } }
  const mp = (s, a = 0, b = 0) => [MX - s, mineY(s) + b, mineZ(s) + a]
  // stone face around the entrance
  for (const [z, w] of [[-4.6, 4.2], [2.6, 4.2]]) box('conc', [MX - .05, 2.2, z], [.3, 4.8, w], { solid: false, t: .4 }); box('conc', [MX - .05, 4, -1], [.3, 2, 3.02], { solid: false, t: .4 })
  let nl = 0; for (let s = 3; s < 128; s += 6.5) { const w = mineW(s), h = mineH(s), big = w > 3.7; const ang = Math.atan2(mineZ(s + .5) - mineZ(s - .5), 1), ry = ang, C = Math.cos(ry), S = Math.sin(ry)
    if (!big) { let hw = Math.min(w * .84, 2.5); const top = Math.min(h * .84, 2.75), at = a => [MX - s + a * S * 1, mineY(s), mineZ(s) + a * C], cc = [.62, .5, .38].map(v => v * (.85 + rs() * .3))
      for (const k of [-1, 1]) { const q = at(k * hw); box('wood', [q[0], q[1] + top / 2 - .1, q[2]], [.22, top + .2, .22], { r: [k * -.05, ry, 0], c: cc, climb: 1 }); const e = at(k * (hw - .3)); box('wood', [e[0], e[1] + top - .3, e[2]], [.12, .75, .12], { r: [k * .75, ry, 0], c: cc, climb: 1 }) } const q = at(0); box('wood', [q[0], q[1] + top + .1, q[2]], [.26, .26, hw * 2 + .5], { r: [0, ry, (rs() - .5) * .04], c: cc, climb: 1 })
      const dark = s > 44 && s < 62 || s > 103; if (nl++ % 2 == 0 && !dark && !(s > 92 && s < 104)) lamp(2, q[0] + .3, q[1] + top - .42, q[2], q[1] + top, WARM, 5.2, 11) }
    else if (Math.abs(s - 72) < 9) { const top = ray(MX - s, mineY(s) + 1.5, mineZ(s), 0, 1, 0, 12) + 1.5; lamp(2, MX - s, mineY(s) + Math.min(4.6, top - 1), mineZ(s), mineY(s) + top, s > 72 ? COOL : WARM, 13, 14) } else if (s < 100) { const top = mineH(s) * .8; lamp(2, MX - s, mineY(s) + top - .7, mineZ(s), mineY(s) + top + .5, WARM, 6, 11) } }
  // rails, sleepers, carts
  if (meshes) for (const k of [-.36, .36]) for (let s = .6; s < 112; s += 1.4) { const a = mp(s, k + .0, .1), b = mp(s + 1.4, k, .1); rod('metal', a, b, .032, { c: [.5, .42, .36], n: 6 }) } if (meshes) for (let s = .8; s < 112; s += .8) { const q = mp(s, 0, .035); box('wood', q, [.2, .09, 1.15], { r: [0, Math.atan2(mineZ(s + .5) - mineZ(s - .5), 1), 0], c: [.4, .32, .25], solid: false, t: 1 }) }
  const cart = s => { const q = mp(s), r = [0, Math.atan2(mineZ(s + .5) - mineZ(s - .5), 1), 0]; box('paint', [q[0], q[1] + .42, q[2]], [1.3, .1, .8], { r, c: [.4, .2, .12] }); for (const [a, b, sx, sz] of [[0, .42, 1.4, .06], [0, -.42, 1.4, .06], [.68, 0, .06, .9], [-.68, 0, .06, .9]]) { const C = Math.cos(r[1]), S = Math.sin(r[1]); box('paint', [q[0] + a * C + b * S, q[1] + .72, q[2] - a * S + b * C], [sx, .6, sz], { r, c: [.45, .24, .14], climb: 1 }) } for (const a of [-.4, .4]) for (const b of [-.36, .36]) { const C = Math.cos(r[1]), S = Math.sin(r[1]); lathe('metal', [q[0] + a * C + b * S, q[1] + .24, q[2] - a * S + b * C], [[0, -.04], [.15, -.04], [.15, .04], [0, .04]], { r: [Math.PI / 2, r[1], 0].map((v, i) => i == 1 ? 0 : v), c: DARK, n: 14 }) } }
  cart(22); cart(78); for (const [s, a, sz] of [[10, 1.7, .6], [35, -2.6, .8], [36, -2.2, .6], [66, 4.5, 1], [67.3, 4.7, .8], [67, 4.5, .6], [80, -4.6, 1], [118, 3, .9], [120, 3.4, .7]]) { const q = mp(s, a); q[1] -= ray(q[0], q[1] + 1.2, q[2], 0, -1, 0, 4) - 1.2 < 2 ? ray(q[0], q[1] + 1.2, q[2], 0, -1, 0, 4) - 1.2 : 0; crate(q[0], q[1] - .03 + (sz == .6 && s == 67 ? .9 : 0), q[2], sz, s) }
  // flooded part: work lamps on the walls that shine teal over the water
  for (const [s, k] of [[95, 1], [100.5, -1]]) { const y = WATER.y + 1.15, t = ray(MX - s, y, mineZ(s), 0, 0, k, 8), z = mineZ(s) + k * (t - .12); box('metal', [MX - s, y, z], [.22, .32, .12], { c: DARK, solid: false }); glow([MX - s, y, z - k * .07], [.14, .22, .04], [.5, 2.6, 2.4]); light(2, [MX - s, y, z - k * .4], [.35, 1, .92], 6.5, 10) }
  // powder store: a timber doorway, a lantern inside and the warning over it
  { const X = MX - CAVE.s, Y = mineY(CAVE.s), Z = mineZ(CAVE.s), cc = [.5, .4, .3]; const wz = k => { const t = ray(X + k, Y + 1.6, Z, 0, 0, 1, 9); return Z + Math.min(t, 5.4) }, L = Math.min(wz(-1.75), 5.2 + Z), Rr = Math.min(wz(1.75), 5.2 + Z), zf = Math.min(L, Rr) - .12; for (const k of [-1, 1]) box('wood', [X + k * 1.5, Y + 1.2, zf + .8], [.36, 2.9, 1.7], { c: cc, climb: 1, r: [0, 0, k * .03], t: .3 }); box('wood', [X, Y + 2.62, zf + .75], [3.8, .4, 1.7], { c: cc, climb: 1, t: .3 }); sign('tnt', [X, Y + 2.62, zf - .11], Math.PI, 2.1, .34); lamp(2, X + .5, Y + 2.25, Z + 9, Y + 3.7, WARM, 5, 8)
    crate(X - .55, Y, Z + 11.1, 1.15, .2); crate(X + .7, Y, Z + 11, 1, -.25); crate(X + .05, Y + 1.12, Z + 11.15, .95, .5); crate(X - 1.55, Y, Z + 10.5, .7, .8)
    // the plug: these are switched off when it is blown open
    spots.rubble = [[-.75, .45, 5.35, 1.15], [.7, .4, 5.3, 1.1], [0, 1.15, 5.45, 1.2], [-.8, 1.65, 5.5, 1], [.85, 1.6, 5.45, 1.05], [.05, 2.15, 5.5, 1.1], [-.1, .35, 5.8, 1]].map(([a, b, v, z], i) => solid([X + a, Y + b, Z + v], [z, z * .86, z * .9], [i * .7, i * 1.3, i], { snd: 'rock', nb: 1, tag: 'rub' })) }
  // dynamite boxes: game.js draws them, sets them off and brings them back
  spots.tnt = [[30.5, -2.5], [37.6, 2.4], [40.3, 2.1], [51, 1.35], [58.5, -1.75], [65.5, -4.2], [73, 5.2], [77.5, 3.6], [86.5, 1.7], [111, 1.5], [117, -3.2], [124.5, 4.2]].map(([s, a], i) => { const q = mp(s, a), f = ray(q[0], q[1] + 1.2, q[2], 0, -1, 0, 5); q[1] += 1.2 - f + .23; const ry = i * 1.9 % 3.1; return { s, p: q, ry, q: solid(q, [.66, .46, .5], [0, ry, 0], { snd: 'wood', nb: 1, tag: 'tnt' }) } })
  // tall crates: a low step beside a high one that only something with hands can get up on
  for (const [s, a, k] of [[47.5, -1.45, 1], [55, 1.45, -1], [67.5, 3.4, -1], [75.5, -4.2, 1], [88.5, -1.6, 1], [113.5, -2, 1], [121.5, 2.6, -1]]) { const put = (s, a, z, r) => { const q = mp(s, a), f = ray(q[0], q[1] + 2.2, q[2], 0, -1, 0, 6); crate(q[0], q[1] + 2.2 - f - .04, q[2], z, r) }; put(s, a, 1.7, .06 * k); put(s + 1.36, a + k * .1, .86, -.1 * k) }
  sign('danger', [MX - .24, 3.35, -1], -Math.PI / 2, 2.4, .5)
  // ===== shop =====
  area = 3; const Q = SP, red = [.38, .1, .065], WH = [.74, .75, .74], cr = { corr: .3, tv: .4 }, hs = d => HALLS.filter(h => h.d == d)
  wall('paint', [Q.x1, Q.z1], [Q.x0, Q.z1], 0, Q.h, { ...cr, c: red, holes: hs(1).map(h => [Q.x1 - h.x1, Q.x1 - h.x0, 9]) }); wall('paint', [Q.x0, Q.z0], [Q.x1, Q.z0], 0, Q.h, { ...cr, c: red, holes: hs(-1).map(h => [h.x0 - Q.x0, h.x1 - Q.x0, 9]) })
  wall('paint', [Q.x0, Q.z1], [Q.x0, Q.z0], 0, Q.h, { ...cr, c: red, holes: [[1.2, 3.2, 2.4]] }); wall('paint', [Q.x1, Q.z0], [Q.x1, Q.z1], 0, Q.h, { ...cr, c: red, holes: [[1.65, 2.75, 1.8]] })
  slab('floor', Q.x0, Q.x1, Q.z0, Q.z1, 0, 1, { t: .35, c: [.8, .8, .82] }); slab('paint', Q.x0, Q.x1, Q.z0, Q.z1, Q.h, -1, { t: .4, c: WH })
  const cols = [[.1, .25, .32], [.55, .36, .06], [.14, .26, .13], [.26, .2, .3]]
  HALLS.forEach((h, i) => { const c = cols[i], f = h.d > 0; wall('paint', [h.x0, h.z1], [h.x0, h.z0], 0, Q.h, { ...cr, c }); wall('paint', [h.x1, h.z0], [h.x1, h.z1], 0, Q.h, { ...cr, c }); f ? wall('paint', [h.x1, h.z1], [h.x0, h.z1], 0, Q.h, { ...cr, c }) : wall('paint', [h.x0, h.z0], [h.x1, h.z0], 0, Q.h, { ...cr, c })
    slab('floor', h.x0, h.x1, h.z0, h.z1, 0, 1, { t: .35, c: [.75, .75, .78] }); slab('paint', h.x0, h.x1, h.z0, h.z1, Q.h, -1, { t: .4, c: WH }); const zz = f ? Q.z1 : Q.z0; for (const x of [h.x0, h.x1]) box('metal', [x, 1.6, zz], [.16, 3.2, .16], { c: [.7, .55, .15], climb: 1 }); box('metal', [h.x, 2.86, zz], [3.6, .5, .1], { c: DARK, climb: 1 }); sign('hall' + i, [h.x, 2.86, zz - h.d * .06], f ? Math.PI : 0, 3, .42)
    for (const k of [2.6, 6.2]) { const z = f ? h.z0 + k : h.z1 - k; glow([h.x, 3.12, z], [1.5, .05, .12], [3, 3.2, 3.4]); box('metal', [h.x, 3.17, z], [1.7, .06, .22], { c: WH, solid: false }); light(3, [h.x, 3.0, z], COOL, 3.8, 8, 1) }
    for (const k of [2.4, 4.6, 6.8]) for (const s of [-1, 1]) stand(h.x + s * 1.35, f ? h.z0 + k : h.z1 - k, s > 0 ? -Math.PI / 2 : Math.PI / 2) })
  function stand(x, z, ry) { const C = Math.cos(ry), S = Math.sin(ry), q = (a, y, b) => [x + a * C + b * S, y, z - a * S + b * C], r = [0, ry, 0]; box('enamel', q(0, .35, 0), [1, .7, .6], { r, c: [.16, .17, .18], b: .02, t: .2 }); box('metal', q(0, .71, 0), [1.04, .04, .64], { r, c: STEEL }); for (const a of [-.48, .48]) for (const b of [-.28, .28]) box('metal', q(a, 1.13, b), [.025, .8, .025], { r, c: STEEL, solid: false }); box('metal', q(0, 1.54, 0), [1, .04, .6], { r, c: STEEL, climb: 1 }); box('glow', q(0, 1.515, .1), [.8, .01, .04], { r, c: [3, 2.7, 2.1], solid: false }); solid(q(0, 1.1, 0), [.96, .8, .54], r, { snd: 'metal', nb: 1 })
    box('cloth', q(0, .9, 0), [.62, .34, .36], { r: [0, ry + .1, 0], c: [.46, .44, .36], b: .1, t: .12, solid: false }); signs.push({ k: 'soon', p: q(0, .4, .306), ry, w: .8, h: .3, area: 3 }) }
  for (let x = 9; x < 47; x += 3.8) { glow([x, 3.12, -1], [1.7, .05, .12], [3, 3.2, 3.4]); box('metal', [x, 3.17, -1], [1.9, .06, .22], { c: WH, solid: false }); light(3, [x, 3.0, -1], COOL, 3.6, 8, 1) }
  for (const x of [11, 20, 28, 36, 45]) { for (const z of [Q.z0 + .32, Q.z1 - .32]) if (!HALLS.some(h => Math.abs(h.x - x) < 2.6 && (h.d > 0) == (z > -1))) stand(x, z, z > -1 ? Math.PI : 0) } crate(46.8, 0, .4, .9, .1); crate(46.9, 0, -2.4, 1.1, -.1); crate(46.8, 1.1, -2.4, .7, .3)
  sign('shopin', [47.93, 2.42, -1], -Math.PI / 2, 2.6, .62)
  // ===== the weapons locker, between the two little doors =====
  { const A = { x0: 48.7, x1: 58, z0: -4.6, z1: 2.6, h: 3.1 }, cc = [.86, .86, .82]; wall('conc', [A.x1, A.z1], [A.x0, A.z1], 0, A.h, { t: .25, c: cc }); wall('conc', [A.x0, A.z0], [A.x1, A.z0], 0, A.h, { t: .25, c: cc }); wall('conc', [A.x0, A.z1], [A.x0, A.z0], 0, A.h, { t: .25, c: cc, holes: [[3.05, 4.15, 1.8]] }); wall('conc', [A.x1, A.z0], [A.x1, A.z1], 0, A.h, { t: .25, c: cc, holes: [[3.05, 4.15, 1.8]] }); slab('floor', A.x0, A.x1, A.z0, A.z1, 0, 1, { t: .3, c: [.7, .7, .7] }); slab('conc', A.x0, A.x1, A.z0, A.z1, A.h, -1, { t: .3, c: cc })
    for (const x of [51.6, 55.2]) box('conc', [x, A.h - .12, -1], [.28, .24, 7.2], { t: .3, b: .02 })
    // a pegboard and a shelf along each side wall. game.js hangs what is for sale
    spots.rack = []; for (const [z, k] of [[A.z0, 1], [A.z1, -1]]) { box('wood', [53.35, 1.55, z + k * .05], [7.4, 1.5, .06], { c: [.34, .36, .27], t: .4 }); for (const y of [.84, 2.3]) box('metal', [53.35, y, z + k * .09], [7.5, .05, .12], { c: DARK, climb: 1 }); box('wood', [53.35, .62, z + k * .3], [7.4, .06, .56], { c: [.5, .4, .3], t: .4 }); for (const x of [49.9, 53.35, 56.8]) box('wood', [x, .3, z + k * .3], [.1, .6, .5], { c: [.42, .33, .25] }); for (const x of [51, 53.35, 55.7]) spots.rack.push({ p: [x, 1.5, z + k * .17], k }) }
    for (const x of [50.6, 53.35, 56.1]) lamp(3, x, 2.5, -1, 2.86, WARM, 3, 7); for (const [x, z, sz, ry] of [[49.3, 1.9, .7, .2], [57.4, -3.9, .8, -.2]]) crate(x, 0, z, sz, ry, [.5, .55, .36]); sign('locker', [53.35, 2.66, A.z0 + .03], 0, 2.6, .4); sign('leave', [57.93, 2.25, -1], -Math.PI / 2, 1.9, .44) }
  const neck = (x0, x1) => { const m = (x0 + x1) / 2, w = x1 - x0, o = { t: .3, c: [.6, .6, .56], solid: false }; for (const z of [-1.75, -.25]) box('conc', [m, 1.2, z], [w, 2.4, .4], o); box('conc', [m, 2.3, -1], [w, 1, 1.9], o); box('conc', [m, -.05, -1], [w, .1, 1.2], o) }; neck(47.98, 48.72); doorway(48.35, -1, 1.1, 1.8, 0, [.16, .3, .5]);
  // ===== the front =====
  area = 4; if (meshes) { const nx = 142, nz = 112, X = i => FX.x0 + (FX.x1 - FX.x0) * i / nx, Z = j => FX.z0 + (FX.z1 - FX.z0) * j / nz; // finer where the trenches are
    const P = (x0, x1, z0, z1, st) => patch('gravel', Math.round((x1 - x0) / st), Math.round((z1 - z0) / st), (i, j) => { const x = Math.min(x1, x0 + i * st), z = Math.min(z1, z0 + j * st), y = groundAt(x, z), e = .25, n = [groundAt(x - e, z) - groundAt(x + e, z), 2 * e, groundAt(x, z - e) - groundAt(x, z + e)], l = Math.hypot(...n), wetk = smooth(.9, .1, y); let k = .72 + .3 * noise(x * .13, 5, z * .13) + .16 * noise(x * .6, 2, z * .6); return [[x, y, z], n.map(v => v / l), x / 2.6, z / 2.6, [.66 * (k *= 1 - .5 * Math.max(0, ...HOLES.map(h => 1 - Math.hypot(x - h[0], z - h[1]) / h[2] / 1.25))) * (1 - .4 * wetk), .52 * k * (1 - .38 * wetk), .38 * k * (1 - .33 * wetk)]] }, W1, null, true)
    P(59, 71, FX.z0, FX.z1, .5); P(71, 155, FX.z0, FX.z1, 1); P(155, FX.x1, FX.z0, FX.z1, .5) }
  neck(57.98, 59); doorway(58.75, -1, 1.1, 1.8, 0, [.16, .3, .5]); for (const [z, w] of [[-3.9, 4.8], [1.9, 4.8]]) box('conc', [59.16, 1.5, z], [.5, 5, w], { t: .4, c: [.6, .6, .56] }); box('conc', [59.16, 2.9, -1], [.5, 2.2, 1.12], { t: .3, c: [.6, .6, .56] }); box('conc', [60.3, 4.15, -1], [3.4, .34, 8.4], { t: .5, c: [.55, .55, .5] }); for (const z of [-4.9, 2.9]) box('conc', [61.7, 2, z], [.5, 4.2, .5], { c: [.55, .55, .5], climb: 1 }); lamp(4, 60.6, 2.9, -1, 3.95, WARM, 3.4, 7); sign('back', [59.43, 2.12, -1], Math.PI / 2, 1.7, .4)
  const gy = groundAt, tim = [.5, .4, .3], sh = (c, a, b) => { const k = a + rs() * b; return c.map(v => v * k) }
  // trench boards and posts, duckboards on the floor
  for (const [ti, tx] of TR.entries()) for (let z = -24; z < 23; z += 2) { const x = tx + zig(z + 1); if (Math.abs(z + 1 + 1) < 3.2 && (ti || true)) continue; const ry = Math.atan2(zig(z + 2) - zig(z), 2); for (const k of [-1, 1]) { for (let i = 0; i < 4; i++) box('wood', [x + k * 1.42, .2 + i * .36, z + 1], [.05, .33, 2.08], { r: [0, ry, 0], c: sh(tim, .75, .5), climb: 1, t: 1.1, flat: 1 }); box('wood', [x + k * 1.36, .8, z + 2], [.11, 1.7, .11], { c: tim, climb: 1, flat: 1, t: .9 }) } if (meshes) for (let i = 0; i < 5; i++) box('wood', [tx + zig(z + i * .4 + .2), .05, z + i * .4 + .2], [1.7, .05, .17], { c: sh(tim, .6, .5), solid: false, t: 2, flat: 1 }) }
  // sandbags along the lips and around the posts
  const bags = (x, z, ry, n, h) => { const C = Math.cos(ry), S = Math.sin(ry), L = n * .5, y0 = gy(x, z) - .06; for (let j = 0; j < h; j++) for (let i = 0; i < n - j % 2; i++) { const a = (i + .5 + (j % 2) * .5) * .5 - L / 2; if (meshes) box('cloth', [x + a * C, y0 + .1 + j * .17, z - a * S], [.5, .2, .3], { r: [(rs() - .5) * .1, ry + (rs() - .5) * .14, (rs() - .5) * .08], c: sh([.43, .36, .25], .8, .35), b: .085, t: .25, solid: false }) } solid([x, y0 + h * .085, z], [L, h * .17 + .1, .32], [0, ry, 0], { snd: 'cloth' }) }
  for (const z of [-18, -12, -7, 6, 12, 17]) { bags(TR[0] + zig(z) + 2.1, z, Math.PI / 2, 7, 3); bags(TR[1] + zig(z) - 2.1, z, Math.PI / 2, 7, 3) } for (const [x, z, a] of [[80, 2, 1.4], [91, -5, 1.7], [104, -1.5, 1.5], [113, 6, 1.9], [125, 3, 1.4], [138, -2, 1.7], [147, 4, 1.5], [99, 14, .7], [119, -13, 2.3]]) bags(x, z, a, 8, 4)
  // broken houses
  const ruin = (x, z, ry, w, d, k) => { const C = Math.cos(ry), S = Math.sin(ry), q = (a, y, b) => [x + a * C + b * S, y, z - a * S + b * C], y0 = Math.min(gy(...[q(-w / 2, 0, -d / 2)].map(p => [p[0], p[2]])[0]), gy(x, z), gy(...[q(w / 2, 0, d / 2)].map(p => [p[0], p[2]])[0])) - .4, c = [[.72, .66, .58], [.7, .56, .46], [.66, .68, .66]][k]
    for (const [b, n, al] of [[-d / 2, w, 0], [d / 2, w, 0], [-w / 2, d, 1], [w / 2, d, 1]]) { const N = Math.round(n / 1.2); for (let i = 0; i < N; i++) { const h = (1.2 + 3.4 * Math.abs(Math.sin(i * 1.9 + b + k * 2))) * (rs() < .16 ? .35 : 1), a = (i + .5) * n / N - n / 2; if (i === (N >> 1)) { box('conc', al ? q(b, y0 + 3.3, a) : q(a, y0 + 3.3, b), [n / N + .02, .9, .28], { r: [0, ry + al * Math.PI / 2, 0], c, t: .7, flat: 1 }); continue } box('conc', al ? q(b, y0 + h / 2, a) : q(a, y0 + h / 2, b), [n / N + .02, h, .28], { r: [0, ry + al * Math.PI / 2, (rs() - .5) * .02], c, t: .7, flat: 1 }); if (rs() < .5 && meshes) { const t = al ? q(b, y0 + h, a) : q(a, y0 + h, b); rod('metal', t, [t[0] + (rs() - .5) * .3, t[1] + .3 + rs() * .5, t[2] + (rs() - .5) * .3], .012, { c: [.4, .22, .14], n: 5 }) } } }
    for (let i = 0; i < 9; i++) { const a = (rs() - .5) * w * 1.3, b = (rs() - .5) * d * 1.3, p = q(a, 0, b), sz = .3 + rs() * .7; box('conc', [p[0], gy(p[0], p[2]) + sz * .2, p[2]], [sz, sz * .6, sz * .8], { r: [rs(), rs() * 3, rs()], c, t: .6, flat: 1 }) } }
  ruin(87, 19, .25, 7, 6, 0); ruin(106, -21, -.2, 8, 6, 1); ruin(131, 18, .12, 7, 7, 2); ruin(118, 27, -.4, 6, 5, 1); ruin(141, -24, .3, 7, 5, 0)
  // burnt-out tanks
  const tank = (x, z, ry, k) => { const C = Math.cos(ry), S = Math.sin(ry), y = gy(x, z) - .12, r = [0, ry, 0], q = (a, b, c) => [x + a * C + c * S, y + b, z - a * S + c * C], c = [[.17, .18, .12], [.19, .14, .1]][k]; box('paint', q(0, .95, 0), [5.6, .62, 2.1], { r, c, t: .5, b: .05, climb: 1 }); box('paint', q(2.5, .98, 0), [1.3, .5, 2.06], { r: [0, ry, .5], c, t: .5 }); box('paint', q(-2.7, .8, 0), [.5, .7, 2], { r, c, t: .5 })
    for (const s of [-1, 1]) { box('metal', q(0, .98, s * 1.35), [5.9, .1, .74], { r, c: [.24, .22, .2], t: .6, climb: 1 }); box('metal', q(0, .1, s * 1.35), [4.5, .1, .7], { r, c: [.2, .19, .18], t: .6 }); for (const e of [-1, 1]) box('metal', q(e * 2.62, .55, s * 1.35), [.1, 1.05, .7], { r: [0, ry, e * -.55], c: [.2, .19, .18] }); if (meshes) for (let i = 0; i < 6; i++) lathe('metal', q(-2.05 + i * .82, .5, s * 1.35), [[0, -.28], [.3, -.28], [.38, -.24], [.38, .24], [.3, .28], [0, .28]], { r: [Math.PI / 2, 0, -ry].map((v, i) => i == 2 ? v : v), c: [.26, .25, .22], n: 16 }) ; solid(q(0, .5, s * 1.35), [4.9, .8, .62], r, { snd: 'metal' }) }
    box('paint', q(-.3, 1.62, 0), [2.6, .72, 1.9], { r: [0, ry + .35 - k * .8, 0], c, t: .4, b: .14, climb: 1 }); const a = ry + .35 - k * .8; rod('paint', [x + Math.cos(a) * .9, y + 1.62, z - Math.sin(a) * .9], [x + Math.cos(a) * 4.9, y + 1.62 + (k ? -.35 : .3), z - Math.sin(a) * 4.9], .085, { c, n: 14 }); solid([x + Math.cos(a) * 2.9, y + 1.62, z - Math.sin(a) * 2.9], [4, .17, .17], [0, a, 0], { snd: 'metal', climb: 1 }); lathe('metal', q(-.5, 2, .4), [[0, 0], [.34, 0], [.34, .08], [.28, .12], [0, .12]], { c: DARK, n: 16 }) }
  tank(96, 7.5, .5, 0); tank(126, -10, 2.4, 1); tank(150, 11, 3.4, 0)
  // tank traps, dead trees, wire
  for (const [x, z] of [[78, -8], [79.5, 9], [90, 1.5], [111, 1], [116, -5], [135, 1.5], [145, 9], [146, -13], [102, 20]]) { const y = gy(x, z) + .55; for (const d of [[1, .8, .5], [-1, .8, .6], [.1, .9, -1]]) { const l = Math.hypot(...d), e = d.map(v => v / l * .95); rod('metal', [x - e[0], y - e[1], z - e[2]], [x + e[0], y + e[1], z + e[2]], .075, { c: [.42, .27, .2], n: 4 }) } solid([x, y, z], [1, 1.2, 1], null, { climb: 1, snd: 'metal' }) }
  for (const [x, z, h] of [[75, 15, 6], [83, -21, 7], [94, 33, 8], [100, -33, 7], [115, 34, 8], [124, 11, 5], [133, -29, 7], [143, 24, 7], [73, -22, 6], [155, -33, 7], [110, 12, 5.5]]) { const y = gy(x, z); let p = [x, y - .2, z]; for (let i = 0; i < 4; i++) { const n = [p[0] + (rs() - .5) * .7, p[1] + h / 4, p[2] + (rs() - .5) * .7]; rod('wood', p, n, .2 * (1 - i * .2), { c: [.2, .17, .15], n: 8 }); if (i) for (let b = 0; b < 2; b++) { const a = rs() * 6.28, l = .6 + rs() * 1.3; rod('wood', p, [p[0] + Math.cos(a) * l, p[1] + l * .7, p[2] + Math.sin(a) * l], .05, { c: [.2, .17, .15], n: 5 }) } p = n } solid([x, y + h * .4, z], [.34, h * .8, .34], null, { climb: 1, snd: 'wood' }) }
  if (meshes) for (const [x, z0, z1] of [[74.5, 5, 21], [74, -24, -7], [151.5, 6, 20], [152, -22, -7]]) { for (let z = z0; z <= z1; z += 2.6) { const y = gy(x, z); rod('wood', [x, y - .2, z], [x + .05, y + 1.05, z], .045, { c: [.3, .24, .18], n: 6 }) } for (let w = 0; w < 2; w++) { let p = null; for (let z = z0; z <= z1; z += .3) { const t = z * 4 + w * 2, q = [x + .28 * Math.cos(t), gy(x, z) + .55 + .32 * Math.sin(t), z]; if (p) rod('metal', p, q, .007, { c: [.5, .42, .36], n: 3 }); p = q } } }
  // somewhere to hide from bombs: open-sided concrete shelters, and a lookout tower
  spots.cover = []; for (const [x, z] of [[72, 11], [103, 10], [121, -24], [136, -12]]) { const y = Math.min(gy(x - 2, z), gy(x + 2, z), gy(x, z)) - .2; box('conc', [x, y + 2.9, z], [5.2, .5, 4.4], { t: .5, c: [.62, .62, .58], climb: 1 }); for (const a of [-2.3, 2.3]) for (const b of [-1.9, 1.9]) box('conc', [x + a, y + 1.35, z + b], [.4, 2.8, .4], { c: [.6, .6, .56], climb: 1 }); spots.cover.push([x, y, z]) }
  { const [x, z] = [84, 2 - 18], y = gy(x, z); for (const a of [-1.1, 1.1]) for (const b of [-1.1, 1.1]) box('wood', [x + a, y + 2.6, z + b], [.16, 5.6, .16], { c: tim, climb: 1 }); box('wood', [x, y + 4.4, z], [2.9, .1, 2.9], { c: tim, climb: 1, t: .5 }); for (const a of [-1.4, 1.4]) { box('wood', [x + a, y + 5, z], [.08, .1, 2.8], { c: tim, climb: 1 }); box('wood', [x, y + 5, z + a], [2.8, .1, .08], { c: tim, climb: 1 }) } box('metal', [x, y + 6, z], [3.3, .06, 3.3], { c: [.4, .34, .28], climb: 1, t: .6 }); ladder(x - 1.5, z, y, y + 5, Math.PI / 2, [.5, .4, .2]) }
  // doors that slide up
  for (const [x, w, h, z, a, c] of [[-6.4, 2, 2.4, -1, [0, 1], [.72, .6, .16]], [6.4, 2, 2.4, -1, [0, 3], [.2, .5, .6]], [-33.15, 3, 3, -1, [1, 2], [.6, .3, .12]], [48.35, 1.1, 1.8, -1, [3, 3], [.14, .34, .62]], [58.75, 1.1, 1.8, -1, [3, 4], [.14, .34, .62]]]) doors.push({ x, z, w, h, a, c, o: 0, q: solid([x, h / 2, z], [.14, h, w], null, { snd: 'metal', door: 1 }) })
  index()
  // ore spots on the mine walls
  const ro = rng(4242); let tries = 0; while (ores.length < 170 && tries++ < 4000) { const s = 5 + ro() * 126, a = ro() * 3.6 - .23, x = MX - s, cy = mineY(s) + Math.max(.9, mineH(s) * .36), da = Math.cos(a), db = Math.sin(a), t = ray(x, cy, mineZ(s), 0, db, da, 14); if (t > 13) continue; const p = [x, cy + db * t, mineZ(s) + da * t]; if (dist(...p) < -.05 || hit) continue; const fy = mineY(s); if (p[1] > fy + 2.9 && ro() < .72) continue; if (p[1] < fy + .25) continue; if (ores.some(o => Math.hypot(o.p[0] - p[0], o.p[1] - p[1], o.p[2] - p[2]) < 1.15)) continue; const n = normal(...p, [0, 0, 0], .12); ores.push({ p, n, r: ro() * 6.28, k: .85 + ro() * .4 }) }
  tries = 0; while (ores.length < 186 && tries++ < 800) { const v = 7 + ro() * 4, a = ro() * 6.283, X = MX - CAVE.s, Z = mineZ(CAVE.s) + v, cy = mineY(CAVE.s) + 1.3, da = Math.cos(a), db = Math.sin(a), t = ray(X, cy, Z, da, db, 0, 6); if (t > 5) continue; const p = [X + da * t, cy + db * t, Z]; if (hit || p[1] < mineY(CAVE.s) + .3 || ores.some(o => Math.hypot(o.p[0] - p[0], o.p[1] - p[1], o.p[2] - p[2]) < .95)) continue; ores.push({ p, n: normal(...p, [0, 0, 0], .12), r: ro() * 6.28, k: 1.1 + ro() * .5 }) }
  spots.spawn = [0, 1.55]
}
// Run a few builder calls and hand back just what they made (used for the gun, pickaxe and ore).
export function capture(fn) { const keep = [...batches], s = solids.length; batches.clear(); fn({ box: (m, p, z, o) => box(m, p, z, { solid: false, t: 9, ...o }), rod, lathe, cyl }); const out = [...batches.values()]; batches.clear(); keep.forEach(([k, v]) => batches.set(k, v)); solids.length = s; return out }
export function skipMeshes() { batches.clear() }
