/* Gauntlet: mode menu, multiplayer hub and races (Dec 21 2026).
   Put after the game's own scripts in index.html, in this order (see MERGE.md):
     1. a script that sets window.MATCH_SERVER_URL ('wss://play.yourdomain.com/play') and window.AIRSOFT_URL
     2. match-client.js   3. server-notice.js   4. gauntlet-hub.js
   Needs no other change to the game. It waits for the sign-in (window.GNT.me), then shows:
     1. Play Gauntlet         the normal game, on your own
     2. Gauntlet multiplayer  the hub: up to 50 players walk around; hold the RACE button on the floor
                              to start a race; everyone in the hub gets Join / Dismiss
     3. Airsoft multiplayer   opens Airsoft, where the player picks Red or Blue
   The race itself is a normal Gauntlet level everyone runs at once; times come from the server clock. */
(function () {
  'use strict';
  var HUBW = 2400, GY = 360, RUN_ = 260, JV_ = 620, GR_ = 1800, HOLD_MS = 1500, PXH = 20, PXR = 100;
  // Floor buttons: hold one to start that game, or to join it while it is starting.
  var BTNS = [{ kind: 'race', x: 1140, w: 120, label: 'RACE', col: '#ffd23f', dark: '#c99a00' },
    { kind: 'elim', x: 1420, w: 150, label: 'ELIMINATION', col: '#ff7a6b', dark: '#c0392b' }];
  var BTN = BTNS[0];
  function kname(k) { return k === 'elim' ? 'Elimination game' : 'race'; }
  var PLAT = [{ x: 420, y: 270, w: 150 }, { x: 640, y: 200, w: 120 }, { x: 1700, y: 270, w: 150 }, { x: 1920, y: 200, w: 120 }];
  var me = null, mc = null, hub = null, race = null, banner = null, menuEl = null, view = 'none';
  var raceInfo = null;      // the hub's current race (from the server)
  var dismissed = {};       // race ids this player dismissed
  var played = {};          // Elimination game ids this player took part in (they get the final places)
  var lastLookKey = '';
  function $id(i) { return document.getElementById(i); }
  function esc(t) { return String(t == null ? '' : t).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); }
  function css() {
    if ($id('gh-css')) return;
    var s = document.createElement('style'); s.id = 'gh-css';
    s.textContent =
      '#gh-menu{position:absolute;inset:0;z-index:7;background:var(--ov,#1fb5c9);color:var(--fg,#062f38);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;padding:14px;text-align:center;overflow:auto}' +
      '#gh-menu h1{margin:0}#gh-menu .gh-hi{font-size:15px;opacity:.85;margin-bottom:4px}' +
      '#gh-menu .gh-modes{display:flex;flex-direction:column;gap:10px;width:min(420px,92%)}' +
      '#gh-menu .gh-modes button{display:flex;align-items:center;gap:14px;text-align:left;padding:12px 16px;font-size:20px;border-radius:12px;box-shadow:0 4px 0 rgba(0,0,0,.18)}' +
      '#gh-menu .gh-modes button span{font-size:30px;line-height:1}#gh-menu .gh-modes button small{display:block;font-size:13px;font-weight:600;opacity:.8}' +
      '#gh-menu .gh-note{min-height:18px;font-size:14px;font-weight:700}' +
      '#gh-hub{position:absolute;inset:0;z-index:2;display:none;background:#0b2a31;touch-action:none}#gh-hub canvas{width:100%;height:100%;display:block}' +
      '#gh-top{position:absolute;top:8px;left:8px;right:8px;display:flex;justify-content:space-between;align-items:center;gap:8px;z-index:6;pointer-events:none}#gh-top>*{pointer-events:auto}' +
      '#gh-top .gh-cnt{background:rgba(0,0,0,.45);color:#fff;border-radius:99px;padding:3px 12px;font-size:13px;font-weight:700}' +
      '#gh-hold{position:absolute;right:max(12px,env(safe-area-inset-right,0px));bottom:96px;z-index:6;display:none;width:88px;height:88px;border-radius:50%;font-size:15px}' +
      '#gh-ban{position:absolute;left:50%;top:44px;transform:translateX(-50%);z-index:8;background:var(--card,#e6fbff);color:var(--fg,#062f38);border:2px solid var(--bd,#0c7f92);border-radius:12px;box-shadow:0 4px 0 rgba(0,0,0,.18);padding:8px 12px;display:none;align-items:center;gap:8px;flex-wrap:wrap;justify-content:center;max-width:94%;font-size:15px;font-weight:700}' +
      '#gh-ban .gh-t{min-width:2.2em;display:inline-block;color:var(--ac,#04515e)}' +
      '#gh-res{position:absolute;inset:0;z-index:9;background:var(--ov,#1fb5c9);color:var(--fg,#062f38);display:none;flex-direction:column;align-items:center;justify-content:center;gap:8px;padding:12px;text-align:center}' +
      '#gh-res ol{margin:0;padding:0;list-style:none;width:min(360px,92%);display:flex;flex-direction:column;gap:5px}' +
      '#gh-res li{display:flex;justify-content:space-between;background:var(--card,#e6fbff);border:2px solid var(--bd,#0c7f92);border-radius:10px;padding:5px 12px;font-weight:700}' +
      '#gh-res li.me{background:var(--hi,#c9f8ff)}' +
      '#gh-cd{position:absolute;inset:0;z-index:8;display:none;align-items:center;justify-content:center;pointer-events:none;font:900 120px system-ui,sans-serif;color:#fff;text-shadow:0 6px 0 rgba(0,0,0,.35)}' +
      '#gh-modes-btn{margin-top:6px}';
    document.head.appendChild(s);
  }
  function stage() { return $id('stage') || document.body; }
  function signedToken() {
    try { var sb = window.GNT && GNT.sb; if (!sb) return Promise.resolve(null); return sb.auth.getSession().then(function (r) { return r.data && r.data.session && r.data.session.access_token; }); }
    catch (e) { return Promise.resolve(null); }
  }
  function myName() { return (me && (me.username || me.code)) || 'You'; }

  // ---------- characters (the game's own drawing, with someone else's look) ----------
  var OKCH = {};
  try { CH.forEach(function (c) { OKCH[c.id] = 1; }); Object.keys(HCH).forEach(function (k) { OKCH[k] = 1; }); } catch (e) {}
  function myLook() { try { return { ch: S.ch, sk: S.sk | 0, hat: String(S.hat || 'none').indexOf('u_') === 0 ? 'none' : S.hat }; } catch (e) { return { ch: 'block', sk: 0, hat: 'none' }; } }
  function drawAs(c, look, px, py, face, ph, air, vy, t, alpha) {
    var keep = { ch: S.ch, sk: S.sk, hat: S.hat, cs: S.cs, gc: S.gc };
    try {
      if (look) { S.ch = OKCH[look.ch] ? look.ch : 'block'; S.sk = (look.sk >= 0 && look.sk < SK.length) ? look.sk : 0; S.hat = look.hat || 'none'; S.cs = undefined; S.gc = undefined; }
      if (alpha != null) c.globalAlpha = alpha;
      drawChar(c, px, py, face, ph, air, vy, t);
    } catch (e) {} finally { c.globalAlpha = 1; S.ch = keep.ch; S.sk = keep.sk; S.hat = keep.hat; S.cs = keep.cs; S.gc = keep.gc; }
  }
  function nameTag(c, text, cx, y, mine) {
    cx = Math.round(cx); y = Math.round(y);
    c.font = '600 11px system-ui,-apple-system,"Segoe UI",sans-serif';
    var w = Math.ceil(c.measureText(text).width) + 14;
    c.fillStyle = mine ? 'rgba(4,81,94,.85)' : 'rgba(6,20,26,.6)';
    c.beginPath(); if (c.roundRect) c.roundRect(cx - w / 2, y - 9, w, 17, 8.5); else c.rect(cx - w / 2, y - 9, w, 17); c.fill();
    c.fillStyle = '#fff'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(text, cx, y); c.textBaseline = 'alphabetic'; c.textAlign = 'left';
  }
  // Other players are drawn from a smoothed position, so they glide instead of jumping each time
  // a network update lands (updates come 20 times a second and don't arrive evenly). The figure
  // and its name tag use the same whole-pixel spot, so the tag never shakes on its own.
  var smooth = {}, smoothAt = {};
  function smoothPos(key, tx, ty) {
    var now = performance.now(), s = smooth[key];
    if (!s || now - s.seen > 500 || Math.abs(tx - s.x) > 240 || Math.abs(ty - s.y) > 240) s = smooth[key] = { x: tx, y: ty };
    else {
      var dt = Math.min(.1, (now - s.seen) / 1000), k = 1 - Math.exp(-dt * 16);
      s.x += (tx - s.x) * k; s.y += (ty - s.y) * k;
      if (Math.abs(tx - s.x) < .05) s.x = tx; if (Math.abs(ty - s.y) < .05) s.y = ty;
    }
    s.seen = now; return s;
  }
  function peopleList(racing) {
    if (!mc || !mc.room) return [];
    return mc.others().filter(function (o) { return !!(o.flags & 1) === racing; }).map(function (o) {
      var p = mc.people[o.sid]; var info = p ? p.info : {}, sc = racing ? PXR : PXH;
      var sp = smoothPos((racing ? 'r' : 'h') + o.sid, o.x * sc, o.y * sc);
      return { sid: o.sid, x: Math.round(sp.x), y: Math.round(sp.y), face: (o.flags & 2) ? -1 : 1, air: !!(o.flags & 4), moving: !!(o.flags & 8), look: info.look, name: info.name || info.code || 'Player' };
    });
  }

  // ---------- online lock (Dec 23, 2026) ----------
  // Everyone can play offline. Online is for staff only until the owner opens it.
  var NO_SERVERS = 'We can\u2019t find any GauntletNet servers right now.';
  function onlineOpen() { try { return !!(window.GNT && GNT.me && GNT.me.role); } catch (e) { return false; } }

  // ---------- mode menu ----------
  function showMenu(note) {
    css(); hideHub(true);
    if (!menuEl) {
      menuEl = document.createElement('div'); menuEl.id = 'gh-menu';
      menuEl.innerHTML = '<h1>Gauntlet</h1><div class="gh-hi" id="gh-hi"></div><div class="gh-modes">' +
        '<button id="gh-off"><span>&#127939;</span><div>Play Gauntlet<small>On your own, offline</small></div></button>' +
        '<button id="gh-mp" class="p"><span>&#127942;</span><div>Gauntlet multiplayer<small>The hub: up to 50 players, races</small></div></button>' +
        '<button id="gh-air"><span>&#127919;</span><div>Airsoft multiplayer<small>Pick Red or Blue and jump in</small></div></button>' +
        '</div><div class="gh-note" id="gh-note"></div>';
      stage().appendChild(menuEl);
      $id('gh-off').onclick = function () { menuEl.style.display = 'none'; view = 'game'; try { toMenu(); } catch (e) {} };
      $id('gh-mp').onclick = function () { enterHub(); };
      $id('gh-air').onclick = function () { if (!onlineOpen()) { $id('gh-note').textContent = NO_SERVERS; return; } location.href = window.AIRSOFT_URL || 'airsoft/?play=online'; };
    }
    $id('gh-hi').textContent = 'Hi, ' + myName() + '! How do you want to play?';
    $id('gh-note').textContent = note || '';
    menuEl.style.display = 'flex'; view = 'menu';
  }
  // A "Modes" button on the game's own menu brings this menu back.
  function addModesButton() {
    try {
      var m = $id('menu'); if (!m || $id('gh-modes-btn')) return;
      var b = document.createElement('button'); b.id = 'gh-modes-btn'; b.innerHTML = '&#8962; Modes';
      b.onclick = function () { showMenu(); }; m.appendChild(b);
    } catch (e) {}
  }
  if (typeof renderMenu === 'function') { var _rm = renderMenu; renderMenu = function () { var r = _rm.apply(this, arguments); addModesButton(); return r; }; }

  // ---------- hub ----------
  var H_ = { x: 300, y: GY - 34, vx: 0, vy: 0, on: 1, face: 1, walk: 0, jl: 0, hold: 0, holdOn: false, coolUntil: 0, cam: 0, t: 0 };
  var hubCv, hubX, raf = 0, last = 0, pointerHold = false;
  function buildHub() {
    if (hub) return;
    hub = document.createElement('div'); hub.id = 'gh-hub';
    hub.innerHTML = '<canvas></canvas><div id="gh-top"><span><button id="gh-exit">&larr; Menu</button> <span class="gh-cnt" id="gh-cnt"></span></span></div>' +
      '<button id="gh-hold" class="p">Hold to start</button><div id="gh-cd"></div>';
    stage().appendChild(hub);
    hubCv = hub.querySelector('canvas'); hubX = hubCv.getContext('2d');
    $id('gh-exit').onclick = function () { leaveHub(); showMenu(); };
    var hb = $id('gh-hold');
    var down = function (e) { e.preventDefault(); pointerHold = true; }, up = function () { pointerHold = false; };
    hb.addEventListener('pointerdown', down); hb.addEventListener('pointerup', up); hb.addEventListener('pointerleave', up); hb.addEventListener('pointercancel', up);
    // Pressing on the button on the floor works too.
    hubCv.addEventListener('pointerdown', function (e) {
      var r = hubCv.getBoundingClientRect(), lx = (e.clientX - r.left) / r.width * vw() + H_.cam, ly = (e.clientY - r.top) / r.height * 450;
      var ob = onButton();
      if (ob && lx > ob.x - 10 && lx < ob.x + ob.w + 10 && ly > GY - 50 && ly < GY + 20) { pointerHold = true; e.preventDefault(); }
    });
    addEventListener('pointerup', function () { pointerHold = false; });
  }
  function vw() { try { return W; } catch (e) { return 800; } }
  function onButton() {
    if (!H_.on) return null;
    for (var i = 0; i < BTNS.length; i++) { var b = BTNS[i]; if (H_.x + 26 > b.x + 8 && H_.x < b.x + b.w - 8) return b; }
    return null;
  }
  function btnState(b) {      // what a floor button says right now
    var r = raceInfo;
    if (r && r.phase !== 'open') return r.kind === b.kind ? { busy: 1, hold: b.kind === 'elim' ? 'Game on' : 'Race on', sub: b.kind === 'elim' ? 'Round ' + (r.round || 1) + ': ' + r.racers.length + ' left' : 'Race on: ' + r.racers.length + ' racing' }
      : { busy: 1, hold: 'Wait', sub: 'Wait for the ' + kname(r.kind) + ' to end' };
    if (r) return r.kind === b.kind ? { hold: 'Hold to join', sub: 'Starting: hold to join' } : { busy: 1, hold: 'Wait', sub: 'Wait: a ' + kname(r.kind) + ' is starting' };
    return { hold: 'Hold to start', sub: b.kind === 'elim' ? 'Last one in each round is out' : 'Stand here and hold' };
  }
  function holdingKey() { try { return !!(keyDown.ArrowDown || keyDown.KeyS || keyDown.KeyE); } catch (e) { return false; } }
  var keyDown = {};
  addEventListener('keydown', function (e) { if (view === 'hub') keyDown[e.code] = 1; }, true);
  addEventListener('keyup', function (e) { keyDown[e.code] = 0; }, true);

  function enterHub() {
    if (!onlineOpen()) { showMenu(NO_SERVERS); return; }
    var url = window.MATCH_SERVER_URL;
    if (!window.MATCH_FAKE && (!url || typeof MatchClient === 'undefined')) { showMenu('Multiplayer opens when the game servers are switched on.'); return; }
    $id('gh-note').textContent = 'Joining the hub…';
    connect().then(function () {
      buildHub(); menuEl.style.display = 'none';
      try { $id('menu').classList.remove('on'); state = 'menu'; key.l = key.r = key.j = 0; $id('pad').classList.add('on'); $id('back').style.display = 'none'; } catch (e) {}
      hub.style.display = 'block'; view = 'hub'; H_.x = 260 + Math.random() * 200; H_.y = GY - 34; H_.vy = 0; mc.respawn && mc.respawn();
      sendLook(true); updateBanner();
      cancelAnimationFrame(raf); last = performance.now(); raf = requestAnimationFrame(hubLoop);
    }).catch(function (e) { showMenu(e && e.message ? e.message : 'Could not join the hub. Try again.'); });
  }
  function connect() {
    if (mc && mc.room && mc.room && mc.wantRoom && mc.wantRoom.game === 'gauntlet') return Promise.resolve();
    if (!mc) {
      mc = window.MATCH_FAKE ? window.MATCH_FAKE : new MatchClient(MatchClient.pageServer(window.MATCH_SERVER_URL));
      window.GMATCH = mc;
      if (window.MatchNotice && !window.MATCH_FAKE) MatchNotice.attach(mc);
      if (window.ModNotice) ModNotice.attach(mc, 'gauntlet');   // warning, muted and banned boxes
      wire();
      try { GNT.sb.auth.onAuthStateChange(function (ev, s) { if (s && ev === 'TOKEN_REFRESHED') mc.refreshToken(s.access_token); }); } catch (e) {}
    }
    return signedToken().then(function (t) {
      if (!t && !window.MATCH_FAKE) throw new Error('Sign in first to play multiplayer.');
      return mc.signIn(t, 'gauntlet');
    }).then(function () { return mc.join('gauntlet', 'auto'); });
  }
  function leaveHub() { if (mc) { try { mc.leave(); } catch (e) {} } hideHub(); raceInfo = null; updateBanner(); }
  function hideHub(keepConn) {
    cancelAnimationFrame(raf);
    if (hub) hub.style.display = 'none';
    try { $id('pad').classList.remove('on'); } catch (e) {}
    if (view === 'hub') view = 'none';
    if (!keepConn && mc && mc.room) { try { mc.leave(); } catch (e) {} }
  }
  function sendLook(force) {
    var l = myLook(), k = JSON.stringify(l);
    if (force || k !== lastLookKey) { lastLookKey = k; mc.send({ t: 'look', look: l }); }
  }

  function hubLoop(ts) {
    raf = requestAnimationFrame(hubLoop);
    var dt = Math.min(.05, (ts - last) / 1000 || 0); last = ts; H_.t += dt;
    stepHub(dt); drawHub();
  }
  function stepHub(dt) {
    var k = (typeof key !== 'undefined') ? key : { l: 0, r: 0, j: 0 };
    var dir = (k.r ? 1 : 0) - (k.l ? 1 : 0);
    H_.vx = dir * RUN_; if (dir) H_.face = dir;
    if (k.j && !H_.jl && H_.on) { H_.vy = -JV_; H_.on = 0; }
    H_.jl = k.j;
    H_.vy += GR_ * dt;
    H_.x = Math.max(0, Math.min(HUBW - 26, H_.x + H_.vx * dt)); H_.walk += Math.abs(H_.vx) * dt * .09;
    var ny = H_.y + H_.vy * dt; H_.on = 0;
    if (H_.vy >= 0) {
      if (ny + 34 >= GY) { ny = GY - 34; H_.vy = 0; H_.on = 1; }
      PLAT.forEach(function (p) { if (H_.x + 26 > p.x && H_.x < p.x + p.w && H_.y + 34 <= p.y + 1 && ny + 34 >= p.y) { ny = p.y - 34; H_.vy = 0; H_.on = 1; } });
    }
    H_.y = ny;
    H_.cam += (Math.max(0, Math.min(H_.x - vw() / 2 + 13, HUBW - vw())) - H_.cam) * Math.min(1, dt * 8);
    // hold the RACE button
    var bt = onButton(), bs = bt ? btnState(bt) : null;
    if (bt && H_.holdKind !== bt.kind) { H_.hold = 0; H_.holdKind = bt.kind; }
    var canStart = !!bt && !bs.busy && Date.now() > H_.coolUntil;
    var holding = canStart && (holdingKey() || pointerHold);
    H_.hold = holding ? H_.hold + dt * 1000 : Math.max(0, H_.hold - dt * 3000);
    var hb = $id('gh-hold'); if (hb) { hb.style.display = bt ? 'block' : 'none'; if (bs) hb.textContent = bs.hold; hb.disabled = !canStart; }
    if (H_.hold >= HOLD_MS && bt) {
      H_.hold = 0; H_.coolUntil = Date.now() + 3000;
      if (raceInfo && raceInfo.phase === 'open' && raceInfo.kind === bt.kind) mc.send({ t: 'act', a: 'join', id: raceInfo.id });
      else mc.send({ t: 'act', a: 'start', kind: bt.kind });
    }
    if (mc && mc.room) {
      mc.setState({ x: H_.x / PXH, y: H_.y / PXH, z: 0, yaw: 0, pit: 0, flags: (H_.face < 0 ? 2 : 0) | (H_.on ? 0 : 4) | (H_.vx ? 8 : 0) });
      sendLook(false);
      var n = mc.room ? Object.keys(mc.people).length + 1 : 0; $id('gh-cnt').textContent = n + ' in the hub';
    }
  }
  function sizeCanvas(c) {
    var dpr = Math.min(2, window.devicePixelRatio || 1), w = Math.round(vw() * dpr), h = Math.round(450 * dpr);
    if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
    return dpr;
  }
  function drawHub() {
    var c = hubX, dpr = sizeCanvas(hubCv), Wv = vw(), hue = 190, t = H_.t;
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    var g = c.createLinearGradient(0, 0, 0, 450); g.addColorStop(0, 'hsl(' + hue + ',55%,27%)'); g.addColorStop(.7, 'hsl(' + hue + ',50%,15%)'); g.addColorStop(1, 'hsl(' + hue + ',45%,9%)');
    c.fillStyle = g; c.fillRect(0, 0, Wv, 450);
    // far hills
    c.fillStyle = 'hsl(' + hue + ',38%,19%)'; c.beginPath(); c.moveTo(0, 450);
    for (var px = 0; px <= Wv; px += 16) { var u = px + H_.cam * .3; c.lineTo(px, 300 - 40 * Math.sin(u * .006) - 18 * Math.sin(u * .017 + 1)); }
    c.lineTo(Wv, 450); c.fill();
    c.save(); c.translate(-Math.round(H_.cam), 0);
    // hub sign
    c.fillStyle = 'rgba(255,255,255,.08)'; c.fillRect(160, 70, 520, 70);
    c.fillStyle = '#c9f8ff'; c.font = '900 40px system-ui,sans-serif'; c.textAlign = 'center'; c.fillText('GAUNTLET HUB', 420, 120);
    c.font = '700 14px system-ui,sans-serif'; c.fillStyle = 'rgba(201,248,255,.75)'; c.fillText('Walk to a button on the floor and hold it to start a game', 420, 168);
    c.fillText('More floor buttons are coming', 1960, 120);
    // ground and platforms (the game's look)
    c.fillStyle = 'hsl(' + hue + ',35%,30%)'; c.fillRect(-50, GY, HUBW + 100, 120); c.fillStyle = 'hsl(' + hue + ',40%,45%)'; c.fillRect(-50, GY, HUBW + 100, 4);
    PLAT.forEach(function (p) { c.fillStyle = 'hsl(' + hue + ',50%,60%)'; c.fillRect(p.x, p.y, p.w, 14); c.fillStyle = 'rgba(255,255,255,.25)'; c.fillRect(p.x, p.y, p.w, 3); });
    c.fillStyle = 'hsl(' + hue + ',35%,22%)'; c.fillRect(-60, 0, 60, 480); c.fillRect(HUBW, 0, 60, 480);
    // the floor buttons
    var onB = onButton();
    BTNS.forEach(function (b) {
      var st = btnState(b), busy = st.busy, pr = onB === b ? H_.hold / HOLD_MS : 0, press = (onB === b ? 3 : 0) + pr * 3;
      c.fillStyle = '#3a4048'; c.fillRect(b.x - 6, GY - 6, b.w + 12, 6);
      c.fillStyle = busy ? '#7a8a90' : b.col; c.fillRect(b.x, GY - 14 + press, b.w, 14 - press);
      c.fillStyle = busy ? '#5a6a70' : b.dark; c.fillRect(b.x, GY - 14 + press, b.w, 3);
      c.fillStyle = '#fff'; c.font = '900 ' + (b.label.length > 6 ? 21 : 26) + 'px system-ui,sans-serif'; c.fillText(b.label, b.x + b.w / 2, GY - 70);
      c.font = '700 13px system-ui,sans-serif'; c.fillStyle = 'rgba(255,255,255,.85)';
      c.fillText(st.sub, b.x + b.w / 2, GY - 50);
      c.strokeStyle = 'rgba(255,255,255,.9)'; c.lineWidth = 3;
      if (pr > 0) { c.beginPath(); c.arc(b.x + b.w / 2, GY - 110, 16, -Math.PI / 2, -Math.PI / 2 + pr * Math.PI * 2); c.stroke(); }
    });
    c.textAlign = 'left';
    // other players
    peopleList(false).forEach(function (o) {
      drawAs(c, o.look, o.x, o.y, o.face, o.moving ? t * 12 : 0, o.air, 0, t);
      nameTag(c, o.name, o.x + 13, o.y - 14, false);
    });
    var mx = Math.round(H_.x), my = Math.round(H_.y);
    drawAs(c, null, mx, my, H_.face, H_.vx ? H_.walk : 0, !H_.on, H_.vy, t);
    nameTag(c, myName(), mx + 13, my - 14, true);
    c.restore();
  }

  // ---------- races ----------
  function bannerEl() {
    css();
    if (!banner) { banner = document.createElement('div'); banner.id = 'gh-ban'; stage().appendChild(banner); }
    return banner;
  }
  var banTimer = 0;
  function updateBanner() {
    var b = bannerEl(); clearInterval(banTimer);
    var r = raceInfo;
    if (!r || dismissed[r.id] || (view !== 'hub' && !(race && race.id === r.id))) { b.style.display = 'none'; return; }
    if (race && race.id === r.id) { b.style.display = 'none'; return; }
    var mine = mc.me && r.racers.indexOf(mc.me.sid) >= 0, starter = r.by && mc.me && r.by.sid === mc.me.sid;
    function render() {
      var left = Math.max(0, Math.ceil((r.joinEnds - Date.now()) / 1000));
      var elim = r.kind === 'elim', what = elim ? 'an Elimination game' : 'a race', icon = elim ? '&#9889; ' : '&#127937; ';
      if (r.phase === 'open') {
        b.innerHTML = icon + (starter ? 'You started ' + what + '!' : esc(r.by ? r.by.name : 'Someone') + ' started ' + what + '!') +
          ' <span class="gh-t">' + left + 's</span> <span style="font-weight:600;opacity:.8">' + r.racers.length + ' in</span> ' +
          (mine ? '<button id="gh-bl">Leave</button>' : '<button class="p" id="gh-bj">Join</button><button id="gh-bd">Dismiss</button>');
      } else if (elim) {
        b.innerHTML = icon + 'Elimination: round ' + (r.round || 1) + ', ' + r.racers.length + ' left <button id="gh-bd">OK</button>';
      } else {
        b.innerHTML = '&#127937; Race on: ' + r.racers.length + ' racing' + (r.results.length ? ' &middot; 1st: ' + esc(r.results[0].name) + ' ' + (r.results[0].ms / 1000).toFixed(1) + 's' : '') + ' <button id="gh-bd">OK</button>';
      }
      var j = $id('gh-bj'), d = $id('gh-bd'), l = $id('gh-bl');
      if (j) j.onclick = function () { mc.send({ t: 'act', a: 'join', id: r.id }); };
      if (d) d.onclick = function () { dismissed[r.id] = 1; updateBanner(); };
      if (l) l.onclick = function () { mc.send({ t: 'act', a: 'leave', id: r.id }); };
    }
    b.style.display = 'flex'; render();
    if (r.phase === 'open') banTimer = setInterval(render, 500);
  }
  function wire() {
    mc.on('act', function (m) {
      if (m.a === 'state' || m.a === 'open') { raceInfo = fromServer(m.race); if (m.a === 'open' && view !== 'hub' && view !== 'race') return; updateBanner(); return; }
      if (!raceInfo) return;
      if (m.a === 'racers' && m.id === raceInfo.id) { raceInfo.racers = m.racers; updateBanner(); }
      var mineSid = mc.me && mc.me.sid;
      if (m.a === 'go' && m.id === raceInfo.id) {
        raceInfo.phase = 'countdown'; raceInfo.level = m.level; raceInfo.racers = m.racers; raceInfo.results = [];
        if (m.round) raceInfo.round = m.round;
        var inIt = m.racers.indexOf(mineSid) >= 0;
        if (inIt && m.kind === 'elim') played[m.id] = 1;
        if (inIt && (view === 'hub' || (view === 'race' && race && race.id === m.id && !race.out))) startRace(m); else updateBanner();
      }
      if (m.a === 'result' && m.id === raceInfo.id) {
        raceInfo.results.push(m.result);
        if (race && race.id === m.id && race.done && !race.out) showResults(false); else updateBanner();
      }
      if (m.a === 'round' && m.id === raceInfo.id) {
        raceInfo.round = m.round; raceInfo.racers = m.alive; raceInfo.results = m.results || [];
        if (race && race.id === m.id && !race.out) {
          var outMe = m.out.some(function (o) { return o.sid === mineSid; });
          if (outMe) { race.out = true; race.done = true; paused = true; }
          showRound(m, outMe);
        } else updateBanner();
      }
      if (m.a === 'end' && m.id === raceInfo.id) {
        if (m.kind === 'elim') { if (played[m.id]) showElimEnd(m); }
        else { raceInfo.results = m.results; if (race) showResults(true); }
        raceInfo = null; updateBanner();
      }
      if (m.a === 'cancel' && m.id === raceInfo.id) { raceInfo = null; updateBanner(); flash(m.msg || 'The race was called off.'); }
    });
    mc.on('look', function (m) { var p = mc.people[m.sid]; if (p) p.info.look = m.look; });
    mc.on('error', function (m) { if (m && m.msg && (view === 'hub' || view === 'race')) flash(m.msg); });
    mc.on('bye', function (m) { if (view === 'hub' || view === 'race') { endRaceView(); hideHub(true); showMenu(m.msg || 'You left the hub.'); } });
    mc.on('close', function () { if (view === 'hub') flash('Reconnecting…'); });
  }
  function fromServer(r) {
    return { id: r.id, kind: r.kind || 'race', round: r.round || 0, phase: r.phase, by: r.by, racers: (r.alive || r.racers) || [], results: r.results || [], level: r.level, joinEnds: Date.now() + (r.joinLeft || 0) };
  }
  function flash(t) {
    var b = bannerEl(); clearInterval(banTimer); b.innerHTML = esc(t); b.style.display = 'flex';
    setTimeout(function () { if (b.innerHTML === esc(t)) updateBanner(); }, 3500);
  }

  // The race uses the game's own level, physics and drawing.
  function startRace(m) {
    race = { id: m.id, level: m.level, done: false, kind: m.kind || 'race', round: m.round || 0 };
    view = 'race'; cancelAnimationFrame(raf);
    hub.style.display = 'none'; updateBanner();
    var res = $id('gh-res');
    try {
      var cd = $id('gh-cd'); if (cd.parentNode !== stage()) stage().appendChild(cd);
      cd.style.flexDirection = 'column';
      var goAt = Date.now() + (m.goIn || 3000), round = race.round, levelAt = goAt - 3000, started = false;
      var label = round ? '<div style="font-size:.3em;margin-bottom:-.1em">Round ' + round + '</div>' : '';
      function begin() {
        started = true; if (res) res.style.display = 'none';
        start(m.level); cust = 8; cname = round ? 'Elimination ' + round : 'Race'; paused = true; key.l = key.r = key.j = 0;
        mc.respawn(); cd.style.display = 'flex';
      }
      if (!round || round === 1) begin();
      (function tick() {
        if (!race || race.id !== m.id || race.round !== round) { if (race && race.id === m.id) return; cd.style.display = 'none'; return; }
        var now = Date.now();
        if (!started) { if (now >= levelAt) begin(); else { setTimeout(tick, 100); return; } }
        var left = goAt - now;
        if (left > 0) { cd.innerHTML = label + Math.ceil(left / 1000); setTimeout(tick, 100); return; }
        cd.innerHTML = label + 'GO!'; paused = false; clock = 0; T = 0; setTimeout(function () { if (race && race.round === round) cd.style.display = 'none'; }, 700);
      })();
    } catch (e) { console.error('race start failed', e); endRaceView(); }
  }
  // Send where this racer is, so the others see a ghost of them.
  setInterval(function () {
    if (view !== 'race' || !race || !mc || !mc.room) return;
    try { mc.setState({ x: P.x / PXR, y: P.y / PXR, z: 0, yaw: 0, pit: 0, flags: 1 | (P.face < 0 ? 2 : 0) | (P.on ? 0 : 4) | (P.vx ? 8 : 0) }); } catch (e) {}
  }, 50);
  function resEl() {
    var el = $id('gh-res');
    if (!el) { el = document.createElement('div'); el.id = 'gh-res'; stage().appendChild(el); }
    return el;
  }
  function secs(ms) { return (ms / 1000).toFixed(1) + 's'; }
  // Elimination: after you finish a round you are safe; this shows who else has made it.
  function showElimWaiting() {
    var el = resEl(), r = raceInfo || { results: [], racers: [] }, mineSid = mc.me && mc.me.sid;
    var running = Math.max(0, r.racers.length - r.results.length);
    el.innerHTML = '<h1>You\u2019re through!</h1><div style="font-weight:700">Round ' + (r.round || 1) + ': the last player still running is out.</div>' +
      '<ol>' + r.results.map(function (x) { return '<li class="' + (x.sid === mineSid ? 'me' : '') + '"><span>' + x.place + '. ' + esc(x.name) + '</span><span>' + secs(x.ms) + '</span></li>'; }).join('') + '</ol>' +
      '<div style="font-weight:700">' + (running > 1 ? running + ' players still running\u2026' : running === 1 ? '1 player still running\u2026' : '') + '</div>' +
      '<button id="gh-back">Leave the game</button>';
    el.style.display = 'flex';
    $id('gh-back').onclick = function () { backToHub(); };
  }
  function outLine(o) { return (o.why === 'left' ? 'Left' : o.why === 'time' ? 'Out of time' : 'Out') + ' in round ' + o.round; }
  // Elimination: a round is over. Either you made it to the next round, or you are out.
  function showRound(m, outMe) {
    var el = resEl(), names = m.out.map(function (o) { return esc(o.name); });
    var who = names.length ? names.join(', ') + (names.length > 1 ? ' are' : ' is') + ' out.' : (m.msg ? esc(m.msg) : 'Nobody went out.');
    if (outMe) {
      el.innerHTML = '<h1>You\u2019re out</h1><div style="font-weight:700">You went out in round ' + m.round + '. ' + m.alive.length + ' player' + (m.alive.length === 1 ? '' : 's') + ' left.</div>' +
        '<div>You\u2019ll see the final places when the game ends.</div><button class="p" id="gh-back">Back to the hub</button>';
    } else if (m.alive.length > 1) {
      el.innerHTML = '<h1>Round ' + m.round + ' done</h1><div style="font-weight:700">' + who + '</div>' +
        '<div style="font-weight:700">' + m.alive.length + ' players left. Round ' + (m.round + 1) + ' starts in a moment.</div><button id="gh-back">Leave the game</button>';
    } else { return; }   // the end message comes next
    el.style.display = 'flex';
    $id('gh-back').onclick = function () { backToHub(); };
  }
  function showElimEnd(m) {
    var el = resEl(), mineSid = mc.me && mc.me.sid, w = m.winner;
    var head = w ? (w.sid === mineSid ? 'You win!' : esc(w.name) + ' wins!') : 'No winner';
    el.innerHTML = '<h1>' + head + '</h1><div style="font-weight:700">Elimination: ' + m.rounds + ' round' + (m.rounds === 1 ? '' : 's') + (w ? '' : '. Nobody finished the last round.') + '</div>' +
      '<ol>' + m.results.map(function (x) { return '<li class="' + (x.sid === mineSid ? 'me' : '') + '"><span>' + x.place + '. ' + esc(x.name) + '</span><span>' + (x.winner ? 'Winner' : x.round ? outLine(x) : 'Still in') + '</span></li>'; }).join('') + '</ol>' +
      '<button class="p" id="gh-back">' + (view === 'race' ? 'Back to the hub' : 'Close') + '</button>';
    el.style.display = 'flex';
    $id('gh-back').onclick = function () { if (view === 'race') backToHub(); else el.style.display = 'none'; };
    if (race) { race.done = true; paused = true; }
  }
  function showResults(final) {
    if (!final && raceInfo && raceInfo.kind === 'elim') return showElimWaiting();
    var el = resEl();
    var r = raceInfo || { results: [], racers: [] }, mineSid = mc.me && mc.me.sid;
    var waiting = Math.max(0, (r.racers || []).length - r.results.length);
    el.innerHTML = '<h1>' + (final ? 'Race results' : 'You finished!') + '</h1>' +
      '<ol>' + r.results.map(function (x) { return '<li class="' + (x.sid === mineSid ? 'me' : '') + '"><span>' + x.place + '. ' + esc(x.name) + '</span><span>' + (x.ms / 1000).toFixed(1) + 's</span></li>'; }).join('') + '</ol>' +
      (final ? '' : '<div style="font-weight:700">' + (waiting ? 'Waiting for ' + waiting + ' more racer' + (waiting > 1 ? 's' : '') + '…' : '') + '</div>') +
      '<button class="p" id="gh-back">Back to the hub</button>';
    el.style.display = 'flex';
    $id('gh-back').onclick = function () { backToHub(); };
  }
  function endRaceView() {
    race = null; var cd = $id('gh-cd'); if (cd) cd.style.display = 'none';
    var el = $id('gh-res'); if (el) el.style.display = 'none';
  }
  function backToHub() {
    // Leaving a race you haven't finished, or an Elimination game you're still in, takes you out of it.
    if (race && raceInfo && raceInfo.id === race.id && (race.kind === 'elim' ? !race.out : !race.done)) mc.send({ t: 'act', a: 'leave', id: race.id });
    endRaceView();
    try { state = 'menu'; paused = false; cust = 0; $id('back').style.display = 'none'; $id('won').classList.remove('on'); $id('menu').classList.remove('on'); } catch (e) {}
    if (!mc || !mc.room) { showMenu(); return; }
    mc.respawn(); hub.style.display = 'block'; view = 'hub';
    try { $id('pad').classList.add('on'); } catch (e) {}
    H_.x = BTN.x - 120; H_.y = GY - 34; H_.vy = 0; updateBanner();
    cancelAnimationFrame(raf); last = performance.now(); raf = requestAnimationFrame(hubLoop);
  }
  // Reaching the flag in a race: the server times it.
  if (typeof win === 'function') {
    var _win = win;
    win = function () {
      if (race && !race.done) { race.done = true; state = 'won'; key.l = key.r = key.j = 0; mc.send({ t: 'act', a: 'finish', id: race.id }); showResults(false); return; }
      return _win.apply(this, arguments);
    };
  }
  // The game's Menu button or Escape during a race: leave the race, back to the hub.
  if (typeof toMenu === 'function') {
    var _toMenu = toMenu;
    toMenu = function () { if (race) { backToHub(); return; } return _toMenu.apply(this, arguments); };
  }
  // Falling sends you back to the start: tell the server it's a respawn, not a teleport.
  if (typeof spawn === 'function') {
    var _spawn = spawn;
    spawn = function () { var r = _spawn.apply(this, arguments); if (race && mc) try { mc.respawn(); } catch (e) {} return r; };
  }
  // Ghosts of the other racers in the race level.
  if (typeof draw === 'function') {
    var _draw = draw;
    draw = function () {
      var r = _draw.apply(this, arguments);
      if (view === 'race' && race && mc && mc.room) {
        try {
          x.save(); x.translate(-Math.round(cam), 0);
          peopleList(true).forEach(function (o) { drawAs(x, o.look, o.x, o.y, o.face, o.moving ? T * 12 : 0, o.air, 0, T, .5); nameTag(x, o.name, o.x + 13, o.y - 14, false); });
          x.restore();
        } catch (e) {}
      }
      return r;
    };
  }

  // ---------- start: after sign-in ----------
  var tries = 0;
  (function waitSignIn() {
    var m = window.GNT && GNT.me;
    if (m && m.code) {
      me = m;
      if (window.ModNotice) { ModNotice.attach(null, 'gauntlet'); if (GNT.sb) ModNotice.checkAccount(GNT.sb, 'gauntlet'); }
      if (!window.GH_NO_MENU) showMenu(); return;
    }
    if (++tries < 3600) setTimeout(waitSignIn, 250);
  })();
  window.GauntletHub = { showMenu: showMenu, enterHub: enterHub, get view() { return view; }, get me() { return H_; } };
})();
