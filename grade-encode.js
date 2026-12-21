// ============================================
// DIREKTANG PAG-ENCODE NG GRADE NG SUBJECT TEACHER (walang CSV)
// - Ang load ng bawat guro ay nasa portal_data/subjectLoads (inilalagay ng admin):
//     [{eid, name, section, subject}]
// - Isinusulat ang grade gamit ang transaction (atomicUpdate) at subject lang ng guro ang binabago,
//   kaya sabay-sabay na makakapag-encode ang iba't ibang guro sa iisang section.
// - Hindi mababago kapag naka-lock ang grade sheet (pareho sa Firestore rules).
// ============================================

function geEsc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function(c) { return {'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]; }); }

function myLoads() {
  if (!curUser || curUser.type !== 'teacher') return [];
  var eid = String(curUser.eid || '').trim();
  return (loadData('subjectLoads', []) || []).filter(function(l) { return l && String(l.eid || '').trim() === eid && eid; })
    .sort(function(a, b) { return (a.section + a.subject).localeCompare(b.section + b.subject); });
}

function geLearners(cls) {
  var list = (loadData('students', DEFAULT_STUDENTS) || []).filter(function(s) { return s.grade === cls && s.status === 'Active'; });
  var male = list.filter(function(s) { return /^m/i.test(s.gender || ''); }), female = list.filter(function(s) { return !/^m/i.test(s.gender || ''); });
  var srt = function(a) { return typeof sortByLastName === 'function' ? sortByLastName(a, function(s) { return s.name; }) : a; };
  return srt(male).concat(srt(female));
}

function geTermOffered(cls, subject, term) {
  var settings = loadData('settings', DEFAULT_SETTINGS) || {};
  var secs = (settings.sections && settings.sections.length > 0) ? settings.sections : DEFAULT_SECTIONS;
  var subs = getSubjectsForSection(cls, secs, term) || [];
  return subs.indexOf(subject) > -1;
}

var _geOrig = {};
function loadGradeEncode() {
  var el = document.getElementById('tdEncodeContent'); if (!el) return;
  var loads = myLoads();
  if (!loads.length) {
    el.innerHTML = '<h3>&#9997;&#65039; Mag-encode ng Grade</h3><div style="padding:24px;text-align:center;color:var(--g5);font-size:14px">' +
      'Wala pang naka-assign na subject load sa iyo. Hilingin sa admin na ilagay ang mga subject at section na hawak mo ' +
      '(Admin &rsaquo; Teachers &amp; Staff &rsaquo; Subject Loads).</div>';
    return;
  }
  var prevLoad = (document.getElementById('geLoad') || {}).value, prevTerm = (document.getElementById('geTerm') || {}).value;
  var settings = loadData('settings', DEFAULT_SETTINGS) || {};
  var defTerm = prevTerm || settings.currentTerm || 'Term_1';
  el.innerHTML = '<h3>&#9997;&#65039; Mag-encode ng Grade</h3>' +
    '<p style="color:var(--g5);font-size:13px;margin:-4px 0 12px">Piliin ang subject at section, saka i-type ang term grade ng bawat learner. ' +
    'Puwede ring i-paste ang isang column ng grade mula sa Excel: i-click ang unang kahon at pindutin ang Ctrl+V. Hindi nito gagalawin ang grade ng ibang subject.</p>' +
    '<div style="display:flex;gap:10px;flex-wrap:wrap;margin-bottom:12px">' +
    '<select id="geLoad" onchange="renderGradeEncode()" style="flex:1;min-width:240px;padding:9px;border:1px solid #CBD5E1;border-radius:8px">' +
    loads.map(function(l, i) { var v = l.section + '|' + l.subject; return '<option value="' + geEsc(v) + '"' + (v === prevLoad ? ' selected' : '') + '>' + geEsc(l.section) + ' — ' + geEsc(l.subject) + '</option>'; }).join('') + '</select>' +
    '<select id="geTerm" onchange="renderGradeEncode()" style="padding:9px;border:1px solid #CBD5E1;border-radius:8px">' +
    ['Term_1', 'Term_2', 'Term_3'].map(function(t) { return '<option value="' + t + '"' + (t === defTerm ? ' selected' : '') + '>' + t.replace('_', ' ') + '</option>'; }).join('') + '</select></div>' +
    '<div id="geBody"></div>';
  renderGradeEncode();
}

function renderGradeEncode() {
  var body = document.getElementById('geBody'); if (!body) return;
  var v = (document.getElementById('geLoad').value || '').split('|'), cls = v[0], subject = v.slice(1).join('|');
  var term = document.getElementById('geTerm').value;
  if (!cls || !subject) { body.innerHTML = ''; return; }
  if (!geTermOffered(cls, subject, term)) {
    body.innerHTML = '<div style="padding:18px;text-align:center;color:var(--g5);background:#F8FAFC;border-radius:10px">Hindi offered ang <strong>' + geEsc(subject) + '</strong> sa ' + term.replace('_', ' ') + ' ng ' + geEsc(cls) + ' (ayon sa Settings).' +
      (geTermOffered(cls, subject, 'Term_1') || geTermOffered(cls, subject, 'Term_2') || geTermOffered(cls, subject, 'Term_3') ? '' :
       '<br><span style="font-size:12.5px">Wala ang <b>' + geEsc(subject) + '</b> sa listahan ng subject ng section na ito. Baka iba na ang pangalan nito sa Settings (hal. <i>' + geEsc((getSubjectsForSection(cls, (loadData('settings', DEFAULT_SETTINGS) || {}).sections || DEFAULT_SECTIONS, term) || []).slice(0, 4).join(', ')) + '</i>). Hilingin sa admin na ayusin ang Subject Load mo.</span>') + '</div>';
    return;
  }
  var key = getGradeKey(cls, term), data = loadData(key, {}) || {};
  var lock = getGradeLock(cls, term);
  var learners = geLearners(cls);
  _geOrig = {};
  var done = 0;
  var rows = learners.map(function(s, i) {
    var cur = data[s.lrn] && data[s.lrn].grades ? data[s.lrn].grades[subject] : undefined;
    var has = cur !== undefined && cur !== null && cur !== '';
    if (has) done++;
    _geOrig[s.lrn] = has ? String(cur) : '';
    return '<tr data-lrn="' + geEsc(s.lrn) + '" data-name="' + geEsc(s.name) + '"><td style="width:36px;color:var(--g5)">' + (i + 1) + '</td>' +
      '<td><strong>' + geEsc(s.name) + '</strong><div style="font-size:11px;color:var(--g5)">' + geEsc(s.lrn) + '</div></td>' +
      '<td style="width:110px"><input class="geIn" data-r="' + i + '" inputmode="numeric" value="' + geEsc(has ? cur : '') + '"' + (lock ? ' disabled' : '') +
      ' style="width:80px;padding:7px;text-align:center;font-size:15px;font-weight:600;border:1px solid #CBD5E1;border-radius:7px"></td></tr>';
  }).join('');
  body.innerHTML =
    (lock ? '<div style="background:#FEF3C7;border:1px solid #FCD34D;color:#92400E;border-radius:10px;padding:10px 14px;font-size:13px;margin-bottom:10px">&#128274; Naka-lock na ang grades ng ' + geEsc(cls) + ' (' + term.replace('_', ' ') + '). Para magbago, gumawa ng Grade Request sa adviser.</div>' : '') +
    '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;font-size:13px"><span>' + geEsc(cls) + ' &middot; <strong>' + geEsc(subject) + '</strong> &middot; ' + term.replace('_', ' ') + '</span>' +
    '<span id="geCount" style="font-weight:600">' + done + ' / ' + learners.length + ' may grade</span></div>' +
    (typeof openECR === 'function' ? '<div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;background:#F5F3FF;border:1px solid #DDD6FE;border-radius:10px;padding:10px 12px;margin-bottom:10px;font-size:12.5px;color:#4C1D95">' +
      '<span style="flex:1;min-width:220px"><b>Bago:</b> i-type ang raw scores (WW, PT, ST1, ST2, TE) at kusang kukuwentahin ang Term Grade ayon sa DO 15, s. 2026.</span>' +
      '<button class="btn btn-sm" onclick="openECR()" style="background:#6B21A8;color:#fff;border:none">&#128210; Buksan ang e-Class Record</button></div>' : '') +
    (learners.length ? '<div style="max-height:56vh;overflow:auto;border:1px solid #E2E8F0;border-radius:10px"><table class="tbl" id="geTable" style="width:100%"><tbody>' + rows + '</tbody></table></div>'
      : '<div style="padding:18px;text-align:center;color:var(--g5)">Walang learner sa section na ito.</div>') +
    (lock || !learners.length ? '' : '<div style="display:flex;gap:10px;margin-top:12px"><button class="btn btn-p" id="geSave" onclick="saveGradeEncode()" style="flex:1">&#128190; I-save ang grades</button></div>');
  var t = document.getElementById('geTable');
  if (t && !lock) {
    t.addEventListener('input', geValidate);
    t.addEventListener('paste', gePaste);
    t.addEventListener('keydown', function(e) {
      if (e.key !== 'Enter' && e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
      var ins = [].slice.call(t.querySelectorAll('.geIn')), i = ins.indexOf(e.target); if (i < 0) return;
      e.preventDefault(); var n = ins[i + (e.key === 'ArrowUp' ? -1 : 1)]; if (n) { n.focus(); n.select(); }
    });
    geValidate();
  }
}

function geParse(v) { v = String(v || '').trim(); if (v === '') return ''; var n = Number(v); return (isFinite(n) && n >= 0 && n <= 100) ? Math.round(n * 100) / 100 : null; }
function geValidate() {
  var t = document.getElementById('geTable'); if (!t) return;
  var n = 0;
  [].forEach.call(t.querySelectorAll('.geIn'), function(x) {
    var p = geParse(x.value);
    x.style.background = p === null ? '#FEE2E2' : (p !== '' && p < 60 ? '#FEF3C7' : '');
    x.classList.toggle('bad', p === null);
    if (p !== '' && p !== null) n++;
  });
  var c = document.getElementById('geCount'); if (c) c.textContent = n + ' / ' + t.querySelectorAll('.geIn').length + ' may grade';
}
function gePaste(e) {
  var el = e.target; if (!el || !el.classList || !el.classList.contains('geIn')) return;
  var text = (e.clipboardData || window.clipboardData).getData('text');
  if (!/\n/.test(text.replace(/\r?\n$/, ''))) return;
  e.preventDefault();
  var ins = document.querySelectorAll('#geTable .geIn'), start = parseInt(el.getAttribute('data-r'), 10);
  text.replace(/\r/g, '').replace(/\n+$/, '').split('\n').forEach(function(line, i) {
    var x = ins[start + i]; if (x) x.value = String(line.split('\t')[0]).trim();
  });
  geValidate();
}

function saveGradeEncode() {
  var v = (document.getElementById('geLoad').value || '').split('|'), cls = v[0], subject = v.slice(1).join('|');
  var term = document.getElementById('geTerm').value;
  if (!myLoads().some(function(l) { return l.section === cls && l.subject === subject; })) { toast('Hindi mo load ang subject na ito.', 'er'); return; }
  if (getGradeLock(cls, term)) { toast('Naka-lock na ang grades.', 'er'); return; }
  var t = document.getElementById('geTable');
  if (t.querySelector('.geIn.bad')) { toast('May hindi tanggap na grade (kulay pula). 0 hanggang 100 lang.', 'er'); return; }
  var changes = {};
  [].forEach.call(t.querySelectorAll('tr[data-lrn]'), function(tr) {
    var lrn = tr.getAttribute('data-lrn'), val = geParse(tr.querySelector('.geIn').value);
    var orig = _geOrig[lrn] === '' ? '' : geParse(_geOrig[lrn]);
    if (val === orig) return;                       // walang binago
    changes[lrn] = {name: tr.getAttribute('data-name'), value: val};   // '' = burahin
  });
  var n = Object.keys(changes).length;
  if (!n) { toast('Walang binago.', 'su'); return; }
  var removing = Object.keys(changes).filter(function(l) { return changes[l].value === ''; }).length;
  if (removing && !confirm(removing + ' learner ang buburahan ng grade sa ' + subject + '. Ituloy?')) return;
  var btn = document.getElementById('geSave'); btn.disabled = true; btn.style.opacity = '.6';
  atomicUpdate(getGradeKey(cls, term), {}, function(cur) {
    cur = cur || {};
    Object.keys(changes).forEach(function(lrn) {
      var c = changes[lrn];
      if (c.value === '') {
        if (cur[lrn] && cur[lrn].grades) delete cur[lrn].grades[subject];
        return;
      }
      if (!cur[lrn]) cur[lrn] = {name: c.name, grades: {}};
      if (!cur[lrn].grades) cur[lrn].grades = {};
      if (!cur[lrn].name) cur[lrn].name = c.name;
      cur[lrn].grades[subject] = c.value;
    });
    return cur;
  }).then(function() {
    toast('Na-save ang ' + n + ' grade sa ' + subject + ' (' + cls + ', ' + term.replace('_', ' ') + ').', 'su');
    renderGradeEncode();
  }).catch(function(err) {
    console.error('saveGradeEncode:', err);
    toast(err && err.code === 'permission-denied' ? 'Hindi na-save: naka-lock na ang grades o wala kang pahintulot.' : 'Hindi na-save: ' + (err && (err.code || err.message)), 'er');
    btn.disabled = false; btn.style.opacity = '';
  });
}

// ---------- Para sa adviser: aling subject ang kumpleto na (sa Grade Input) ----------
function renderLoadSummary() {
  var host = document.getElementById('savedGrades'); if (!host) return;
  var cls = (document.getElementById('gradeClass') || {}).value; if (!cls) return;
  var term = getSelectedTerm();
  var settings = loadData('settings', DEFAULT_SETTINGS) || {};
  var secs = (settings.sections && settings.sections.length > 0) ? settings.sections : DEFAULT_SECTIONS;
  var subs = getSubjectsForSection(cls, secs, term) || [];
  if (!subs.length) return;
  var data = loadData(getGradeKey(cls, term), {}) || {};
  var learners = geLearners(cls), total = learners.length;
  var loads = (loadData('subjectLoads', []) || []).filter(function(l) { return l.section === cls; });
  if (!loads.length) return;   // walang subject teacher na naka-assign: CSV ang gamit
  var cells = subs.map(function(sub) {
    var n = learners.filter(function(s) { var g = data[s.lrn] && data[s.lrn].grades; return g && g[sub] !== undefined && g[sub] !== ''; }).length;
    var who = loads.filter(function(l) { return l.subject === sub; }).map(function(l) { return l.name; }).join(', ');
    var full = total && n >= total, none = n === 0;
    return '<div style="border:1px solid ' + (full ? '#86EFAC' : (none ? '#E2E8F0' : '#FCD34D')) + ';background:' + (full ? '#F0FDF4' : (none ? '#F8FAFC' : '#FFFBEB')) + ';border-radius:8px;padding:7px 10px;font-size:12px">' +
      '<div style="font-weight:700">' + (full ? '&#10004; ' : '') + geEsc(sub) + '</div><div style="color:#555">' + n + ' / ' + total + (who ? ' &middot; ' + geEsc(who) : ' &middot; <i>walang naka-assign</i>') + '</div></div>';
  }).join('');
  var box = document.createElement('div');
  box.id = 'geSummary';
  box.innerHTML = '<div style="font-weight:700;font-size:14px;margin:4px 0 8px">&#128203; Encoding ng mga subject teacher (' + term.replace('_', ' ') + ')</div>' +
    '<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(200px,1fr));gap:8px;margin-bottom:14px">' + cells + '</div>';
  var old = document.getElementById('geSummary'); if (old) old.remove();
  host.insertBefore(box, host.firstChild);
}
if (typeof updateGradeView === 'function') {
  var _geOrigUpdateGradeView = updateGradeView;
  updateGradeView = function() { _geOrigUpdateGradeView.apply(this, arguments); try { renderLoadSummary(); } catch (e) { console.warn(e); } };
}
