// =====================================================================
// SF1 MASTERLIST: import ng SF1 (Excel) sa Students, at pagtutugma ng
// sign-up ng estudyante sa masterlist bago i-approve.
//  - Ang student record na galing sa SF1 ay may sf1:true at hiwalay na
//    last/first/mid/ext. Ang birthdate ay sa sf9info/{section} lang
//    (staff-only), hindi sa portal_data/students.
// =====================================================================

var SF1_XLSX_URL = 'https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js';
var _sf1Parsed = null;

function sf1Esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function(c) { return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]; }); }
function sf1LoadXlsx() {
  if (window.XLSX) return Promise.resolve();
  return new Promise(function(ok, bad) {
    var s = document.createElement('script'); s.src = SF1_XLSX_URL;
    s.onload = ok; s.onerror = function() { bad(new Error('Hindi ma-load ang Excel reader. Tingnan ang internet connection.')); };
    document.head.appendChild(s);
  });
}

// ---------- Pagbasa ng file ----------
var SF1_SUFFIX = /^(jr|sr|ii|iii|iv|v|vi)\.?$/i;
function sf1Digits(v) {
  if (typeof v === 'number') return String(Math.round(v));
  return String(v == null ? '' : v).replace(/\D/g, '');
}
function sf1Title(s) { return String(s || '').toLowerCase().replace(/(^|[\s\-'])([a-zñ])/g, function(m, a, b) { return a + b.toUpperCase(); }); }
function sf1ParseName(raw) {
  var s = String(raw || '').replace(/\s+/g, ' ').trim();
  if (!s) return null;
  var p = s.split(',').map(function(x) { return x.trim(); });
  var last = '', first = '', ext = '', mid = '';
  if (p.length >= 4) { last = p[0]; first = p[1]; ext = p[2]; mid = p.slice(3).join(' '); }
  else if (p.length === 3) { last = p[0]; first = p[1]; if (SF1_SUFFIX.test(p[2])) ext = p[2]; else mid = p[2]; }
  else if (p.length === 2) { last = p[0]; first = p[1]; }
  else { var sp = splitName(s); last = sp.lastName; first = sp.firstName; }
  // "JUAN JR." sa first name: ilipat ang suffix
  var fw = first.split(' ');
  if (!ext && fw.length > 1 && SF1_SUFFIX.test(fw[fw.length - 1])) { ext = fw.pop(); first = fw.join(' '); }
  if (SF1_SUFFIX.test(mid)) { ext = ext || mid; mid = ''; }
  last = sf1Title(last); first = sf1Title(first); mid = sf1Title(mid);
  ext = ext ? ext.replace(/\.$/, '').toUpperCase().replace(/^(JR|SR)$/, function(m) { return m.charAt(0) + m.slice(1).toLowerCase() + '.'; }) : '';
  return {last: last, first: first, mid: mid, ext: ext,
          name: [first, mid, last, ext].filter(Boolean).join(' ')};
}
function sf1Date(v) {
  if (v == null || v === '') return '';
  if (Object.prototype.toString.call(v) === '[object Date]' && !isNaN(v)) return v.getFullYear() + '-' + ('0' + (v.getMonth() + 1)).slice(-2) + '-' + ('0' + v.getDate()).slice(-2);
  if (typeof v === 'number') { var d = new Date(Math.round((v - 25569) * 86400000)); return isNaN(d) ? '' : d.toISOString().slice(0, 10); }
  var s = String(v).trim(), m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (m) return m[1] + '-' + ('0' + m[2]).slice(-2) + '-' + ('0' + m[3]).slice(-2);
  m = s.match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{2,4})$/);
  if (m) { var y = m[3].length === 2 ? (+m[3] > 30 ? '19' : '20') + m[3] : m[3]; return y + '-' + ('0' + m[1]).slice(-2) + '-' + ('0' + m[2]).slice(-2); }
  return '';
}

// Isang sheet -> {sheet, sectionText, rows:[{lrn,last,first,mid,ext,name,gender,birthdate}], bad:[]}
function sf1ParseSheet(name, ws) {
  var A = XLSX.utils.sheet_to_json(ws, {header: 1, raw: true, defval: ''});
  var hdr = -1, cL = -1, cN = -1, cS = -1, cB = -1, secText = '', gradeText = '';
  for (var r = 0; r < Math.min(A.length, 40); r++) {
    var row = A[r];
    for (var c = 0; c < row.length; c++) {
      var t = String(row[c]).replace(/\s+/g, ' ').trim();
      var next = function() { for (var k = c + 1; k < row.length; k++) { var v = String(row[k]).trim(); if (v) return v; } return ''; };
      if (/^section\b/i.test(t) && !secText) secText = t.replace(/^section\s*:?\s*/i, '') || next();
      if (/^grade\s*level\b/i.test(t) && !gradeText) gradeText = t.replace(/^grade\s*level\s*:?\s*/i, '') || next();
      if (hdr < 0 && /^lrn$/i.test(t)) { hdr = r; cL = c; }
    }
    if (hdr === r) {
      for (c = 0; c < row.length; c++) {
        t = String(row[c]).replace(/\s+/g, ' ').trim();
        if (cN < 0 && /name/i.test(t)) cN = c;
        if (cS < 0 && /^(sex|gender)/i.test(t)) cS = c;
        if (cB < 0 && /birth/i.test(t)) cB = c;
      }
    }
  }
  if (hdr < 0 || cN < 0) return null;
  var rows = [], bad = [];
  for (r = hdr + 1; r < A.length; r++) {
    row = A[r];
    var lrn = '';
    for (c = Math.max(0, cL - 1); c < cN; c++) { var d = sf1Digits(row[c]); if (d.length >= 10 && d.length <= 13) { lrn = d; break; } }
    var rawName = String(row[cN] || '');
    if (/combined/i.test(rawName)) break; // dulo ng listahan sa LIS SF1
    var nm = sf1ParseName(rawName);
    if (!lrn && !nm) continue;
    if (!nm || /total|male|female|===/i.test(rawName)) continue;
    if (!lrn) { if (rawName.indexOf(',') > -1) bad.push({row: r + 1, name: nm.name, why: 'walang LRN'}); continue; }
    if (lrn.length !== 12) { bad.push({row: r + 1, name: nm.name, lrn: lrn, why: 'hindi 12 digit ang LRN'}); continue; }
    var sx = cS > -1 ? String(row[cS]).trim().toUpperCase() : '';
    nm.lrn = lrn;
    nm.gender = /^M/.test(sx) ? 'Male' : /^F/.test(sx) ? 'Female' : '';
    nm.birthdate = cB > -1 ? sf1Date(row[cB]) : '';
    rows.push(nm);
  }
  return {sheet: name, sectionText: secText, gradeText: gradeText, rows: rows, bad: bad};
}

// Hulaan ang section sa portal mula sa nakasulat sa SF1
function sf1GuessSection(text, grade, list) {
  var secs = list || getSections().map(function(s) { return typeof s === 'object' ? s.name : s; });
  var w = String(text || '').toUpperCase().replace(/[^A-Z0-9Ñ ]/g, ' ').split(/\s+/).filter(function(x) { return x.length > 2 && !/^(GRADE|SECTION)$/.test(x); });
  if (!w.length) return '';
  var best = '', bs = 0;
  secs.forEach(function(s) {
    var u = s.toUpperCase(), sc = 0;
    w.forEach(function(x) { if (u.indexOf(x) > -1) sc++; });
    var g = String(grade || '').match(/\d+/);
    if (g && new RegExp('\\b' + g[0] + '\\b').test(u)) sc += 0.5;
    if (sc > bs) { bs = sc; best = s; }
  });
  return bs >= 1 ? best : '';
}

// ---------- Modal ng import ----------
function openSF1Import() {
  opM('📥 Import SF1 (Masterlist)',
    '<p style="font-size:13px;color:var(--g5);margin-bottom:12px;line-height:1.6">Piliin ang SF1 Excel file (.xlsx / .xlsm). Babasahin ang <b>LRN, Name, Sex at Birthdate</b>. Kung maraming sheet (isang section bawat sheet), babasahin lahat. <b>Walang mabubura</b> sa kasalukuyang listahan; may preview muna bago i-save.</p>' +
    '<input type="file" id="sf1File" accept=".xlsx,.xlsm,.xls" onchange="sf1Read(this)" style="margin-bottom:12px">' +
    '<div id="sf1Prev"></div>');
}

function sf1Read(inp) {
  var f = inp.files && inp.files[0]; if (!f) return;
  var box = document.getElementById('sf1Prev');
  box.innerHTML = '<p style="color:var(--g5)">Binabasa…</p>';
  sf1LoadXlsx().then(function() { return f.arrayBuffer(); }).then(function(buf) {
    var wb = XLSX.read(buf, {type: 'array'});
    var blocks = [];
    wb.SheetNames.forEach(function(n) { var b = sf1ParseSheet(n, wb.Sheets[n]); if (b && (b.rows.length || b.bad.length)) blocks.push(b); });
    if (!blocks.length) { box.innerHTML = '<p style="color:#b91c1c">Walang nakitang listahan. Siguraduhing may header na <b>LRN</b> at <b>NAME</b> ang sheet.</p>'; return; }
    blocks.forEach(function(b) { b.section = sf1GuessSection(b.sectionText || b.sheet, b.gradeText); });
    _sf1Parsed = blocks;
    sf1RenderPreview();
  }).catch(function(e) { box.innerHTML = '<p style="color:#b91c1c">Hindi nabasa ang file: ' + sf1Esc(e.message || e) + '</p>'; });
}

function sf1RenderPreview() {
  var box = document.getElementById('sf1Prev'); if (!box || !_sf1Parsed) return;
  var secs = getSections().map(function(s) { return typeof s === 'object' ? s.name : s; });
  var html = '';
  _sf1Parsed.forEach(function(b, i) {
    var byLrn = {}; S.forEach(function(s) { byLrn[s.lrn] = s; });
    var seen = {}, dups = [], nNew = 0, nUpd = 0, nMove = 0;
    b.rows.forEach(function(r) {
      if (seen[r.lrn]) dups.push(r.lrn); seen[r.lrn] = 1;
      var ex = byLrn[r.lrn];
      if (!ex) nNew++; else { nUpd++; if (b.section && ex.grade && ex.grade !== b.section && ex.grade !== 'TBA') nMove++; }
    });
    var missing = b.section ? S.filter(function(s) { return s.grade === b.section && !seen[s.lrn]; }) : [];
    html += '<div style="border:1px solid var(--g2,#e5e7eb);border-radius:10px;padding:12px;margin-bottom:12px">' +
      '<div style="font-weight:700;margin-bottom:6px">Sheet: ' + sf1Esc(b.sheet) + (b.sectionText ? ' <span style="font-weight:400;color:var(--g5)">· Section sa SF1: ' + sf1Esc(b.sectionText) + '</span>' : '') + '</div>' +
      '<div class="fg"><label>I-save sa section</label><select onchange="_sf1Parsed[' + i + '].section=this.value;sf1RenderPreview()"><option value="">— Piliin ang section —</option>' +
      secs.map(function(s) { return '<option' + (s === b.section ? ' selected' : '') + '>' + sf1Esc(s) + '</option>'; }).join('') + '</select></div>' +
      '<div style="font-size:13px;line-height:1.8">' +
      '✅ <b>' + b.rows.length + '</b> learner ang nabasa · 🆕 <b>' + nNew + '</b> bago · 🔄 <b>' + nUpd + '</b> nasa listahan na (itatama ang pangalan/section)' +
      (nMove ? '<br>↪️ ' + nMove + ' ang ililipat ng section mula sa dati' : '') +
      (b.bad.length ? '<br><span style="color:#b91c1c">⛔ ' + b.bad.length + ' row ang hindi isasama: ' + b.bad.slice(0, 5).map(function(x) { return sf1Esc(x.name) + ' (' + x.why + (x.lrn ? ': ' + x.lrn : '') + ')'; }).join('; ') + (b.bad.length > 5 ? '…' : '') + '</span>' : '') +
      (dups.length ? '<br><span style="color:#b91c1c">⛔ Dobleng LRN sa file: ' + dups.join(', ') + '</span>' : '') +
      (missing.length ? '<br><span style="color:#b45309">⚠️ ' + missing.length + ' student sa section na ito ang <b>wala sa SF1</b> (baka mali ang LRN sa sign-up): ' + missing.slice(0, 8).map(function(s) { return sf1Esc(s.name) + ' ' + s.lrn + sf1Hint(s, b); }).join('; ') + (missing.length > 8 ? '…' : '') + '. Hindi sila buburahin.</span>' : '') +
      '</div>' +
      '<details style="margin-top:6px"><summary style="cursor:pointer;font-size:12.5px;color:var(--g5)">Tingnan ang listahan</summary><div style="max-height:220px;overflow:auto;font-size:12px;margin-top:6px"><table style="width:100%"><tr><th>LRN</th><th>Pangalan</th><th>Sex</th><th>Birthdate</th></tr>' +
      b.rows.map(function(r) { return '<tr><td style="font-family:monospace">' + r.lrn + '</td><td>' + sf1Esc(r.last + ', ' + r.first + (r.ext ? ' ' + r.ext : '') + (r.mid ? ' ' + r.mid : '')) + '</td><td>' + (r.gender ? r.gender.charAt(0) : '') + '</td><td>' + (r.birthdate || '') + '</td></tr>'; }).join('') +
      '</table></div></details></div>';
  });
  var ready = _sf1Parsed.every(function(b) { return b.section || !b.rows.length; });
  html += '<div style="display:flex;gap:10px"><button class="btn btn-p" id="sf1SaveBtn" ' + (ready ? '' : 'disabled style="opacity:.5"') + ' onclick="sf1Save()">💾 I-save sa Students</button><button class="btn btn-s" onclick="clM()">Cancel</button></div>' +
    (ready ? '' : '<p style="font-size:12px;color:#b91c1c;margin-top:6px">Pumili muna ng section para sa bawat sheet.</p>');
  box.innerHTML = html;
}

// Para sa student na wala sa SF1: hanapin ang kahawig sa file (LRN o pangalan)
function sf1Hint(st, b) {
  var all = b.rows.map(function(r) { return {name: r.name, lrn: r.lrn}; }).concat(b.bad.map(function(r) { return {name: r.name, lrn: r.lrn || '', bad: r.why}; }));
  var best = null, bs = 0;
  all.forEach(function(r) {
    var ld = r.lrn ? sf1Lev(String(st.lrn), r.lrn) : 99, ns = sf1NameScore(st.name, r), sc = (ld <= 2 ? 2 - ld * 0.5 : 0) + ns;
    if ((ld <= 2 || ns >= 0.67) && sc > bs) { bs = sc; best = {r: r, ld: ld, ns: ns}; }
  });
  if (!best) return ' <i>(wala ring kahawig sa SF1: itanong sa adviser)</i>';
  var r = best.r;
  if (r.bad) return ' <i>(sa SF1: ' + sf1Esc(r.name) + (r.lrn ? ' ' + r.lrn : '') + ' — ' + r.bad + ' sa SF1, kaya malamang <b>tama ang nasa portal</b>; itama ang LIS)</i>';
  return ' <i>(sa SF1: ' + sf1Esc(r.name) + ' ' + r.lrn + (best.ld <= 2 ? ' — ' + best.ld + ' digit ang iba' : ' — parehong pangalan, ibang LRN') + '; suriin kung alin ang tama)</i>';
}

// Ipasok ang mga row ng SF1 sa listahan ng students (ayon sa LRN; walang binubura)
function sf1MergeInto(cur, section, rows, now) {
  var maxId = 0, n = 0, seen = {}; cur.forEach(function(s) { if (s.id > maxId) maxId = s.id; });
  rows.forEach(function(r) {
    if (!r.lrn || seen[r.lrn]) return; seen[r.lrn] = 1; n++;
    var o = {lrn: r.lrn, name: r.name, last: r.last, first: r.first, mid: r.mid, ext: r.ext, grade: section, sf1: true, sf1At: now};
    if (r.gender) o.gender = r.gender;
    var i = cur.findIndex(function(s) { return String(s.lrn) === r.lrn; });
    if (i > -1) Object.keys(o).forEach(function(k) { cur[i][k] = o[k]; });
    else { o.id = ++maxId; o.contact = ''; o.status = 'Active'; o.gender = o.gender || ''; cur.unshift(o); }
  });
  return n;
}

// Mga SF1 na in-import ng adviser (portal_data/masterlist_<section>): kusang ipasok sa Students
var _sf1Merging = false;
function sf1MergeMasterlists() {
  if (_sf1Merging || typeof _cache === 'undefined') return Promise.resolve();
  if (typeof secIsAdmin === 'function' && !secIsAdmin()) return Promise.resolve();
  var todo = Object.keys(_cache).filter(function(k) {
    var m = _cache[k]; return k.indexOf('masterlist_') === 0 && m && m.at && m.section && Array.isArray(m.rows) && m.mergedAt !== m.at;
  });
  if (!todo.length) return Promise.resolve();
  _sf1Merging = true;
  var done = 0;
  return atomicUpdate('students', [], function(cur) {
    done = 0;
    todo.forEach(function(k) { var m = _cache[k]; done += sf1MergeInto(cur, m.section, m.rows, m.at); });
    return cur;
  }).then(function(next) {
    S = next;
    return Promise.all(todo.map(function(k) {
      var at = _cache[k].at;
      return atomicUpdate(k, {}, function(m) { if (m && m.at === at) m.mergedAt = at; return m; });
    }));
  }).then(function() {
    try { rS(); rP(); uS(); } catch (e) {}
    toast('Naipasok sa Students ang SF1 mula sa adviser (' + todo.length + ' section, ' + done + ' learner).', 'su');
  }).catch(function(e) { console.warn('sf1MergeMasterlists:', e); }).then(function() { _sf1Merging = false; });
}

function sf1Save() {
  if (!_sf1Parsed) return;
  var btn = document.getElementById('sf1SaveBtn'); if (btn) { btn.disabled = true; btn.style.opacity = '.6'; btn.textContent = 'Sine-save…'; }
  var now = new Date().toISOString(), total = 0;
  var blocks = _sf1Parsed.filter(function(b) { return b.section && b.rows.length; });
  atomicUpdate('students', [], function(cur) {
    blocks.forEach(function(b) { total += sf1MergeInto(cur, b.section, b.rows, now); });
    return cur;
  }).then(function(next) {
    S = next;
    // Birthdate -> sf9info (staff-only), para awtomatiko ang edad sa SF9
    return Promise.all(blocks.map(function(b) {
      var L = {}, n = 0;
      b.rows.forEach(function(r) { if (r.birthdate) { L[r.lrn] = {birthdate: r.birthdate}; n++; } });
      if (!n) return null;
      return db.collection('sf9info').doc(String(b.section).replace(/[\s\/]+/g, '_'))
        .set({section: b.section, learners: L}, {merge: true})
        .then(function() { try { if (window._sf9Info) delete _sf9Info[b.section]; } catch (e) {} })
        .catch(function(e) { console.warn('sf9info birthdate:', e); toast('Na-save ang listahan pero hindi ang birthdate ng ' + b.section + '.', 'er'); });
    }));
  }).then(function() {
    clM(); rS(); try { rP(); uS(); } catch (e) {}
    toast('Na-import ang ' + total + ' learner mula sa SF1.', 'su');
    _sf1Parsed = null;
  }).catch(function(e) {
    console.error(e); toast('Hindi na-save: ' + (e.code || e.message), 'er');
    if (btn) { btn.disabled = false; btn.style.opacity = ''; btn.textContent = '💾 I-save sa Students'; }
  });
}

// ---------- Pagtutugma ng sign-up sa masterlist ----------
function sf1Master() { return S.filter(function(s) { return s.sf1; }); }
function sf1ClaimedBy(lrn) {
  var a = (loadData('accounts', []) || []).find(function(x) { return x.type === 'student' && String(x.lrn) === String(lrn); });
  return a || null;
}
function sf1Lev(a, b) {
  var m = a.length, n = b.length, d = [], i, j;
  for (i = 0; i <= m; i++) { d[i] = [i]; }
  for (j = 1; j <= n; j++) d[0][j] = j;
  for (i = 1; i <= m; i++) for (j = 1; j <= n; j++) {
    d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
  }
  return d[m][n];
}
function sf1Tokens(n) { return String(n || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z\s]/g, ' ').split(/\s+/).filter(function(x) { return x.length > 1 && !/^(jr|sr|ii|iii|iv)$/.test(x); }); }
// Gaano kalapit ang pangalan sa sign-up sa pangalan sa SF1 (0..1)
function sf1NameScore(signup, rec) {
  var a = sf1Tokens(signup), b = sf1Tokens(rec.name);
  if (!a.length || !b.length) return 0;
  var hit = 0;
  a.forEach(function(t) { if (b.some(function(u) { return u === t || (t.length > 3 && sf1Lev(t, u) <= 1); })) hit++; });
  return hit / a.length;
}
// {exact, claimed, nameOk, sugg:[{rec, why}]}
function sf1Match(name, lrn, grade) {
  var M = sf1Master(); if (!M.length) return null;
  lrn = String(lrn || '').replace(/\D/g, '');
  var res = {exact: null, claimed: null, nameOk: false, sugg: []};
  var ex = M.find(function(s) { return String(s.lrn) === lrn; });
  if (ex) {
    res.exact = ex; res.claimed = sf1ClaimedBy(ex.lrn); res.nameOk = sf1NameScore(name, ex) >= 0.67;
    if (res.nameOk) return res;
  }
  M.forEach(function(s) {
    if (ex && s === ex) return;
    var ns = sf1NameScore(name, s), ld = lrn ? sf1Lev(lrn, String(s.lrn)) : 99, why = [];
    if (ld <= 1 || (ld === 2 && ns >= 0.34)) why.push('halos parehong LRN (' + ld + ' digit ang iba)');
    if (ns >= 0.67) why.push('parehong pangalan');
    if (!why.length) return;
    if (ld > 2 && ns < 1 && !(grade && s.grade === grade)) return; // pangalan lang at hindi buo: kailangang parehong section
    if (sf1ClaimedBy(s.lrn)) return;
    res.sugg.push({rec: s, why: why.join(' + '), score: (ld <= 2 ? 2 - ld * 0.3 : 0) + ns + (grade && s.grade === grade ? 0.3 : 0)});
  });
  res.sugg.sort(function(a, b) { return b.score - a.score; });
  res.sugg = res.sugg.slice(0, 4);
  return res;
}

// Maliit na tanda sa Pending table
function sf1Badge(p) {
  if (p.type !== 'Student') return '';
  var m = sf1Match(p.name, p.idnum, p.grade); if (!m) return '';
  var st = 'font-size:11px;margin-top:3px;';
  if (m.exact && m.claimed) return '<div style="' + st + 'color:#b91c1c">⛔ May account na ang LRN na ito (' + sf1Esc((m.claimed.fname || '') + ' ' + (m.claimed.lname || '')) + ')</div>';
  if (m.exact && m.nameOk) return '<div style="' + st + 'color:#15803d">✅ Tugma sa SF1: ' + sf1Esc(m.exact.name) + ' · ' + sf1Esc(m.exact.grade) + '</div>';
  if (m.exact) return '<div style="' + st + 'color:#b45309">⚠️ Nasa SF1 ang LRN pero iba ang pangalan: ' + sf1Esc(m.exact.name) + '</div>';
  if (m.sugg.length) return '<div style="' + st + 'color:#b45309">⚠️ Wala sa SF1 ang LRN. Baka si: ' + sf1Esc(m.sugg[0].rec.name) + ' (' + m.sugg[0].rec.lrn + ')</div>';
  return '<div style="' + st + 'color:#6b7280">• Wala sa SF1 masterlist</div>';
}

// Modal ng pag-approve ng estudyante (may pagtutugma sa SF1)
var _sf1ApvId = 0;
function sf1ApvStudent(p) {
  _sf1ApvId = p.id;
  var secs = getSections().map(function(s) { return typeof s === 'object' ? s.name : s; });
  opM('Approve Student: ' + sf1Esc(p.name),
    '<div style="font-size:12.5px;color:var(--g5);margin-bottom:10px">Sa sign-up: <b>' + sf1Esc(p.name) + '</b> · LRN <span style="font-family:monospace">' + sf1Esc(p.idnum) + '</span>' + (p.grade ? ' · ' + sf1Esc(p.grade) : '') + '</div>' +
    '<div id="sf1MatchBox"></div>' +
    '<div class="fg"><label>LRN</label><input id="apvLrn" value="' + sf1Esc(p.idnum) + '" oninput="sf1ApvRefresh(' + p.id + ')"></div>' +
    '<div class="fg"><label>Pangalan</label><input id="apvName" value="' + sf1Esc(p.name) + '"></div>' +
    '<div class="fg-row"><div class="fg"><label>Grade Level &amp; Section</label><select id="apvGrade">' +
    secs.map(function(s) { return '<option' + (p.grade === s ? ' selected' : '') + '>' + sf1Esc(s) + '</option>'; }).join('') +
    '</select></div><div class="fg"><label>Status</label><select id="apvStatus"><option>Active</option><option>Inactive</option></select></div></div>' +
    '<div style="display:flex;gap:10px;margin-top:18px"><button class="btn btn-p" onclick="sf1ConfirmApv(' + p.id + ')">&#10003; Approve</button><button class="btn btn-s" onclick="clM()">Cancel</button></div>');
  sf1ApvRefresh(p.id, true);
}

function sf1ApvRefresh(id, first) {
  var p = P.find(function(x) { return x.id === id; }); if (!p) return;
  var box = document.getElementById('sf1MatchBox'); if (!box) return;
  var lrn = document.getElementById('apvLrn').value.replace(/\D/g, '');
  var m = sf1Match(p.name, lrn, p.grade);
  if (!m) { box.innerHTML = '<div style="font-size:12px;color:var(--g5);margin-bottom:10px">Wala pang SF1 masterlist. (Admin › Students › 📥 Import SF1)</div>'; return; }
  var card = function(bg, bd, html) { return '<div style="background:' + bg + ';border:1px solid ' + bd + ';border-radius:10px;padding:10px 12px;margin-bottom:12px;font-size:13px;line-height:1.6">' + html + '</div>'; };
  var h = '';
  if (m.exact && m.claimed) h = card('#fef2f2', '#fecaca', '⛔ <b>May account na ang LRN na ito</b> (' + sf1Esc((m.claimed.fname || '') + ' ' + (m.claimed.lname || '')) + '). Huwag i-approve maliban kung sigurado; baka ibang estudyante ang nag-sign-up.');
  else if (m.exact && m.nameOk) {
    h = card('#f0fdf4', '#bbf7d0', '✅ <b>Tugma sa SF1:</b> ' + sf1Esc(m.exact.name) + ' · ' + sf1Esc(m.exact.grade) + '<br><span style="font-size:12px;color:var(--g5)">Gagamitin ang opisyal na pangalan at section mula sa SF1.</span>');
    sf1Fill(m.exact);
  } else if (m.exact) h = card('#fffbeb', '#fde68a', '⚠️ <b>Nasa SF1 ang LRN pero iba ang pangalan:</b> ' + sf1Esc(m.exact.name) + ' · ' + sf1Esc(m.exact.grade) + '<br><span style="font-size:12px">Baka ibang estudyante ang LRN na ito. Suriin muna.</span> <button class="btn btn-s btn-sm" onclick="sf1Fill(\'' + m.exact.lrn + '\')">Gamitin pa rin ito</button>');
  else h = card('#fffbeb', '#fde68a', '⚠️ <b>Wala sa SF1 ang LRN na ito.</b>' + (m.sugg.length ? ' Baka isa sa mga ito:' : ' Walang kahawig sa masterlist. Itanong sa adviser bago i-approve.'));
  if (m.sugg.length && !(m.exact && m.nameOk)) {
    h += m.sugg.map(function(x) {
      return '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;border:1px dashed #d1d5db;border-radius:8px;padding:8px 10px;margin:-4px 0 12px;font-size:12.5px"><div><b>' + sf1Esc(x.rec.name) + '</b> · <span style="font-family:monospace">' + x.rec.lrn + '</span> · ' + sf1Esc(x.rec.grade) + '<br><span style="color:var(--g5)">' + x.why + '</span></div>' +
        '<button class="btn btn-p btn-sm" onclick="sf1Fill(\'' + x.rec.lrn + '\')">Itama at gamitin</button></div>';
    }).join('');
  }
  box.innerHTML = h;
}

function sf1Fill(recOrLrn) {
  var rec = typeof recOrLrn === 'object' ? recOrLrn : S.find(function(s) { return String(s.lrn) === String(recOrLrn); });
  if (!rec) return;
  var l = document.getElementById('apvLrn'), n = document.getElementById('apvName'), g = document.getElementById('apvGrade');
  var changed = l.value !== rec.lrn;
  l.value = rec.lrn; n.value = rec.name;
  if (g && rec.grade) { if (![].some.call(g.options, function(o) { return o.value === rec.grade; })) g.add(new Option(rec.grade, rec.grade)); g.value = rec.grade; }
  if (changed && _sf1ApvId) sf1ApvRefresh(_sf1ApvId);
}

// Ginagawa ang pag-approve; ginagamit din ng Approve All
function sf1DoApprove(p, lrn, name, grade, status) {
  var rec = S.find(function(s) { return String(s.lrn) === String(lrn); });
  var ov = {lrn: lrn, grade: grade};
  if (rec && rec.sf1) {
    rec.contact = p.email || rec.contact || ''; rec.status = status || 'Active'; rec.grade = grade || rec.grade;
    if (!rec.gender && p.gender) rec.gender = p.gender;
    ov.fname = rec.first || ''; ov.lname = [rec.last, rec.ext].filter(Boolean).join(' '); ov.mname = rec.mid || '';
    if (!ov.fname) { var sp = splitName(rec.name); ov.fname = sp.firstName; ov.lname = sp.lastName; }
  } else {
    var nr = {id: getNextId(S), lrn: lrn, name: name || p.name, grade: grade, gender: p.gender || '', contact: p.email, status: status || 'Active'};
    var pa = p.account || {};
    if ((!name || name === p.name) && pa.fname) { nr.first = pa.fname; nr.mid = pa.mname || ''; nr.last = pa.last || pa.lname || ''; nr.ext = pa.ext || ''; }
    S.unshift(nr);
    if (name && name !== p.name) { var sp2 = splitName(name); ov.fname = sp2.firstName; ov.lname = sp2.lastName; }
  }
  return activatePending(p, ov);
}

function sf1ConfirmApv(id) {
  var p = P.find(function(x) { return x.id === id; }); if (!p) return;
  var lrn = document.getElementById('apvLrn').value.replace(/\D/g, '');
  var name = document.getElementById('apvName').value.trim() || p.name;
  var grade = document.getElementById('apvGrade').value || 'TBA';
  var status = document.getElementById('apvStatus').value;
  if (lrn.length !== 12 && !confirm('Ang LRN "' + lrn + '" ay hindi 12 digit. Ituloy pa rin?')) return;
  var rec = S.find(function(s) { return String(s.lrn) === lrn; });
  var claimed = sf1ClaimedBy(lrn);
  if (claimed) { toast('Hindi ma-approve: may account na ang LRN ' + lrn + ' (' + (claimed.fname || '') + ' ' + (claimed.lname || '') + ').', 'er'); return; }
  if (rec && !rec.sf1) { toast('Hindi ma-approve: nasa Students Directory na ang LRN "' + lrn + '". Burahin muna ang luma kung re-enroll ito.', 'er'); return; }
  if (rec && rec.sf1 && sf1NameScore(p.name, rec) < 0.67 && !confirm('Magkaiba ang pangalan sa sign-up (' + p.name + ') at sa SF1 (' + rec.name + ').\n\nSigurado ka bang iisang estudyante ito?')) return;
  if (!rec && !confirmNotDup(findDupStudent(name, lrn), 'Student')) return;
  if (lrn !== String(p.idnum)) p.idnum = lrn;
  sf1DoApprove(p, lrn, name, grade, status);
  saveData('students', S);
  P = P.filter(function(x) { return x.id !== id; });
  syncPending(P);
  clM(); rS(); rP(); uS();
  toast(name + ' approved!' + (rec && rec.sf1 ? ' (tugma sa SF1)' : ''), 'su');
}
