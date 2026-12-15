// =====================================================================
// IMPORT SF1 NG ADVISER (teacher portal)
//  - Para sa section na pinili sa SF9 (advisory section ng teacher).
//  - Sine-save sa portal_data/masterlist_<section> (staff lang ang
//    nakakabasa); kusang ipinapasok ng admin page sa Students.
//  - Birthdate -> sf9info/<section> para sa Edad sa SF9.
//  Kailangan: admin-sf1.js (pagbasa ng file at pagtutugma).
// =====================================================================
var _tsf1 = null;

function sf1MlKey(cls) { return 'masterlist_' + String(cls).replace(/[\s\/]+/g, '_'); }
function sf1MlRows(cls) { var m = loadData(sf1MlKey(cls), null); return (m && Array.isArray(m.rows)) ? m.rows : []; }
function sf1MlFind(cls, lrn) { return sf1MlRows(cls).find(function(r) { return String(r.lrn) === String(lrn); }) || null; }

function tsf1Allowed(cls) {
  var secs = (typeof curUser !== 'undefined' && curUser && curUser.sections) || null;
  return !secs || secs.indexOf(cls) > -1;
}

function openTeacherSF1(cls) {
  cls = cls || (document.getElementById('gradeClass') || {}).value;
  if (!cls) { toast('Pumili muna ng section.', 'er'); return; }
  if (!tsf1Allowed(cls)) { toast('Ang advisory section mo lang ang puwedeng i-import.', 'er'); return; }
  var old = document.getElementById('tsf1Ov'); if (old) old.remove();
  var m = loadData(sf1MlKey(cls), null);
  var ov = document.createElement('div');
  ov.id = 'tsf1Ov';
  ov.style.cssText = 'position:fixed;inset:0;background:rgba(15,23,42,.55);z-index:10050;display:flex;align-items:center;justify-content:center;padding:14px';
  ov.innerHTML = '<div style="background:#fff;border-radius:14px;max-width:620px;width:100%;max-height:92vh;overflow:auto;padding:20px;box-shadow:0 20px 50px rgba(0,0,0,.3)">' +
    '<div style="font-size:16px;font-weight:700;color:#1B2A4A;margin-bottom:4px">&#128229; Import SF1 &mdash; ' + sf1Esc(cls) + '</div>' +
    '<div style="font-size:12.5px;color:#555;line-height:1.6;margin-bottom:10px">I-download ang SF1 ng section mo sa LIS at piliin dito (.xls / .xlsx). Babasahin ang <b>LRN, pangalan (kasama ang middle name), sex at birthdate</b>. Gagamitin ito sa SF9 (pangalan at edad) at sa pag-approve ng sign-up ng mga estudyante.' +
    (m && m.at ? '<br><span style="color:#166534">Huling import: ' + sf1Esc(String(m.at).slice(0, 10)) + (m.by ? ' ni ' + sf1Esc(m.by) : '') + ' (' + (m.rows || []).length + ' learner). Puwedeng i-import ulit.</span>' : '') + '</div>' +
    '<input type="file" id="tsf1File" accept=".xls,.xlsx,.xlsm" style="margin-bottom:10px">' +
    '<div id="tsf1Prev"></div>' +
    '<div style="display:flex;gap:10px;margin-top:12px"><button id="tsf1Save" disabled style="flex:1;padding:11px;background:#6B21A8;color:#fff;border:none;border-radius:8px;font-size:14px;font-weight:600;cursor:pointer;opacity:.5">&#128190; I-save</button>' +
    '<button onclick="document.getElementById(\'tsf1Ov\').remove()" style="flex:0 0 110px;padding:11px;background:#F0F2F8;color:#1B2A4A;border:1px solid #D0D4E8;border-radius:8px;font-size:14px;font-weight:600;cursor:pointer">Cancel</button></div></div>';
  document.body.appendChild(ov);
  document.getElementById('tsf1File').onchange = function() { tsf1Read(this, cls); };
  document.getElementById('tsf1Save').onclick = function() { tsf1Save(cls); };
}

function tsf1Read(inp, cls) {
  var f = inp.files && inp.files[0]; if (!f) return;
  var box = document.getElementById('tsf1Prev'), btn = document.getElementById('tsf1Save');
  btn.disabled = true; btn.style.opacity = '.5';
  box.innerHTML = '<p style="color:#666">Binabasa…</p>';
  sf1LoadXlsx().then(function() { return f.arrayBuffer(); }).then(function(buf) {
    var wb = XLSX.read(buf, {type: 'array'}), blocks = [];
    wb.SheetNames.forEach(function(n) { var b = sf1ParseSheet(n, wb.Sheets[n]); if (b && (b.rows.length || b.bad.length)) blocks.push(b); });
    if (!blocks.length) { box.innerHTML = '<p style="color:#b91c1c">Walang nakitang listahan. Siguraduhing SF1 ito (may header na LRN at NAME).</p>'; return; }
    // Kung maraming sheet, piliin ang tugma sa section na ito
    var b = blocks.find(function(x) { return sf1GuessSection(x.sectionText || x.sheet, x.gradeText, [cls]) === cls; }) || blocks[0];
    var sure = sf1GuessSection(b.sectionText || b.sheet, b.gradeText, [cls]) === cls;
    _tsf1 = b;
    // Ihambing sa mga learner na kasalukuyang nasa section (Students + grade records)
    var cur = {};
    (loadData('students', []) || []).forEach(function(s) { if (s.grade === cls) cur[s.lrn] = s.name; });
    ['Term_1', 'Term_2', 'Term_3'].forEach(function(t) { var g = loadData(getGradeKey(cls, t), {}) || {}; Object.keys(g).forEach(function(l) { if (!cur[l]) cur[l] = (g[l] && g[l].name) || l; }); });
    var inFile = {}; b.rows.forEach(function(r) { inFile[r.lrn] = 1; });
    var missing = Object.keys(cur).filter(function(l) { return !inFile[l]; });
    var fresh = b.rows.filter(function(r) { return !cur[r.lrn]; });
    box.innerHTML = '<div style="border:1px solid #E0E4EF;border-radius:10px;padding:12px;font-size:13px;line-height:1.8">' +
      (sure ? '' : '<div style="color:#b91c1c;font-weight:600">⚠️ Ang section sa file ay "' + sf1Esc(b.sectionText || b.sheet) + '", hindi tugma sa ' + sf1Esc(cls) + '. Siguraduhing tamang SF1 ito.</div>') +
      '✅ <b>' + b.rows.length + '</b> learner ang nabasa' + (b.sectionText ? ' (Section sa SF1: ' + sf1Esc(b.sectionText) + ')' : '') +
      (fresh.length ? '<br>🆕 ' + fresh.length + ' ang wala pa sa portal: ' + fresh.slice(0, 6).map(function(r) { return sf1Esc(r.name); }).join('; ') + (fresh.length > 6 ? '…' : '') : '') +
      (b.bad.length ? '<br><span style="color:#b91c1c">⛔ ' + b.bad.length + ' row ang may mali sa LIS at hindi isasama: ' + b.bad.map(function(x) { return sf1Esc(x.name) + ' (' + x.why + (x.lrn ? ': ' + x.lrn : '') + ')'; }).join('; ') + '. Itama ito sa LIS.</span>' : '') +
      (missing.length ? '<br><span style="color:#b45309">⚠️ ' + missing.length + ' learner sa portal ang wala sa SF1: ' + missing.slice(0, 8).map(function(l) { return sf1Esc(cur[l]) + ' ' + l + sf1Hint({lrn: l, name: cur[l]}, b); }).join('; ') + '</span>' : '') +
      '<br><span style="color:#666;font-size:12px">Walang mabubura. Hindi rin gagalawin ang grades.</span></div>';
    if (b.rows.length) { btn.disabled = false; btn.style.opacity = ''; }
  }).catch(function(e) { box.innerHTML = '<p style="color:#b91c1c">Hindi nabasa ang file: ' + sf1Esc(e.message || e) + '</p>'; });
}

function tsf1Save(cls) {
  var b = _tsf1; if (!b || !b.rows.length) return;
  if (!tsf1Allowed(cls)) { toast('Ang advisory section mo lang ang puwedeng i-import.', 'er'); return; }
  var btn = document.getElementById('tsf1Save'); btn.disabled = true; btn.style.opacity = '.6'; btn.textContent = 'Sine-save…';
  var u = (typeof curUser !== 'undefined' && curUser) || {};
  var now = new Date().toISOString(), seen = {};
  var rows = b.rows.filter(function(r) { if (seen[r.lrn]) return false; seen[r.lrn] = 1; return true; })
    .map(function(r) { return {lrn: r.lrn, name: r.name, last: r.last, first: r.first, mid: r.mid, ext: r.ext, gender: r.gender || ''}; });
  var doc = {section: cls, rows: rows, at: now, by: ((u.fname || '') + ' ' + (u.lname || '')).trim(), file: b.sectionText || b.sheet};
  atomicUpdate(sf1MlKey(cls), {}, function() { return doc; }).then(function() {
    var L = {}, n = 0;
    b.rows.forEach(function(r) { if (r.birthdate) { L[r.lrn] = {birthdate: r.birthdate}; n++; } });
    if (!n) return;
    return db.collection('sf9info').doc(String(cls).replace(/[\s\/]+/g, '_')).set({section: cls, learners: L}, {merge: true})
      .then(function() { try { delete _sf9Info[cls]; } catch (e) {} });
  }).then(function() {
    document.getElementById('tsf1Ov').remove();
    toast('Na-import ang SF1: ' + rows.length + ' learner. Gagamitin na ito sa SF9.', 'su');
    _tsf1 = null;
  }).catch(function(e) {
    console.error(e);
    toast(e && e.code === 'permission-denied' ? 'Wala pang pahintulot sa database para dito. Sabihan ang admin na i-publish ang bagong Firestore rules.' : 'Hindi na-save: ' + (e && (e.code || e.message)), 'er');
    btn.disabled = false; btn.style.opacity = ''; btn.textContent = '💾 I-save';
  });
}
