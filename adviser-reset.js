// ============================================
// ADVISER RESET: ang adviser ang magre-reset ng password ng estudyante sa sarili niyang section
// Para sa mga estudyanteng walang naka-link na email. Hindi na kailangang dumaan sa admin.
// Gumagawa ng bagong Auth identity na may pansamantalang password (mustChange), gaya ng admin reset.
// Itinatala sa portal_data/adviserResets para makita ng admin na naayos na ang request.
// ============================================

function arEsc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function(c) { return {'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]; }); }

function adviserSections() {
  return (typeof curUser !== 'undefined' && curUser && curUser.type === 'teacher' && Array.isArray(curUser.sections)) ? curUser.sections : [];
}
function adviserStudents() {
  var secs = adviserSections().map(function(s) { return String(s).trim().toUpperCase(); });
  if (!secs.length) return [];
  return (loadData('accounts', []) || []).filter(function(a) {
    return a.type === 'student' && secs.indexOf(String(a.grade || '').trim().toUpperCase()) > -1;
  }).sort(function(a, b) { return ((a.lname || '') + (a.fname || '')).localeCompare((b.lname || '') + (b.fname || '')); });
}
function arMatches(a, id) {
  var x = normLoginId(id);
  return !!x && [a.id, a.lrn, a.email].some(function(v) { return v && normLoginId(v) === x; });
}

// Mga nakabinbing request ng mga estudyante ko (galing sa inbox o sa listahan ng admin)
var _arInbox = [];
function arPendingRequests(students) {
  var done = loadData('adviserResets', {}) || {};
  var out = [];
  var add = function(acct, name, note, when) {
    var d = done[acct.id];
    if (d && when && String(d.at || '').slice(0, 10) >= String(when).slice(0, 10)) return;
    if (out.some(function(o) { return o.acct.id === acct.id; })) return;
    out.push({acct: acct, name: name, note: note});
  };
  (loadData('passwordResetRequests', []) || []).forEach(function(r) {
    if (r.status !== 'pending') return;
    var acct = students.find(function(a) { return a.id === r.accountId || arMatches(a, r.lookupId); });
    if (acct) add(acct, r.name || '', '', r.requestedAt);
  });
  _arInbox.forEach(function(x) {
    var acct = students.find(function(a) { return arMatches(a, x.loginId); });
    if (acct) add(acct, x.name || '', x.note || '', x.at);
  });
  return out;
}

function loadAdviserResets() {
  var el = document.getElementById('tdPwResetContent'); if (!el) return;
  var secs = adviserSections();
  if (!secs.length) {
    el.innerHTML = '<div style="padding:24px;text-align:center;color:var(--g5);font-size:14px">Para lang ito sa mga adviser na may naka-assign na section. Makipag-ugnayan sa admin kung kailangan.</div>';
    return;
  }
  // Basahin ang inbox (mga bagong request na hindi pa nakikita ng admin)
  db.collection('reset_inbox').get().then(function(snap) {
    _arInbox = [];
    snap.forEach(function(d) { var x = d.data() || {}; _arInbox.push({loginId: x.loginId, name: x.name, note: x.note, at: x.at && x.at.toDate ? x.at.toDate().toISOString() : ''}); });
  }).catch(function() { _arInbox = []; }).then(renderAdviserResets);
}

function renderAdviserResets() {
  var el = document.getElementById('tdPwResetContent'); if (!el) return;
  var students = adviserStudents();
  var reqs = arPendingRequests(students);
  var q = (document.getElementById('arSearch') || {}).value || '';
  var ql = q.trim().toLowerCase();
  var shown = students.filter(function(a) {
    return !ql || ((a.fname || '') + ' ' + (a.lname || '') + ' ' + (a.lrn || a.id)).toLowerCase().indexOf(ql) > -1;
  });
  var row = function(a, extra) {
    return '<tr><td><strong>' + arEsc((a.lname || '') + ', ' + (a.fname || '')) + '</strong>' + (extra || '') + '</td>' +
      '<td style="font-family:monospace;font-size:12px">' + arEsc(a.lrn || a.id) + '</td>' +
      '<td style="font-size:12px">' + arEsc(a.grade || '') + '</td>' +
      '<td style="text-align:right"><button class="btn btn-s" style="padding:6px 12px;font-size:12px" onclick="adviserResetStudent(\'' + arEsc(a.id) + '\')">&#128273; I-reset</button></td></tr>';
  };
  var html = '<h3>&#128273; Password ng mga Estudyante</h3>' +
    '<p style="color:var(--g5);font-size:13px;margin:-4px 0 14px">Kapag nakalimutan ng estudyante mo ang password at wala siyang naka-link na email, i-reset ito rito. ' +
    'Siguraduhing <strong>personal mong nakausap</strong> ang estudyante bago mag-reset, at ibigay nang personal ang pansamantalang password. Papalitan niya ito pagka-login.</p>' +
    '<div id="arResult">' + (_arLast || '') + '</div>';
  if (reqs.length) {
    html += '<div style="background:#FFFBEB;border:1px solid #FDE68A;border-radius:12px;padding:12px 14px;margin-bottom:14px">' +
      '<div style="font-weight:700;font-size:14px;color:#92400E;margin-bottom:8px">&#128276; ' + reqs.length + ' humiling ng password reset</div>' +
      '<table class="tbl" style="width:100%"><tbody>' +
      reqs.map(function(r) { return row(r.acct, (r.note ? '<div style="font-size:11px;color:#92400E">' + arEsc(r.note) + '</div>' : '')); }).join('') +
      '</tbody></table></div>';
  }
  html += '<div class="fg" style="margin-bottom:10px"><input type="text" id="arSearch" placeholder="Hanapin ang pangalan o LRN..." value="' + arEsc(q) + '" oninput="renderAdviserResets()"></div>' +
    (students.length ? '<div style="max-height:420px;overflow:auto"><table class="tbl" style="width:100%"><thead><tr><th>Pangalan</th><th>LRN</th><th>Section</th><th></th></tr></thead><tbody>' +
      (shown.length ? shown.map(function(a) { return row(a); }).join('') : '<tr><td colspan="4" style="text-align:center;color:var(--g5);padding:16px">Walang tugma.</td></tr>') +
      '</tbody></table></div>'
      : '<div style="padding:16px;text-align:center;color:var(--g5);font-size:13px">Wala pang naka-register na estudyante sa section mo (' + arEsc(adviserSections().join(', ')) + ').</div>');
  var had = document.activeElement && document.activeElement.id === 'arSearch';
  el.innerHTML = html;
  if (had) { var s = document.getElementById('arSearch'); s.focus(); s.setSelectionRange(s.value.length, s.value.length); }
}

function arTempPassword() {
  var chars = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789', b = crypto.getRandomValues(new Uint8Array(6)), s = '';
  for (var i = 0; i < 6; i++) s += chars[b[i] % chars.length];
  return 'DB-' + s;
}

var _arBusy = false, _arLast = '';
function adviserResetStudent(id) {
  if (_arBusy) return;
  var acct = adviserStudents().find(function(a) { return a.id === id; });
  if (!acct) { toast('Hindi mo estudyante ang account na ito.', 'er'); return; }
  var name = (acct.fname || '') + ' ' + (acct.lname || '');
  var temp = prompt('I-reset ang password ni ' + name + ' (LRN ' + (acct.lrn || acct.id) + ')?\n\n' +
    'Ito ang PANSAMANTALANG password (puwedeng palitan, min. 8 characters). Ibigay ito nang personal sa estudyante:', arTempPassword());
  if (temp === null) return;
  temp = temp.trim();
  if (temp.length < 8) { toast('Min. 8 characters ang password.', 'er'); return; }
  _arBusy = true;
  var me = auth.currentUser, oldUid = null;
  var primary = normLoginId(acct.id);
  lookupLogin(primary).then(function(m) {
    if (!m || !m.uid) { var e = new Error('nomap'); e.code = 'portal/no-login'; throw e; }
    oldUid = m.uid;
    return createAuthIdentity(acct.id, temp);
  }).then(function(idn) {
    return activateIdentity({uid: idn.uid, email: idn.email, role: 'student', name: name.trim(), accountId: acct.id,
                             loginIds: [acct.id, acct.lrn, acct.email], mustChange: true}).then(function() {
      if (oldUid && oldUid !== idn.uid) return db.collection('roles').doc(oldUid).delete().catch(function() {});
    });
  }).then(function() {
    return atomicUpdate('adviserResets', {}, function(cur) {
      cur = cur || {};
      cur[acct.id] = {by: me ? me.uid : '', byName: (curUser.fname || '') + ' ' + (curUser.lname || ''), at: new Date().toISOString()};
      return cur;
    }).catch(function(e) { console.warn('adviserResets log:', e && e.code); });
  }).then(function() {
    // Burahin ang mga request niya sa inbox
    return db.collection('reset_inbox').get().then(function(snap) {
      var dels = [];
      snap.forEach(function(d) { if (arMatches(acct, (d.data() || {}).loginId)) dels.push(db.collection('reset_inbox').doc(d.id).delete()); });
      return Promise.all(dels);
    }).catch(function() {});
  }).then(function() {
    _arInbox = _arInbox.filter(function(x) { return !arMatches(acct, x.loginId); });
    renderAdviserResets();
    _arLast = '<div style="background:#ECFDF5;border:1px solid #A7F3D0;border-radius:12px;padding:14px;margin-bottom:14px">' +
      '<div style="font-size:13px;color:#065F46">&#10004; Na-reset ang password ni <strong>' + arEsc(name) + '</strong>. Ibigay nang personal:</div>' +
      '<div style="font-family:monospace;font-size:24px;font-weight:700;letter-spacing:2px;margin:8px 0;color:#064E3B">' + arEsc(temp) + '</div>' +
      '<div style="font-size:12px;color:#065F46">Login: LRN <strong>' + arEsc(acct.lrn || acct.id) + '</strong> + ang password na ito. Papalitan niya ito pagka-login. ' +
      'Paalala: puwede rin siyang mag-link ng personal email (button na &#9993;&#65039; Email) para siya na mismo ang makapag-reset sa susunod.</div>' +
      '<button class="btn btn-s" style="margin-top:10px;padding:6px 12px;font-size:12px" onclick="_arLast=\'\';document.getElementById(\'arResult\').innerHTML=\'\'">Itago</button></div>';
    var r = document.getElementById('arResult'); if (r) r.innerHTML = _arLast;
    toast('Na-reset ang password ni ' + name + '.', 'su');
  }).catch(function(err) {
    console.error('adviser reset:', err);
    if (err && err.code === 'portal/no-login') toast('Wala pang login ang account na ito. Ipaayos sa admin.', 'er');
    else toast(friendlyAuthError(err), 'er');
  }).then(function() { _arBusy = false; });
}
