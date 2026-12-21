// =====================================================================
// UPLOAD ECR (Excel) papunta sa e-Class Record ng portal
//  - Binabasa ang sheet ng term na bukas (hal. "TERM 3") ng opisyal na ECR template.
//  - Hinahanap ang row na "HIGHEST POSSIBLE SCORE", ang mga column (1..n, Total, PS, WS),
//    ang pangkat (WRITTEN / PERFORMANCE / EXAMINATIONS) at ang domain (COGNITIVE / AFFECTIVE / BEHAVIORAL).
//  - Itinutugma ang pangalan ng learner sa listahan ng section; may preview bago ilagay.
//  Kailangan: ecr.js, at sf1LoadXlsx (admin-sf1.js) para sa pagbasa ng Excel.
// =====================================================================

function ecriTokens(n) {
  return String(n || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z\s]/g, ' ')
    .split(/\s+/).filter(function(x) { return x.length > 1 && !/^(jr|sr|ii|iii|iv)$/.test(x); });
}
function ecriScore(a, b) {
  var A = ecriTokens(a), B = ecriTokens(b); if (!A.length || !B.length) return 0;
  var hit = 0; A.forEach(function(t) { if (B.indexOf(t) > -1) hit++; });
  return hit / Math.max(A.length, Math.min(B.length, A.length + 1));
}

function openECRUpload() {
  if (!_ecr || _ecr.lock) return;
  var inp = document.createElement('input'); inp.type = 'file'; inp.accept = '.xlsx,.xlsm,.xls';
  inp.onchange = function() { var f = inp.files && inp.files[0]; if (f) ecriRead(f); };
  inp.click();
}

function ecriRead(file) {
  toast('Binabasa ang ECR…', 'su');
  sf1LoadXlsx().then(function() { return file.arrayBuffer(); }).then(function(buf) {
    var wb = XLSX.read(buf, {type: 'array'});
    var tn = _ecr.term.replace(/\D/g, '');
    var words = {1: 'FIRST', 2: 'SECOND', 3: 'THIRD'}[tn];
    var name = wb.SheetNames.find(function(n) { return new RegExp('TERM\\s*' + tn + '\\b', 'i').test(n); }) ||
               wb.SheetNames.find(function(n) { return new RegExp(words + '\\s*TERM', 'i').test(n); });
    if (!name) throw new Error('Walang sheet na "TERM ' + tn + '" sa file.');
    var res = ecriParse(XLSX.utils.sheet_to_json(wb.Sheets[name], {header: 1, raw: true, defval: ''}));
    res.sheet = name;
    ecriPreview(res);
  }).catch(function(e) { console.error(e); toast('Hindi mabasa ang ECR: ' + (e.message || e), 'er'); });
}

function ecriParse(A) {
  var txt = function(v) { return String(v == null ? '' : v).replace(/\s+/g, ' ').trim(); };
  var hr = -1, nameCol = -1;
  for (var r = 0; r < Math.min(A.length, 60) && hr < 0; r++) for (var c = 0; c < A[r].length; c++) if (/^highest possible score$/i.test(txt(A[r][c]))) { hr = r; nameCol = c; break; }
  if (hr < 0) throw new Error('Walang "HIGHEST POSSIBLE SCORE" sa sheet. ECR template ba ito?');
  var lab = A[hr - 1] || [];
  var findUp = function(c, re) { for (var r = hr - 1; r >= Math.max(0, hr - 6); r--) { for (var k = c; k >= 0; k--) { var t = txt((A[r] || [])[k]); if (t && re.test(t)) return t; if (t && k < c && r === hr - 1) break; } } return ''; };
  var leftText = function(row, c) { for (var k = c; k >= 0; k--) { var t = txt((A[row] || [])[k]); if (t) return t; } return ''; };
  var grpRow = -1, domRow = -1;
  for (var r2 = hr - 1; r2 >= Math.max(0, hr - 6); r2--) {
    var line = (A[r2] || []).map(txt).join(' | ');
    if (grpRow < 0 && /written|performance/i.test(line)) grpRow = r2;
    if (domRow < 0 && /domain/i.test(line)) domRow = r2;
  }
  // Mga part: sunod-sunod na numerong label hanggang "Total"
  var parts = [], cur = null, ex = {};
  for (var c2 = 0; c2 < lab.length; c2++) {
    var t = txt(lab[c2]);
    if (/^\d+$/.test(t)) {
      if (!cur) cur = {cols: [], grp: grpRow > -1 ? leftText(grpRow, c2) : '', dom: domRow > -1 ? leftText(domRow, c2) : ''};
      cur.cols.push(c2);
    } else if (/^total$/i.test(t)) { if (cur) parts.push(cur); cur = null; }
    else if (/^(st1|st2|te)$/i.test(t)) ex[t.toLowerCase()] = c2;
    else if (/^(qa|quarterly assessment)$/i.test(t)) ex.te = c2;
  }
  parts.forEach(function(p) {
    p.kind = /perform|product/i.test(p.grp) ? 'pt' : 'ww';
    p.domain = /cognitive/i.test(p.dom) ? 'Cognitive' : /affective/i.test(p.dom) ? 'Affective' : /behavio/i.test(p.dom) ? 'Behavioral' : '';
  });
  var num = function(v) { if (v === '' || v === null || v === undefined) return null; var n = Number(v); return isFinite(n) ? n : null; };
  var hps = {parts: parts.map(function(p) { return p.cols.map(function(c) { return num(A[hr][c]); }); }), ex: {}};
  Object.keys(ex).forEach(function(k) { hps.ex[k] = num(A[hr][ex[k]]); });
  // Mga learner: bawat row pagkatapos ng HPS na may pangalan (hindi MALE/FEMALE)
  var rows = [];
  for (var r3 = hr + 1; r3 < A.length; r3++) {
    var row = A[r3] || [], nm = '';
    for (var k2 = 0; k2 < Math.min(row.length, (parts[0] ? parts[0].cols[0] : 6)); k2++) { var tt = txt(row[k2]); if (tt && !/^\d+$/.test(tt) && tt.length > nm.length) nm = tt; }
    if (!nm || /^(male|female|learners'? names?)$/i.test(nm)) continue;
    var sc = {parts: parts.map(function(p) { return p.cols.map(function(c) { return num(row[c]); }); }), ex: {}}, any = false;
    sc.parts.forEach(function(a) { a.forEach(function(v) { if (v !== null) any = true; }); });
    Object.keys(ex).forEach(function(k) { sc.ex[k] = num(row[ex[k]]); if (sc.ex[k] !== null) any = true; });
    rows.push({name: nm, sc: sc, any: any});
  }
  return {parts: parts, ex: ex, hps: hps, rows: rows, gmrc: parts.some(function(p) { return p.domain; })};
}

var _ecri = null;
function ecriPreview(res) {
  // Itugma ang mga part ng file sa mga part ng uri sa portal
  if (res.gmrc && _ecr.doc.type !== 'gmrc') { _ecr.doc.type = 'gmrc'; ecrEnsure(_ecr.doc); ecrRenderCtl(); }
  var sp = ecrSpec(_ecr.doc), map = [], err = '';
  ['ww', 'pt'].forEach(function(kind) {
    var mine = sp.parts.filter(function(p) { return (p.grp.indexOf('Written') === 0 ? 'ww' : 'pt') === kind; });
    var theirs = res.parts.filter(function(p) { return p.kind === kind; });
    if (mine.length !== theirs.length) { err += (kind === 'ww' ? 'Written Works' : 'Performance Tasks') + ': ' + theirs.length + ' bahagi sa file, ' + mine.length + ' sa portal. '; return; }
    mine.forEach(function(p, i) { map.push({k: p.k, src: res.parts.indexOf(theirs[i]), label: (kind === 'ww' ? 'WW' : 'PT') + (p.label ? ' ' + p.label : ''), n: theirs[i].cols.length}); });
  });
  if (err) { toast('Hindi tugma ang ayos ng ECR: ' + err + 'Piliin ang tamang "Uri ng subject" at subukan ulit.', 'er'); return; }
  // Itugma ang mga learner
  var used = {}, matched = [], unmatched = [];
  res.rows.forEach(function(r) {
    var best = null, bs = 0;
    _ecr.learners.forEach(function(L) { if (used[L.lrn]) return; var s = ecriScore(r.name, L.name); if (s > bs) { bs = s; best = L; } });
    if (best && bs >= 0.67) { used[best.lrn] = 1; matched.push({r: r, L: best, s: bs}); } else if (r.any) unmatched.push(r);
  });
  var noFile = _ecr.learners.filter(function(L) { return !used[L.lrn]; });
  _ecri = {res: res, map: map, matched: matched};
  var box = document.createElement('div'); box.id = 'ecriOv';
  box.style.cssText = 'position:fixed;inset:0;background:rgba(15,23,42,.55);z-index:10060;display:flex;align-items:center;justify-content:center;padding:14px';
  var esc = ecrEsc;
  box.innerHTML = '<div style="background:#fff;border-radius:14px;max-width:640px;width:100%;max-height:90vh;overflow:auto;padding:18px 20px">' +
    '<div style="font-size:16px;font-weight:700;color:#1B2A4A;margin-bottom:6px">&#128229; Upload ECR &mdash; ' + esc(res.sheet) + '</div>' +
    '<div style="font-size:13px;line-height:1.8">' +
    '<div><b>Mga bahagi na nabasa:</b> ' + map.map(function(m) { return esc(m.label) + ' (' + m.n + ' column)'; }).join(' · ') +
    (Object.keys(res.ex).length ? ' · EX: ' + Object.keys(res.ex).map(function(k) { return k.toUpperCase(); }).join(', ') : '') + '</div>' +
    '<div>&#9989; <b>' + matched.length + '</b> learner ang natugma sa section</div>' +
    (unmatched.length ? '<div style="color:#b91c1c">&#9940; ' + unmatched.length + ' pangalan sa file ang hindi nahanap sa section (hindi isasama): ' + unmatched.slice(0, 8).map(function(r) { return esc(r.name); }).join('; ') + (unmatched.length > 8 ? '…' : '') + '</div>' : '') +
    (noFile.length ? '<div style="color:#b45309">&#9888;&#65039; ' + noFile.length + ' learner sa section ang wala sa file: ' + noFile.slice(0, 8).map(function(L) { return esc(L.name); }).join('; ') + (noFile.length > 8 ? '…' : '') + '</div>' : '') +
    '<div style="color:#475569;font-size:12px;margin-top:4px">Papalitan ng laman ng file ang HPS at mga score sa class record ng ' + esc(_ecr.term.replace('_', ' ')) + ' para sa mga natugmang learner. Hindi pa ito ise-save o ipo-post; suriin muna, saka i-click ang I-save at I-post.</div>' +
    '<details style="margin-top:6px"><summary style="cursor:pointer;font-size:12.5px">Tingnan ang pagtutugma ng pangalan</summary><div style="font-size:12px;max-height:200px;overflow:auto">' +
    matched.map(function(m) { return esc(m.r.name) + ' &rarr; <b>' + esc(m.L.name) + '</b>' + (m.s < 1 ? ' <span style="color:#b45309">(' + Math.round(m.s * 100) + '%)</span>' : ''); }).join('<br>') + '</div></details>' +
    '</div><div style="display:flex;gap:10px;margin-top:14px"><button onclick="ecriApply()" style="flex:1;padding:10px;background:#6B21A8;color:#fff;border:none;border-radius:8px;font-weight:600;cursor:pointer">Ilagay sa class record</button>' +
    '<button onclick="document.getElementById(\'ecriOv\').remove()" style="padding:10px 18px;background:#F1F5F9;border:1px solid #CBD5E1;border-radius:8px;cursor:pointer">Cancel</button></div></div>';
  document.body.appendChild(box);
}

function ecriApply() {
  if (!_ecri || !_ecr) return;
  var d = _ecr.doc, res = _ecri.res;
  _ecri.map.forEach(function(m) { d.hps[m.k] = res.hps.parts[m.src].slice(); });
  ['st1', 'st2', 'te'].forEach(function(k) { if (k in res.hps.ex) d.hps[k] = res.hps.ex[k]; });
  _ecri.matched.forEach(function(x) {
    var s = d.scores[x.L.lrn] = {};
    _ecri.map.forEach(function(m) { s[m.k] = x.r.sc.parts[m.src].slice(); });
    ['st1', 'st2', 'te'].forEach(function(k) { if (k in x.r.sc.ex) s[k] = x.r.sc.ex[k]; });
  });
  _ecr.dirty = true;
  document.getElementById('ecriOv').remove();
  ecrRender();
  toast('Nailagay ang ' + _ecri.matched.length + ' learner mula sa ECR. Suriin, saka I-save at I-post.', 'su');
  _ecri = null;
}
