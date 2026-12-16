// SHOW PASSWORD: maglagay ng 👁 button sa bawat password field (pati sa mga modal na ginagawa pa lang)
// para makita ng user ang tina-type niya. Bumabalik sa nakatago kapag umalis sa field.
(function() {
  var EYE = '&#128065;', HIDE = '&#128584;';
  function wrap(inp) {
    if (inp.dataset.pwEye) return;
    inp.dataset.pwEye = '1';
    var box = document.createElement('span');
    box.style.cssText = 'position:relative;display:block;width:100%';
    inp.parentNode.insertBefore(box, inp);
    box.appendChild(inp);
    inp.style.paddingRight = '42px';
    var b = document.createElement('button');
    b.type = 'button';
    b.className = 'no3d';
    b.tabIndex = -1;
    b.innerHTML = EYE;
    b.setAttribute('aria-label', 'Ipakita ang password');
    b.title = 'Ipakita ang password';
    b.style.cssText = 'position:absolute;right:6px;top:50%;transform:translateY(-50%);background:none;border:none;cursor:pointer;' +
      'font-size:17px;line-height:1;padding:6px;opacity:.65;width:auto;margin:0';
    b.addEventListener('mousedown', function(e) { e.preventDefault(); });   // huwag alisin ang focus sa field
    b.addEventListener('click', function(e) {
      e.preventDefault(); e.stopPropagation();
      var show = inp.type === 'password';
      inp.type = show ? 'text' : 'password';
      b.innerHTML = show ? HIDE : EYE;
      b.title = show ? 'Itago ang password' : 'Ipakita ang password';
      b.setAttribute('aria-label', b.title);
    });
    box.appendChild(b);
    // Itago ulit kapag umalis sa field o na-submit
    inp.addEventListener('blur', function() {
      if (inp.type === 'text') { inp.type = 'password'; b.innerHTML = EYE; b.title = 'Ipakita ang password'; b.setAttribute('aria-label', b.title); }
    });
  }
  function scan(root) {
    if (!root || !root.querySelectorAll) return;
    if (root.matches && root.matches('input[type=password]')) wrap(root);
    root.querySelectorAll('input[type=password]').forEach(wrap);
  }
  function start() {
    scan(document.body);
    new MutationObserver(function(muts) {
      muts.forEach(function(m) { m.addedNodes.forEach(function(n) { if (n.nodeType === 1) scan(n); }); });
    }).observe(document.body, {childList: true, subtree: true});
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
