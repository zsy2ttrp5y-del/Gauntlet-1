/* Gauntlet Studios "Try new things" button for beta testers (DRAFT, Dec 22, 2026, not live). One file for BOTH games.
   Owner's words (Dec 22 call): "A beta tester. They don't get any mod powers. They just get a little button.
   Where they could try new things."
   - Shows a small button only for players whose game_hello perms have beta = true (beta testers and the owner,
     database draft v17). Everyone else sees nothing.
   - The button opens a "Try new things" box listing draft features. Each one opens in a new tab, so nothing in
     the real game changes.
   - Beta testers get no staff powers here or anywhere else. They should NOT see the Staff button: use
     BetaButton.isStaff(role) for that check (see staff/README.md).
   Use (after the game has its game_hello result):
     BetaButton.mount({ me, base: '', floating: false });   // base = where the site's files are, e.g. '' or '../'
   floating: false (Dec 23, owner's ask) = no button on the game screen; the game puts a small
   "Try new things" button in Settings instead and calls BetaButton.open(). BetaButton.canSee() says whether to show it.
   To add a new thing to try, add a line to ITEMS. */
(function () {
  var STAFF = ['owner', 'moderator', 'developer', 'event_staff', 'level_editor'];
  var ITEMS = [
    { id: 'saw-dodge', name: 'Saw Dodge', what: 'A mini-game for the waiting lobby. Dodge the saws while you wait for a match.', url: 'drafts/lobby-minigame/index.html' }
  ];
  var CSS = '#gsbeta-btn{position:fixed;left:12px;bottom:12px;z-index:2147481000;min-height:36px;padding:6px 12px;border-radius:18px;border:2px solid var(--bd,#0b6b78);background:var(--card,#e6fbfd);color:var(--fg,#0b3a40);font:600 13px system-ui,-apple-system,sans-serif;cursor:pointer;box-shadow:0 3px 0 rgba(0,0,0,.15)}' +
    '#gsbeta{position:fixed;inset:0;z-index:2147482000;display:flex;align-items:center;justify-content:center;padding:12px;background:rgba(0,0,0,.5);font:15px system-ui,-apple-system,sans-serif}' +
    '#gsbeta .box{background:var(--card,#e6fbfd);color:var(--fg,#0b3a40);border:2px solid var(--bd,#0b6b78);border-radius:14px;width:min(96vw,420px);max-height:92vh;overflow:auto;padding:14px 16px;box-sizing:border-box}' +
    '#gsbeta h2{margin:0 0 4px;font-size:20px}#gsbeta .sub{font-size:13px;opacity:.8;margin:0 0 12px}' +
    '#gsbeta .item{border:1px solid var(--bd,#0b6b78);border-radius:10px;padding:10px;margin-bottom:8px}' +
    '#gsbeta .item b{display:block;font-size:16px}#gsbeta .item p{margin:4px 0 8px;font-size:13px}' +
    '#gsbeta button{min-height:36px;padding:6px 14px;border-radius:10px;border:2px solid var(--bd,#0b6b78);background:#fff;color:inherit;font:inherit;cursor:pointer}' +
    '#gsbeta .close{display:block;margin:10px 0 0 auto}';
  var me = null, base = '', doc = function () { return window.document; };

  function canSee(m) { return !!(m && m.perms && m.perms.beta === true); }
  function isStaff(role) { return STAFF.indexOf(role) >= 0; }
  function el(tag, attrs, text) {
    var e = doc().createElement(tag);
    for (var k in attrs || {}) e.setAttribute(k, attrs[k]);
    if (text != null) e.textContent = text;
    return e;
  }
  function style() {
    if (doc().getElementById('gsbeta-css')) return;
    var s = el('style', { id: 'gsbeta-css' }, CSS);
    doc().head.appendChild(s);
  }
  function close() { var o = doc().getElementById('gsbeta'); if (o) o.remove(); }
  function open() {
    if (!canSee(me)) return false;
    close(); style();
    var o = el('div', { id: 'gsbeta', role: 'dialog', 'aria-label': 'Try new things' });
    var box = el('div', { 'class': 'box' });
    box.appendChild(el('h2', null, '\u{1F9EA} Try new things'));
    box.appendChild(el('p', { 'class': 'sub' }, 'Early stuff that isn\u2019t in the game yet. It might be buggy, and that\u2019s okay. It opens in a new tab.'));
    if (!ITEMS.length) box.appendChild(el('p', null, 'Nothing new to try right now. Check back soon.'));
    ITEMS.forEach(function (it) {
      var row = el('div', { 'class': 'item', 'data-id': it.id });
      row.appendChild(el('b', null, it.name));
      row.appendChild(el('p', null, it.what));
      var b = el('button', { 'data-try': it.id }, 'Try ' + it.name);
      b.addEventListener('click', function () { window.open(base + it.url, '_blank', 'noopener'); });
      row.appendChild(b);
      box.appendChild(row);
    });
    var x = el('button', { 'class': 'close', 'data-x': '1' }, 'Close');
    x.addEventListener('click', close);
    box.appendChild(x);
    o.appendChild(box);
    o.addEventListener('click', function (e) { if (e.target === o) close(); });
    doc().body.appendChild(o);
    return true;
  }
  function unmount() { close(); var b = doc().getElementById('gsbeta-btn'); if (b) b.remove(); }
  // Call again whenever game_hello runs (sign-in, role change): the button appears or goes away by itself.
  function mount(o) {
    o = o || {}; me = o.me || null; base = o.base || '';
    if (!canSee(me)) { unmount(); return false; }
    if (o.floating === false) { var f = doc().getElementById('gsbeta-btn'); if (f) f.remove(); return true; }
    style();
    if (!doc().getElementById('gsbeta-btn')) {
      var b = el('button', { id: 'gsbeta-btn', title: 'Try new things', 'aria-label': 'Try new things' }, '\u{1F9EA} Try new things');
      b.addEventListener('click', open);
      doc().body.appendChild(b);
    }
    return true;
  }
  window.BetaButton = { canSee: function () { return canSee(me); }, mount: mount, unmount: unmount, open: open, close: close, isStaff: isStaff, ITEMS: ITEMS };
})();
