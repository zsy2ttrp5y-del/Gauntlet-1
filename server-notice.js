/* Shows players the owner's server notices, for both games. Needs match-client.js.
     MatchNotice.attach(matchClient)
   - "This server is shutting down in 5 seconds" with a countdown, and, when the owner's dashboard
     found another server, a big Join button. A seat is held there for this player (first priority).
   - The same box stays after the server closes, so the player can still take the seat.
*/
(function (root) {
  'use strict';
  var CSS = '#mc-note{position:fixed;left:50%;top:18px;transform:translateX(-50%);z-index:2147483000;width:min(420px,92vw);' +
    'background:#1a2029;color:#eef2f6;border:3px solid #ff7a1a;border-radius:18px;box-shadow:0 6px 0 #0a0d11,0 20px 60px #000a;' +
    'padding:16px 18px;font:600 16px Barlow,system-ui,sans-serif;display:flex;flex-direction:column;gap:10px;text-align:center}' +
    '#mc-note h3{margin:0;font:700 22px Oswald,system-ui,sans-serif;letter-spacing:.04em}' +
    '#mc-note .n{font:700 40px Oswald,system-ui,sans-serif;color:#ffb67a;line-height:1}' +
    '#mc-note button{border:0;border-radius:12px;min-height:48px;font:700 17px Oswald,system-ui,sans-serif;letter-spacing:.06em;cursor:pointer}' +
    '#mc-note .go{background:#2fe07a;color:#140a02;box-shadow:0 4px 0 #13813f}#mc-note .x{background:#232b36;color:#cfd6df;border:2px solid #3a4452}';
  function el() {
    if (!document.getElementById('mc-note-css')) { var st = document.createElement('style'); st.id = 'mc-note-css'; st.textContent = CSS; document.head.appendChild(st); }
    var d = document.getElementById('mc-note'); if (!d) { d = document.createElement('div'); d.id = 'mc-note'; d.setAttribute('role', 'alertdialog'); document.body.appendChild(d); }
    return d;
  }
  function hide() { var d = document.getElementById('mc-note'); if (d) d.remove(); }
  function show(mc, msg, endsAt, offer) {
    var d = el(), timer;
    function draw() {
      var left = Math.max(0, Math.ceil((endsAt - Date.now()) / 1000));
      d.innerHTML = '<h3>SERVER SHUTTING DOWN</h3>' +
        (left > 0 ? '<div class="n">' + left + '</div>' : '<div>This server has closed.</div>') +
        '<div></div>' + (offer ? '<button class="go" type="button"></button>' : '') + '<button class="x" type="button">CLOSE</button>';
      d.children[d.children.length - (offer ? 3 : 2)].textContent = offer ? 'A seat is saved for you on ' + offer.name + '.' : msg;
      if (offer) {
        var go = d.querySelector('.go'); go.textContent = 'JOIN ' + offer.name.toUpperCase();
        go.onclick = function () { clearInterval(timer); hide(); mc.switchServer(offer.url, offer.game).catch(function (e) { console.warn(e); }); };
      }
      d.querySelector('.x').onclick = function () { clearInterval(timer); hide(); };
      if (left <= 0) clearInterval(timer);
    }
    draw(); timer = setInterval(draw, 250);
  }
  root.MatchNotice = {
    attach: function (mc) {
      mc.on('shutdown_soon', function (m) { show(mc, m.msg, Date.parse(m.at) || Date.now() + (m.in || 5) * 1000, m.offer); });
      mc.on('bye', function (m) { if (m.code === 'server_closed' && !document.getElementById('mc-note')) show(mc, m.msg, 0, m.offer); });
      return mc;
    },
  };
})(typeof window !== 'undefined' ? window : this);
