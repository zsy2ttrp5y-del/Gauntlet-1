/* Gauntlet + Airsoft match client (browser). Works for both games.
   Usage:
     const mc = new MatchClient('wss://play.example.com/play');
     await mc.signIn(supabaseAccessToken, 'airsoft');      // once
     const list = await mc.servers('airsoft');             // for the server picker
     await mc.join('airsoft', 'auto');                     // or a room id from the list
     mc.setState({x, y, z, yaw, pit, flags});              // call every frame; sent 20 times a second
     mc.shot(targetSid, dx, dy, dz);                       // when the game's own aim check hits a remote player
     mc.others()  -> [{sid, code, role, team, x, y, z, yaw, pit, out}] smoothed, ~100 ms behind
     mc.on('hit' | 'add' | 'del' | 'chat' | 'fix' | 'bye' | 'error' | 'joined' | 'shot', fn)
     await mc.join('gauntlet', 'auto');                    // switch games, same sign-in
*/
(function (root) {
  'use strict';
  var TAU = Math.PI * 2, DELAY = 100;

  function MatchClient(url) {
    this.url = url; this.ws = null; this.fns = {}; this.me = null; this.room = null; this.team = 0;
    this.people = {}; this.state = null; this.sendTimer = null; this.rtt = 0; this.wantRoom = null;
    this.token = null; this.waiters = []; this.backoff = 1000; this.closedForGood = false;
  }
  var P = MatchClient.prototype;

  function okServerUrl(u) {
    try {
      var x = new URL(u);
      if (x.pathname !== '/play') return false;
      if (x.protocol === 'wss:') return true;
      return x.protocol === 'ws:' && /^(localhost|127\.0\.0\.1)$/.test(x.hostname);   // local tests only
    } catch (e) { return false; }
  }

  // Which match server to use on this page. A link from the owner's server dashboard adds
  // ?match=wss://HOST/play. It is only used when HOST is on the game's own trusted list
  // (window.MATCH_ALLOWED_HOSTS: exact names or RegExps), because the game sends the
  // player's sign-in to that server. Anything else falls back to the normal server.
  MatchClient.pageServer = function (fallbackUrl) {
    try {
      var want = new URLSearchParams(location.search).get('match');
      if (!want || !okServerUrl(want)) return fallbackUrl;
      var host = new URL(want).hostname, allowed = root.MATCH_ALLOWED_HOSTS || [];
      for (var i = 0; i < allowed.length; i++) {
        var a = allowed[i];
        if (typeof a === 'string' ? a === host : (a && typeof a.test === 'function' && a.test(host))) return want;
      }
    } catch (e) {}
    return fallbackUrl;
  };
  MatchClient.okServerUrl = okServerUrl;

  P.on = function (t, fn) { (this.fns[t] = this.fns[t] || []).push(fn); return this; };
  P.emit = function (t, m) { (this.fns[t] || []).forEach(function (f) { try { f(m); } catch (e) { console.error(e); } }); };
  P.wait = function (types, ms) {
    var self = this;
    return new Promise(function (res, rej) {
      var w = { types: types, res: res, rej: rej };
      w.timer = setTimeout(function () { self.waiters.splice(self.waiters.indexOf(w), 1); rej(new Error('The server did not answer.')); }, ms || 10000);
      self.waiters.push(w);
    });
  };

  P.connect = function () {
    var self = this;
    if (this.ws && this.ws.readyState <= 1) return this.opened;
    this.ws = new WebSocket(this.url); this.ws.binaryType = 'arraybuffer';
    this.opened = new Promise(function (res, rej) { self.ws.onopen = res; self.ws.onerror = rej; });
    this.ws.onmessage = function (e) { self.onMessage(e.data); };
    this.ws.onclose = function () {
      self.room = null; self.people = {}; clearInterval(self.sendTimer); self.sendTimer = null;
      self.emit('close', {});
      // Reconnect by itself (unless banned, kicked or replaced) and go back to the same game.
      if (!self.closedForGood && self.token) {
        setTimeout(function () {
          self.signIn(self.token, self.wantRoom ? self.wantRoom.game : 'airsoft')
            .then(function () { if (self.wantRoom) return self.join(self.wantRoom.game, self.wantRoom.server); })
            .catch(function () {});
        }, self.backoff);
        self.backoff = Math.min(15000, self.backoff * 2);
      }
    };
    return this.opened;
  };

  P.send = function (m) { if (this.ws && this.ws.readyState === 1) this.ws.send(JSON.stringify(m)); };

  P.signIn = function (token, game) {
    var self = this; this.token = token; this.closedForGood = false;
    return this.connect().then(function () {
      self.send({ t: 'auth', token: token, game: game || 'airsoft' });
      return self.wait(['welcome', 'bye', 'error']);
    }).then(function (m) { if (m.t !== 'welcome') throw Object.assign(new Error(m.msg), m); self.backoff = 1000; return m.you; });
  };
  // Call this when Supabase refreshes the sign-in token (onAuthStateChange TOKEN_REFRESHED).
  P.refreshToken = function (token) { this.token = token; this.send({ t: 'token', token: token }); };

  P.servers = function (game) { this.send({ t: 'servers', game: game }); return this.wait(['servers']).then(function (m) { return m.list; }); };

  P.join = function (game, server) {
    var self = this; this.wantRoom = { game: game, server: server || 'auto' };
    this.send({ t: 'join', game: game, server: server || 'auto' });
    return this.wait(['joined', 'error', 'bye']).then(function (m) { if (m.t !== 'joined') throw Object.assign(new Error(m.msg), m); return m; });
  };
  // Go to another match server (for example the one offered when this one shuts down).
  P.switchServer = function (url, game) {
    var self = this;
    if (!okServerUrl(url)) return Promise.reject(new Error('That server address is not allowed.'));
    this.url = url; this.closing = null; this.closedForGood = false; this.backoff = 300;
    this.wantRoom = { game: game || (this.wantRoom && this.wantRoom.game) || 'airsoft', server: 'auto' };
    if (this.ws && this.ws.readyState <= 1) { try { this.ws.close(); } catch (e) {} return Promise.resolve(); }
    return this.signIn(this.token, this.wantRoom.game).then(function () { return self.join(self.wantRoom.game, 'auto'); });
  };
  P.leave = function () { this.wantRoom = null; this.send({ t: 'leave' }); };
  P.respawn = function () { this.send({ t: 'respawn' }); };
  P.chat = function (text) { this.send({ t: 'chat', text: text }); };
  P.kick = function (code) { this.send({ t: 'kick', code: code }); };

  P.setState = function (s) { this.state = s; };
  P.sendState = function () {
    var s = this.state; if (!s || !this.room || this.ws.readyState !== 1) return;
    var b = new DataView(new ArrayBuffer(22));
    b.setUint8(0, 1); b.setFloat32(1, s.x, true); b.setFloat32(5, s.y, true); b.setFloat32(9, s.z, true);
    b.setFloat32(13, s.yaw, true); b.setFloat32(17, s.pit, true); b.setUint8(21, (s.flags || 0) & 255);
    this.ws.send(b.buffer);
  };
  P.shot = function (targetSid, dx, dy, dz) {
    if (!this.room || this.ws.readyState !== 1) return;
    var b = new DataView(new ArrayBuffer(15));
    b.setUint8(0, 2); b.setUint16(1, targetSid || 0, true); b.setFloat32(3, dx, true); b.setFloat32(7, dy, true); b.setFloat32(11, dz, true);
    this.ws.send(b.buffer);
  };
  P.ping = function () {
    if (!this.ws || this.ws.readyState !== 1) return;
    var b = new DataView(new ArrayBuffer(9)); b.setUint8(0, 3); b.setFloat64(1, performance.now(), true); this.ws.send(b.buffer);
  };

  P.onMessage = function (data) {
    var self = this;
    if (data instanceof ArrayBuffer) return this.onBinary(new DataView(data));
    var m; try { m = JSON.parse(data); } catch (e) { return; }
    for (var i = 0; i < this.waiters.length; i++) {
      var w = this.waiters[i];
      if (w.types.indexOf(m.t) >= 0) { clearTimeout(w.timer); this.waiters.splice(i, 1); w.res(m); break; }
    }
    if (m.t === 'welcome') this.me = m.you;
    if (m.t === 'joined') {
      this.room = m.room; this.team = m.you.team; this.people = {};
      m.players.forEach(function (p) { if (p.sid !== self.me.sid) self.people[p.sid] = { info: p, snaps: [] }; });
      if (!this.sendTimer) this.sendTimer = setInterval(function () { self.sendState(); }, 50);
      if (!this.pingTimer) this.pingTimer = setInterval(function () { self.ping(); }, 2000);
    }
    if (m.t === 'add' && (!this.me || m.p.sid !== this.me.sid)) this.people[m.p.sid] = { info: m.p, snaps: [] };
    if (m.t === 'del') delete this.people[m.sid];
    if (m.t === 'left') { this.room = null; this.people = {}; }
    if (m.t === 'need_token') this.emit('need_token', m);
    if (m.t === 'bye') { this.closedForGood = true; this.wantRoom = null; }
    // The owner moved everyone to another server: reconnect there with the same sign-in.
    if (m.t === 'move' && okServerUrl(m.url)) {
      this.url = m.url; this.closedForGood = false; this.backoff = 300;
      this.wantRoom = { game: m.game || (this.wantRoom && this.wantRoom.game) || 'airsoft', server: 'auto' };
      try { this.ws.close(); } catch (e) {}
    }
    // The owner is shutting this server down: the game shows a notice (server-notice.js) with
    // the offered server, where a seat is held for this player.
    if (m.t === 'shutdown_soon') this.closing = m;
    // The owner switched this server to the other game: back to the server picker.
    if (m.t === 'switched') { this.room = null; this.people = {}; this.wantRoom = null; }
    this.emit(m.t, m);
  };

  P.onBinary = function (v) {
    var t = v.getUint8(0);
    if (t === 3) { this.rtt = performance.now() - v.getFloat64(1, true); this.emit('ping', this.rtt); return; }
    if (t !== 1) return;
    var n = v.getUint16(5, true), o = 7, now = performance.now();
    for (var i = 0; i < n; i++, o += 14) {
      var sid = v.getUint16(o, true);
      var st = v.getUint8(o + 13);
      var snap = { at: now, x: v.getInt16(o + 2, true) / 50, y: v.getInt16(o + 4, true) / 50, z: v.getInt16(o + 6, true) / 50,
        yaw: (v.getUint16(o + 8, true) / 65535) * TAU, pit: v.getInt16(o + 10, true) / 10000, flags: v.getUint8(o + 12), out: !!(st & 1), team: (st & 2) ? 1 : 0 };
      if (this.me && sid === this.me.sid) { this.selfOut = snap.out; continue; }
      var p = this.people[sid]; if (!p) continue;
      p.snaps.push(snap); if (p.snaps.length > 30) p.snaps.shift();
    }
  };

  // Smoothed positions of everyone else, drawn ~100 ms in the past so movement looks steady.
  P.others = function () {
    var at = performance.now() - DELAY, out = [];
    for (var k in this.people) {
      var p = this.people[k], s = p.snaps; if (!s.length) continue;
      var a = s[0], b = s[s.length - 1];
      for (var i = s.length - 1; i > 0; i--) if (s[i - 1].at <= at) { a = s[i - 1]; b = s[i]; break; }
      var f = b.at > a.at ? Math.max(0, Math.min(1, (at - a.at) / (b.at - a.at))) : 1;
      var dy = b.yaw - a.yaw; if (dy > Math.PI) dy -= TAU; if (dy < -Math.PI) dy += TAU;
      out.push({ sid: p.info.sid, code: p.info.code, role: p.info.role, team: b.team,
        x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f, z: a.z + (b.z - a.z) * f,
        yaw: a.yaw + dy * f, pit: a.pit + (b.pit - a.pit) * f, flags: b.flags, out: b.out });
    }
    return out;
  };

  root.MatchClient = MatchClient;
  if (typeof module !== 'undefined') module.exports = MatchClient;
})(typeof window !== 'undefined' ? window : globalThis);
