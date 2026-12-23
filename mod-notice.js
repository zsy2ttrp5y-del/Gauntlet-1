/* Warning, muted and banned boxes, for both games (DRAFT, Dec 22, not live). Needs match-client.js.
     ModNotice.attach(matchClient, 'gauntlet' | 'airsoft')
     ModNotice.checkAccount(supabaseClient, game)   // on load: shows the ban box if the account is banned
   The look follows the approved draft (gauntlet/brand/drafts/moderation-boxes-v1.html): black boxes with
   a bright border and a pixel font, floating at the top of the screen.
   - HEADS UP: the voice check flagged what the player said. It never bans anyone. Got it closes it.
   - YOU'RE MUTED: reason and a live countdown. After OK a small "Muted" tag stays at the top.
   - YOU'RE BANNED: reason, a live countdown, Appeal and Leave. Appeal opens a short text box and
     Send appeal (database: build/v14-ban-appeals-DRAFT.sql, appeal_ban); it lands in the owner's Inbox.
     The server sends the player out of the match at once, and they can't join any server until it ends.
   - Settings: a line at the top says "You have been muted" or "You have been banned", with the time left.
   The boxes are fixed to the screen, so they stay in front whatever the player does. Clicks go
   through them to the game, except on their own buttons and the appeal box.
*/
(function (root) {
  'use strict';
  var KEY = 'gnt_mod_status';
  var WHY = { threat: 'Threats', slur: 'Slurs', hate: 'Hate speech', harassment: 'Harassment', bad_voice_chat: 'Bad voice chat',
    spamming: 'Spamming', cheating: 'Cheating', bad_name: 'An inappropriate name', other: 'Breaking the rules' };
  var game = 'gauntlet', mc = null, sbc = null, warnTimer = 0, tick = 0;

  function css() {
    if (document.getElementById('mn-css')) return;
    if (!document.querySelector('link[href*="family=VT323"]')) {
      var l = document.createElement('link'); l.rel = 'stylesheet'; l.href = 'https://fonts.googleapis.com/css2?family=VT323&display=swap'; document.head.appendChild(l);
    }
    var st = document.createElement('style'); st.id = 'mn-css';
    st.textContent =
      '#mn-wrap{position:fixed;left:50%;top:max(12px,env(safe-area-inset-top,0px));transform:translateX(-50%);z-index:2147483001;' +
        'display:grid;gap:0;justify-items:center;width:min(620px,94vw);pointer-events:none;font:20px/1.25 VT323,ui-monospace,monospace;--y:#ffe14a;--r:#ff3b3b}' +
      '.mn-box{width:100%;box-sizing:border-box;background:rgba(0,0,0,.9);border:3px solid var(--y);padding:10px 18px 12px;text-align:center;color:#fff;' +
        'box-shadow:0 0 0 3px #000,0 0 18px rgba(255,225,74,.35);animation:mn-in .2s ease-out}' +
      '.mn-box h2{font:inherit;font-size:34px;letter-spacing:1px;margin:0 0 4px;color:var(--y);line-height:1}' +
      '.mn-box p{margin:2px 0;font-size:22px;color:#fff3a6}.mn-box .hot{color:var(--r)}' +
      '.mn-box.red{border-color:var(--r);box-shadow:0 0 0 3px #000,0 0 18px rgba(255,59,59,.35)}.mn-box.red h2{color:var(--r)}.mn-box.red p{color:#e8e8e8}' +
      '.mn-timer{font-size:30px;color:#fff;margin-top:6px}' +
      '.mn-btns{display:flex;justify-content:center;gap:10px;flex-wrap:wrap;margin-top:10px}' +
      '.mn-btns button{pointer-events:auto;font:inherit;font-size:22px;min-height:44px;padding:4px 16px;background:#000;color:var(--y);border:2px solid var(--y);cursor:pointer}' +
      '.mn-btns button.alt{color:#fff;border-color:#fff}.mn-btns button:disabled{opacity:.5;cursor:default}' +
      '.mn-appeal{pointer-events:auto;margin-top:10px;text-align:left}.mn-appeal textarea{width:100%;box-sizing:border-box;min-height:80px;font:inherit;font-size:18px;' +
        'background:#111;color:#fff;border:2px solid #666;padding:6px;resize:vertical}.mn-appeal .n{font-size:16px;color:#aaa;text-align:right}' +
      '.mn-pill{background:rgba(0,0,0,.9);color:#fff3a6;border:2px solid var(--y);box-shadow:0 0 0 2px #000;padding:2px 12px;font-size:20px;margin-top:6px}' +
      '.mn-set{margin:6px 0 10px;padding:6px 12px;border:3px solid #ff3b3b;background:rgba(0,0,0,.88);color:#ff6b6b;' +
        'font:22px/1.2 VT323,ui-monospace,monospace;text-align:left}' +
      '@keyframes mn-in{from{opacity:0;transform:translateY(-10px)}to{opacity:1;transform:none}}' +
      '@media (prefers-reduced-motion: reduce){.mn-box{animation:none}}';
    document.head.appendChild(st);
  }
  function wrap() {
    css();
    var w = document.getElementById('mn-wrap');
    if (!w) { w = document.createElement('div'); w.id = 'mn-wrap'; w.setAttribute('aria-live', 'assertive'); document.body.appendChild(w); }
    return w;
  }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); }
  function box(id, red, html) {
    var w = wrap(), d = document.getElementById(id);
    if (!d) { d = document.createElement('div'); d.id = id; d.setAttribute('role', 'alert'); w.insertBefore(d, document.getElementById('mn-pill')); }
    d.className = 'mn-box' + (red ? ' red' : '');
    d.innerHTML = html;
    return d;
  }
  function drop(id) { var d = document.getElementById(id); if (d) d.remove(); }

  // "2d 04h 13m 09s left", as in the approved draft
  function countdown(until) {
    var ms = Math.max(0, new Date(until).getTime() - Date.now());
    var d = Math.floor(ms / 864e5), h = Math.floor(ms / 36e5) % 24, m = Math.floor(ms / 6e4) % 60, s = Math.floor(ms / 1e3) % 60;
    function two(n) { return (n < 10 ? '0' : '') + n; }
    return d + 'd ' + two(h) + 'h ' + two(m) + 'm ' + two(s) + 's left';
  }
  // "3 days", "5 hours", "20 minutes" for Settings and the Muted tag
  function length(until) {
    if (!until) return null;
    var ms = new Date(until).getTime() - Date.now(); if (!(ms > 0)) return '0 minutes';
    var d = ms / 864e5, h = ms / 36e5, m = Math.ceil(ms / 6e4);
    if (d >= 1.5) return Math.round(d) + ' days'; if (d >= 1) return '1 day';
    if (h >= 1.5) return Math.round(h) + ' hours'; if (h >= 1) return '1 hour';
    return m + (m === 1 ? ' minute' : ' minutes');
  }
  function reasonText(r) { if (!r) return 'Breaking the rules'; return WHY[r] || String(r).slice(0, 200); }

  // ---------- saved status (so Settings can show it, even after the server sent the player out) ----------
  function load() { try { var s = JSON.parse(localStorage.getItem(KEY) || '{}'); return s && typeof s === 'object' ? s : {}; } catch (e) { return {}; } }
  function save(s) { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch (e) {} }
  function live(x) { return !!x && (x.until === null || new Date(x.until).getTime() > Date.now()); }
  function status() {
    var s = load(), out = {};
    if (live(s.ban)) out.ban = s.ban; if (live(s.mute)) out.mute = s.mute;
    return out;
  }
  function setBan(until, reason) { var s = load(); s.ban = { until: until || null, reason: reason || null }; save(s); }
  function setMute(on, until, reason) { var s = load(); if (on) s.mute = { until: until || null, reason: reason || null }; else delete s.mute; save(s); }
  function clearBan() { var s = load(); delete s.ban; delete s.appealSentFor; save(s); drop('mn-ban'); }

  // live countdowns on whatever boxes are up
  function runTimers() {
    clearInterval(tick);
    tick = setInterval(function () {
      var any = false;
      ['mn-mute', 'mn-ban'].forEach(function (id) {
        var d = document.getElementById(id), t = d && d.querySelector('.mn-timer'), u = d && d.getAttribute('data-until');
        if (!t || !u) return; any = true; t.textContent = countdown(u);
        if (new Date(u).getTime() <= Date.now()) { d.remove(); if (id === 'mn-ban') clearBan(); else setMute(false); pill(); patchSettings(); }
      });
      if (!any) clearInterval(tick);
    }, 1000);
  }

  // ---------- the boxes ----------
  function showWarning(category) {
    var d = box('mn-warn', false, '<h2>HEADS UP</h2><p>Your voice chat was flagged for: <span class="hot">' + esc(reasonText(category)) + '</span></p>' +
      '<p>Staff will look at it. Keep it friendly, or you could be muted or banned.</p><div class="mn-btns"><button type="button">Got it</button></div>');
    d.querySelector('button').onclick = function () { drop('mn-warn'); };
    clearTimeout(warnTimer); warnTimer = setTimeout(function () { drop('mn-warn'); }, 15000);
  }
  function showMuted(until, reason) {
    var d = box('mn-mute', false, '<h2>YOU\u2019RE MUTED</h2><p>Reason: <span class="hot">' + esc(reasonText(reason)) + '</span></p>' +
      '<p>Other players can\u2019t hear you for now.</p>' + (until ? '<div class="mn-timer"></div>' : '<p>Until a moderator lifts it.</p>') +
      '<div class="mn-btns"><button type="button">OK</button></div>');
    if (until) { d.setAttribute('data-until', until); d.querySelector('.mn-timer').textContent = countdown(until); runTimers(); } else d.removeAttribute('data-until');
    d.querySelector('button').onclick = function () { drop('mn-mute'); pill(); };
    pill();
  }
  function pill() {
    var st = status(), p = document.getElementById('mn-pill');
    if (!st.mute || st.ban || document.getElementById('mn-mute')) { if (p) p.remove(); return; }
    if (!p) { p = document.createElement('div'); p.id = 'mn-pill'; p.className = 'mn-pill'; wrap().appendChild(p); }
    var len = length(st.mute.until);
    p.textContent = 'MUTED' + (len ? ': ' + len + ' left' : '');
  }
  function showBanned(until, reason) {
    var d = box('mn-ban', true, '<h2>YOU\u2019RE BANNED</h2><p>Reason: ' + esc(reasonText(reason)) + '</p>' +
      '<p>You were removed from the match and can\u2019t join any server ' + (until ? 'until this ends.' : 'again. This ban doesn\u2019t end.') + '</p>' +
      (until ? '<div class="mn-timer"></div>' : '') +
      '<div class="mn-btns"><button type="button" data-a="ap">Appeal</button><button type="button" class="alt" data-a="lv">Leave</button></div>' +
      '<div class="mn-appeal" hidden><p>Tell staff why this ban is a mistake:</p><textarea maxlength="600" aria-label="Why this ban is a mistake"></textarea>' +
      '<div class="n">0 / 600</div><div class="mn-btns"><button type="button" data-a="send">Send appeal</button></div><p class="mn-am" role="status"></p></div>');
    if (until) { d.setAttribute('data-until', until); d.querySelector('.mn-timer').textContent = countdown(until); runTimers(); } else d.removeAttribute('data-until');
    var form = d.querySelector('.mn-appeal'), ta = form.querySelector('textarea'), msg = form.querySelector('.mn-am'), n = form.querySelector('.n');
    var thisBan = (until || 'forever') + '|' + (reason || '');
    d.querySelector('[data-a="ap"]').onclick = function () { form.hidden = false; this.disabled = true; try { ta.focus(); } catch (e) {} };
    d.querySelector('[data-a="lv"]').onclick = function () { drop('mn-ban'); };
    // typing here must not move the player or open game menus
    ['keydown', 'keyup', 'keypress'].forEach(function (t) { ta.addEventListener(t, function (e) { e.stopPropagation(); }); });
    ta.oninput = function () { n.textContent = ta.value.length + ' / 600'; };
    form.querySelector('[data-a="send"]').onclick = function () {
      var text = ta.value.trim(), b = this;
      if (!text) { msg.textContent = 'Write a few words first.'; return; }
      if (!sbc || !sbc.rpc) { msg.textContent = 'Couldn\u2019t send right now. Try again in a minute.'; return; }
      b.disabled = true; msg.textContent = 'Sending\u2026';
      sbc.rpc('appeal_ban', { p_text: text, p_game: game }).then(function (r) {
        var dt = r && !r.error && r.data;
        if (dt && (dt.ok || dt.error === 'already_sent')) { var s = load(); s.appealSentFor = thisBan; save(s); sentView(form, dt.error === 'already_sent'); return; }
        b.disabled = false;
        msg.textContent = dt && dt.error === 'not_banned' ? 'This ban has already ended.' : 'Couldn\u2019t send right now. Try again in a minute.';
      }, function () { b.disabled = false; msg.textContent = 'Couldn\u2019t send right now. Try again in a minute.'; });
    };
    if (load().appealSentFor === thisBan) sentView(form, true);
    drop('mn-warn'); drop('mn-mute'); drop('mn-pill');
  }
  function sentView(form, already) {
    form.hidden = false;
    form.innerHTML = '<p>' + (already ? 'You already sent an appeal for this ban. ' : 'Appeal sent. ') + 'Staff will review it.</p>';
    var ap = form.parentNode && form.parentNode.querySelector('[data-a="ap"]'); if (ap) ap.disabled = true;
  }

  // ---------- Settings: one line at the top while a mute or ban lasts ----------
  function settingsLine() {
    var st = status();
    if (st.ban) { var bl = length(st.ban.until); return 'You have been banned' + (bl ? ' (' + bl + ' left)' : ' for good') + '. Reason: ' + reasonText(st.ban.reason) + '.'; }
    if (st.mute) { var ml = length(st.mute.until); return 'You have been muted' + (ml ? ' (' + ml + ' left)' : '') + '. Reason: ' + reasonText(st.mute.reason) + '.'; }
    return null;
  }
  function settingsHeads() {
    var out = [];
    // Gauntlet: <div id="set"><h1>Settings</h1>   Airsoft: a panel whose <h2> reads "⚙ Settings"
    var g = document.querySelector('#set h1'); if (g && /settings/i.test(g.textContent)) out.push(g);
    document.querySelectorAll('h2').forEach(function (h) { if (/^\W*settings\s*$/i.test(h.textContent)) out.push(h); });
    return out;
  }
  var pending = false;
  function patchSettings() {
    pending = false;
    var line = settingsLine();
    settingsHeads().forEach(function (h) {
      var n = h.nextElementSibling, has = n && n.classList.contains('mn-set');
      if (!line) { if (has) n.remove(); return; }
      if (!has) { css(); n = document.createElement('div'); n.className = 'mn-set'; h.parentNode.insertBefore(n, h.nextSibling); }
      if (n.textContent !== line) n.textContent = line;
    });
  }
  function watchSettings() {
    if (watchSettings.on || !root.MutationObserver) return; watchSettings.on = true;
    new MutationObserver(function () { if (!pending) { pending = true; requestAnimationFrame(patchSettings); } })
      .observe(document.body, { childList: true, subtree: true });
    setInterval(function () { patchSettings(); pill(); }, 30000);   // times left count down
  }

  // ---------- hooking up ----------
  function attach(client, which) {
    if (which) game = which;
    css(); watchSettings(); pill();
    if (!client || client === mc) return;
    mc = client;
    mc.on('welcome', function (m) { var y = m.you || {}; clearBan(); onMute(!!y.muted, y.muteUntil, y.muteReason, true); });
    mc.on('you', function (m) { onMute(!!m.muted, m.muteUntil, m.muteReason, false); });
    mc.on('warn', function (m) { showWarning(m.category); });
    mc.on('error', function (m) {
      if (!m) return;
      if (m.code === 'muted') onMute(true, m.until, m.reason, false);
      if (m.code === 'banned') { setBan(m.until, m.reason); showBanned(m.until, m.reason); }
    });
    mc.on('bye', function (m) { if (m && m.code === 'banned') { setBan(m.until, m.reason); showBanned(m.until, m.reason); } });
  }
  function onMute(on, until, reason, first) {
    var was = !!status().mute;
    setMute(on, until, reason);
    if (on && (!was || first && !document.getElementById('mn-pill'))) showMuted(until, reason);
    if (!on) drop('mn-mute');
    pill(); patchSettings();
  }
  // On load, ask the database (game_hello, which the games already call) so a banned player sees
  // why straight away, and Settings is right before they join a server. The same sign-in sends appeals.
  function checkAccount(sb, which) {
    if (!sb || !sb.rpc) return Promise.resolve(null);
    sbc = sb;
    return sb.rpc('game_hello', { p_game: which || game }).then(function (r) {
      var a = r && r.data; if (!a || r.error) return null;
      if (a.ban) { setBan(a.ban.until, a.ban.reason); showBanned(a.ban.until, a.ban.reason); } else clearBan();
      onMute(!!a.mute, a.mute && a.mute.until, a.mute && a.mute.reason, true);
      return a;
    }).catch(function () { return null; });
  }

  root.ModNotice = { attach: attach, checkAccount: checkAccount, status: status, showWarning: showWarning, showMuted: showMuted, showBanned: showBanned,
    setSupabase: function (sb) { sbc = sb; } };
})(typeof window !== 'undefined' ? window : globalThis);
