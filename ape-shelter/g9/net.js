// Rooms. Everyone who types the same code is in the same room. Three ways to carry the messages, picked in this order:
//  1. a small relay server (server/relay.mjs) when SERVER is set
//  2. the live room of the claude.ai page, when the game is opened there by people signed in to Claude
//  3. two tabs of the same browser, for testing
// On the small server the code WORLD is one shared place for everyone (100 people); the server sends each person only the closest others.
// When SERVER is set, the game joins WORLD by itself.
// A Photon carrier would be a fourth class with the same four calls: join, state, event, leave.
export const SERVER = ''
const rid = () => Array.from(crypto.getRandomValues(new Uint8Array(6)), b => (b % 36).toString(36)).join('')
class Relay { constructor(u, n) { this.u = u; this.n = n; this.name = 'server' } join(code) { return new Promise((ok, no) => { const w = this.w = new WebSocket(this.u); const t = setTimeout(() => { w.close(); no(Error('no answer')) }, 6000); w.onopen = () => w.send(JSON.stringify({ join: code, id: this.n.id })); w.onmessage = e => { let m; try { m = JSON.parse(e.data) } catch { return } if (m.b) this.n.batch(m); else if (m.ok) { clearTimeout(t); this.n.world = !!m.world; this.n.seat = m.seat; this.n.total = m.n || 0; ok() } else if (m.full) { clearTimeout(t); no(Error(`all ${m.full | 0} places are taken, try again soon`)) } else if (m.host) this.n.hostId = m.host; else if (m.left) this.n.drop(m.left); else if (m.from) this.n.got(m.from, m.d) }; w.onclose = () => { clearTimeout(t); no(Error('server is off')); if (this.w === w) this.n.lost() } }) } send(d) { if (this.w?.readyState === 1) this.w.send(JSON.stringify(d)) } state(d) { this.send(d) } event(d) { this.send(d) } leave() { const w = this.w; this.w = null; w?.close() } }
class Room { constructor(r, n) { this.r = r; this.n = n; this.name = 'claude' } async join(code) { this.q = await this.r.join('game-' + code.toLowerCase()); const ids = new Map(); this.off = [this.q.on('ev', m => { if (!m.sameTab) this.n.got(m.peer, m.data) }), this.q.onPeers(c => { for (const p of c.peers) if (!p.sameTab && p.kind === 'viewer' && p.presence.s) { if (ids.get(p.peer) !== p.presence) { ids.set(p.peer, p.presence); this.n.got(p.peer, p.presence.s) } } for (const p of c.left) this.n.drop(p.peer) })]; await this.q.presence({ s: { k: 'hi' } }) } state(d) { this.q?.presence({ s: d }).catch(() => {}) } event(d) { this.q?.emit('ev', d).catch(() => {}) } leave() { this.off?.forEach(f => f()); this.q?.leave().catch(() => {}); this.q = null } get me() { return this.r.peers().find(p => p.sameTab)?.peer } }
class Tabs { constructor(n) { this.n = n; this.name = 'tabs' } async join(code) { this.b = new BroadcastChannel('shelter-' + code); this.b.onmessage = e => this.n.got(e.data.f, e.data.d) } state(d) { this.b?.postMessage({ f: this.n.id, d }) } event(d) { this.state(d) } leave() { this.b?.close(); this.b = null } }
export class Net {
  constructor(on) { this.id = rid(); this.on = on; this.peers = new Map(); this.far = new Map(); this.world = false; this.code = ''; this.room = null; try { window.claude?.use?.('room').then(r => { this.room = r }).catch(() => {}) } catch { } addEventListener('pagehide', () => this.leave()) }
  async join(code) { this.leave(); const u = SERVER, c = u && /^wss?:\/\//.test(u) ? new Relay(u, this) : this.room ? new Room(this.room, this) : new Tabs(this); await c.join(code); this.c = c; this.code = code; if (c.me) this.id = c.me; this.event({ k: 'hello' }); return c.name }
  leave() { if (!this.c) { this.code = ''; return } this.event({ k: 'bye' }); this.c.leave(); this.c = null; this.reset(); this.code = '' }
  reset() { for (const p of [...this.peers.keys()]) this.drop(p); this.far.clear(); this.world = false; this.seat = this.hostId = undefined }
  // the shared world: one bundle with everybody near me, and for the host a short list of where the others are
  batch(m) { if (!Array.isArray(m.b)) return; this.total = m.n | 0; for (const q of m.b) if (Array.isArray(q) && typeof q[0] === 'string') this.got(q[0], q[1]); const f = new Map(); if (Array.isArray(m.f)) for (const q of m.f) if (Array.isArray(q) && q.length === 4 && q.slice(1).every(Number.isFinite)) f.set(q[0], q.slice(1)); this.far = f }
  lost() { if (!this.c) return; this.c = null; this.reset(); this.code = ''; this.on.lost?.() }
  got(from, d) { if (!d || typeof d !== 'object' || from === this.id) return; if (d.k === 'bye') return this.drop(from); if (!this.peers.has(from)) { if (this.world && d.k !== 's') { try { this.on.msg(from, d) } catch { } return } if (this.peers.size >= (this.world ? 32 : 9)) return; this.peers.set(from, { id: from }); this.on.join?.(from) } if (!this.world || d.k === 's') this.peers.get(from).t = performance.now(); try { this.on.msg(from, d) } catch (e) { console.warn('bad message', e.message) } }
  drop(id) { if (this.peers.delete(id)) this.on.left?.(id) }
  tick() { const n = performance.now(); for (const [k, p] of this.peers) if (n - p.t > (this.world ? 1500 : 6000)) this.drop(k) }
  state(d) { this.c?.state(d) } event(d) { this.c?.event(d) }
  get count() { return this.world ? Math.max(1, this.total) : this.peers.size + 1 }
  get host() { if (this.world) return this.hostId === this.id; for (const k of this.peers.keys()) if (k < this.id) return false; return true }
}
