// =====================================================================
// e-CLASS RECORD (DepEd Order No. 15, s. 2026, Annex D)
//  - Bawat subject teacher: isang class record bawat load (section + subject) bawat term.
//  - Raw scores: WW (3-5), PT (2-3), EX = ST1 30% + ST2 30% + TE 40%.
//  - PS = RS/HPS x 100; WS = PS x weight; IG = kabuuan ng WS.
//  - SY 2026-2027: Adjusted Transmutation Table (IG 70.00 = 75; pinakamababa 60).
//    Mula SY 2027-2028: zero-based (TG = IG binilog; pinakamababa 60).
//  - Grade 12 (SY 2026-2027): weights ng DO 8, s. 2015 (Section 49 ng DO 15).
//  - "I-post" = ilagay ang TG sa grade sheet (grades_<section>_<term>), gaya ng Encode Grades.
//  - Sine-save sa portal_data/cr_<section>__<subject>__<term> (staff lang ang nakakabasa).
// =====================================================================

var ECR_TYPES = {
  core:     {label: 'English, Filipino, Math, Science, AP, GMRC/VE (Grade 4–10)', ww: 20, pt: 50, ex: 30},
  skill:    {label: 'EPP/TLE, MAPEH (Grade 4–10)', ww: 20, pt: 60, ex: 20},
  shs_core: {label: 'SHS Core / Academic Electives (Strengthened SHS)', ww: 20, pt: 50, ex: 30},
  shs_asw:  {label: 'SHS Arts, Sports, Health and Wellness Electives', ww: 20, pt: 60, ex: 20},
  shs_fld:  {label: 'SHS Field Exposure, Arts Apprenticeship, Creative Production', ww: 15, pt: 70, ex: 15, teOnly: true},
  shs_res:  {label: 'SHS Research Electives, Design and Innovation', ww: 40, pt: 60, ex: 0},
  shs_tp:   {label: 'SHS TechPro Electives', ww: 15, pt: 65, ex: 20},
  shs_wi:   {label: 'SHS Work Immersion', ww: 20, pt: 80, ex: 0},
  g12_core: {label: 'Grade 12 (DO 8): Core Subjects', ww: 25, pt: 50, ex: 25},
  g12_acad: {label: 'Grade 12 (DO 8): Academic Track – iba pang subject', ww: 25, pt: 45, ex: 30},
  g12_awi:  {label: 'Grade 12 (DO 8): Academic – Work Immersion / Research / Business Enterprise / Exhibit / Performance', ww: 35, pt: 40, ex: 25},
  g12_tvl:  {label: 'Grade 12 (DO 8): TVL / Sports / Arts and Design – lahat ng subject', ww: 20, pt: 60, ex: 20},
  custom:   {label: 'Iba (sariling weights)', ww: 20, pt: 50, ex: 30}
};

// Adjusted Transmutation Table (DO 15, Annex D, Table 4): [pinakamababang IG, TG]
var ECR_TRANS = [[99.50,100],[98.32,99],[97.14,98],[95.96,97],[94.78,96],[93.60,95],[92.42,94],[91.24,93],[90.06,92],[88.88,91],
  [87.70,90],[86.52,89],[85.34,88],[84.16,87],[82.98,86],[81.80,85],[80.62,84],[79.44,83],[78.26,82],[77.08,81],[75.90,80],
  [74.72,79],[73.54,78],[72.36,77],[71.18,76],[70.00,75],[65.34,74],[60.67,73],[56.01,72],[51.34,71],[46.67,70],[42.01,69],
  [37.34,68],[32.68,67],[28.01,66],[23.35,65],[18.68,64],[14.01,63],[9.35,62],[4.68,61],[0,60]];

function ecrEsc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function(c) { return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]; }); }
function ecrKey(cls, subject, term) { var f = function(x) { return String(x).replace(/[^A-Za-z0-9]+/g, '_').replace(/^_|_$/g, ''); }; return 'cr_' + f(cls) + '__' + f(subject) + '__' + term; }
function ecrNum(v) { if (v === null || v === undefined || v === '') return null; var n = Number(v); return isFinite(n) ? n : null; }
function ecrR(x, d) { var p = Math.pow(10, d || 2); return Math.round(x * p) / p; }

function ecrGradeLevel(cls) { var m = String(cls).match(/GRADE\s*-?\s*(\d+)/i) || String(cls).match(/\b(4|5|6|7|8|9|10|11|12)\b/); return m ? +m[1] : null; }
function ecrGuessType(cls, subject) {
  var g = ecrGradeLevel(cls), s = String(subject);
  if (g !== null && g <= 10) return /tle|epp|mapeh|music|arts|physical|health|livelihood/i.test(s) ? 'skill' : 'core';
  if (g === 12) {
    if (/immersion|research|inquir|business enterprise|exhibit|performance/i.test(s)) return /tvl|\bict\b|\bhe\b|\bia\b|sports|arts and design/i.test(cls) ? 'g12_tvl' : 'g12_awi';
    if (/oral comm|reading and writing|komunikasyon|pagbasa|21st century|contemporary philippine arts|media and information|general math|statistics|earth and life|earth science|physical science|personal development|understanding culture|philosophy|physical education|disaster/i.test(s)) return 'g12_core';
    return /tvl|ict|\bhe\b|\bia\b|sports|arts and design/i.test(cls) ? 'g12_tvl' : 'g12_acad';
  }
  if (/work immersion/i.test(s)) return 'shs_wi';
  if (/research|design and innovation/i.test(s)) return 'shs_res';
  if (/field exposure|apprenticeship|creative production/i.test(s)) return 'shs_fld';
  if (/techpro|tech-pro/i.test(s)) return 'shs_tp';
  return 'shs_core';
}
function ecrZeroBased() {
  var sy = String((loadData('settings', DEFAULT_SETTINGS) || {}).schoolYear || '');
  var m = sy.match(/(20\d\d)\s*[-–]\s*(20\d\d)/); return m ? +m[1] >= 2027 : false;
}
function ecrTransmute(ig) {
  if (ig === null) return null;
  if (ecrZeroBased()) return Math.max(60, Math.round(ig));
  var x = ecrR(ig, 2);
  for (var i = 0; i < ECR_TRANS.length; i++) if (x >= ECR_TRANS[i][0]) return ECR_TRANS[i][1];
  return 60;
}
function ecrWeights(doc) { var t = ECR_TYPES[doc.type] || ECR_TYPES.core; return doc.type === 'custom' && doc.w ? {ww: +doc.w.ww || 0, pt: +doc.w.pt || 0, ex: +doc.w.ex || 0, teOnly: false} : t; }

// Kuwenta ng isang learner
function ecrCompute(doc, lrn) {
  var w = ecrWeights(doc), h = doc.hps, s = (doc.scores || {})[lrn] || {};
  var any = false, blanks = 0;
  function comp(k) {
    var tot = 0, hp = 0;
    (h[k] || []).forEach(function(hv, i) {
      hv = ecrNum(hv); if (!hv) return;
      var v = ecrNum((s[k] || [])[i]);
      if (v === null) blanks++; else { any = true; tot += v; }
      hp += hv;
    });
    return hp ? {tot: tot, hp: hp, ps: tot / hp * 100} : null;
  }
  var ww = comp('ww'), pt = comp('pt'), ex = null;
  if (w.ex) {
    var parts = w.teOnly ? [['te', 1]] : [['st1', .3], ['st2', .3], ['te', .4]], sw = 0, acc = 0, have = false;
    parts.forEach(function(p) {
      var hv = ecrNum(h[p[0]]); if (!hv) return;
      var v = ecrNum(s[p[0]]); if (v === null) blanks++; else { any = true; }
      acc += ((v || 0) / hv * 100) * p[1]; sw += p[1]; have = true;
    });
    if (have) ex = {ps: acc / sw};
  }
  var r = {ww: ww, pt: pt, ex: ex, blanks: blanks, any: any};
  var need = (w.ww ? ww : 1) && (w.pt ? pt : 1) && (w.ex ? ex : 1);
  if (any && need) {
    r.wsww = ww ? ww.ps * w.ww / 100 : 0; r.wspt = pt ? pt.ps * w.pt / 100 : 0; r.wsex = ex ? ex.ps * w.ex / 100 : 0;
    r.ig = ecrR(r.wsww + r.wspt + r.wsex, 2);
    r.tg = ecrTransmute(r.ig);
  } else { r.ig = null; r.tg = null; }
  return r;
}

// ---------- Estado at pagbukas ----------
var _ecr = null;

function ecrLearners(cls) {
  var list = typeof geLearners === 'function' ? geLearners(cls) : [];
  var have = {}; list.forEach(function(s) { have[s.lrn] = 1; });
  if (typeof sf1MlRows === 'function') sf1MlRows(cls).forEach(function(r) { if (!have[r.lrn]) list.push({lrn: r.lrn, name: r.name, gender: r.gender}); });
  return list.map(function(s) { return {lrn: String(s.lrn), name: typeof learnerFormName === 'function' ? learnerFormName(cls, s.lrn, s.name) : s.name, male: /^m/i.test(s.gender || '')}; })
    .sort(function(a, b) { return (a.male === b.male) ? a.name.localeCompare(b.name) : (a.male ? -1 : 1); });
}

function openECR() {
  var v = ((document.getElementById('geLoad') || {}).value || '').split('|'), cls = v[0], subject = v.slice(1).join('|');
  var term = (document.getElementById('geTerm') || {}).value || 'Term_1';
  if (!cls || !subject) { toast('Pumili muna ng subject at section.', 'er'); return; }
  if (typeof myLoads === 'function' && !myLoads().some(function(l) { return l.section === cls && l.subject === subject; })) { toast('Hindi mo load ang subject na ito.', 'er'); return; }
  var key = ecrKey(cls, subject, term), saved = loadData(key, null);
  var doc = saved && saved.hps ? JSON.parse(JSON.stringify(saved)) : {
    section: cls, subject: subject, term: term, type: ecrGuessType(cls, subject),
    hps: {ww: [null, null, null, null, null], pt: [null, null, null, null, null], st1: null, st2: null, te: null}, scores: {}};
  doc.scores = doc.scores || {};
  ['ww', 'pt'].forEach(function(k) { doc.hps[k] = doc.hps[k] || []; while (doc.hps[k].length < 5) doc.hps[k].push(null); });
  _ecr = {cls: cls, subject: subject, term: term, key: key, doc: doc, dirty: false, lock: typeof getGradeLock === 'function' && !!getGradeLock(cls, term), learners: ecrLearners(cls)};
  var old = document.getElementById('ecrOv'); if (old) old.remove();
  var ov = document.createElement('div'); ov.id = 'ecrOv';
  ov.style.cssText = 'position:fixed;inset:0;background:rgba(15,23,42,.6);z-index:10050;display:flex;align-items:stretch;justify-content:center;padding:10px';
  ov.innerHTML = '<div style="background:#fff;border-radius:14px;width:100%;max-width:1400px;display:flex;flex-direction:column;overflow:hidden">' +
    '<div style="padding:12px 16px;border-bottom:1px solid #E5E7EB">' +
    '<div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap"><div style="font-size:16px;font-weight:700;color:#1B2A4A;flex:1;min-width:240px">&#128210; e-Class Record &mdash; ' + ecrEsc(subject) + ' &middot; ' + ecrEsc(cls) + ' &middot; ' + term.replace('_', ' ') + '</div>' +
    '<button onclick="ecrClose()" class="no3d" style="border:none;background:#F1F5F9;border-radius:8px;width:32px;height:32px;cursor:pointer;font-size:16px">&#10005;</button></div>' +
    '<div id="ecrCtl" style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-top:8px;font-size:12.5px"></div></div>' +
    '<div id="ecrWrap" style="flex:1;overflow:auto"></div>' +
    '<div style="padding:10px 16px;border-top:1px solid #E5E7EB;display:flex;gap:8px;flex-wrap:wrap;align-items:center">' +
    '<span id="ecrStat" style="font-size:12.5px;color:#475569;flex:1"></span>' +
    '<button onclick="ecrPrint()" style="padding:9px 14px;background:#fff;color:#1B2A4A;border:1px solid #CBD5E1;border-radius:8px;font-size:13px;cursor:pointer">&#128424; Print / Excel</button>' +
    (_ecr.lock ? '<span style="color:#b91c1c;font-size:12.5px;font-weight:600">&#128274; Naka-lock ang ' + term.replace('_', ' ') + ' (read-only)</span>' :
      '<button onclick="ecrSave()" style="padding:9px 14px;background:#E8F0FE;color:#1B2A4A;border:1px solid #C5CAE9;border-radius:8px;font-size:13px;font-weight:600;cursor:pointer">&#128190; I-save</button>' +
      '<button onclick="ecrPost()" style="padding:9px 14px;background:#6B21A8;color:#fff;border:none;border-radius:8px;font-size:13px;font-weight:600;cursor:pointer">&#128228; I-post ang Term Grades</button>') +
    '</div></div>';
  document.body.appendChild(ov);
  ecrRenderCtl(); ecrRender();
}

function ecrClose() {
  if (_ecr && _ecr.dirty && !confirm('May hindi pa naka-save na pagbabago sa class record. Isara pa rin?')) return;
  var o = document.getElementById('ecrOv'); if (o) o.remove(); _ecr = null;
}

function ecrRenderCtl() {
  var d = _ecr.doc, w = ecrWeights(d), dis = _ecr.lock ? ' disabled' : '';
  var btn = function(fn, t) { return '<button' + dis + ' onclick="' + fn + '" class="no3d" style="padding:5px 9px;border:1px solid #CBD5E1;background:#fff;border-radius:6px;cursor:pointer;font-size:12px">' + t + '</button>'; };
  document.getElementById('ecrCtl').innerHTML =
    '<label>Uri ng subject: <select' + dis + ' onchange="ecrSetType(this.value)" style="padding:5px;border:1px solid #CBD5E1;border-radius:6px;max-width:420px">' +
    Object.keys(ECR_TYPES).map(function(k) { var t = ECR_TYPES[k]; return '<option value="' + k + '"' + (k === d.type ? ' selected' : '') + '>' + ecrEsc(t.label) + (k === 'custom' ? '' : ' — ' + t.ww + '/' + t.pt + '/' + (t.ex || 0)) + '</option>'; }).join('') + '</select></label>' +
    (d.type === 'custom' ? ['ww', 'pt', 'ex'].map(function(k) { return k.toUpperCase() + ' <input' + dis + ' type="number" min="0" max="100" value="' + ((d.w || {})[k] != null ? d.w[k] : ECR_TYPES.custom[k]) + '" onchange="ecrSetW(\'' + k + '\',this.value)" style="width:52px;padding:4px;border:1px solid #CBD5E1;border-radius:6px">%'; }).join(' ') : '') +
    '<span style="color:#475569">WW <b>' + w.ww + '%</b> · PT <b>' + w.pt + '%</b> · EX <b>' + (w.ex || 0) + '%</b>' + (w.ex ? (w.teOnly ? ' (TE lang)' : ' (ST1 30% · ST2 30% · TE 40%)') : '') + '</span>' +
    '<span style="margin-left:auto;display:flex;gap:4px">' + btn('ecrCols(\'ww\',1)', '+ WW') + btn('ecrCols(\'ww\',-1)', '− WW') + btn('ecrCols(\'pt\',1)', '+ PT') + btn('ecrCols(\'pt\',-1)', '− PT') + '</span>' +
    '<span style="width:100%;color:#64748B;font-size:11.5px">' + (ecrZeroBased() ? 'Zero-based grading: TG = IG (binilog), pinakamababa 60.' : 'SY 2026–2027: Adjusted Transmutation Table (IG 70.00 = 75; pinakamababa 60).') +
    ' I-type muna ang <b>HPS</b> (highest possible score) sa unang row. Puwedeng i-paste mula sa Excel: i-click ang unang kahon at Ctrl+V. Blangkong score = 0 kapag may HPS.</span>';
}
function ecrSetType(t) { _ecr.doc.type = t; if (t === 'custom' && !_ecr.doc.w) _ecr.doc.w = {ww: 20, pt: 50, ex: 30}; _ecr.dirty = true; ecrRenderCtl(); ecrRender(); }
function ecrSetW(k, v) { _ecr.doc.w = _ecr.doc.w || {}; _ecr.doc.w[k] = Math.max(0, Math.min(100, +v || 0)); _ecr.dirty = true; ecrRenderCtl(); ecrRender(); }
function ecrCols(k, delta) {
  var h = _ecr.doc.hps[k], max = 10;
  if (delta > 0) { if (h.length >= max) { toast('Hanggang ' + max + ' lang.', 'er'); return; } h.push(null); }
  else {
    if (h.length <= 1) return;
    var i = h.length - 1, used = ecrNum(h[i]) !== null || Object.keys(_ecr.doc.scores).some(function(l) { return ecrNum(((_ecr.doc.scores[l] || {})[k] || [])[i]) !== null; });
    if (used && !confirm('May laman ang huling ' + k.toUpperCase() + ' column. Burahin?')) return;
    h.pop(); Object.keys(_ecr.doc.scores).forEach(function(l) { var a = (_ecr.doc.scores[l] || {})[k]; if (a) a.length = Math.min(a.length, h.length); });
  }
  _ecr.dirty = true; ecrRender();
}

// ---------- Table ----------
function ecrCols0() {
  var d = _ecr.doc, w = ecrWeights(d), cols = [];
  d.hps.ww.forEach(function(_, i) { cols.push({k: 'ww', i: i, label: String(i + 1)}); });
  d.hps.pt.forEach(function(_, i) { cols.push({k: 'pt', i: i, label: String(i + 1)}); });
  if (w.ex) { if (!w.teOnly) { cols.push({k: 'st1', label: 'ST1'}); cols.push({k: 'st2', label: 'ST2'}); } cols.push({k: 'te', label: 'TE'}); }
  return cols;
}
function ecrRender() {
  var d = _ecr.doc, w = ecrWeights(d), ro = _ecr.lock ? ' disabled' : '';
  var nww = d.hps.ww.length, npt = d.hps.pt.length, exCols = w.ex ? (w.teOnly ? 1 : 3) : 0;
  var th = 'style="position:sticky;top:0;background:#1B2A4A;color:#fff;padding:5px 4px;font-size:11px;border:1px solid #334155;z-index:2"';
  var th2 = 'style="position:sticky;top:26px;background:#E2E8F0;color:#1B2A4A;padding:4px 3px;font-size:11px;border:1px solid #CBD5E1;z-index:2"';
  var inp = function(cls, attrs, val) { return '<input class="' + cls + '"' + attrs + ro + ' inputmode="decimal" value="' + (val === null || val === undefined ? '' : val) + '" style="width:42px;padding:3px 2px;text-align:center;border:1px solid #CBD5E1;border-radius:4px;font-size:12px">'; };
  var cell = 'style="border:1px solid #E2E8F0;padding:2px;text-align:center;font-size:12px"';
  var calc = 'style="border:1px solid #E2E8F0;padding:2px 4px;text-align:center;font-size:12px;background:#F8FAFC;color:#334155"';
  var head1 = '<tr><th ' + th + ' rowspan="2">#</th><th ' + th + ' rowspan="2" style="position:sticky;top:0;left:0;background:#1B2A4A;color:#fff;min-width:200px;text-align:left;padding:5px 6px;font-size:11px;border:1px solid #334155;z-index:3">Pangalan</th>' +
    '<th ' + th + ' colspan="' + (nww + 3) + '">Written / Oral Works (' + w.ww + '%)</th>' +
    '<th ' + th + ' colspan="' + (npt + 3) + '">Performance Tasks (' + w.pt + '%)</th>' +
    (w.ex ? '<th ' + th + ' colspan="' + (exCols + 2) + '">Examinations (' + w.ex + '%)</th>' : '') +
    '<th ' + th + ' rowspan="2">IG</th><th ' + th + ' rowspan="2">TG</th><th ' + th + ' rowspan="2">Descriptor</th></tr>';
  var head2 = '<tr>' + d.hps.ww.map(function(_, i) { return '<th ' + th2 + '>' + (i + 1) + '</th>'; }).join('') + '<th ' + th2 + '>Total</th><th ' + th2 + '>PS</th><th ' + th2 + '>WS</th>' +
    d.hps.pt.map(function(_, i) { return '<th ' + th2 + '>' + (i + 1) + '</th>'; }).join('') + '<th ' + th2 + '>Total</th><th ' + th2 + '>PS</th><th ' + th2 + '>WS</th>' +
    (w.ex ? (w.teOnly ? '' : '<th ' + th2 + '>ST1</th><th ' + th2 + '>ST2</th>') + '<th ' + th2 + '>TE</th><th ' + th2 + '>PS</th><th ' + th2 + '>WS</th>' : '') + '</tr>';
  var hpsSum = function(k) { return d.hps[k].reduce(function(a, v) { return a + (ecrNum(v) || 0); }, 0); };
  var hpsRow = '<tr style="background:#FFFBEB"><td ' + cell + '></td><td style="position:sticky;left:0;background:#FFFBEB;border:1px solid #E2E8F0;padding:4px 6px;font-size:12px;font-weight:700;z-index:1">HIGHEST POSSIBLE SCORE</td>' +
    d.hps.ww.map(function(v, i) { return '<td ' + cell + '>' + inp('ecrH', ' data-k="ww" data-i="' + i + '"', v) + '</td>'; }).join('') + '<td ' + calc + '><b>' + (hpsSum('ww') || '') + '</b></td><td ' + calc + '>100</td><td ' + calc + '>' + w.ww + '%</td>' +
    d.hps.pt.map(function(v, i) { return '<td ' + cell + '>' + inp('ecrH', ' data-k="pt" data-i="' + i + '"', v) + '</td>'; }).join('') + '<td ' + calc + '><b>' + (hpsSum('pt') || '') + '</b></td><td ' + calc + '>100</td><td ' + calc + '>' + w.pt + '%</td>' +
    (w.ex ? (w.teOnly ? ['te'] : ['st1', 'st2', 'te']).map(function(k) { return '<td ' + cell + '>' + inp('ecrH', ' data-k="' + k + '"', d.hps[k]) + '</td>'; }).join('') + '<td ' + calc + '>100</td><td ' + calc + '>' + w.ex + '%</td>' : '') +
    '<td ' + calc + '>100</td><td ' + calc + '>100</td><td ' + calc + '></td></tr>';
  var body = '', lastMale = null, n = 0;
  _ecr.learners.forEach(function(L) {
    if (L.male !== lastMale) { lastMale = L.male; body += '<tr><td colspan="99" style="background:#1B2A4A;color:#fff;font-weight:700;font-size:11.5px;padding:4px 8px">' + (L.male ? 'MALE' : 'FEMALE') + '</td></tr>'; }
    var s = d.scores[L.lrn] || {};
    body += '<tr data-lrn="' + L.lrn + '"><td ' + cell + '>' + (++n) + '</td><td style="position:sticky;left:0;background:#fff;border:1px solid #E2E8F0;padding:3px 6px;font-size:12px;white-space:nowrap;z-index:1" title="' + L.lrn + '">' + ecrEsc(L.name) + '</td>' +
      d.hps.ww.map(function(_, i) { return '<td ' + cell + '>' + inp('ecrS', ' data-k="ww" data-i="' + i + '"', (s.ww || [])[i]) + '</td>'; }).join('') + '<td ' + calc + ' data-o="wwt"></td><td ' + calc + ' data-o="wwps"></td><td ' + calc + ' data-o="wwws"></td>' +
      d.hps.pt.map(function(_, i) { return '<td ' + cell + '>' + inp('ecrS', ' data-k="pt" data-i="' + i + '"', (s.pt || [])[i]) + '</td>'; }).join('') + '<td ' + calc + ' data-o="ptt"></td><td ' + calc + ' data-o="ptps"></td><td ' + calc + ' data-o="ptws"></td>' +
      (w.ex ? (w.teOnly ? ['te'] : ['st1', 'st2', 'te']).map(function(k) { return '<td ' + cell + '>' + inp('ecrS', ' data-k="' + k + '"', s[k]) + '</td>'; }).join('') + '<td ' + calc + ' data-o="exps"></td><td ' + calc + ' data-o="exws"></td>' : '') +
      '<td ' + calc + ' data-o="ig"></td><td style="border:1px solid #E2E8F0;padding:2px 6px;text-align:center;font-size:13px;font-weight:700" data-o="tg"></td><td ' + calc + ' data-o="desc"></td></tr>';
  });
  var wrap = document.getElementById('ecrWrap');
  wrap.innerHTML = _ecr.learners.length ? '<table id="ecrTbl" style="border-collapse:collapse;min-width:100%">' + '<thead>' + head1 + head2 + '</thead><tbody>' + hpsRow + body + '</tbody></table>'
    : '<div style="padding:30px;text-align:center;color:#64748B">Walang learner sa section na ito.</div>';
  var t = document.getElementById('ecrTbl'); if (!t) return;
  t.addEventListener('input', ecrOnInput);
  t.addEventListener('paste', ecrOnPaste);
  t.addEventListener('keydown', ecrOnKey);
  ecrRecalcAll();
}

function ecrSetVal(inpEl, raw) {
  var k = inpEl.getAttribute('data-k'), i = inpEl.getAttribute('data-i'), v = ecrNum(raw), d = _ecr.doc;
  if (String(raw).trim() !== '' && v === null) { inpEl.style.background = '#FEE2E2'; return false; }
  if (inpEl.classList.contains('ecrH')) {
    if (i !== null) d.hps[k][+i] = v; else d.hps[k] = v;
  } else {
    var lrn = inpEl.closest('tr').getAttribute('data-lrn');
    var s = d.scores[lrn] = d.scores[lrn] || {};
    if (i !== null) { s[k] = s[k] || []; s[k][+i] = v; } else s[k] = v;
  }
  _ecr.dirty = true; return true;
}
function ecrOnInput(e) {
  var el = e.target; if (!el.classList || !(el.classList.contains('ecrS') || el.classList.contains('ecrH'))) return;
  el.style.background = '';
  if (!ecrSetVal(el, el.value)) return;
  ecrRecalcAll();
}
function ecrInputsGrid() {
  return [].map.call(document.querySelectorAll('#ecrTbl tbody tr'), function(tr) { return [].slice.call(tr.querySelectorAll('input.ecrS, input.ecrH')); }).filter(function(r) { return r.length; });
}
function ecrOnPaste(e) {
  var el = e.target; if (!el.classList || !(el.classList.contains('ecrS') || el.classList.contains('ecrH'))) return;
  var text = (e.clipboardData || window.clipboardData).getData('text'); if (!/[\t\n]/.test(text)) return;
  e.preventDefault();
  var grid = ecrInputsGrid(), r0 = -1, c0 = -1;
  grid.forEach(function(row, r) { var c = row.indexOf(el); if (c > -1) { r0 = r; c0 = c; } });
  text.replace(/\r/g, '').replace(/\n+$/, '').split('\n').forEach(function(line, dr) {
    var row = grid[r0 + dr]; if (!row) return;
    line.split('\t').forEach(function(val, dc) { var x = row[c0 + dc]; if (!x) return; x.value = val.trim(); x.style.background = ''; ecrSetVal(x, x.value); });
  });
  ecrRecalcAll();
}
function ecrOnKey(e) {
  if (e.key !== 'Enter' && e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
  var el = e.target, grid = ecrInputsGrid(), r0 = -1, c0 = -1;
  grid.forEach(function(row, r) { var c = row.indexOf(el); if (c > -1) { r0 = r; c0 = c; } });
  if (r0 < 0) return;
  var nr = r0 + (e.key === 'ArrowUp' ? -1 : 1); if (grid[nr] && grid[nr][c0]) { e.preventDefault(); grid[nr][c0].focus(); grid[nr][c0].select(); }
}
function ecrFmt(x, d) { return x === null || x === undefined ? '' : ecrR(x, d === undefined ? 2 : d); }
function ecrRecalcRow(tr) {
  var lrn = tr.getAttribute('data-lrn'), r = ecrCompute(_ecr.doc, lrn), h = _ecr.doc.hps, s = _ecr.doc.scores[lrn] || {};
  var set = function(o, v) { var c = tr.querySelector('[data-o="' + o + '"]'); if (c) c.textContent = r.any ? v : ''; };
  set('wwt', r.ww ? ecrFmt(r.ww.tot) : ''); set('wwps', r.ww ? ecrFmt(r.ww.ps) : ''); set('wwws', r.wsww !== undefined ? ecrFmt(r.wsww) : '');
  set('ptt', r.pt ? ecrFmt(r.pt.tot) : ''); set('ptps', r.pt ? ecrFmt(r.pt.ps) : ''); set('ptws', r.wspt !== undefined ? ecrFmt(r.wspt) : '');
  set('exps', r.ex ? ecrFmt(r.ex.ps) : ''); set('exws', r.wsex !== undefined ? ecrFmt(r.wsex) : '');
  set('ig', r.ig === null ? '' : ecrFmt(r.ig)); set('tg', r.tg === null ? '' : r.tg); set('desc', r.tg === null ? '' : (typeof gradeDescriptor === 'function' ? gradeDescriptor(r.tg) : ''));
  var tgc = tr.querySelector('[data-o="tg"]'); if (tgc) tgc.style.color = r.tg !== null && r.tg < 75 ? '#b91c1c' : '#166534';
  // score na lampas sa HPS = pula
  [].forEach.call(tr.querySelectorAll('input.ecrS'), function(x) {
    var k = x.getAttribute('data-k'), i = x.getAttribute('data-i'), hv = ecrNum(i !== null ? (h[k] || [])[+i] : h[k]), v = ecrNum(x.value);
    var bad = v !== null && ((hv !== null && v > hv) || v < 0);
    if (x.value.trim() !== '' && v === null) bad = true;
    x.dataset.bad = bad ? '1' : '';
    x.style.background = bad ? '#FEE2E2' : (x.value.trim() === '' && hv ? '#FFFBEB' : '');
  });
  return r;
}
function ecrRecalcAll() {
  var done = 0, inc = 0, over = 0;
  // HPS totals
  var d = _ecr.doc; ecrRenderHpsTotals();
  [].forEach.call(document.querySelectorAll('#ecrTbl tr[data-lrn]'), function(tr) { var r = ecrRecalcRow(tr); if (r.tg !== null) done++; if (r.any && r.blanks) inc++; });
  over = document.querySelectorAll('#ecrTbl input.ecrS[data-bad="1"]').length;
  var st = document.getElementById('ecrStat');
  if (st) st.innerHTML = '<b>' + done + '</b> / ' + _ecr.learners.length + ' may Term Grade' + (inc ? ' · <span style="color:#b45309">' + inc + ' may blangkong score (bilang na 0)</span>' : '') +
    (over ? ' · <span style="color:#b91c1c">' + over + ' score na lampas sa HPS</span>' : '') + (_ecr.dirty ? ' · <i>hindi pa naka-save</i>' : '');
}
function ecrRenderHpsTotals() {
  var tr = document.querySelector('#ecrTbl tbody tr'); if (!tr) return;
  var d = _ecr.doc, sum = function(k) { return d.hps[k].reduce(function(a, v) { return a + (ecrNum(v) || 0); }, 0) || ''; };
  var tds = tr.querySelectorAll('td b'); if (tds[0]) tds[0].textContent = sum('ww'); if (tds[1]) tds[1].textContent = sum('pt');
}

// ---------- I-save at I-post ----------
function ecrClean(doc) {
  var out = JSON.parse(JSON.stringify(doc));
  Object.keys(out.scores).forEach(function(l) {
    var s = out.scores[l], any = false;
    Object.keys(s).forEach(function(k) { var v = s[k]; if (Array.isArray(v) ? v.some(function(x) { return x !== null && x !== undefined; }) : v !== null && v !== undefined) any = true; });
    if (!any) delete out.scores[l];
  });
  out.updated = new Date().toISOString();
  out.by = ((curUser && (curUser.fname + ' ' + curUser.lname)) || '').trim();
  out.eid = curUser && curUser.eid || '';
  return out;
}
function ecrSave(silent) {
  if (!_ecr || _ecr.lock) return Promise.resolve();
  var clean = ecrClean(_ecr.doc);
  return atomicUpdate(_ecr.key, {}, function() { return clean; }).then(function() {
    _ecr.dirty = false; ecrRecalcAll(); if (!silent) toast('Na-save ang class record.', 'su');
  }).catch(function(e) {
    console.error('ecrSave:', e);
    toast(e && e.code === 'permission-denied' ? 'Hindi na-save: wala pang pahintulot sa database para sa class record. Sabihan ang admin.' : 'Hindi na-save: ' + (e && (e.code || e.message)), 'er');
    throw e;
  });
}
function ecrPost() {
  if (!_ecr || _ecr.lock) return;
  var bad = document.querySelectorAll('#ecrTbl input.ecrS[data-bad="1"]').length;
  if (bad) { toast('May score na lampas sa HPS o hindi tanggap (pula). Ayusin muna.', 'er'); return; }
  var list = _ecr.learners.map(function(L) { return {L: L, r: ecrCompute(_ecr.doc, L.lrn)}; }).filter(function(x) { return x.r.tg !== null; });
  if (!list.length) { toast('Wala pang learner na may Term Grade. I-type muna ang HPS at mga score.', 'er'); return; }
  var inc = list.filter(function(x) { return x.r.blanks; }).length;
  if (!confirm('Ipo-post ang Term Grade ng ' + list.length + ' learner sa ' + _ecr.subject + ' (' + _ecr.cls + ', ' + _ecr.term.replace('_', ' ') + ').' +
    (inc ? '\n\n' + inc + ' learner ang may blangkong score (binilang na 0).' : '') +
    '\n\nPapalitan nito ang kasalukuyang grade sa ' + _ecr.subject + ' para sa mga learner na ito. Ituloy?')) return;
  var cls = _ecr.cls, subject = _ecr.subject, term = _ecr.term;
  ecrSave(true).then(function() {
    return atomicUpdate(getGradeKey(cls, term), {}, function(cur) {
      cur = cur || {};
      list.forEach(function(x) {
        var l = x.L.lrn;
        if (!cur[l]) cur[l] = {name: x.L.name, grades: {}};
        if (!cur[l].grades) cur[l].grades = {};
        if (!cur[l].name) cur[l].name = x.L.name;
        cur[l].grades[subject] = x.r.tg;
      });
      return cur;
    });
  }).then(function() {
    toast('Na-post ang ' + list.length + ' Term Grade sa ' + subject + '.', 'su');
    try { renderGradeEncode(); } catch (e) {}
  }).catch(function(e) { if (e) toast('Hindi na-post: ' + (e.code || e.message || e), 'er'); });
}

// ---------- Print / Excel ----------
function ecrPrint() {
  var d = _ecr.doc, w = ecrWeights(d);
  var exK = w.ex ? (w.teOnly ? ['te'] : ['st1', 'st2', 'te']) : [];
  var th = function(t, cs, rs) { return '<th' + (cs ? ' colspan="' + cs + '"' : '') + (rs ? ' rowspan="' + rs + '"' : '') + '>' + t + '</th>'; };
  var h1 = '<tr>' + th('#', 0, 2) + th('Name', 0, 2) + th('Written/Oral Works (' + w.ww + '%)', d.hps.ww.length + 3) + th('Performance Tasks (' + w.pt + '%)', d.hps.pt.length + 3) +
    (w.ex ? th('Examinations (' + w.ex + '%)', exK.length + 2) : '') + th('IG', 0, 2) + th('TG', 0, 2) + th('Descriptor', 0, 2) + '</tr>';
  var h2 = '<tr>' + d.hps.ww.map(function(_, i) { return th(i + 1); }).join('') + th('Total') + th('PS') + th('WS') + d.hps.pt.map(function(_, i) { return th(i + 1); }).join('') + th('Total') + th('PS') + th('WS') +
    exK.map(function(k) { return th(k.toUpperCase()); }).join('') + (w.ex ? th('PS') + th('WS') : '') + '</tr>';
  var td = function(v) { return '<td>' + (v === null || v === undefined ? '' : v) + '</td>'; };
  var sum = function(k) { return d.hps[k].reduce(function(a, v) { return a + (ecrNum(v) || 0); }, 0); };
  var hps = '<tr style="font-weight:bold">' + td('') + '<td style="text-align:left">HIGHEST POSSIBLE SCORE</td>' + d.hps.ww.map(td).join('') + td(sum('ww')) + td(100) + td(w.ww + '%') + d.hps.pt.map(td).join('') + td(sum('pt')) + td(100) + td(w.pt + '%') +
    exK.map(function(k) { return td(d.hps[k]); }).join('') + (w.ex ? td(100) + td(w.ex + '%') : '') + td(100) + td(100) + td('') + '</tr>';
  var body = '', last = null, n = 0;
  _ecr.learners.forEach(function(L) {
    if (L.male !== last) { last = L.male; body += '<tr><td colspan="99" class="section-label">' + (L.male ? 'MALE' : 'FEMALE') + '</td></tr>'; }
    var s = d.scores[L.lrn] || {}, r = ecrCompute(d, L.lrn);
    body += '<tr>' + td(++n) + '<td style="text-align:left">' + ecrEsc(L.name) + '</td>' + d.hps.ww.map(function(_, i) { return td((s.ww || [])[i]); }).join('') + td(r.ww ? ecrFmt(r.ww.tot) : '') + td(r.ww ? ecrFmt(r.ww.ps) : '') + td(ecrFmt(r.wsww)) +
      d.hps.pt.map(function(_, i) { return td((s.pt || [])[i]); }).join('') + td(r.pt ? ecrFmt(r.pt.tot) : '') + td(r.pt ? ecrFmt(r.pt.ps) : '') + td(ecrFmt(r.wspt)) +
      exK.map(function(k) { return td(s[k]); }).join('') + (w.ex ? td(r.ex ? ecrFmt(r.ex.ps) : '') + td(ecrFmt(r.wsex)) : '') +
      td(r.ig === null ? '' : ecrFmt(r.ig)) + '<td class="' + (r.tg !== null && r.tg < 75 ? 'failed' : 'passed') + '"><b>' + (r.tg === null ? '' : r.tg) + '</b></td>' + td(r.tg === null ? '' : gradeDescriptor(r.tg)) + '</tr>';
  });
  var title = 'CLASS RECORD — ' + _ecr.subject + ' — ' + _ecr.term.replace('_', ' ');
  var html = '<!DOCTYPE html><html><head><title>Class Record - ' + ecrEsc(_ecr.subject) + ' - ' + ecrEsc(_ecr.cls) + ' - ' + _ecr.term.replace('_', ' ') + '</title>' + getPrintStyles() +
    '<style>@page{size:landscape}td,th{font-size:10px;padding:2px 3px}</style></head><body data-orient="landscape">' + getPrintHeader(ecrEsc(title), _ecr.cls) +
    '<table><thead>' + h1 + h2 + '</thead><tbody>' + hps + body + '</tbody></table>' +
    '<p style="font-size:11px;margin:6px 0">' + ecrEsc((ECR_TYPES[d.type] || {}).label || '') + ' · ' + (ecrZeroBased() ? 'Zero-based grading' : 'Adjusted Transmutation Table (DO 15, s. 2026)') + '</p>' +
    '<div class="sig-block"><div class="sig-line">' + ecrEsc(((curUser && (typeof officialTeacherName === 'function' ? officialTeacherName() : curUser.fname + ' ' + curUser.lname)) || '')) + '<br>Subject Teacher</div><div class="sig-line">___________________<br>School Head</div></div></body></html>';
  openPrintWindow(html);
}
