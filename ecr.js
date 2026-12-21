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

// Bawat uri: mga "part" ng WW at PT (k = susi ng data, w = timbang %, n = default na bilang ng column) + EX.
// GMRC / Values Education: hinati ayon sa domain (DO 15, Annex D, Table 3; ayon din sa opisyal na ECR template).
function ecrStd(ww, pt, ex, o) { o = o || {}; o.parts = [{k: 'ww', grp: 'Written / Oral Works', label: '', w: ww, n: 5}, {k: 'pt', grp: 'Performance Tasks', label: '', w: pt, n: 5}]; o.ex = ex; return o; }
var ECR_TYPES = {
  core:     ecrStd(20, 50, 30, {label: 'English, Filipino, Math, Science, AP (Grade 4–10)'}),
  gmrc:     {label: 'GMRC / Values Education (Grade 4–10): may Cognitive, Affective, Behavioral', ex: 30, parts: [
              {k: 'wwc', grp: 'Written / Oral Works', label: 'Cognitive', w: 10, n: 5},
              {k: 'wwa', grp: 'Written / Oral Works', label: 'Affective', w: 10, n: 5},
              {k: 'ptc', grp: 'Performance Tasks', label: 'Cognitive', w: 10, n: 3},
              {k: 'pta', grp: 'Performance Tasks', label: 'Affective', w: 10, n: 3},
              {k: 'ptb', grp: 'Performance Tasks', label: 'Behavioral', w: 30, n: 3}]},
  skill:    ecrStd(20, 60, 20, {label: 'EPP/TLE, MAPEH (Grade 4–10)'}),
  shs_core: ecrStd(20, 50, 30, {label: 'SHS Core / Academic Electives (Strengthened SHS)'}),
  shs_asw:  ecrStd(20, 60, 20, {label: 'SHS Arts, Sports, Health and Wellness Electives'}),
  shs_fld:  ecrStd(15, 70, 15, {label: 'SHS Field Exposure, Arts Apprenticeship, Creative Production', teOnly: true}),
  shs_res:  ecrStd(40, 60, 0, {label: 'SHS Research Electives, Design and Innovation'}),
  shs_tp:   ecrStd(15, 65, 20, {label: 'SHS TechPro Electives'}),
  shs_wi:   ecrStd(20, 80, 0, {label: 'SHS Work Immersion'}),
  g12_core: ecrStd(25, 50, 25, {label: 'Grade 12 (DO 8): Core Subjects'}),
  g12_acad: ecrStd(25, 45, 30, {label: 'Grade 12 (DO 8): Academic Track – iba pang subject'}),
  g12_awi:  ecrStd(35, 40, 25, {label: 'Grade 12 (DO 8): Academic – Work Immersion / Research / Business Enterprise / Exhibit / Performance'}),
  g12_tvl:  ecrStd(20, 60, 20, {label: 'Grade 12 (DO 8): TVL / Sports / Arts and Design – lahat ng subject'}),
  custom:   ecrStd(20, 50, 30, {label: 'Iba (sariling weights)'})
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
  if (g !== null && g <= 10) return /gmrc|values|\besp\b|edukasyon sa pagpapakatao|good manners/i.test(s) ? 'gmrc' : /tle|epp|mapeh|music|arts|physical|health|livelihood/i.test(s) ? 'skill' : 'core';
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
// IG -> TG. Hindi binibilog ang IG bago hanapin (gaya ng ECR template), pero ang 70.00 mismo ay 75 ayon sa DO.
function ecrTransmute(ig) {
  if (ig === null || ig === undefined) return null;
  if (ecrZeroBased()) return Math.max(60, Math.round(ig));
  var x = ig + 1e-9;
  for (var i = 0; i < ECR_TRANS.length; i++) if (x >= ECR_TRANS[i][0]) return ECR_TRANS[i][1];
  return 60;
}

// Mga part ng kasalukuyang uri (para sa "custom", ginagamit ang sariling weights)
function ecrSpec(doc) {
  var t = ECR_TYPES[doc.type] || ECR_TYPES.core, sp = {parts: t.parts.map(function(p) { return Object.assign({}, p); }), ex: t.ex || 0, teOnly: !!t.teOnly};
  if (doc.type === 'custom' && doc.w) { sp.parts[0].w = +doc.w.ww || 0; sp.parts[1].w = +doc.w.pt || 0; sp.ex = +doc.w.ex || 0; }
  sp.exK = sp.ex ? (sp.teOnly ? ['te'] : ['st1', 'st2', 'te']) : [];
  sp.grpW = {}; sp.parts.forEach(function(p) { sp.grpW[p.grp] = (sp.grpW[p.grp] || 0) + p.w; });
  return sp;
}
function ecrEnsure(doc) {
  doc.hps = doc.hps || {}; doc.scores = doc.scores || {};
  ecrSpec(doc).parts.forEach(function(p) { if (!Array.isArray(doc.hps[p.k])) doc.hps[p.k] = []; while (doc.hps[p.k].length < p.n) doc.hps[p.k].push(null); });
  ['st1', 'st2', 'te'].forEach(function(k) { if (doc.hps[k] === undefined) doc.hps[k] = null; });
}

// Kuwenta ng isang learner (kapareho ng opisyal na ECR template):
//  PS ng bawat part = kabuuang score / kabuuang HPS x 100 (blangkong score = 0); walang score sa part = 0 ang ambag.
//  EX: PS = ST1/HPS x 30 + ST2/HPS x 30 + TE/HPS x 40 (blangko = 0).  IG = kabuuan ng WS.
function ecrCompute(doc, lrn) {
  var sp = ecrSpec(doc), h = doc.hps, s = (doc.scores || {})[lrn] || {}, any = false, blanks = 0, r = {parts: {}};
  var ig = 0;
  sp.parts.forEach(function(p) {
    var tot = 0, hp = 0, has = false;
    (h[p.k] || []).forEach(function(hv, i) {
      hv = ecrNum(hv); if (!hv) return;
      hp += hv;
      var v = ecrNum((s[p.k] || [])[i]);
      if (v === null) blanks++; else { has = true; tot += v; }
    });
    var ps = (has && hp) ? tot / hp * 100 : null, ws = ps === null ? null : ps * p.w / 100;
    if (has) any = true;
    r.parts[p.k] = {tot: has ? tot : null, ps: ps, ws: ws};
    ig += ws || 0;
  });
  if (sp.ex) {
    var exw = sp.teOnly ? {te: 100} : {st1: 30, st2: 30, te: 40}, eps = 0, has = false;
    sp.exK.forEach(function(k) {
      var hv = ecrNum(h[k]), v = ecrNum(s[k]);
      if (hv && v === null) blanks++;
      if (v !== null) { has = true; any = true; if (hv) eps += v / hv * exw[k]; }
    });
    r.ex = has ? {ps: eps, ws: eps * sp.ex / 100} : null;
    ig += r.ex ? r.ex.ws : 0;
  }
  r.any = any; r.blanks = blanks;
  r.ig = any ? ig : null;
  r.tg = any ? ecrTransmute(ig) : null;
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
  var doc = saved && saved.hps ? JSON.parse(JSON.stringify(saved)) : {section: cls, subject: subject, term: term, type: ecrGuessType(cls, subject), hps: {}, scores: {}};
  ecrEnsure(doc);
  _ecr = {cls: cls, subject: subject, term: term, key: key, doc: doc, dirty: false, lock: typeof getGradeLock === 'function' && !!getGradeLock(cls, term), learners: ecrLearners(cls)};
  var old = document.getElementById('ecrOv'); if (old) old.remove();
  var ov = document.createElement('div'); ov.id = 'ecrOv';
  ov.style.cssText = 'position:fixed;inset:0;background:rgba(15,23,42,.6);z-index:10050;display:flex;align-items:stretch;justify-content:center;padding:10px';
  ov.innerHTML = '<div style="background:#fff;border-radius:14px;width:100%;max-width:1500px;display:flex;flex-direction:column;overflow:hidden">' +
    '<div style="padding:12px 16px;border-bottom:1px solid #E5E7EB">' +
    '<div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap"><div style="font-size:16px;font-weight:700;color:#1B2A4A;flex:1;min-width:240px">&#128210; e-Class Record &mdash; ' + ecrEsc(subject) + ' &middot; ' + ecrEsc(cls) + ' &middot; ' + term.replace('_', ' ') + '</div>' +
    '<button onclick="ecrClose()" class="no3d" style="border:none;background:#F1F5F9;border-radius:8px;width:32px;height:32px;cursor:pointer;font-size:16px">&#10005;</button></div>' +
    '<div id="ecrCtl" style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-top:8px;font-size:12.5px"></div></div>' +
    '<div id="ecrWrap" style="flex:1;overflow:auto"></div>' +
    '<div style="padding:10px 16px;border-top:1px solid #E5E7EB;display:flex;gap:8px;flex-wrap:wrap;align-items:center">' +
    '<span id="ecrStat" style="font-size:12.5px;color:#475569;flex:1"></span>' +
    '<button onclick="ecrPrint()" style="padding:9px 14px;background:#fff;color:#1B2A4A;border:1px solid #CBD5E1;border-radius:8px;font-size:13px;cursor:pointer">&#128424; Print</button>' +
    '<button onclick="ecrDownload()" style="padding:9px 14px;background:#e8f5ec;color:#166534;border:1px solid #a5d6b7;border-radius:8px;font-size:13px;cursor:pointer">&#11015; I-download (Excel)</button>' +
    (_ecr.lock ? '<span style="color:#b91c1c;font-size:12.5px;font-weight:600">&#128274; Naka-lock ang ' + term.replace('_', ' ') + ' (read-only)</span>' :
      '<button onclick="ecrClear()" style="padding:9px 12px;background:#fff;color:#b91c1c;border:1px dashed #fca5a5;border-radius:8px;font-size:13px;cursor:pointer">&#128465; Burahin ang laman</button>' +
      '<button onclick="openECRUpload()" style="padding:9px 14px;background:#FFF7E6;color:#92400E;border:1px solid #FCD34D;border-radius:8px;font-size:13px;cursor:pointer">&#128229; Upload ECR (Excel)</button>' +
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
  var d = _ecr.doc, sp = ecrSpec(d), dis = _ecr.lock ? ' disabled' : '';
  var wtxt = function(t) { var g = {}; t.parts.forEach(function(p) { g[p.grp] = (g[p.grp] || 0) + p.w; }); return Object.keys(g).map(function(k) { return g[k]; }).concat([t.ex || 0]).join('/'); };
  document.getElementById('ecrCtl').innerHTML =
    '<label>Uri ng subject: <select' + dis + ' onchange="ecrSetType(this.value)" style="padding:5px;border:1px solid #CBD5E1;border-radius:6px;max-width:460px">' +
    Object.keys(ECR_TYPES).map(function(k) { var t = ECR_TYPES[k]; return '<option value="' + k + '"' + (k === d.type ? ' selected' : '') + '>' + ecrEsc(t.label) + (k === 'custom' ? '' : ' — ' + wtxt(t)) + '</option>'; }).join('') + '</select></label>' +
    (d.type === 'custom' ? ['ww', 'pt', 'ex'].map(function(k) { return k.toUpperCase() + ' <input' + dis + ' type="number" min="0" max="100" value="' + ((d.w || {})[k] != null ? d.w[k] : {ww: 20, pt: 50, ex: 30}[k]) + '" onchange="ecrSetW(\'' + k + '\',this.value)" style="width:52px;padding:4px;border:1px solid #CBD5E1;border-radius:6px">%'; }).join(' ') : '') +
    '<span style="color:#475569">' + sp.parts.map(function(p) { return (p.label ? (p.grp.indexOf('Written') === 0 ? 'WW ' : 'PT ') + p.label : (p.grp.indexOf('Written') === 0 ? 'WW' : 'PT')) + ' <b>' + p.w + '%</b>'; }).join(' · ') +
    (sp.ex ? ' · EX <b>' + sp.ex + '%</b>' + (sp.teOnly ? ' (TE lang)' : ' (ST1 30% · ST2 30% · TE 40%)') : '') + '</span>' +
    '<span style="width:100%;color:#64748B;font-size:11.5px">' + (ecrZeroBased() ? 'Zero-based grading: TG = IG (binilog), pinakamababa 60.' : 'SY 2026–2027: Adjusted Transmutation Table (IG 70.00 = 75; pinakamababa 60).') +
    ' I-type muna ang <b>HPS</b> sa unang row. Puwedeng i-paste mula sa Excel (i-click ang unang kahon, Ctrl+V). Blangkong score = 0. Gamitin ang <b>+ / −</b> sa itaas ng bawat bahagi para magdagdag o magbawas ng column.</span>';
}
function ecrSetType(t) { _ecr.doc.type = t; if (t === 'custom' && !_ecr.doc.w) _ecr.doc.w = {ww: 20, pt: 50, ex: 30}; ecrEnsure(_ecr.doc); _ecr.dirty = true; ecrRenderCtl(); ecrRender(); }
function ecrSetW(k, v) { _ecr.doc.w = _ecr.doc.w || {}; _ecr.doc.w[k] = Math.max(0, Math.min(100, +v || 0)); _ecr.dirty = true; ecrRenderCtl(); ecrRender(); }
function ecrCols(k, delta) {
  var h = _ecr.doc.hps[k], max = 20;
  if (delta > 0) { if (h.length >= max) { toast('Hanggang ' + max + ' lang.', 'er'); return; } h.push(null); }
  else {
    if (h.length <= 1) return;
    var i = h.length - 1, used = ecrNum(h[i]) !== null || Object.keys(_ecr.doc.scores).some(function(l) { return ecrNum(((_ecr.doc.scores[l] || {})[k] || [])[i]) !== null; });
    if (used && !confirm('May laman ang huling column. Burahin?')) return;
    h.pop(); Object.keys(_ecr.doc.scores).forEach(function(l) { var a = (_ecr.doc.scores[l] || {})[k]; if (a) a.length = Math.min(a.length, h.length); });
  }
  _ecr.dirty = true; ecrRender();
}

// ---------- Table ----------
function ecrRender() {
  var d = _ecr.doc, sp = ecrSpec(d), ro = _ecr.lock ? ' disabled' : '';
  var TH = 'position:sticky;background:#1B2A4A;color:#fff;padding:4px 3px;font-size:11px;border:1px solid #334155;z-index:2;';
  var th1 = function(t, cs, rs, extra) { return '<th' + (cs ? ' colspan="' + cs + '"' : '') + (rs ? ' rowspan="' + rs + '"' : '') + ' style="' + TH + 'top:0;' + (extra || '') + '">' + t + '</th>'; };
  var th2 = function(t, cs) { return '<th' + (cs ? ' colspan="' + cs + '"' : '') + ' style="' + TH + 'top:24px;background:#334155">' + t + '</th>'; };
  var th3 = function(t) { return '<th style="position:sticky;top:48px;background:#E2E8F0;color:#1B2A4A;padding:3px;font-size:11px;border:1px solid #CBD5E1;z-index:2">' + t + '</th>'; };
  var inp = function(cls, attrs, val) { return '<input class="' + cls + '"' + attrs + ro + ' inputmode="decimal" value="' + (val === null || val === undefined ? '' : val) + '" style="width:40px;padding:3px 2px;text-align:center;border:1px solid #CBD5E1;border-radius:4px;font-size:12px">'; };
  var cell = 'style="border:1px solid #E2E8F0;padding:2px;text-align:center;font-size:12px"';
  var calc = 'style="border:1px solid #E2E8F0;padding:2px 4px;text-align:center;font-size:12px;background:#F8FAFC;color:#334155"';
  var pm = function(k) { return _ecr.lock ? '' : ' <span style="white-space:nowrap"><button class="no3d" onclick="ecrCols(\'' + k + '\',-1)" style="border:none;background:#475569;color:#fff;border-radius:4px;width:18px;height:18px;line-height:16px;cursor:pointer;font-size:12px">&minus;</button> <button class="no3d" onclick="ecrCols(\'' + k + '\',1)" style="border:none;background:#475569;color:#fff;border-radius:4px;width:18px;height:18px;line-height:16px;cursor:pointer;font-size:12px">+</button></span>'; };
  // Hanay 1: pangkat (WW, PT, EX); hanay 2: domain/part; hanay 3: numero ng column
  var grps = [], gspan = {};
  sp.parts.forEach(function(p) { var n = d.hps[p.k].length + 3; if (!gspan[p.grp]) { gspan[p.grp] = 0; grps.push(p.grp); } gspan[p.grp] += n; });
  var r1 = th1('#', 0, 3) + th1('Pangalan', 0, 3, 'left:0;min-width:200px;text-align:left;z-index:3') +
    grps.map(function(g) { return th1(g + ' (' + sp.grpW[g] + '%)', gspan[g]); }).join('') +
    (sp.ex ? th1('Examinations (' + sp.ex + '%)', sp.exK.length + 2) : '') + th1('IG', 0, 3) + th1('TG', 0, 3) + th1('Descriptor', 0, 3);
  var r2 = sp.parts.map(function(p) { return th2((p.label ? p.label + ' (' + p.w + '%)' : 'Mga Gawain') + pm(p.k), d.hps[p.k].length + 3); }).join('') +
    (sp.ex ? th2(sp.teOnly ? 'TE' : 'ST1 30% · ST2 30% · TE 40%', sp.exK.length + 2) : '');
  var r3 = sp.parts.map(function(p) { return d.hps[p.k].map(function(_, i) { return th3(i + 1); }).join('') + th3('Total') + th3('PS') + th3('WS'); }).join('') +
    (sp.ex ? sp.exK.map(function(k) { return th3(k.toUpperCase()); }).join('') + th3('PS') + th3('WS') : '');
  var hsum = function(k) { return (d.hps[k] || []).reduce(function(a, v) { return a + (ecrNum(v) || 0); }, 0) || ''; };
  var hpsRow = '<tr style="background:#FFFBEB"><td ' + cell + '></td><td style="position:sticky;left:0;background:#FFFBEB;border:1px solid #E2E8F0;padding:4px 6px;font-size:12px;font-weight:700;z-index:1">HIGHEST POSSIBLE SCORE</td>' +
    sp.parts.map(function(p) { return d.hps[p.k].map(function(v, i) { return '<td ' + cell + '>' + inp('ecrH', ' data-k="' + p.k + '" data-i="' + i + '"', v) + '</td>'; }).join('') +
      '<td ' + calc + ' data-ht="' + p.k + '"><b>' + hsum(p.k) + '</b></td><td ' + calc + '>100</td><td ' + calc + '>' + p.w + '%</td>'; }).join('') +
    (sp.ex ? sp.exK.map(function(k) { return '<td ' + cell + '>' + inp('ecrH', ' data-k="' + k + '"', d.hps[k]) + '</td>'; }).join('') + '<td ' + calc + '>100</td><td ' + calc + '>' + sp.ex + '%</td>' : '') +
    '<td ' + calc + '>100</td><td ' + calc + '>100</td><td ' + calc + '></td></tr>';
  var body = '', lastMale = null, n = 0;
  _ecr.learners.forEach(function(L) {
    if (L.male !== lastMale) { lastMale = L.male; body += '<tr><td colspan="999" style="background:#1B2A4A;color:#fff;font-weight:700;font-size:11.5px;padding:4px 8px">' + (L.male ? 'MALE' : 'FEMALE') + '</td></tr>'; }
    var s = d.scores[L.lrn] || {};
    body += '<tr data-lrn="' + L.lrn + '"><td ' + cell + '>' + (++n) + '</td><td style="position:sticky;left:0;background:#fff;border:1px solid #E2E8F0;padding:3px 6px;font-size:12px;white-space:nowrap;z-index:1" title="' + L.lrn + '">' + ecrEsc(L.name) + '</td>' +
      sp.parts.map(function(p) { return d.hps[p.k].map(function(_, i) { return '<td ' + cell + '>' + inp('ecrS', ' data-k="' + p.k + '" data-i="' + i + '"', (s[p.k] || [])[i]) + '</td>'; }).join('') +
        '<td ' + calc + ' data-o="' + p.k + 't"></td><td ' + calc + ' data-o="' + p.k + 'ps"></td><td ' + calc + ' data-o="' + p.k + 'ws"></td>'; }).join('') +
      (sp.ex ? sp.exK.map(function(k) { return '<td ' + cell + '>' + inp('ecrS', ' data-k="' + k + '"', s[k]) + '</td>'; }).join('') + '<td ' + calc + ' data-o="exps"></td><td ' + calc + ' data-o="exws"></td>' : '') +
      '<td ' + calc + ' data-o="ig"></td><td style="border:1px solid #E2E8F0;padding:2px 6px;text-align:center;font-size:13px;font-weight:700" data-o="tg"></td><td ' + calc + ' data-o="desc"></td></tr>';
  });
  var wrap = document.getElementById('ecrWrap');
  wrap.innerHTML = _ecr.learners.length ? '<table id="ecrTbl" style="border-collapse:collapse;min-width:100%"><thead><tr>' + r1 + '</tr><tr>' + r2 + '</tr><tr>' + r3 + '</tr></thead><tbody>' + hpsRow + body + '</tbody></table>'
    : '<div style="padding:30px;text-align:center;color:#64748B">Walang learner sa section na ito.</div>';
  var t = document.getElementById('ecrTbl'); if (!t) return;
  t.addEventListener('input', ecrOnInput);
  t.addEventListener('paste', ecrOnPaste);
  t.addEventListener('keydown', ecrOnKey);
  ecrRecalcAll();
}

function ecrSetVal(inpEl, raw) {
  var k = inpEl.getAttribute('data-k'), i = inpEl.getAttribute('data-i'), v = ecrNum(raw), d = _ecr.doc;
  if (String(raw).trim() !== '' && v === null) { inpEl.style.background = '#FEE2E2'; inpEl.dataset.bad = '1'; return false; }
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
  el.style.background = ''; el.dataset.bad = '';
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
    line.split('\t').forEach(function(val, dc) { var x = row[c0 + dc]; if (!x) return; x.value = val.trim(); x.style.background = ''; x.dataset.bad = ''; ecrSetVal(x, x.value); });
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
  var lrn = tr.getAttribute('data-lrn'), r = ecrCompute(_ecr.doc, lrn), h = _ecr.doc.hps;
  var set = function(o, v) { var c = tr.querySelector('[data-o="' + o + '"]'); if (c) c.textContent = (v === null || v === undefined) ? '' : v; };
  Object.keys(r.parts).forEach(function(k) { var p = r.parts[k]; set(k + 't', p.tot === null ? '' : ecrFmt(p.tot)); set(k + 'ps', ecrFmt(p.ps)); set(k + 'ws', ecrFmt(p.ws)); });
  set('exps', r.ex ? ecrFmt(r.ex.ps) : ''); set('exws', r.ex ? ecrFmt(r.ex.ws) : '');
  set('ig', r.ig === null ? '' : ecrFmt(r.ig)); set('tg', r.tg); set('desc', r.tg === null ? '' : (typeof gradeDescriptor === 'function' ? gradeDescriptor(r.tg) : ''));
  var tgc = tr.querySelector('[data-o="tg"]'); if (tgc) tgc.style.color = r.tg !== null && r.tg < 75 ? '#b91c1c' : '#166534';
  [].forEach.call(tr.querySelectorAll('input.ecrS'), function(x) {
    var k = x.getAttribute('data-k'), i = x.getAttribute('data-i'), hv = ecrNum(i !== null ? (h[k] || [])[+i] : h[k]), v = ecrNum(x.value);
    var bad = (x.value.trim() !== '' && v === null) || (v !== null && ((hv !== null && v > hv) || v < 0));
    x.dataset.bad = bad ? '1' : '';
    x.style.background = bad ? '#FEE2E2' : (x.value.trim() === '' && hv ? '#FFFBEB' : '');
  });
  return r;
}
function ecrRecalcAll() {
  var d = _ecr.doc, done = 0, inc = 0;
  [].forEach.call(document.querySelectorAll('#ecrTbl [data-ht]'), function(c) { var k = c.getAttribute('data-ht'); c.innerHTML = '<b>' + ((d.hps[k] || []).reduce(function(a, v) { return a + (ecrNum(v) || 0); }, 0) || '') + '</b>'; });
  [].forEach.call(document.querySelectorAll('#ecrTbl tr[data-lrn]'), function(tr) { var r = ecrRecalcRow(tr); if (r.tg !== null) done++; if (r.any && r.blanks) inc++; });
  var over = document.querySelectorAll('#ecrTbl input.ecrS[data-bad="1"]').length;
  var st = document.getElementById('ecrStat');
  if (st) st.innerHTML = '<b>' + done + '</b> / ' + _ecr.learners.length + ' may Term Grade' + (inc ? ' · <span style="color:#b45309">' + inc + ' may blangkong score (bilang na 0)</span>' : '') +
    (over ? ' · <span style="color:#b91c1c">' + over + ' score na lampas sa HPS o hindi tanggap</span>' : '') + (_ecr.dirty ? ' · <i>hindi pa naka-save</i>' : '');
}

// Burahin ang laman ng class record na ito (scores, at kung gusto, pati HPS). Hindi ginagalaw ang na-post na Term Grades.
function ecrClear() {
  if (!_ecr || _ecr.lock) return;
  var withHps = confirm('Burahin ang LAHAT ng score sa class record na ito?\n\n' + _ecr.subject + ' · ' + _ecr.cls + ' · ' + _ecr.term.replace('_', ' ') +
    '\n\nOK = burahin ang mga score AT ang HPS\nCancel = huwag ituloy');
  if (!withHps) return;
  if (!confirm('Sigurado ka ba? Hindi na ito maibabalik pagka-save.\n\nPaalala: ang mga Term Grade na NA-POST na ay hindi mabubura dito.')) return;
  var cls = _ecr.cls, subject = _ecr.subject, term = _ecr.term, gkey = getGradeKey(cls, term);
  var sheet = loadData(gkey, {}) || {}, posted = Object.keys(sheet).filter(function(l) { return sheet[l] && sheet[l].grades && sheet[l].grades[subject] !== undefined && sheet[l].grades[subject] !== ''; }).length;
  var alsoPosted = posted > 0 && confirm('Burahin din ang na-post na Term Grades ng ' + subject + ' sa grade sheet (' + posted + ' learner, ' + term.replace('_', ' ') + ')?\n\n' +
    'OK = burahin din (mawawala sa Grades, SF9, Summary at view ng estudyante)\nCancel = huwag; class record lang ang buburahin\n\nAng ' + subject + ' lang ang tatamaan; hindi gagalawin ang ibang subject.');
  var d = _ecr.doc;
  d.scores = {};
  Object.keys(d.hps).forEach(function(k) { if (Array.isArray(d.hps[k])) d.hps[k] = d.hps[k].map(function() { return null; }); else d.hps[k] = null; });
  _ecr.dirty = true; ecrRender();
  ecrSave(true).then(function() {
    if (!alsoPosted) return 0;
    var n = 0;
    return atomicUpdate(gkey, {}, function(cur) {
      cur = cur || {}; n = 0;
      Object.keys(cur).forEach(function(l) { var g = cur[l] && cur[l].grades; if (g && g[subject] !== undefined) { delete g[subject]; n++; } });
      return cur;
    }).then(function() { return n; });
  }).then(function(n) {
    toast('Nabura ang laman ng class record' + (alsoPosted ? ' at ang ' + n + ' na-post na Term Grade ng ' + subject : '') + '.', 'su');
    try { renderGradeEncode(); } catch (e) {}
  }).catch(function(e) { if (e) toast('Hindi natapos ang pagbura: ' + (e.code || e.message || e), 'er'); });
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
    toast(e && e.code === 'permission-denied' ? 'Hindi na-save: wala kang pahintulot o naka-lock.' : 'Hindi na-save: ' + (e && (e.code || e.message)), 'er');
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
    if (_ecr && confirm('Na-post na ang Term Grades.\n\nI-download ang kopya mo ng class record (Excel)?')) ecrDownload();
  }).catch(function(e) { if (e) toast('Hindi na-post: ' + (e.code || e.message || e), 'er'); });
}

// ---------- Print / Excel ----------
function ecrBuildHtml() {
  var d = _ecr.doc, sp = ecrSpec(d);
  var th = function(t, cs, rs) { return '<th' + (cs ? ' colspan="' + cs + '"' : '') + (rs ? ' rowspan="' + rs + '"' : '') + '>' + t + '</th>'; };
  var grps = [], gspan = {};
  sp.parts.forEach(function(p) { var n = d.hps[p.k].length + 3; if (!gspan[p.grp]) { gspan[p.grp] = 0; grps.push(p.grp); } gspan[p.grp] += n; });
  var h1 = '<tr>' + th('#', 0, 3) + th('Name', 0, 3) + grps.map(function(g) { return th(g + ' (' + sp.grpW[g] + '%)', gspan[g]); }).join('') +
    (sp.ex ? th('Examinations (' + sp.ex + '%)', sp.exK.length + 2) : '') + th('IG', 0, 3) + th('TG', 0, 3) + th('Descriptor', 0, 3) + '</tr>';
  var h2 = '<tr>' + sp.parts.map(function(p) { return th(p.label ? p.label + ' (' + p.w + '%)' : '', d.hps[p.k].length + 3); }).join('') + (sp.ex ? th('', sp.exK.length + 2) : '') + '</tr>';
  var h3 = '<tr>' + sp.parts.map(function(p) { return d.hps[p.k].map(function(_, i) { return th(i + 1); }).join('') + th('Total') + th('PS') + th('WS'); }).join('') +
    (sp.ex ? sp.exK.map(function(k) { return th(k.toUpperCase()); }).join('') + th('PS') + th('WS') : '') + '</tr>';
  var td = function(v) { return '<td>' + (v === null || v === undefined ? '' : v) + '</td>'; };
  var hsum = function(k) { return (d.hps[k] || []).reduce(function(a, v) { return a + (ecrNum(v) || 0); }, 0); };
  var hps = '<tr style="font-weight:bold">' + td('') + '<td style="text-align:left">HIGHEST POSSIBLE SCORE</td>' +
    sp.parts.map(function(p) { return d.hps[p.k].map(td).join('') + td(hsum(p.k)) + td(100) + td(p.w + '%'); }).join('') +
    (sp.ex ? sp.exK.map(function(k) { return td(d.hps[k]); }).join('') + td(100) + td(sp.ex + '%') : '') + td(100) + td(100) + td('') + '</tr>';
  var body = '', last = null, n = 0;
  _ecr.learners.forEach(function(L) {
    if (L.male !== last) { last = L.male; body += '<tr><td colspan="999" class="section-label">' + (L.male ? 'MALE' : 'FEMALE') + '</td></tr>'; }
    var s = d.scores[L.lrn] || {}, r = ecrCompute(d, L.lrn);
    body += '<tr>' + td(++n) + '<td style="text-align:left">' + ecrEsc(L.name) + '</td>' +
      sp.parts.map(function(p) { var x = r.parts[p.k]; return d.hps[p.k].map(function(_, i) { return td((s[p.k] || [])[i]); }).join('') + td(x.tot === null ? '' : ecrFmt(x.tot)) + td(ecrFmt(x.ps)) + td(ecrFmt(x.ws)); }).join('') +
      (sp.ex ? sp.exK.map(function(k) { return td(s[k]); }).join('') + td(r.ex ? ecrFmt(r.ex.ps) : '') + td(r.ex ? ecrFmt(r.ex.ws) : '') : '') +
      td(r.ig === null ? '' : ecrFmt(r.ig)) + '<td class="' + (r.tg !== null && r.tg < 75 ? 'failed' : 'passed') + '"><b>' + (r.tg === null ? '' : r.tg) + '</b></td>' + td(r.tg === null ? '' : gradeDescriptor(r.tg)) + '</tr>';
  });
  var title = 'CLASS RECORD — ' + _ecr.subject + ' — ' + _ecr.term.replace('_', ' ');
  var html = '<!DOCTYPE html><html><head><title>Class Record - ' + ecrEsc(_ecr.subject) + ' - ' + ecrEsc(_ecr.cls) + ' - ' + _ecr.term.replace('_', ' ') + '</title>' + getPrintStyles() +
    '<style>@page{size:landscape}td,th{font-size:9.5px;padding:2px 3px}</style></head><body data-orient="landscape">' + getPrintHeader(ecrEsc(title), _ecr.cls) +
    '<table><thead>' + h1 + h2 + h3 + '</thead><tbody>' + hps + body + '</tbody></table>' +
    '<p style="font-size:11px;margin:6px 0">' + ecrEsc((ECR_TYPES[d.type] || {}).label || '') + ' · ' + (ecrZeroBased() ? 'Zero-based grading' : 'Adjusted Transmutation Table (DO 15, s. 2026)') + '</p>' +
    '<div class="sig-block"><div class="sig-line">' + ecrEsc(((curUser && (typeof officialTeacherName === 'function' ? officialTeacherName() : curUser.fname + ' ' + curUser.lname)) || '')) + '<br>Subject Teacher</div><div class="sig-line">___________________<br>School Head</div></div></body></html>';
  return html;
}
function ecrPrint() { openPrintWindow(ecrBuildHtml()); }

// Direktang i-download ang class record bilang Excel (kopya ng guro), parehong ayos ng print
function ecrDownload() {
  if (!_ecr) return;
  var html = ecrBuildHtml();
  var ifr = document.createElement('iframe');
  ifr.style.cssText = 'position:fixed;left:-10000px;top:0;width:1200px;height:800px;border:0';
  document.body.appendChild(ifr);
  var w = ifr.contentWindow; w.document.open(); w.document.write(html); w.document.close();
  setTimeout(function() {
    try { printWinToExcel(w); } catch (e) { toast('Hindi ma-download: ' + e.message, 'er'); }
    setTimeout(function() { ifr.remove(); }, 8000);
  }, 300);
}
