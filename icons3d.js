// 3D NA BUTTON AT ICON (DBAMINHS Portal)
//  - Ang emoji sa mga button ay pinapalitan ng 3D na icon (Fluent Emoji 3D, MIT).
//  - Ang mga button na may solid na kulay ay nagiging "nakaangat" at lumulubog kapag pinindot.
(function() {
  var MAP = {"👨‍🏫": "man_teacher", "🧑‍🏫": "man_teacher", "🕐": "alarm_clock", "⏰": "alarm_clock", "🏠": "house", "💾": "floppy_disk", "🗑": "wastebasket", "🖨": "printer", "🔑": "key", "📚": "books", "📊": "bar_chart", "🔒": "locked", "📥": "inbox_tray", "📝": "memo", "📣": "megaphone", "📅": "calendar", "🔄": "counterclockwise_arrows_button", "💬": "speech_balloon", "🎓": "graduation_cap", "📤": "outbox_tray", "🔍": "magnifying_glass_tilted_left", "📰": "newspaper", "📋": "clipboard", "📂": "open_file_folder", "📸": "camera_with_flash", "🏆": "trophy", "📜": "scroll", "⚙": "gear", "🛡": "shield", "📡": "satellite_antenna", "🗺": "world_map", "📄": "page_facing_up", "🔓": "unlocked", "👁": "eye", "📏": "straight_ruler", "🏅": "sports_medal", "📌": "pushpin", "✏": "pencil", "📁": "file_folder", "🔔": "bell", "👤": "bust_in_silhouette", "👥": "busts_in_silhouette", "🏫": "school", "📆": "spiral_calendar", "🖼": "framed_picture", "✅": "check_mark_button", "❌": "cross_mark", "➕": "plus", "📦": "package", "🧾": "receipt", "📈": "chart_increasing", "🖶": "printer"};
  var keys = Object.keys(MAP).sort(function(a, b) { return b.length - a.length; });
  var RE = new RegExp('(' + keys.map(function(k) { return k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }).join('|') + ')\\uFE0F?', 'g');
  var css = '.b3d{background-image:linear-gradient(180deg,rgba(255,255,255,.30),rgba(255,255,255,0) 55%,rgba(0,0,0,.07))!important;' +
    'box-shadow:0 3px 0 rgba(0,0,0,.18),0 5px 10px rgba(0,0,0,.12),inset 0 1px 0 rgba(255,255,255,.5)!important;transition:transform .08s,box-shadow .08s,background-color .2s,filter .2s!important}' +
    '.b3d:hover{filter:brightness(1.04)}' +
    '.b3d:active{transform:translateY(2px)!important;box-shadow:0 1px 0 rgba(0,0,0,.22),0 2px 4px rgba(0,0,0,.12),inset 0 1px 0 rgba(255,255,255,.3)!important}' +
    '.b3d-lite{box-shadow:0 3px 0 rgba(0,0,0,.18),0 5px 10px rgba(0,0,0,.12)!important;transition:transform .08s,box-shadow .08s!important}' +
    '.b3d-lite:active{transform:translateY(2px)!important;box-shadow:0 1px 0 rgba(0,0,0,.22)!important}' +
    '.i3d{width:1.35em;height:1.35em;vertical-align:-.32em;flex:none;display:inline-block;filter:drop-shadow(0 1px 1px rgba(0,0,0,.28));margin-right:.1em}' +
    '@media print{.i3d{filter:none}}';
  var st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);

  var SEL = 'button, .btn, a.btn';
  function solidBg(el) {
    var cs = getComputedStyle(el), bg = cs.backgroundColor;
    var m = bg.match(/rgba?\(([^)]+)\)/); if (!m) return 0;
    var p = m[1].split(',').map(parseFloat);
    if (p.length > 3 && p[3] < 0.5) return 0;
    return cs.backgroundImage === 'none' ? 2 : 1;
  }
  function iconize(el) {
    var w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, null), n, list = [];
    while ((n = w.nextNode())) { RE.lastIndex = 0; if (RE.test(n.nodeValue)) list.push(n); }
    list.forEach(function(t) {
      var frag = document.createDocumentFragment(), s = t.nodeValue, last = 0, m;
      RE.lastIndex = 0;
      while ((m = RE.exec(s))) {
        if (m.index > last) frag.appendChild(document.createTextNode(s.slice(last, m.index)));
        var img = document.createElement('img');
        img.className = 'i3d'; img.alt = m[1]; img.setAttribute('aria-hidden', 'true'); img.draggable = false;
        img.src = '/icons3d/' + MAP[m[1]] + '.png';
        img.onerror = function() { this.replaceWith(document.createTextNode(this.alt)); };
        frag.appendChild(img); last = RE.lastIndex;
      }
      if (last < s.length) frag.appendChild(document.createTextNode(s.slice(last)));
      t.parentNode.replaceChild(frag, t);
    });
  }
  function style(el) {
    if (el.dataset.b3d) return;
    if (el.offsetHeight && el.offsetHeight < 24) { el.dataset.b3d = 'skip'; return; }
    if (el.closest('.no3d')) { el.dataset.b3d = 'skip'; return; }
    if (!el.textContent.replace(/\s+/g, '').length) { el.dataset.b3d = 'skip'; return; } // icon lang: walang 3D na hugis
    var k = solidBg(el);
    if (!el.offsetParent && !k) return; // hindi pa nakikita: subukan ulit mamaya
    el.dataset.b3d = k ? '1' : 'skip';
    if (k === 2) el.classList.add('b3d'); else if (k === 1) el.classList.add('b3d-lite');
  }
  function fix(root) {
    if (!root || root.nodeType !== 1) return;
    var els = root.matches && root.matches(SEL) ? [root] : [];
    var c = root.closest && root.closest(SEL); if (c && els.indexOf(c) < 0) els.push(c);
    els = els.concat([].slice.call(root.querySelectorAll ? root.querySelectorAll(SEL) : []));
    els.forEach(function(el) { if (el.closest('.no3d')) return; iconize(el); style(el); });
  }
  var pend = [], sched = false;
  function flush() { sched = false; var p = pend; pend = []; p.forEach(fix); }
  var mo = new MutationObserver(function(recs) {
    recs.forEach(function(r) {
      if (r.type === 'characterData') { var b = r.target.parentElement && r.target.parentElement.closest(SEL); if (b) pend.push(b); return; }
      if (r.target.closest && r.target.closest(SEL)) pend.push(r.target.closest(SEL));
      r.addedNodes.forEach(function(n) { if (n.nodeType === 1 && n.className !== 'i3d') pend.push(n); });
    });
    if (pend.length && !sched) { sched = true; requestAnimationFrame(flush); }
  });
  function start() {
    fix(document.body);
    mo.observe(document.body, {childList: true, subtree: true, characterData: true});
    // mga button na nakatago pa noong unang tingin (hal. nasa ibang tab)
    document.addEventListener('click', function() { setTimeout(function() { [].forEach.call(document.querySelectorAll(SEL), function(el) { if (!el.dataset.b3d) style(el); }); }, 60); }, true);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
