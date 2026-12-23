/* Gauntlet Studios in-game staff panel (DRAFT, Dec 22, 2026, not live). One file for BOTH games, so
   Gauntlet and Airsoft look and read the same. Made to need almost no training: every button says what it
   does and who it affects, risky actions ask once more in plain words, and each role only sees what it can do.
   No voice is ever recorded or kept (owner's rule, Dec 22), so reports have no voice clips here.
   Use (after the game has its Supabase client and game_hello result):
     StaffPanel.open({
       sb,                          // Supabase client
       me,                          // game_hello result: { code, role, perms }
       game: 'gauntlet',            // or 'airsoft'
       online: () => [{ code, name }],        // optional: players in this match, shown first
       kick: async code => {},                // optional: also kick on the match server (mc.kick)
       loadLevel: () => {}, editLevels: () => {},   // optional: open the game's level loader / editor
       ownerPage: 'owner.html'                // owner only: link to the owner page
     });
   Database: works with what is live now (staff_players, staff_ban, staff_mute, staff_unban, staff_unmute,
   staff_reports, staff_report_done). Uses staff_ban_proof (v9 draft) when proof is given and can_kick (v16 draft)
   when they exist, and falls back by itself when they don't. */
(function () {
  var ROLE = { owner: 'Owner', moderator: 'Moderator', event_staff: 'Event staff', level_editor: 'Level editor', developer: 'Developer', beta_tester: 'Beta tester' };
  var GAME = { gauntlet: 'Gauntlet', airsoft: 'Airsoft' };
  // One wording for every staff screen (the owner page uses the same lines).
  var HINT = {
    kick: 'Sends them out of this match. They can join again right away.',
    mute: 'They can\u2019t use voice chat until the time runs out.',
    ban: 'They can\u2019t play Gauntlet or Airsoft until the ban ends.',
    unban: 'They can play again right away.',
    unmute: 'They can use voice chat again right away.',
    done: 'Moves the report out of your open list.'
  };
  var HELP = {
    owner: ['You can do everything here, and more on the owner page.', 'Only you can kick or ban event staff.', 'Coins, items, roles and servers are on the owner page.'],
    moderator: ['Pick a player, then Kick, Mute or Ban.', 'Kick is for now. Mute stops their voice. Ban stops them playing.', 'Write what happened every time: the owner reads it.', 'You can\u2019t kick or ban the owner or event staff.', 'Reports: open the player, decide, then tap Mark handled.'],
    event_staff: ['Pick a player, then Kick if they\u2019re ruining the event.', 'Kick only sends them out of this match. They can come back.', 'You can\u2019t mute or ban, and you can\u2019t kick other event staff.', 'Levels: load a level that a level editor saved for events.'],
    level_editor: ['Levels: open the editor to build on your own server.', 'Players: you can Kick someone who is ruining your server.', 'You can\u2019t mute or ban, and you can\u2019t kick event staff.'],
    developer: ['Your role has no player tools. You can play before launch and test.'],
    beta_tester: ['Your role has no staff tools. Use the Try new things button to test new stuff early.']
  };
  var CATS = [['cheating', 'Cheating'], ['bad_voice_chat', 'Bad voice chat'], ['harassment', 'Bullying or harassment'], ['hate', 'Hate speech'], ['bad_name', 'Bad name'], ['spamming', 'Spamming'], ['other', 'Something else']];
  var LENGTH = [[1 / 24, '1 hour'], [1, '1 day'], [2, '2 days'], [7, '7 days'], [30, '30 days'], [0, 'Forever']];
  var MUTE_LENGTH = [[1 / 96, '15 minutes'], [1 / 24, '1 hour'], [1, '1 day'], [7, '7 days'], [0, 'Forever']];

  var CSS = '#gsp{position:fixed;inset:0;z-index:2147482000;display:flex;align-items:center;justify-content:center;padding:12px;background:rgba(0,0,0,.5);font:15px system-ui,-apple-system,sans-serif}' +
    '#gsp .box{background:var(--card,#e6fbfd);color:var(--fg,#0b3a40);border:2px solid var(--bd,#0b6b78);border-radius:14px;width:min(96vw,500px);max-height:92vh;overflow:auto;padding:14px 16px;box-sizing:border-box;box-shadow:0 6px 0 rgba(0,0,0,.15)}' +
    '#gsp .top{display:flex;align-items:center;gap:10px}#gsp h2{margin:0;font-size:20px;flex:1}' +
    '#gsp .back{width:38px;height:38px;border-radius:50%;flex:none;font-size:20px;line-height:1;padding:0}' +
    '#gsp .who{font-size:13px;opacity:.8;margin:4px 0 10px}' +
    '#gsp .tabs{display:flex;gap:6px;flex-wrap:wrap;margin-bottom:12px}#gsp .tabs button{flex:1}' +
    '#gsp button{font:700 15px system-ui,sans-serif;padding:9px 12px;border-radius:10px;border:2px solid var(--bd,#0b6b78);background:#fff;color:inherit;cursor:pointer}' +
    '#gsp button.on,#gsp button.go{background:var(--ac,#0b6b78);color:#fff}#gsp button.red{background:#c23b3b;border-color:#c23b3b;color:#fff}' +
    '#gsp button:disabled{opacity:.45;cursor:not-allowed}' +
    '#gsp input,#gsp select,#gsp textarea{width:100%;box-sizing:border-box;padding:9px;border-radius:10px;border:2px solid var(--bd,#0b6b78);font:inherit;background:#fff;color:inherit}' +
    '#gsp label{display:block;font-weight:700;margin:10px 0 4px}#gsp .hint{font-size:13px;opacity:.8;margin:2px 0 0;font-weight:500}' +
    '#gsp .act{display:grid;gap:4px;margin:8px 0}#gsp .act button{width:100%;text-align:left}' +
    '#gsp .row{display:flex;justify-content:space-between;align-items:center;gap:8px;padding:8px 10px;border:1px solid var(--bd,#0b6b78);border-radius:10px;margin:6px 0;background:#fff}' +
    '#gsp .mono{font:700 15px ui-monospace,Consolas,monospace}#gsp .msg{min-height:20px;font-weight:700;margin-top:8px}#gsp .ok{color:#1f8a3a}#gsp .bad{color:#c23b3b}' +
    '#gsp .confirm{border:2px solid #c23b3b;border-radius:12px;padding:12px;margin-top:10px;background:#fff}#gsp ul{margin:6px 0;padding-left:20px}#gsp li{margin:4px 0}';

  var ctx, el, tab, pick, sub, msg, history;
  function esc(t) { return String(t == null ? '' : t).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); }
  function $(s) { return el.querySelector(s); }
  function perms() { return (ctx.me && ctx.me.perms) || {}; }
  function role() { return ctx.me && ctx.me.role; }
  function canPlayerTools() { var p = perms(); return !!(p.kick || p.mute || p.ban); }
  function tabs() {
    var t = [];
    if (canPlayerTools()) t.push(['player', 'Players']);
    if (perms().ban) t.push(['reports', 'Reports']);
    if ((perms().levels_load && ctx.loadLevel) || (perms().levels_make && ctx.editLevels)) t.push(['levels', 'Levels']);
    t.push(['help', 'How this works']);
    return t;
  }
  function untilText(days) {
    if (!days) return 'forever';
    var d = new Date(Date.now() + days * 864e5);
    return 'until ' + d.toLocaleString([], { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
  }
  function err(e) { return (e && (e.message || e.details)) || 'Something went wrong. Try again.'; }
  function say(t, good) { msg = { t: t, good: !!good }; draw(); }

  function open(o) {
    ctx = o || {}; if (!ctx.me || !ctx.me.role || ctx.me.role === 'beta_tester' || !ctx.sb) return; // beta testers are not staff
    if (!document.getElementById('gsp-css')) { var s = document.createElement('style'); s.id = 'gsp-css'; s.textContent = CSS; document.head.appendChild(s); }
    close(); el = document.createElement('div'); el.id = 'gsp'; document.body.appendChild(el);
    tab = tabs()[0][0]; pick = null; sub = null; msg = null; history = [];
    el.addEventListener('click', onClick); el.addEventListener('change', onChange);
    document.addEventListener('keydown', onKey, true);
    draw(); if (tab === 'player') loadPlayers('');
  }
  function close() { var x = document.getElementById('gsp'); if (x) x.remove(); document.removeEventListener('keydown', onKey, true); el = null; }
  function onKey(e) { if (e.key === 'Escape' && el) { e.stopPropagation(); back(); } }
  // Back arrow: confirm box -> form, form -> buttons, then the tab you were on, then back to the game.
  function back() {
    if (sub && sub.ready) { sub.ready = false; msg = null; return draw(); }   // confirm -> back to the form, answers kept
    if (sub) { sub = null; msg = null; return draw(); }
    if (history.length) { tab = history.pop(); msg = null; return draw(); }
    close();
  }
  function go(t) { if (t === tab) return; history.push(tab); tab = t; sub = null; msg = null; draw(); if (t === 'reports') loadReports(); if (t === 'player') loadPlayers(''); }

  var list = [], reports = null;
  async function loadPlayers(q) {
    var on = []; try { on = (ctx.online && ctx.online()) || []; } catch (e) {}
    var r = await ctx.sb.rpc('staff_players', { p_search: q || null });
    var db = (r && r.data) || [], seen = {};
    list = [];
    on.forEach(function (p) { var d = db.filter(function (x) { return x.code === p.code; })[0] || {}; seen[p.code] = 1; list.push({ code: p.code, name: p.name || '', online: true, role: d.role, banned: d.banned, muted: d.muted }); });
    db.forEach(function (x) { if (!seen[x.code]) list.push({ code: x.code, name: '', online: false, role: x.role, banned: x.banned, muted: x.muted }); });
    if (q) list = list.filter(function (x) { return x.code.indexOf(q.toUpperCase()) === 0; });
    if (el) draw();
  }
  async function loadReports() {
    var r = await ctx.sb.rpc('staff_reports');
    reports = r.error ? [] : (r.data || []);
    if (r.error) msg = { t: err(r.error), good: false };
    if (el) draw();
  }
  function target() { return list.filter(function (x) { return x.code === pick; })[0] || { code: pick }; }
  // Same rule as the match server and database draft v16.
  function kickBlock(t) {
    if (t.code === ctx.me.code) return 'You can\u2019t do this to yourself.';
    if (t.role === 'owner') return 'Nobody can kick the owner.';
    if (t.role === 'event_staff' && role() !== 'owner') return 'Only the owner can kick event staff.';
    return '';
  }
  function rankBlock(t) {
    if (t.code === ctx.me.code) return 'You can\u2019t do this to yourself.';
    if (role() !== 'owner' && t.role && ['owner', 'moderator', 'event_staff'].indexOf(t.role) >= 0) return 'Only the owner can do this to ' + (ROLE[t.role] || 'staff').toLowerCase() + '.';
    return '';
  }

  function btn(a, label, hint, cls, off) {
    return '<div class="act"><button data-a="' + a + '"' + (cls ? ' class="' + cls + '"' : '') + (off ? ' disabled title="' + esc(off) + '"' : '') + '>' + label + '</button>' +
      '<p class="hint">' + esc(off || hint) + '</p></div>';
  }
  function draw() {
    if (!el) return;
    var me = ctx.me, h = '<div class="box" role="dialog" aria-modal="true" aria-label="Staff tools">';
    h += '<div class="top"><button class="back" data-back aria-label="Back" title="Back">&larr;</button><h2>Staff tools</h2>' +
      (role() === 'owner' && ctx.ownerPage ? '<button data-owner>Owner page</button>' : '') + '</div>';
    h += '<div class="who">You are <b>' + esc(ROLE[me.role] || me.role) + '</b> in ' + esc(GAME[ctx.game] || '') + ' &middot; your ID <span class="mono">' + esc(me.code) + '</span></div>';
    h += '<div class="tabs" role="tablist">' + tabs().map(function (t) { return '<button role="tab" aria-selected="' + (t[0] === tab) + '" data-tab="' + t[0] + '" class="' + (t[0] === tab ? 'on' : '') + '">' + t[1] + '</button>'; }).join('') + '</div>';
    if (tab === 'player') h += playerView();
    else if (tab === 'reports') h += reportsView();
    else if (tab === 'levels') h += levelsView();
    else h += helpView();
    h += '<div class="msg ' + (msg && msg.good ? 'ok' : 'bad') + '" role="status">' + esc(msg ? msg.t : '') + '</div></div>';
    el.innerHTML = h;
  }
  function playerView() {
    var p = perms(), h = '';
    if (!pick) {
      h += '<label for="gsp-q">Find a player</label><input id="gsp-q" placeholder="Type a player ID, like AB12CD" maxlength="6" autocomplete="off" style="text-transform:uppercase">' +
        '<p class="hint">Players in this match are listed first. Tap one to see what you can do.</p>';
      h += list.length ? list.slice(0, 30).map(function (x) {
        return '<div class="row"><span><span class="mono">' + esc(x.code) + '</span> ' + esc(x.name) + (x.role ? ' &middot; ' + esc(ROLE[x.role] || x.role) : '') +
          (x.online ? ' &middot; in this match' : '') + (x.banned ? ' &middot; banned' : '') + (x.muted ? ' &middot; muted' : '') + '</span><button data-pick="' + esc(x.code) + '">Choose</button></div>';
      }).join('') : '<p class="hint">No players found yet.</p>';
      return h;
    }
    var t = target();
    h += '<div class="row" style="background:transparent"><span>Player <span class="mono">' + esc(t.code) + '</span> ' + esc(t.name || '') + (t.role ? ' &middot; ' + esc(ROLE[t.role]) : '') +
      (t.banned ? ' &middot; banned' : '') + (t.muted ? ' &middot; muted' : '') + '</span><button data-unpick>Pick someone else</button></div>';
    if (sub) return h + formView(t);
    if (p.kick) h += btn('kick', 'Kick ' + esc(t.code), HINT.kick, '', kickBlock(t));
    if (p.mute) h += t.muted ? btn('unmute', 'Unmute ' + esc(t.code), HINT.unmute, '', rankBlock(t)) : btn('mute', 'Mute ' + esc(t.code), HINT.mute, '', rankBlock(t));
    if (p.ban) h += t.banned ? btn('unban', 'Unban ' + esc(t.code), HINT.unban, '', rankBlock(t)) : btn('ban', 'Ban ' + esc(t.code), HINT.ban, 'red', rankBlock(t));
    return h;
  }
  function formView(t) {
    var a = sub.a, h = '';
    if (a === 'ban' || a === 'mute') {
      var L = a === 'ban' ? LENGTH : MUTE_LENGTH;
      if (!sub.ready) {
        h += '<label for="gsp-cat">1. What for?</label><select id="gsp-cat"><option value="">Pick one</option>' + CATS.map(function (c) { return '<option value="' + c[0] + '"' + (sub.cat === c[0] ? ' selected' : '') + '>' + c[1] + '</option>'; }).join('') + '</select>' +
          '<label for="gsp-what">What happened?</label><input id="gsp-what" maxlength="200" placeholder="A few words, like: flying through walls" value="' + esc(sub.what || '') + '">' +
          '<label for="gsp-len">2. How long?</label><select id="gsp-len"><option value="">Pick one</option>' + L.map(function (x) { return '<option value="' + x[0] + '"' + (String(sub.len) === String(x[0]) ? ' selected' : '') + '>' + x[1] + '</option>'; }).join('') + '</select>' +
          (a === 'ban' ? '<label for="gsp-proof">3. Proof (if you have it)</label><input id="gsp-proof" maxlength="300" placeholder="Report number, link, or what you saw" value="' + esc(sub.proof || '') + '"><p class="hint">Add proof whenever you can. The owner sees it.</p>' : '') +
          '<div class="act"><button class="go" data-next>Check and confirm</button></div>';
        return h;
      }
      var lenName = L.filter(function (x) { return String(x[0]) === String(sub.len); })[0][1];
      return '<div class="confirm"><b>' + (a === 'ban' ? 'Ban ' : 'Mute ') + esc(t.code) + ' for ' + esc(lenName.toLowerCase()) + '?</b>' +
        '<ul><li>' + (a === 'ban' ? 'They can\u2019t play Gauntlet or Airsoft ' : 'They can\u2019t use voice chat in either game ') + esc(untilText(+sub.len)) + '.</li>' +
        '<li>Reason saved: ' + esc(catName(sub.cat)) + (sub.what ? ': ' + esc(sub.what) : '') + '.</li>' +
        (a === 'ban' ? '<li>' + (sub.proof ? 'Proof saved: ' + esc(sub.proof) : 'No proof added.') + '</li>' : '') +
        '<li>The owner can see who did this.</li></ul>' +
        '<div class="act"><button class="red" data-do>Yes, ' + a + ' ' + esc(t.code) + '</button><button data-cancel>Cancel</button></div></div>';
    }
    if (a === 'kick') return '<div class="confirm"><b>Kick ' + esc(t.code) + '?</b><ul><li>' + HINT.kick + '</li></ul><div class="act"><button class="red" data-do>Yes, kick ' + esc(t.code) + '</button><button data-cancel>Cancel</button></div></div>';
    return '';
  }
  function catName(c) { var x = CATS.filter(function (k) { return k[0] === c; })[0]; return x ? x[1] : c; }
  function reportsView() {
    if (reports === null) return '<p class="hint">Loading reports\u2026</p>';
    if (!reports.length) return '<p>No open reports. Nice.</p>';
    return '<p class="hint">Open a report\u2019s player to decide what to do, then tap Mark handled.</p>' + reports.slice(0, 30).map(function (r) {
      return '<div class="row" style="flex-wrap:wrap"><span><b>' + esc(catName(r.category || 'other')) + '</b> &middot; player <span class="mono">' + esc(r.target_code || '') + '</span>' +
        (r.target_name ? ' ' + esc(r.target_name) : '') + (r.reason ? '<br><span class="hint">' + esc(r.reason) + '</span>' : '') + '</span><span>' +
        (r.target_code ? '<button data-open="' + esc(r.target_code) + '" title="Opens this player so you can kick, mute or ban">Open player</button> ' : '') +
        '<button data-done="' + esc(r.id) + '" title="' + HINT.done + '">Mark handled</button></span></div>';
    }).join('');
  }
  function levelsView() {
    var p = perms(), h = '';
    if (p.levels_make && ctx.editLevels) h += btn('edit', 'Open the level editor', 'Build and test on your own server. Nothing changes on other servers.');
    if (p.levels_load && ctx.loadLevel) h += btn('load', 'Load a saved level', 'Pick a level a level editor saved for events. It plays in this match only.');
    return h;
  }
  function helpView() {
    return '<b>How this works for ' + esc(ROLE[role()] || 'you') + '</b><ul>' + (HELP[role()] || HELP.developer).map(function (l) { return '<li>' + esc(l) + '</li>'; }).join('') + '</ul>' +
      '<p class="hint">The arrow at the top goes back. Press Escape to do the same.</p>';
  }

  function onChange(e) {
    if (!sub) return;
    var id = e.target.id;
    if (id === 'gsp-cat') sub.cat = e.target.value; else if (id === 'gsp-len') sub.len = e.target.value;
  }
  var qTimer;
  el = null;
  document.addEventListener('input', function (e) {
    if (!el || !e.target || e.target.id === undefined) return;
    if (e.target.id === 'gsp-q') { clearTimeout(qTimer); var v = e.target.value.trim(); qTimer = setTimeout(function () { loadPlayers(v).then(function () { var q = $('#gsp-q'); if (q) { q.value = v; q.focus(); } }); }, 250); }
    if (sub && e.target.id === 'gsp-what') sub.what = e.target.value;
    if (sub && e.target.id === 'gsp-proof') sub.proof = e.target.value;
  });
  async function onClick(e) {
    var b = e.target.closest && e.target.closest('button'); if (!b || b.disabled) return;
    if (b.hasAttribute('data-back')) return back();
    if (b.hasAttribute('data-owner')) return void window.open(ctx.ownerPage, '_blank', 'noopener');
    if (b.dataset.tab) return go(b.dataset.tab);
    if (b.dataset.pick) { pick = b.dataset.pick; sub = null; msg = null; return draw(); }
    if (b.hasAttribute('data-unpick')) { pick = null; sub = null; msg = null; return draw(); }
    if (b.dataset.open) { history.push(tab); tab = 'player'; pick = b.dataset.open; sub = null; msg = null; await loadPlayers(''); if (!list.some(function (x) { return x.code === pick; })) list.push({ code: pick }); return draw(); }
    if (b.hasAttribute('data-cancel')) { sub = null; return draw(); }
    var a = b.dataset.a;
    if (a === 'kick' || a === 'ban' || a === 'mute') { sub = { a: a }; msg = null; return draw(); }
    if (b.hasAttribute('data-next')) {
      if (!sub.cat) return say('Pick what it\u2019s for.');
      if (sub.len === undefined || sub.len === '') return say('Pick how long.');
      sub.ready = true; msg = null; return draw();
    }
    if (b.hasAttribute('data-do')) return doIt();
    if (a === 'unban' || a === 'unmute') {
      var r = await ctx.sb.rpc(a === 'unban' ? 'staff_unban' : 'staff_unmute', { p_code: pick });
      if (r.error) return say(err(r.error));
      nudge(pick); await loadPlayers(''); return say((a === 'unban' ? 'Unbanned ' : 'Unmuted ') + pick + '. ' + (a === 'unban' ? HINT.unban : HINT.unmute), true);
    }
    if (a === 'edit') { close(); return ctx.editLevels(); }
    if (a === 'load') { close(); return ctx.loadLevel(); }
    if (b.dataset.done) {
      var d = await ctx.sb.rpc('staff_report_done', { p_id: Number(b.dataset.done) });
      if (d.error) return say(err(d.error));
      msg = { t: 'Report marked handled.', good: true }; return loadReports();
    }
  }
  async function nudge(code) { try { var ch = ctx.sb.channel('games-live', { config: { private: true } }); ch.subscribe(); await ch.send({ type: 'broadcast', event: 'mod', payload: { type: 'check', code: code } }); } catch (e) {} }
  async function doIt() {
    var t = target(), a = sub.a, r;
    if (a === 'kick') {
      var block = kickBlock(t); if (block) { sub = null; return say(block); }
      var ck = await ctx.sb.rpc('can_kick', { p_code: t.code });        // database draft v16; skipped if not there yet
      if (!ck.error && ck.data === false) { sub = null; return say('You can\u2019t kick this player.'); }
      try {
        if (ctx.kick) await ctx.kick(t.code);
        var ch = ctx.sb.channel('games-live', { config: { private: true } }); ch.subscribe();
        await ch.send({ type: 'broadcast', event: 'mod', payload: { type: 'kick', code: t.code } });
      } catch (e) { sub = null; return say(err(e)); }
      sub = null; return say('Kicked ' + t.code + '. ' + HINT.kick, true);
    }
    var days = +sub.len, reason = catName(sub.cat) + (sub.what ? ': ' + sub.what : '');
    if (a === 'ban' && sub.proof) {
      r = await ctx.sb.rpc('staff_ban_proof', { p_code: t.code, p_category: sub.cat, p_days: days, p_note: sub.what || null, p_report_id: null, p_proof_note: sub.proof });
      if (r.error && /function|does not exist|schema cache/i.test(err(r.error))) r = await ctx.sb.rpc('staff_ban', { p_code: t.code, p_days: days || null, p_reason: reason + ' (proof: ' + sub.proof + ')' });
    } else {
      r = await ctx.sb.rpc(a === 'ban' ? 'staff_ban' : 'staff_mute', { p_code: t.code, p_days: days || null, p_reason: reason });
    }
    if (r.error) { sub.ready = false; return say(err(r.error)); }
    sub = null; nudge(t.code); await loadPlayers('');
    say((a === 'ban' ? 'Banned ' : 'Muted ') + t.code + ' ' + untilText(days) + '.', true);
  }

  window.StaffPanel = { open: open, close: close, HINT: HINT, HELP: HELP };
})();
