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
       ownerPage: 'owner.html',               // owner only: link to the owner page
       // Airsoft's report menu also passes these (all optional; Gauntlet passes none of them):
       skin: 'airsoft',                       // Airsoft's dark and orange look
       live: async (type, code) => 'ok',      // send a live 'kick' or 'check' on the game's own channel
       report: async (code, category, note) => ({ error }),   // adds a Report button
       practice: () => [{ code, name, bot: true }],           // computer players to try the buttons on; nothing is ever sent
       loadHint: '', onOpen: () => {}, onClose: () => {}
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


  // Airsoft look (skin: 'airsoft'): the dark box and orange edges of Airsoft's own menus. Gauntlet doesn't pass a skin, so it looks as before.
  var AIR = '#gsp.air{font-size:14px}#gsp.air .box{background:rgba(12,16,22,.97);color:#eef2f6;border:2px solid #ff6a1a;border-radius:16px;box-shadow:0 0 34px rgba(255,106,26,.16);max-width:none;width:min(94vw,480px);max-height:90vh}' +
    '#gsp.air h2{font-size:19px;color:#ff9a5a}#gsp.air .who{opacity:.75;font-size:12px}' +
    '#gsp.air button{margin:0;min-height:38px;background:#222a35;color:#eef2f6;border:1px solid rgba(255,255,255,.2);border-radius:9px;font:600 14px system-ui,sans-serif}' +
    '#gsp.air button.on,#gsp.air button.go{background:#ff6a1a;border-color:#ff6a1a;color:#111}#gsp.air button.red{background:#c0392b;border-color:#c0392b;color:#fff}' +
    '#gsp.air button:focus-visible,#gsp.air input:focus-visible,#gsp.air select:focus-visible{outline:2px solid #ffb27d;outline-offset:2px}' +
    '#gsp.air .back{min-height:0;border-radius:50%}' +
    '#gsp.air input,#gsp.air select{background:#0b0e12;color:#eef2f6;border:1px solid rgba(255,255,255,.2);border-radius:9px;font-size:16px}' +
    '#gsp.air .row{background:#161c26;border:0;margin:5px 0}#gsp.air .row[data-row]{cursor:pointer}#gsp.air .row[data-row]:hover{outline:2px solid #ff6a1a}' +
    '#gsp.air .confirm{background:#1c1518;border:2px solid #c0392b}#gsp.air .ok{color:#4cd98a}#gsp.air .bad{color:#ff7b7b}' +
    '#gsp.air .prac{display:flex;flex-wrap:wrap;gap:6px;margin-top:6px}#gsp.air .prac button{min-height:34px;padding:6px 10px}';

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
    if (ctx.skin === 'airsoft' && !document.getElementById('gsp-air-css')) { var s2 = document.createElement('style'); s2.id = 'gsp-air-css'; s2.textContent = AIR; document.head.appendChild(s2); }
    close(); el = document.createElement('div'); el.id = 'gsp'; if (ctx.skin === 'airsoft') el.className = 'air'; el.__onClose = ctx.onClose; document.body.appendChild(el);
    // A 3D game sits behind this one: typing and clicking in the menu must not walk or shoot.
    if (ctx.skin) ['keydown', 'keyup', 'mousedown', 'touchstart'].forEach(function (n) { el.addEventListener(n, function (e) { e.stopPropagation(); }); });
    if (ctx.onOpen) ctx.onOpen();
    tab = tabs()[0][0]; pick = null; botPick = null; list = []; reports = null; sub = null; msg = null; history = [];
    el.addEventListener('click', onClick); el.addEventListener('change', onChange);
    document.addEventListener('keydown', onKey, true);
    draw(); if (tab === 'player') loadPlayers('');
  }
  function close() { var x = document.getElementById('gsp'); if (x) x.remove(); document.removeEventListener('keydown', onKey, true); el = null; if (x && x.__onClose) x.__onClose(); }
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
    on.forEach(function (p) { var d = db.filter(function (x) { return x.code === p.code; })[0] || {}; seen[p.code] = 1; list.push({ code: p.code, name: p.name || '', online: true, where: p.where, role: d.role || p.role, banned: d.banned, muted: d.muted }); });
    db.forEach(function (x) { if (!seen[x.code]) list.push({ code: x.code, name: '', online: false, role: x.role, banned: x.banned, muted: x.muted }); });
    if (q) list = list.filter(function (x) { return x.code.indexOf(q.toUpperCase()) === 0 || (ctx.skin && x.name && x.name.toUpperCase().indexOf(q.toUpperCase()) >= 0); });
    if (el) draw();
  }
  async function loadReports() {
    var r = await ctx.sb.rpc('staff_reports');
    reports = r.error ? [] : (r.data || []);
    if (r.error) msg = { t: err(r.error), good: false };
    if (el) draw();
  }
  function practice() { try { return (ctx.practice && ctx.practice()) || []; } catch (e) { return []; } }
  var botPick = null;   // kept from the tap, so the practice pick stays the same while the form is open
  function target() { if (botPick && botPick.code === pick) return botPick; return list.filter(function (x) { return x.code === pick; })[0] || { code: pick }; }
  function nm(t) { return t.bot ? t.name : t.code; }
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
        return '<div class="row"' + (ctx.skin ? ' data-row="' + esc(x.code) + '"' : '') + '><span><span class="mono">' + esc(x.code) + '</span> ' + esc(x.name) + (x.role ? ' &middot; ' + esc(ROLE[x.role] || x.role) : '') +
          (x.online ? ' &middot; ' + esc(x.where || 'in this match') : '') + (x.banned ? ' &middot; banned' : '') + (x.muted ? ' &middot; muted' : '') + '</span><button data-pick="' + esc(x.code) + '">Choose</button></div>';
      }).join('') : '<p class="hint">No players found yet.</p>';
      var bots = practice().slice(0, 8);
      if (bots.length) h += '<label>Practice on a computer player</label><p class="hint">Same menu, but nothing is sent or saved.</p><div class="prac">' + bots.map(function (x) { return '<button data-bot="' + esc(x.code) + '">' + esc(x.name) + '</button>'; }).join('') + '</div>';
      return h;
    }
    var t = target();
    h += '<div class="row" style="background:transparent"><span>' + (t.bot ? 'Practice on <b>' + esc(t.name) + '</b> &middot; computer player' : 'Player <span class="mono">' + esc(t.code) + '</span> ' + esc(t.name || '')) + (t.role ? ' &middot; ' + esc(ROLE[t.role]) : '') +
      (t.banned ? ' &middot; banned' : '') + (t.muted ? ' &middot; muted' : '') + '</span><button data-unpick>Pick someone else</button></div>';
    if (sub) return h + formView(t);
    if (p.kick) h += btn('kick', 'Kick ' + esc(nm(t)), HINT.kick, '', kickBlock(t));
    if (p.mute) h += t.muted ? btn('unmute', 'Unmute ' + esc(t.code), HINT.unmute, '', rankBlock(t)) : btn('mute', 'Mute ' + esc(nm(t)), HINT.mute, '', rankBlock(t));
    if (p.ban) h += t.banned ? btn('unban', 'Unban ' + esc(t.code), HINT.unban, '', rankBlock(t)) : btn('ban', 'Ban ' + esc(nm(t)), HINT.ban, 'red', rankBlock(t));
    if (ctx.report) h += btn('report', 'Report ' + esc(nm(t)), 'Sends a report to the owner and moderators. It doesn\u2019t kick or ban them.', '', t.code === ctx.me.code ? 'You can\u2019t report yourself.' : '');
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
      return '<div class="confirm"><b>' + (a === 'ban' ? 'Ban ' : 'Mute ') + esc(nm(t)) + ' for ' + esc(lenName.toLowerCase()) + '?</b>' +
        '<ul><li>' + (a === 'ban' ? 'They can\u2019t play Gauntlet or Airsoft ' : 'They can\u2019t use voice chat in either game ') + esc(untilText(+sub.len)) + '.</li>' +
        '<li>Reason saved: ' + esc(catName(sub.cat)) + (sub.what ? ': ' + esc(sub.what) : '') + '.</li>' +
        (a === 'ban' ? '<li>' + (sub.proof ? 'Proof saved: ' + esc(sub.proof) : 'No proof added.') + '</li>' : '') +
        '<li>The owner can see who did this.</li></ul>' +
        '<div class="act"><button class="red" data-do>Yes, ' + a + ' ' + esc(nm(t)) + '</button><button data-cancel>Cancel</button></div></div>';
    }
    if (a === 'report') return '<label for="gsp-cat">1. What for?</label><select id="gsp-cat"><option value="">Pick one</option>' + CATS.map(function (c) { return '<option value="' + c[0] + '"' + (sub.cat === c[0] ? ' selected' : '') + '>' + c[1] + '</option>'; }).join('') + '</select>' +
      '<label for="gsp-what">2. What happened?</label><input id="gsp-what" maxlength="200" placeholder="A few words, like: kept shooting after being hit" value="' + esc(sub.what || '') + '"><div class="act"><button class="go" data-send>Send report</button></div>';
    if (a === 'kick') return '<div class="confirm"><b>Kick ' + esc(nm(t)) + '?</b><ul><li>' + HINT.kick + '</li></ul><div class="act"><button class="red" data-do>Yes, kick ' + esc(nm(t)) + '</button><button data-cancel>Cancel</button></div></div>';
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
    if (p.levels_load && ctx.loadLevel) h += btn('load', 'Load a saved level', ctx.loadHint || 'Pick a level a level editor saved for events. It plays in this match only.');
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
    var b = e.target.closest && e.target.closest('button'), rw = !b && e.target.closest && e.target.closest('[data-row]');
    if (rw) { pick = rw.getAttribute('data-row'); botPick = null; sub = null; msg = null; return draw(); }   // tap anywhere on a player
    if (!b || b.disabled) return;
    if (b.dataset.bot) { botPick = practice().filter(function (x) { return x.code === b.dataset.bot; })[0] || null; pick = botPick && botPick.code; sub = null; msg = null; return draw(); }
    if (b.hasAttribute('data-back')) return back();
    if (b.hasAttribute('data-owner')) return void window.open(ctx.ownerPage, '_blank', 'noopener');
    if (b.dataset.tab) return go(b.dataset.tab);
    if (b.dataset.pick) { pick = b.dataset.pick; sub = null; msg = null; return draw(); }
    if (b.hasAttribute('data-unpick')) { pick = null; sub = null; msg = null; return draw(); }
    if (b.dataset.open) { history.push(tab); tab = 'player'; pick = b.dataset.open; sub = null; msg = null; await loadPlayers(''); if (!list.some(function (x) { return x.code === pick; })) list.push({ code: pick }); return draw(); }
    if (b.hasAttribute('data-cancel')) { sub = null; return draw(); }
    var a = b.dataset.a;
    if (a === 'kick' || a === 'ban' || a === 'mute' || a === 'report') { sub = { a: a }; msg = null; return draw(); }
    if (b.hasAttribute('data-next')) {
      if (!sub.cat) return say('Pick what it\u2019s for.');
      if (sub.len === undefined || sub.len === '') return say('Pick how long.');
      sub.ready = true; msg = null; return draw();
    }
    if (b.hasAttribute('data-do')) { b.disabled = true; return doIt(); }   // one tap, one ban
    if (b.hasAttribute('data-send')) {
      if (!sub.cat) return say('Pick what it\u2019s for.');
      var rt = target(); if (rt.bot) return practised(rt);
      b.disabled = true; var rr = await ctx.report(rt.code, sub.cat, sub.what || null);
      if (rr && rr.error) return say(err(rr.error));
      sub = null; return say('Report sent. The owner and moderators can read it.', true);
    }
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
  function practised(t) { sub = null; say('Practice only. ' + t.name + ' is a computer player, so nothing was sent or saved.', true); }
  async function nudge(code) { try { if (ctx.live) return void await ctx.live('check', code); var ch = ctx.sb.channel('games-live', { config: { private: true } }); ch.subscribe(); await ch.send({ type: 'broadcast', event: 'mod', payload: { type: 'check', code: code } }); } catch (e) {} }
  async function doIt() {
    var t = target(), a = sub.a, r;
    if (t.bot) return practised(t);
    if (a === 'kick') {
      var block = kickBlock(t); if (block) { sub = null; return say(block); }
      var ck = await ctx.sb.rpc('can_kick', { p_code: t.code });        // database draft v16; skipped if not there yet
      if (!ck.error && ck.data === false) { sub = null; return say('You can\u2019t kick this player.'); }
      try {
        if (ctx.kick) await ctx.kick(t.code);
        if (ctx.live) { if (await ctx.live('kick', t.code) !== 'ok') throw new Error('Could not send the kick. Try again.'); }
        else {
          var ch = ctx.sb.channel('games-live', { config: { private: true } }); ch.subscribe();
          await ch.send({ type: 'broadcast', event: 'mod', payload: { type: 'kick', code: t.code } });
        }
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
