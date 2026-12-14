// ============================================
// PERSONAL EMAIL PARA SA PASSWORD RESET
// Puwedeng mag-link ang user ng sariling email (opsyonal). Kapag na-verify na ito,
// nagiging iyon ang email ng Firebase Auth account niya, kaya magagamit na ang
// "Forgot Password" nang walang approval ng admin.
//
// Privacy: hindi isinusulat nang bukas ang personal email sa login_map ng LRN/ID,
// dahil nababasa iyon ng kahit sino na may alam ng LRN. Sa halip, naka-encrypt ito
// gamit ang password ng user (PBKDF2 + AES-GCM) at sa pag-login lang nabubuksan.
// Ang login_map/{email} lang ang may bukas na email (kailangan mo nang alam ang email
// para mabasa iyon).
// ============================================

var EMAIL_SEAL_ITER = 150000;

function isSyntheticEmail(e) {
  return !e || String(e).toLowerCase().slice(-(AUTH_EMAIL_DOMAIN.length + 1)) === '@' + AUTH_EMAIL_DOMAIN;
}
function maskEmail(e) {
  var p = String(e || '').split('@'); if (p.length !== 2) return '';
  var n = p[0], vis = n.length <= 2 ? n.charAt(0) : n.charAt(0) + '•••' + n.charAt(n.length - 1);
  return vis + '@' + p[1];
}
function validEmail(e) { return /^[^\s@\/]+@[^\s@\/]+\.[a-z]{2,}$/i.test(e) && e.length <= 100; }

function _b64(buf) { var s = '', b = new Uint8Array(buf); for (var i = 0; i < b.length; i++) s += String.fromCharCode(b[i]); return btoa(s); }
function _unb64(s) { var r = atob(s), b = new Uint8Array(r.length); for (var i = 0; i < r.length; i++) b[i] = r.charCodeAt(i); return b; }
function _sealKey(pw, salt) {
  var enc = new TextEncoder();
  return crypto.subtle.importKey('raw', enc.encode(pw), 'PBKDF2', false, ['deriveKey']).then(function(base) {
    return crypto.subtle.deriveKey({name: 'PBKDF2', salt: salt, iterations: EMAIL_SEAL_ITER, hash: 'SHA-256'},
      base, {name: 'AES-GCM', length: 256}, false, ['encrypt', 'decrypt']);
  });
}
// I-encrypt ang email gamit ang password: {e, i, s} (base64)
function sealEmail(email, pw) {
  var salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12));
  return _sealKey(pw, salt).then(function(k) {
    return crypto.subtle.encrypt({name: 'AES-GCM', iv: iv}, k, new TextEncoder().encode(email));
  }).then(function(ct) { return {e: _b64(ct), i: _b64(iv), s: _b64(salt)}; });
}
// Buksan ang naka-encrypt na email; null kapag mali ang password
function openSeal(seal, pw) {
  try {
    return _sealKey(pw, _unb64(seal.s)).then(function(k) {
      return crypto.subtle.decrypt({name: 'AES-GCM', iv: _unb64(seal.i)}, k, _unb64(seal.e));
    }).then(function(pt) { return new TextDecoder().decode(pt); }).catch(function() { return null; });
  } catch (e) { return Promise.resolve(null); }
}
// Lahat ng email na nabubuksan ng password mula sa isang login_map entry
function openSeals(map, pw) {
  var seals = (map && Array.isArray(map.seal)) ? map.seal.slice(0, 2) : [];
  return Promise.all(seals.map(function(s) { return openSeal(s, pw); })).then(function(list) {
    return list.filter(function(x) { return x; });
  });
}

// Mga login ID ng kasalukuyang user (LRN, Employee ID, atbp.) na pag-aari niya sa login_map
function ownLoginEntries() {
  var u = auth && auth.currentUser; if (!u) return Promise.resolve([]);
  var r = window.portalRole || {}, a = (typeof curUser !== 'undefined' && curUser) || {};
  var ids = [r.loginId, r.accountId, a.id, a.lrn, a.eid, a.email].map(normLoginId)
    .filter(function(x, i, arr) { return x && x.indexOf('/') === -1 && arr.indexOf(x) === i; });
  return Promise.all(ids.map(function(id) {
    return db.collection('login_map').doc(id).get().then(function(d) {
      return d.exists && d.data().uid === u.uid ? {id: id, data: d.data()} : null;
    }).catch(function() { return null; });
  })).then(function(list) { return list.filter(function(x) { return x; }); });
}

// Pagkatapos mag-login o magpalit ng password: kapag personal email na ang Auth email,
// i-encrypt ito sa mga LRN/ID entry gamit ang (bagong) password, at siguraduhing
// may login_map/{email} para magamit ang email sa pag-login at sa Forgot Password.
function syncLinkedEmail(pw, oldPw) {
  var u = auth && auth.currentUser;
  if (!u || !pw || isSyntheticEmail(u.email) || !window.crypto || !crypto.subtle) return Promise.resolve();
  var email = u.email, ekey = normLoginId(email), primary = (window.portalRole && window.portalRole.loginId) || '';
  return ownLoginEntries().then(function(entries) {
    return Promise.all(entries.filter(function(en) { return en.id !== ekey; }).map(function(en) {
      var d = en.data, seals = Array.isArray(d.seal) ? d.seal.slice(0, 2) : [];
      return Promise.all(seals.map(function(x) { return openSeal(x, oldPw || pw); })).then(function(list) {
        // Kung ang una ay ang kasalukuyang email, ang pangalawa ay hinihintay pang ma-verify: panatilihin
        var keepPending = list[0] === email && list[1] && list[1] !== email;
        if (!oldPw && list[0] === email && !('email' in d)) return;
        var emails = keepPending ? [email, list[1]] : [email];
        return Promise.all(emails.map(function(e) { return sealEmail(e, pw); })).then(function(s) {
          return db.collection('login_map').doc(en.id).set({uid: u.uid, loginId: d.loginId, seal: s});
        });
      });
    }));
  }).then(function() {
    var ref = db.collection('login_map').doc(ekey);
    return ref.get().then(function(d) {
      if (!d.exists) return ref.set({email: email, uid: u.uid, loginId: primary || ekey});
      var x = d.data();
      if (x.uid === u.uid && (x.email !== email || x.seal)) return ref.set({email: email, uid: u.uid, loginId: x.loginId});
    });
  }).catch(function(err) { console.warn('syncLinkedEmail:', err && (err.code || err.message)); });
}

// Login gamit ang login_map entry: unahin ang bukas na email, saka ang mga naka-encrypt
function signInWithLoginMap(map, pw) {
  var bad = function(c) { return ['auth/wrong-password', 'auth/invalid-credential', 'auth/invalid-login-credentials', 'auth/user-not-found'].indexOf(c) > -1; };
  var first = map.email ? auth.signInWithEmailAndPassword(map.email, pw)
                        : Promise.reject({code: 'auth/invalid-credential'});
  return first.catch(function(err) {
    if (!bad(err && err.code) || !Array.isArray(map.seal) || !map.seal.length) throw err;
    return openSeals(map, pw).then(function(emails) {
      emails = emails.filter(function(e) { return e !== map.email; });
      var next = function(i) {
        if (i >= emails.length) {
          var e = new Error('linked'); e.code = map.email ? 'auth/invalid-credential' : 'portal/linked-email'; throw e;
        }
        return auth.signInWithEmailAndPassword(emails[i], pw).catch(function(er) { if (bad(er && er.code)) return next(i + 1); throw er; });
      };
      return next(0);
    });
  });
}

// ---------- UI: i-link ang personal email ----------
function openLinkEmail() {
  var u = auth && auth.currentUser; if (!u) { toast('Mag-login muna.', 'er'); return; }
  var m = document.getElementById('linkEmailModal');
  if (!m) {
    m = document.createElement('div'); m.id = 'linkEmailModal';
    m.style.cssText = 'display:none;position:fixed;inset:0;background:rgba(0,0,0,.55);z-index:10000;align-items:center;justify-content:center;padding:16px';
    m.onclick = function(e) { if (e.target === m) m.style.display = 'none'; };
    document.body.appendChild(m);
  }
  var linked = !isSyntheticEmail(u.email);
  m.innerHTML = '<div style="background:#fff;border-radius:14px;max-width:420px;width:100%;padding:24px;box-shadow:0 10px 40px rgba(0,0,0,.25);max-height:90vh;overflow-y:auto">' +
    '<h3 style="margin:0 0 6px;font-size:17px">&#9993;&#65039; Email para sa Password Reset</h3>' +
    (linked ? '<div style="background:#ECFDF5;border:1px solid #A7F3D0;color:#065F46;border-radius:10px;padding:10px 12px;font-size:13px;margin:8px 0 12px">&#10004; Naka-link: <strong>' + maskEmail(u.email) + '</strong><br>Kapag nakalimutan mo ang password, gamitin ang <strong>Forgot Password</strong> at may darating na reset link sa email na ito.</div>'
            : '<p style="font-size:13px;color:#555;margin:0 0 12px">Opsyonal. Kapag may naka-link na email, ikaw na mismo ang makakapag-reset ng password mo gamit ang <strong>Forgot Password</strong>. Hindi na kailangang hintayin ang admin.</p>') +
    '<div id="leStatus"></div>' +
    '<div class="fg"><label>' + (linked ? 'Bagong email' : 'Personal email (hal. Gmail)') + '</label><input type="email" id="leEmail" placeholder="pangalan@gmail.com" autocomplete="email"></div>' +
    '<div class="fg"><label>Kasalukuyang password</label><input type="password" id="lePw" autocomplete="current-password"></div>' +
    '<label style="display:flex;gap:8px;align-items:flex-start;font-size:12px;color:#555;margin:6px 0 4px;cursor:pointer"><input type="checkbox" id="leAgree" style="width:auto;margin-top:2px">' +
    '<span>Pumapayag ako na gamitin ng paaralan ang email na ito <strong>para lang sa pag-reset ng password</strong>. Hindi ito ipapakita sa ibang user. Kung menor de edad ako, alam ito ng magulang o guardian ko.</span></label>' +
    '<p style="font-size:12px;color:#888;margin:8px 0 0">May darating na verification link. Kapag na-click mo na ito, mag-login ulit (LRN/ID o ang email mo).</p>' +
    '<div style="display:flex;gap:10px;margin-top:14px"><button class="btn btn-p" id="leBtn" onclick="submitLinkEmail()">Ipadala ang verification link</button>' +
    '<button class="btn btn-s" onclick="document.getElementById(\'linkEmailModal\').style.display=\'none\'">Isara</button></div></div>';
  m.style.display = 'flex';
  // Ipakita kung may hinihintay pang verification
  ownLoginEntries().then(function(list) {
    var pending = list.some(function(en) { return Array.isArray(en.data.seal) && (en.data.seal.length > 1 || ('email' in en.data)); });
    var s = document.getElementById('leStatus');
    if (pending && s) s.innerHTML = '<div style="background:#FFFBEB;border:1px solid #FDE68A;color:#92400E;border-radius:10px;padding:8px 12px;font-size:12px;margin-bottom:10px">May naipadala nang verification link. Buksan ang email mo (tingnan din ang Spam) at i-click ang link.</div>';
  });
}

function submitLinkEmail() {
  var u = auth && auth.currentUser; if (!u) { toast('Mag-login muna.', 'er'); return; }
  var email = document.getElementById('leEmail').value.trim().toLowerCase();
  var pw = document.getElementById('lePw').value;
  if (!validEmail(email)) { toast('Ilagay ang tamang email address.', 'er'); return; }
  if (isSyntheticEmail(email)) { toast('Gumamit ng sariling email (hal. Gmail).', 'er'); return; }
  if (email === String(u.email).toLowerCase()) { toast('Naka-link na ang email na ito.', 'er'); return; }
  if (!pw) { toast('Ilagay ang kasalukuyang password mo.', 'er'); return; }
  if (!document.getElementById('leAgree').checked) { toast('Lagyan ng check ang pahintulot para magpatuloy.', 'er'); return; }
  if (!window.crypto || !crypto.subtle) { toast('Hindi suportado ng browser na ito. Gumamit ng Chrome o ibang bagong browser.', 'er'); return; }
  var btn = document.getElementById('leBtn'); btn.disabled = true; btn.style.opacity = '.6';
  var cur = u.email;
  // Bawal kapag gamit na ng ibang account ang email bilang login
  lookupLogin(email).then(function(m) {
    if (m && m.uid && m.uid !== u.uid) { var e = new Error('used'); e.code = 'auth/email-already-in-use'; throw e; }
    return u.reauthenticateWithCredential(firebase.auth.EmailAuthProvider.credential(cur, pw));
  }).then(function() {
    // Ihanda ang mga LRN/ID entry: kasalukuyang email + ang bagong email (naka-encrypt),
    // para gumana ang login bago at pagkatapos ng verification.
    return ownLoginEntries().then(function(entries) {
      return Promise.all(entries.filter(function(en) { return en.id !== normLoginId(cur); }).map(function(en) {
        var seals = [sealEmail(email, pw)];
        if (!isSyntheticEmail(cur)) seals.unshift(sealEmail(cur, pw));
        return Promise.all(seals).then(function(s) {
          var data = {uid: u.uid, loginId: en.data.loginId, seal: s};
          if (isSyntheticEmail(cur)) data.email = cur;
          return db.collection('login_map').doc(en.id).set(data);
        });
      }));
    });
  }).then(function() {
    return u.verifyBeforeUpdateEmail(email);
  }).then(function() {
    document.getElementById('linkEmailModal').style.display = 'none';
    toast('Naipadala ang verification link sa ' + maskEmail(email) + '. I-click ito, saka mag-login ulit. Tingnan din ang Spam.', 'su');
  }).catch(function(err) {
    var c = err && err.code;
    if (c === 'auth/email-already-in-use') toast('Gamit na ng ibang account ang email na ito.', 'er');
    else if (c === 'auth/invalid-email') toast('Mali ang format ng email.', 'er');
    else if (c === 'auth/operation-not-allowed') toast('Hindi pa naka-enable ang email verification sa Firebase. Sabihan ang admin.', 'er');
    else toast(friendlyAuthError(err), 'er');
  }).then(function() { btn.disabled = false; btn.style.opacity = ''; });
}

// ---------- Forgot Password ----------
function openForgotPassword() {
  var body = '<div style="background:#F0F9FF;border:1px solid #BAE6FD;border-radius:12px;padding:14px;margin-bottom:16px">' +
    '<div style="font-weight:700;font-size:14px;margin-bottom:4px">&#9993;&#65039; May naka-link kang email?</div>' +
    '<p style="font-size:12px;color:#555;margin:0 0 10px">Magpapadala kami ng reset link. Hindi na kailangan ng approval.</p>' +
    '<div class="fg" style="margin-bottom:10px"><input type="email" id="fpEmail" placeholder="pangalan@gmail.com" autocomplete="email"></div>' +
    '<button class="btn btn-p btn-full" id="fpEmailBtn" onclick="sendEmailReset()">Ipadala ang reset link</button></div>' +
    '<details' + '><summary style="cursor:pointer;font-size:13px;font-weight:600;color:var(--n)">Walang naka-link na email? Humingi ng tulong sa admin</summary>' +
    '<p style="font-size:13px;color:var(--g5);margin:10px 0 14px">Ipadala ang iyong ID. Beberipikahin ng paaralan kung ikaw nga ito, at bibigyan ka ng <strong>pansamantalang password</strong> (personal o sa adviser mo). Papalitan mo ito pagka-login.</p>' +
    '<div class="fg"><label>LRN / Employee ID / Email</label><input type="text" id="fpId" placeholder="Enter your ID or email"></div>' +
    '<div class="fg"><label>Buong pangalan</label><input type="text" id="fpName" placeholder="Hal. Juan Dela Cruz"></div>' +
    '<div class="fg"><label>Paano ka makokontak (hal. section/adviser o cellphone)</label><input type="text" id="fpNote" placeholder="Hal. Grade 10 - Diamond, Gng. Santos"></div>' +
    '<button class="btn btn-s btn-full" onclick="submitPasswordResetRequest()">Ipadala ang Request</button></details>';
  document.getElementById('forgotPasswordModalContent').innerHTML = body;
  document.getElementById('forgotPasswordModal').style.display = 'flex';
}

function sendEmailReset() {
  var email = document.getElementById('fpEmail').value.trim().toLowerCase();
  if (!validEmail(email)) { toast('Ilagay ang tamang email address.', 'er'); return; }
  var btn = document.getElementById('fpEmailBtn'); btn.disabled = true; btn.style.opacity = '.6';
  var done = function() {
    closeForgotPasswordModal();
    toast('Kung naka-link ang email na ito sa isang account, may darating na reset link sa loob ng ilang minuto (tingnan din ang Spam). Pagkatapos mag-reset, mag-login gamit ang EMAIL mo.', 'su');
  };
  lookupLogin(email).then(function(m) {
    if (!m || !m.email || isSyntheticEmail(m.email) || String(m.email).toLowerCase() !== email) return;
    return auth.sendPasswordResetEmail(m.email);
  }).then(done, function(err) {
    var c = err && err.code;
    if (c === 'auth/too-many-requests') toast('Masyadong maraming request. Maghintay ng ilang minuto.', 'er');
    else if (c === 'auth/network-request-failed') toast(friendlyAuthError(err), 'er');
    else done();
  }).then(function() { btn.disabled = false; btn.style.opacity = ''; });
}
