// Moving with your hands, no stick and no grip: a hand that touches something stays where it landed and the body moves instead.
// Pull back to run, slap to jump, push into a wall to climb it, squeeze a beam between both hands to pinch-climb.
// The feel (reach, grip of a palm, throw speed) follows Another Axiom's public description of Gorilla Tag's hand movement. The code is our own.
// Gripping is an extra for things made to be held: ladders, rails, beams and posts.
import { V3 } from './render.js'
import { dist, normal } from './world.js'
import * as W from './world.js'
const HR = .05, n0 = [0, 1, 0], up = new V3(0, 1, 0)
export const HEADR = .16, BODYR = .2, BODYY = -.4
export function sweep(from, d, r, slip) { // move a ball along d; stop at what it hits, then slide a little
  const p = from.clone(); let hit = null, D = dist(p.x, p.y, p.z) - r; if (D < 0) { normal(p.x, p.y, p.z, n0); p.x -= n0[0] * D; p.y -= n0[1] * D; p.z -= n0[2] * D }
  let v = d.clone(); for (let pass = 0; pass < 2; pass++) { let L = v.length(); if (L < 1e-6) break; const u = v.clone().divideScalar(L); let blocked = false
    for (let i = 0; i < 24 && L > 1e-5; i++) { const D = dist(p.x, p.y, p.z) - r; if (D < .002) { normal(p.x, p.y, p.z, n0); const into = u.x * n0[0] + u.y * n0[1] + u.z * n0[2]; if (into < -1e-3) { blocked = true; hit = { n: new V3(...n0), s: W.hit, rock: !W.hit && p.x < W.MX }; break } const st = Math.min(L, .008); p.addScaledVector(u, st); L -= st; continue } const st = Math.min(L, D * .95 + .0005); p.addScaledVector(u, st); L -= st }
    if (!blocked) break; v = u.multiplyScalar(L); v.addScaledVector(hit.n, -v.dot(hit.n)).multiplyScalar(slip) }
  return { p, hit }
}
export function pushOut(c, r) { const D = dist(c.x, c.y, c.z) - r; if (D >= 0) return null; normal(c.x, c.y, c.z, n0); const n = new V3(...n0); c.addScaledVector(n, -D); return n }
export const climbable = p => { const d = dist(p.x, p.y, p.z), s = W.hit; if (d > .15) return false; if (s) return !!s.climb; if (p.x > W.MX) return false; normal(p.x, p.y, p.z, n0); return n0[1] < .75 }
export const FEEL = { arm: 1.5, loose: 1, slip1: .001, slip2: .03, min: .3, max: 6.5, boost: 1.1, rub: 5.9, bodyY: -.43, bodyR: .17 }
const holdable = p => dist(p.x, p.y, p.z) < .15 && !!W.hit?.climb
export class Loco {
  constructor() { this.o = new V3(); this.yaw = 0; this.v = new V3(); this.last = [new V3(), new V3()]; this.touch = [false, false]; this.grab = [null, null]; this.torn = [false, false]; this.hist = []; this.lh = new V3(); this.fresh = true; this.onTap = () => {}; this.kick = new V3(); this.ghost = () => false; this.wet = 0; this.ph = [null, null]; this.air = [9, 9]; this.real = [null, null]; this.odd = [0, 0]; this.guard = true }
  world(l, out = new V3()) { return out.copy(l).applyAxisAngle(up, this.yaw).add(this.o) }
  place(head, hl, yaw) { if (yaw !== undefined) this.yaw = yaw; this.o.copy(head).sub(new V3().copy(hl).applyAxisAngle(up, this.yaw)); this.v.set(0, 0, 0); this.hist = []; this.fresh = true; this.grab = [null, null] }
  turn(a, hl) { const h = this.world(hl); this.yaw += a; this.o.sub(h).applyAxisAngle(up, a).add(h); for (const l of this.last) l.sub(h).applyAxisAngle(up, a).add(h); this.v.applyAxisAngle(up, a); this.hist.forEach(q => q[1].applyAxisAngle(up, a)) }
  step(dt, hl, hands, sq) {
    dt = Math.min(dt, .04); const fly = new V3(); if (this.thr && !this.fresh) this.o.add(fly.copy(this.v).multiplyScalar(dt)); this.thr = false
    // a controller that loses tracking can jump a metre in one frame. No arm moves at 16 m/s, so wait for it to come back instead of flinging the player
    hands = hands.map((h, i) => { const q = h.clone().sub(hl), o = this.real[i]; if (this.guard && o && !this.fresh && q.distanceTo(o) > Math.max(.5, 16 * dt) && this.odd[i] < .12) { this.odd[i] += dt; return o.clone().add(hl) } if (this.odd[i] > 0) { this.odd[i] = 0; if (o && q.distanceTo(o) > .3) this.lose = i } this.real[i] = q; return h })
    const H = this.world(hl), T = hands.map(h => this.world(h)); for (const t of T) { const d = t.clone().sub(H); if (d.length() > FEEL.arm) t.copy(H).addScaledVector(d.normalize(), FEEL.arm) }
    if (this.fresh) { this.fresh = false; this.lh.copy(H); for (const i of [0, 1]) { const r = sweep(H, T[i].clone().sub(H), HR, 0); this.last[i].copy(r.p) } this.touch = [false, false] }
    if (this.lose !== undefined) { const i = this.lose; this.lose = undefined; this.last[i].copy(sweep(H, T[i].clone().sub(H), HR, 0).p); this.touch[i] = false }
    const mv = [null, null], was = [...this.touch], g = new V3(0, -2 * 9.8 * dt * dt, 0)
    for (const i of [0, 1]) { if (!sq[i]) { this.grab[i] = null; this.torn[i] = false } else if (!this.torn[i] && !this.grab[i] && holdable(this.last[i])) { this.grab[i] = this.last[i].clone(); this.onTap(i, 1, 'climb') }
      if (this.grab[i]) { mv[i] = this.grab[i].clone().sub(T[i]); continue } if (this.ghost(T[i])) { was[i] = false; continue }
      const r = sweep(this.last[i], T[i].clone().sub(this.last[i]).add(g), HR, FEEL.slip1); if (r.hit) { mv[i] = (was[i] ? this.last[i] : r.p).clone().sub(T[i]); if (!was[i] && this.air[i] > .09) this.onTap(i, Math.min(1, T[i].distanceTo(this.last[i]) / dt / 5), r.hit.s ? r.hit.s.snd : r.hit.rock ? 'rock' : H.x < -6.8 || H.x > 6.8 ? 'paint' : 'conc') } }
    const m = new V3(), on = mv[0] || mv[1], two = (mv[0] || was[0]) && (mv[1] || was[1]), slip = two ? FEEL.slip2 : FEEL.slip1; for (const q of mv) if (q) m.addScaledVector(q, two ? .5 : 1)
    if (on) this.v.set(0, 0, 0); else { this.v.y -= 9.8 * dt * (1 - this.wet * 1.08); m.addScaledVector(this.v, dt) } if (this.kick.lengthSq() > 1e-5) { this.v.add(this.kick); this.kick.set(0, 0, 0) }
    // swimming: hands pulling through water push you the other way
    for (const i of [0, 1]) { const q = hands[i].clone().sub(hl).applyAxisAngle(up, this.yaw), o = this.ph[i]; this.ph[i] = q; if (!o || on || !(W.wet(T[i].x, T[i].y, T[i].z) > 0)) continue; const u = q.clone().sub(o).divideScalar(dt); if (u.length() < 9) this.v.addScaledVector(u, -Math.min(.3, dt * 5.5 * Math.min(1, u.length() / 1.2))) } if (this.wet > 0) this.v.multiplyScalar(Math.exp(-1.5 * this.wet * dt))
    const h = sweep(this.lh, H.clone().add(m).sub(this.lh), HEADR, 1), np = h.p; let ground = false; const no = n => { const k = this.v.dot(n); if (k < 0) this.v.addScaledVector(n, -k); if (n.y > .6) ground = true }; if (h.hit) no(h.hit.n)
    for (let k = 0; k < 3; k++) { const b = np.clone(); b.y += FEEL.bodyY; const c = b.clone(), n = pushOut(b, FEEL.bodyR); if (!n) break; np.add(b.sub(c)); no(n) } const n2 = pushOut(np, HEADR); if (n2) no(n2)
    if (ground && !on) { const k = Math.hypot(this.v.x, this.v.z), f = k > 0 ? Math.max(0, k - FEEL.rub * dt) / k : 0; this.v.x *= f; this.v.z *= f } this.ground = ground
    const got = np.clone().sub(H); this.o.add(got); const real = np.clone().sub(this.lh); this.lh.copy(np)
    for (const i of [0, 1]) { T[i].add(got); if (this.grab[i]) { this.last[i].copy(this.grab[i]); this.touch[i] = true; if (T[i].distanceTo(this.grab[i]) > .5) this.grab[i] = null; continue } if (this.ghost(T[i])) { this.last[i].copy(T[i]); this.touch[i] = false; continue } const r = sweep(this.last[i], T[i].clone().sub(this.last[i]), HR, slip); this.touch[i] = !!r.hit || !!mv[i]; this.last[i].copy(r.p); if (r.p.distanceTo(T[i]) > FEEL.loose) { const q = sweep(np, T[i].clone().sub(np), HR, 0); if (!q.hit) { this.last[i].copy(T[i]); this.touch[i] = false } } }
    for (const i of [0, 1]) this.air[i] = this.touch[i] ? 0 : this.air[i] + dt
    // rolling average of how fast the body is being thrown (hand movement only, so walking around the room doesn't launch you)
    this.hist.push([dt, got.clone().add(fly)]); let t = 0; const s = new V3(); for (let k = this.hist.length - 1; k >= 0; k--) { t += this.hist[k][0]; s.add(this.hist[k][1]); if (t > .062) { this.hist.splice(0, k); break } } s.divideScalar(t)
    if (on) { const l = s.length(); if (l > FEEL.min) { this.v.copy(s).multiplyScalar(Math.min(FEEL.boost, FEEL.max / l)); this.thr = !this.grab[0] && !this.grab[1] } }
    return this
  }
}
