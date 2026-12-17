// ============================================
// SF9 (LEARNER'S PERFORMANCE REPORT): kapareho ng format ng SF9 sheet ng paaralan
// (Electronic Class Record, "SF9" tab): dalawang pahina sa kalahati ng letter (5.5 x 8.5 in, portrait), Bookman Old Style.
//   Pahina 1: header, learner info, liham sa magulang, Learning Progress and Achievement
//             (Core / Elective, Units, Final Grade, Remarks, General Average), Performance Descriptors
//   Pahina 2: Attendance, Teacher's Comments (awtomatiko ayon sa term average), pirma ng magulang,
//             Certificate of Transfer, Cancellation of Eligibility to Transfer
// Isang print window para sa lahat ng napiling learner (isang SF9 = dalawang pahina).
// ============================================

var SF9_VERSION = '20261217a';
var SF9_TERMS = ['Term_1', 'Term_2', 'Term_3'];
var SF9_MONTHS = ['Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec', 'Jan', 'Feb', 'Mar', 'Apr'];
// Awtomatikong komento ng adviser (pareho sa "AUTO REMARKS TABLE" ng SF9 sheet)
var SF9_REMARKS = [
  [90, 'Advancing. Demonstrated outstanding performance across all learning areas. Continue to encourage reading and creative work at home.'],
  [85, 'Benchmarking. Performs very well and participates actively in class activities. Keep up the good study habits and regular attendance.'],
  [75, 'Connecting. Has reached the expected level of performance. Encouraged to keep practicing and asking questions to further improve the grades.'],
  [70, 'Developing. Shows initial progress but has not yet reached the expected level. Needs additional practice and guidance at home with assignments.'],
  [0, 'Emerging. Needs intensive intervention and regular class attendance. Kindly coordinate with the adviser to discuss a remediation plan.']
];
var SF9_BELOW75 = ' Please give special attention to the subjects with grades below 75.';

function sf9Esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function(c) { return {'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]; }); }
function sf9Num(v) { var n = (v === '' || v === null || v === undefined) ? NaN : Number(v); return isNaN(n) ? null : n; }
function sf9Avg(list) {
  var v = list.map(sf9Num).filter(function(x) { return x !== null; });
  return v.length ? Math.round(v.reduce(function(a, b) { return a + b; }, 0) / v.length) : null;
}
function sf9Has(s, words) { var l = String(s).toLowerCase(); return words.some(function(w) { return l.indexOf(w.toLowerCase()) > -1; }); }

// Pangalan lang ng section para sa SF9: inaalis ang "GRADE 12", ang strand (ABM, HUMSS, STEM...) at mga gitling.
// Hal. "GRADE 12-ABM APOLLO" -> "APOLLO", "STEM 12 STEM - ZEUS" -> "ZEUS", "GRADE 8 DATE PALM" -> "DATE PALM"
var SF9_STRANDS = ['GRADE', 'ACADEMIC', 'ABM', 'HUMSS', 'STEM', 'GAS', 'TVL', 'ICT', 'TECHPRO', 'TECH-PRO', 'ASSH'];
function sf9SectionName(cls) {
  var parts = String(cls || '').split(/[\s\-\u2013_]+/).filter(function(w) {
    return w && !/^\d+$/.test(w) && SF9_STRANDS.indexOf(w.toUpperCase()) === -1;
  });
  return parts.length ? parts.join(' ') : String(cls || '').replace(/^\s*GRADE\s*\d+\s*[-\u2013]?\s*/i, '').trim();
}

// Lahat ng kailangan para sa SF9 ng isang section
function sf9Context(cls) {
  var settings = loadData('settings', DEFAULT_SETTINGS) || {};
  var secs = (settings.sections && settings.sections.length > 0) ? settings.sections : DEFAULT_SECTIONS;
  var secObj = secs.find(function(s) { return typeof s === 'object' && s.name === cls; }) || {};
  var byTerm = {}, all = [];
  SF9_TERMS.forEach(function(t) {
    byTerm[t] = getSubjectsForSection(cls, secs, t) || [];
    byTerm[t].forEach(function(s) { if (all.indexOf(s) === -1) all.push(s); });
  });
  var termData = {};
  SF9_TERMS.forEach(function(t) { termData[t] = loadData(getGradeKey(cls, t), {}) || {}; });
  var gm = cls.match(/GRADE\s*-?\s*(\d+)/i) || cls.match(/\b(7|8|9|10|11|12)\b/), gradeLevel = gm ? gm[1] : '';
  var isSHS = parseInt(gradeLevel, 10) >= 11;
  var find = function(words, not) {
    return all.find(function(s) { return sf9Has(s, words) && !(not && sf9Has(s, not)); }) || '';
  };
  // Bagong SHS curriculum (Grade 11): 5 core subject na may units
  var core = {
    combined: all.find(function(s) { return sf9Has(s, ['Effective Communication']) && sf9Has(s, ['Mabisang Komunikasyon']); }) || '',
    ec: find(['Effective Communication'], ['Mabisang']),
    mk: find(['Mabisang Komunikasyon'], ['Effective']),
    gm: find(['General Mathematics']),
    gs: find(['General Science']),
    lcs: find(['Life and Career', 'Life & Career']),
    pklp: find(['Pag-Aaral ng Kasa', 'Pag-aaral ng Kasa', 'PKLP', 'Kasaysayan at Lipunan', 'Kasanayan at Lipunan'])
  };
  var coreCount = [core.combined || core.ec || core.mk, core.gm, core.gs, core.lcs, core.pklp].filter(Boolean).length;
  var newSHS = isSHS && coreCount >= 3;
  var coreList = [core.combined, core.ec, core.mk, core.gm, core.gs, core.lcs, core.pklp].filter(Boolean);
  var electives = newSHS ? all.filter(function(s) { return coreList.indexOf(s) === -1 && !sf9Has(s, ['Homeroom']); }) : [];
  var cluster = String(secObj.cluster || '');
  var track = !isSHS ? '' : (secObj.track || (/ict|techpro|tech-pro|tvl/i.test(cluster + ' ' + cls) ? 'TechPro' : 'Academic'));
  var att = loadData('attendance_' + cls.replace(/\s/g, '_'), {}) || {};
  var u = (typeof curUser !== 'undefined' && curUser) || {};
  return {
    cls: cls, settings: settings, byTerm: byTerm, all: all, termData: termData, gradeLevel: gradeLevel,
    section: sf9SectionName(cls), isSHS: isSHS, newSHS: newSHS, core: core,
    electives: electives, track: track, att: att,
    schoolName: String((settings.schoolName && settings.schoolName.length > 20) ? settings.schoolName : 'Dr. Bonifacio A. Masilungan Integrated National High School').toUpperCase(),
    schoolYear: String(settings.schoolYear || '').replace(/^S\.?Y\.?\s*/i, ''),
    schoolHead: String(settings.schoolHead || settings.principal || 'MELITA P. OPINA').toUpperCase(),
    schoolHeadTitle: settings.schoolHeadTitle || 'Assistant School Principal II',
    adviser: (typeof officialTeacherName === 'function' ? officialTeacherName(u) : ((u.fname || '') + ' ' + (u.lname || '')).trim().toUpperCase()),
    info: (typeof _sf9Info !== 'undefined' && _sf9Info[cls]) || {}
  };
}

function sf9Students(cls) {
  var list = (loadData('students', DEFAULT_STUDENTS) || []).filter(function(s) { return s.grade === cls && s.status === 'Active'; });
  // Kasama ang mga nasa SF1 na in-import ng adviser pero wala pa sa Students
  if (typeof sf1MlRows === 'function') {
    var have = {}; list.forEach(function(s) { have[s.lrn] = 1; });
    sf1MlRows(cls).forEach(function(r) { if (!have[r.lrn]) list.push({lrn: r.lrn, name: r.name, gender: r.gender, grade: cls, status: 'Active'}); });
  }
  // Lalaki muna, saka babae; alpabetikal ayon sa apelyido (gaya ng class record)
  var male = list.filter(function(s) { return /^m/i.test(s.gender || ''); }), female = list.filter(function(s) { return !/^m/i.test(s.gender || ''); });
  var srt = function(a) { return typeof sortByLastName === 'function' ? sortByLastName(a, function(s) { return s.name; }) : a; };
  return srt(male).concat(srt(female));
}

// Lahat ng grade at kalkulasyon ng isang learner
function sf9Learner(ctx, lrn) {
  var g = function(t, subj) { var r = ctx.termData[t][lrn]; return (r && r.grades && subj) ? sf9Num(r.grades[subj]) : null; };
  var student = (loadData('students', DEFAULT_STUDENTS) || []).find(function(s) { return s.lrn === lrn; }) || {lrn: lrn};
  var recName = '';
  SF9_TERMS.forEach(function(t) { var r = ctx.termData[t][lrn]; if (!recName && r && r.name) recName = r.name; });
  // Kung galing sa SF1: opisyal na pangalan na may middle name (APELYIDO, PANGALAN EXT. GITNA)
  var ml = (typeof sf1MlFind === 'function' && ctx.cls) ? sf1MlFind(ctx.cls, lrn) : null;
  if (ml && ml.last) student = Object.assign({}, student, {sf1: true, last: ml.last, first: ml.first, mid: ml.mid, ext: ml.ext});
  var sf1Name = (student.sf1 && student.last) ? student.last + ', ' + [student.first, student.ext, student.mid].filter(Boolean).join(' ') : '';
  var name = String(sf1Name || recName || student.name || lrn).toUpperCase();
  var rows = [], below = {Term_1: 0, Term_2: 0, Term_3: 0}, termVals = {Term_1: [], Term_2: [], Term_3: []};
  var add = function(row) {
    rows.push(row);
    if (row.counts) SF9_TERMS.forEach(function(t, i) { var v = row.t[i]; if (v !== null && v !== undefined) { termVals[t].push(v); if (v < 75) below[t]++; } });
  };
  var yearComplete;
  if (ctx.newSHS) {
    var c = ctx.core;
    var combinedT = SF9_TERMS.map(function(t) {
      var v = g(t, c.combined);
      return v !== null ? v : sf9Avg([g(t, c.ec), g(t, c.mk)]);
    });
    var coreRows = [
      {name: 'Effective Communication /Mabisang Komunikasyon', t: combinedT, units: 6, key: true},
      {name: 'Effective Communication', t: SF9_TERMS.map(function(t) { return g(t, c.ec); }), sub: true},
      {name: 'Mabisang Komunikasyon', t: SF9_TERMS.map(function(t) { return g(t, c.mk); }), sub: true},
      {name: 'General Mathematics', t: SF9_TERMS.map(function(t) { return g(t, c.gm); }), units: 6, key: true},
      {name: 'General Science', t: SF9_TERMS.map(function(t) { return g(t, c.gs); }), units: 6, key: true},
      {name: 'Life and Career Skills', t: SF9_TERMS.map(function(t) { return g(t, c.lcs); }), units: 6, key: true},
      {name: 'Pag-Aaral ng Kasanayan at Lipunang Pilipino', t: SF9_TERMS.map(function(t) { return g(t, c.pklp); }), units: 6, key: true}
    ];
    // Final grade ng core: kapag kumpleto na ang Term 3 ng lahat ng core (gaya ng SF9 sheet)
    yearComplete = coreRows.filter(function(r) { return r.key; }).every(function(r) { return r.t[2] !== null; });
    coreRows.forEach(function(r) {
      r.final = yearComplete ? sf9Avg(r.t) : null;
      r.remarks = (r.key && r.final !== null) ? (r.final >= 75 ? 'Passed' : 'Failed') : '';
      r.counts = !!r.key; r.group = 'core';
      add(r);
    });
    // Iba-iba ang elective ng bawat learner: ipakita lang ang may grade siya sa kahit isang term.
    // (Kapag wala pa siyang kahit isang elective grade, ipakita ang lahat ng elective ng section.)
    var hasAny = function(subj) { return SF9_TERMS.some(function(t) { return g(t, subj) !== null; }); };
    var mine = ctx.electives.filter(hasAny);
    (mine.length ? mine : ctx.electives).forEach(function(s) {
      var offered = SF9_TERMS.map(function(t) { return ctx.byTerm[t].indexOf(s) > -1; });
      var t = SF9_TERMS.map(function(tm, i) { return offered[i] ? g(tm, s) : null; });
      var fin = sf9Avg(t);
      var nOff = offered.filter(Boolean).length || 1;
      add({name: s, t: t, offered: offered, units: 3 * nOff, final: fin, remarks: fin === null ? '' : (fin >= 75 ? 'Passed' : 'Failed'), counts: true, group: 'elective'});
    });
  } else if (!ctx.isSHS) {
    // JHS (Grade 7-10): nakapirming pagkakasunod gaya ng SF9 ng JHS; MAPEH = average ng Music and Arts at PE and Health.
    // Hinahanap ang grade ayon sa uri ng subject (hindi eksaktong pangalan), kaya pareho ang "AP" at
    // "Araling Panlipunan (AP)", ang "EsP" at "GMRC / Values Education", ang "TLE" at "EPP/TLE", atbp.
    var AREAS = [
      ['Filipino', /filipino/i],
      ['English', /english/i],
      ['Mathematics', /math/i],
      ['Science', /science/i],
      ['Araling Panlipunan (AP)', /araling|panlipunan|^\s*ap\s*$/i],
      ['GMRC / Values Education', /gmrc|values|edukasyon sa pagpapakatao|^\s*esp\s*$/i],
      ['EPP/TLE', /\btle\b|\bepp\b|technology and livelihood|livelihood/i]
    ];
    var RE_MAPEH = /^\s*mapeh\s*$/i, RE_MUS = /music/i, RE_PE = /physical|^\s*p\.?\s*e\.?\b|health/i, RE_SPA = /special program|\bspa\b/i;
    var ALL_RE = AREAS.map(function(x) { return x[1]; }).concat([RE_MAPEH, RE_MUS, RE_PE, RE_SPA, /homeroom/i]);
    var recG = function(t) { var r = ctx.termData[t][lrn]; return (r && r.grades) || {}; };
    var tvRe = function(re) {
      return SF9_TERMS.map(function(t) {
        var gr = recG(t), k = Object.keys(gr).find(function(x) { return re.test(x) && sf9Num(gr[x]) !== null; });
        return k ? sf9Num(gr[k]) : null;
      });
    };
    var mus = tvRe(RE_MUS), pe = tvRe(RE_PE), direct = tvRe(RE_MAPEH);
    var mapeh = SF9_TERMS.map(function(t, i) { return direct[i] !== null ? direct[i] : sf9Avg([mus[i], pe[i]]); });
    var main = AREAS.map(function(a) { return {name: a[0], t: tvRe(a[1]), key: true}; });
    main.push({name: 'MAPEH', t: mapeh, key: true});
    // Ibang subject (wala sa listahan) na may grade ang learner: idagdag sa dulo
    var extra = [];
    SF9_TERMS.forEach(function(t) { Object.keys(recG(t)).forEach(function(k) {
      if (extra.indexOf(k) === -1 && !ALL_RE.some(function(re) { return re.test(k); })) extra.push(k);
    }); });
    extra.forEach(function(k) { main.push({name: k, t: SF9_TERMS.map(function(t) { return sf9Num(recG(t)[k]); }), key: true}); });
    yearComplete = main.every(function(r) { return r.t[2] !== null; });
    var fin = function(r) { var complete = r.t.every(function(v) { return v !== null; }); return complete ? sf9Avg(r.t) : null; };
    var rem = function(f) { return f === null ? '' : (f >= 75 ? 'Passed' : 'Failed'); };
    main.forEach(function(r) {
      r.final = fin(r); r.remarks = rem(r.final);
      r.counts = true; r.group = 'jhs';
      add(r);
      if (r.name === 'MAPEH') {
        [['Music and Arts', mus], ['Physical Education and Health', pe]].forEach(function(c) {
          var sub = {name: c[0], t: c[1], sub: true, group: 'jhs', counts: false};
          sub.final = fin(sub); sub.remarks = rem(sub.final);
          add(sub);
        });
      }
    });
    // Huling row: Special Program in the Arts (kasama lang kapag may grade ang learner)
    var spa = {name: 'Special Program in the Arts', t: tvRe(RE_SPA), group: 'jhs', spa: true};
    spa.final = fin(spa); spa.remarks = rem(spa.final);
    spa.key = spa.t.some(function(v) { return v !== null; }); spa.counts = spa.key;
    add(spa);
  } else {
    ctx.all.forEach(function(s) {
      if (sf9Has(s, ['Homeroom'])) return;
      var offered = SF9_TERMS.map(function(t) { return ctx.byTerm[t].indexOf(s) > -1; });
      var t = SF9_TERMS.map(function(tm, i) { return offered[i] ? g(tm, s) : null; });
      var complete = offered.every(function(o, i) { return !o || t[i] !== null; }) && t.some(function(v) { return v !== null; });
      var fin = complete ? sf9Avg(t) : null;
      add({name: s, t: t, offered: offered, final: fin, remarks: fin === null ? '' : (fin >= 75 ? 'Passed' : 'Failed'), counts: true, group: 'flat'});
    });
    yearComplete = rows.length > 0 && rows.every(function(r) { return r.final !== null; });
  }
  // General Average: may timbang ayon sa units (SHS) o simpleng average (JHS / lumang SHS)
  var gen = null, totalUnits = 0;
  rows.forEach(function(r) { if (r.units) totalUnits += r.units; });
  if (yearComplete) {
    var withF = rows.filter(function(r) { return !r.sub && (r.key || r.group === 'elective' || r.group === 'flat') && r.final !== null; });
    if (ctx.newSHS) {
      var su = 0, sw = 0;
      withF.forEach(function(r) { su += r.units; sw += r.final * r.units; });
      gen = su ? Math.round(sw / su) : null;
    } else gen = sf9Avg(withF.map(function(r) { return r.final; }));
  }
  var comments = SF9_TERMS.map(function(t) {
    var avg = sf9Avg(termVals[t]);
    if (avg === null) return '';
    var txt = SF9_REMARKS.find(function(x) { return avg >= x[0]; })[1];
    return txt + (below[t] > 0 ? SF9_BELOW75 : '');
  });
  // Nawawalang grade (para sa paalala bago mag-print)
  var missing = [];
  SF9_TERMS.forEach(function(t, i) {
    var uploaded = Object.keys(ctx.termData[t]).length > 0;
    if (!uploaded) return;
    var miss = rows.some(function(r) { return !r.sub && !(r.spa && !r.key) && (r.key || r.group !== 'core') && (r.offered ? r.offered[i] : true) && r.t[i] === null; });
    if (miss) missing.push('T' + (i + 1));
  });
  var inf = ((ctx.info || {}).learners || {})[lrn] || {};
  var age = sf9Age(sf9ParseDate(inf.birthdate || student.birthdate || '') || '');
  // Attendance kada buwan mula sa "Edad at Attendance"; kung wala, ang kabuuan mula sa Attendance upload
  var att = ctx.att[lrn] || {};
  var pres = inf.present || {}, sdays = (ctx.info || {}).schoolDays || {};
  if (Object.keys(pres).length) {
    var months = {}, td = 0, tp = 0;
    SF9_MONTHS.forEach(function(m) {
      if (sdays[m] !== undefined) { months[m] = {days: sdays[m]}; td += sdays[m]; }
      if (pres[m] !== undefined) { months[m] = months[m] || {}; months[m].present = pres[m]; tp += pres[m]; }
    });
    att = {months: months, totalDays: td, present: tp, absent: Math.max(0, td - tp)};
  }
  var sex = /^m/i.test(student.gender || '') ? 'M' : (/^f/i.test(student.gender || '') ? 'F' : '');
  return {lrn: lrn, name: name, age: age, sex: sex, rows: rows, gen: gen, totalUnits: totalUnits, comments: comments,
          missing: missing, att: att};
}

var SF9_CSS =
  // Ang laki ng papel (@page) ay itinatakda ng print window (#pagecss) ayon sa napiling papel; ang posisyon ng kahon ng sf9Off()
  '*{box-sizing:border-box}' +
  'body{margin:0;font-family:"Bookman Old Style","Bookman","URW Bookman","URW Bookman L","Book Antiqua",Georgia,serif;font-size:10.5pt;color:#000;-webkit-print-color-adjust:exact;print-color-adjust:exact;background:#e5e7eb}' +
  // Kalahati ng letter (5.5 x 8.5 in), portrait: idinisenyo sa 192 x 304 mm at pinaliit sa 67.5% (gaya ng 58% scale ng SF9 sheet)
  // Bawat pahina ay isang .pg na eksaktong kasinlaki ng papel; nasa loob ang .sheet (pinaliit), na inilalagay ng sf9Off()
  '.pg{width:5.5in;height:8.49in;position:relative;overflow:hidden;background:#fff;page-break-after:always;break-after:page}' +
  '.set .pg:last-child{page-break-after:auto;break-after:auto}' +
  '.sheet{width:192mm;height:306mm;zoom:0.675;border:2.2px solid #000;padding:2.5mm 6mm 5mm;background:#fff;position:absolute;left:5.93mm;top:3.7mm;overflow:hidden}' +
  '@media screen{.pg{margin:12px auto;box-shadow:0 2px 12px rgba(0,0,0,.25)}}' +
  '.c{text-align:center}.b{font-weight:bold}.i{font-style:italic}' +
  // Gaya ng SF9 sheet: malalaking logo na nakadikit sa magkabilang gilid ng header text
  '.hdr{display:flex;align-items:flex-start;justify-content:center;gap:3mm;margin-top:1mm}.hdr img{width:27mm;height:27mm;object-fit:contain;flex:0 0 27mm;margin-top:1mm}' +
  '.hdr .t{flex:0 0 auto;text-align:center;line-height:1.25;font-size:10.5pt;white-space:nowrap}' +
  '.u{border-bottom:1px solid #000;display:inline-block;min-height:1.25em;vertical-align:bottom}' +
  'table.g{width:100%;border-collapse:collapse}table.g td,table.g th{border:1px solid #000;padding:1.6mm 1.5mm;font-size:10.5pt;vertical-align:middle}table.g.tight td,table.g.tight th{padding:1.05mm 1.2mm;font-size:10pt}' +
  'table.g th{font-weight:bold;text-align:center}' +
  'table.g td.n{text-align:center}.grey{background:#a6a6a6 !important}' +
  'table.d{margin:1mm 0 0 14mm;border-collapse:collapse}table.d td,table.d th{padding:0.3mm 6mm;font-size:10pt;text-align:center;line-height:1.3}' +
  'table.a{width:100%;border-collapse:collapse}table.a td,table.a th{border:1px solid #000;font-size:10pt;text-align:center;padding:1.4mm 0.6mm}' +
  '.box{border:1px solid #000}.line{border-bottom:1px solid #000}' +
  '.lp{width:11in;height:8.49in;display:flex;overflow:hidden;background:#fff;position:relative;page-break-after:always;break-after:page}' +
  '.set .lp:last-child{page-break-after:auto;break-after:auto}' +
  '.half{width:5.5in;height:100%;position:relative;overflow:hidden;flex:0 0 5.5in}.half.cut{border-left:1px dashed #9ca3af}' +
  'body.rot .lp{transform:rotate(180deg)}' +
  '.set{display:none}body:not(.two) .c2,body.two .c1,body:not(.two) .c2i{display:none}' +
  'body.ltr .pg{width:8.5in;height:10.99in}body.two .calpg{width:11in;height:8.49in}.calbox{position:absolute;left:0;top:0;width:100%;height:100%}' +
  '@media screen{.lp{margin:12px auto;box-shadow:0 2px 12px rgba(0,0,0,.25)}}' +
  '.bar{position:sticky;top:0;z-index:5;background:#1B2A4A;color:#fff;padding:8px 14px;font-family:Arial,sans-serif;font-size:13px}' +
  '.bar .row{display:flex;gap:12px;align-items:center;justify-content:center;flex-wrap:wrap;margin:3px 0}.bar .small{font-size:12px;opacity:.95}' +
  '.bar .grp{display:flex;gap:10px;align-items:center;border-left:1px solid rgba(255,255,255,.3);padding-left:12px}' +
  '.bar label{display:flex;gap:5px;align-items:center;cursor:pointer}.bar .hint{opacity:.75;font-style:italic}' +
  '.bar button{padding:8px 16px;background:#E85D1A;color:#fff;border:none;border-radius:8px;font-size:14px;font-weight:bold;cursor:pointer}' +
  '.bar button.alt{background:#fff;color:#1B2A4A}' +
  '@media print{.bar{display:none}body{background:#fff}.pg,.lp{margin:0;box-shadow:none}.half.cut{border-left-color:#bbb}}';

function sf9FmtG(v) { return v === null || v === undefined ? '' : String(v); }

function sf9Page1(ctx, L) {
  var DEPED = 'data:image/png;base64,' + DEPED_B64, SCHOOL = 'data:image/png;base64,' + SCHOOL_B64;
  var showUnits = ctx.newSHS;
  var cols = showUnits ? 7 : 6;
  var row = function(r) {
    var cells = r.t.map(function(v, i) {
      var grey = r.group === 'elective' && r.offered && !r.offered[i];
      return '<td class="n' + (grey ? ' grey' : '') + '">' + (grey ? '' : sf9FmtG(v)) + '</td>';
    }).join('');
    var nm = r.sub ? '<td class="i" style="padding-left:7mm">' + sf9Esc(r.name) + '</td>' : '<td>' + sf9Esc(r.name) + '</td>';
    return '<tr>' + nm + cells + (showUnits ? '<td class="n b">' + (r.units && !r.sub ? r.units : '') + '</td>' : '') +
      '<td class="n b">' + sf9FmtG(r.final) + '</td><td class="n">' + sf9Esc(r.remarks || '') + '</td></tr>';
  };
  var body = '';
  if (ctx.newSHS) {
    body += '<tr><td colspan="' + cols + '" class="b i">Core Subjects</td></tr>';
    L.rows.filter(function(r) { return r.group === 'core'; }).forEach(function(r) { body += row(r); });
    body += '<tr><td colspan="' + cols + '" class="b i">Elective Subjects</td></tr>';
    var el = L.rows.filter(function(r) { return r.group === 'elective'; });
    el.forEach(function(r) { body += row(r); });
    for (var k = el.length; k < 3; k++) body += '<tr><td>&nbsp;</td><td></td><td></td><td></td><td></td><td></td><td></td></tr>';
  } else {
    L.rows.forEach(function(r) { body += row(r); });
  }
  var genRemarks = L.gen === null ? '' : (L.gen >= 75 ? 'Passed' : 'Failed');
  body += '<tr><td colspan="4" class="c b i" style="font-family:Arial,sans-serif;font-size:11pt">General Average</td>' +
    (showUnits ? '<td class="n b">' + (L.totalUnits || '') + '</td>' : '') +
    '<td class="n b">' + sf9FmtG(L.gen) + '</td><td class="n">' + genRemarks + '</td></tr>';
  // Liitan nang kaunti ang table kapag maraming subject para magkasya sa isang pahina
  var nRows = L.rows.length + (ctx.newSHS ? 3 : 0);
  var tight = nRows > 12 ? ' tight' : '';
  return '<div class="sheet front">' +
    '<div class="hdr"><img src="' + DEPED + '" alt=""><div class="t">Republic of the Philippines<br>Department of Education<br><br>' +
    'REGION IV-A<br><span class="b">SCHOOLS DIVISION OF BATANGAS PROVINCE</span><br>San Jose Sub-Office<br>Lalayat, San Jose, Batangas</div>' +
    '<img src="' + SCHOOL + '" alt=""></div>' +
    '<div class="c b" style="margin-top:2.5mm;font-size:10pt">' + sf9Esc(ctx.schoolName) + '</div>' +
    '<div class="c b" style="font-size:11pt;margin-top:1mm">LEARNER\'S PERFORMANCE REPORT</div>' +
    '<div class="c">School Year ' + sf9Esc(ctx.schoolYear) + '</div>' +
    '<table style="width:100%;margin-top:3mm;border-collapse:collapse;font-size:10.5pt">' +
    '<tr><td style="width:13%">Name:</td><td style="width:45%"><span class="u" style="width:96%">' + sf9Esc(L.name) + '</span></td>' +
    '<td style="width:9%">Age:</td><td style="width:9%"><span class="u c" style="width:90%">' + sf9Esc(L.age) + '</span></td>' +
    '<td style="width:10%">Sex:</td><td><span class="u c" style="width:100%">' + sf9Esc(L.sex) + '</span></td></tr>' +
    '<tr><td>LRN:</td><td><span class="u" style="width:96%">' + sf9Esc(L.lrn) + '</span></td>' +
    '<td>Grade:</td><td><span class="u c" style="width:90%">' + sf9Esc(ctx.gradeLevel) + '</span></td>' +
    '<td>Section:</td><td><span class="u c" style="width:100%">' + sf9Esc(ctx.section) + '</span></td></tr>' +
    '<tr><td colspan="2">Track (SHS only): <span class="u c" style="width:52%">' + sf9Esc(ctx.track) + '</span></td><td colspan="4"></td></tr></table>' +
    '<div style="margin-top:5mm;line-height:1.5">Dear Parents,<br>' +
    '<span style="padding-left:16mm">This Performance Report presents your child\'s progress and achievement</span><br>in the different learning areas.<br>' +
    '<span style="padding-left:16mm">The school welcomes you to reach out should you wish to know more about your</span><br>child\'s learning and performance.</div>' +
    '<table style="width:100%;margin-top:7mm;border-collapse:collapse"><tr>' +
    '<td style="width:46%;text-align:center"><div class="b line">' + sf9Esc(ctx.schoolHead) + '</div>' + sf9Esc(ctx.schoolHeadTitle) + '</td><td></td>' +
    '<td style="width:44%;text-align:center"><div class="b line">' + (sf9Esc(ctx.adviser) || '&nbsp;') + '</div>Adviser</td></tr></table>' +
    '<div class="c b" style="margin-top:6mm;margin-bottom:1.5mm">LEARNING PROGRESS AND ACHIEVEMENT</div>' +
    '<table class="g' + tight + '"><thead><tr><th rowspan="2" style="width:' + (showUnits ? '41' : '46') + '%">Learning Areas</th><th colspan="3">TERM</th>' +
    (showUnits ? '<th rowspan="2" style="width:9%">Units</th>' : '') + '<th rowspan="2" style="width:10%">Final<br>Grade</th><th rowspan="2" style="width:15%">Remarks</th></tr>' +
    '<tr><th style="width:8.5%">T1</th><th style="width:8.5%">T2</th><th style="width:8.5%">T3</th></tr></thead><tbody>' + body + '</tbody></table>' +
    '<div class="b" style="margin-top:5mm">PERFORMANCE DESCRIPTORS</div>' +
    '<table class="d"><tr><th>Grading Scale</th><th>Descriptors</th><th>Remarks</th></tr>' +
    '<tr><td>90-100</td><td>Advancing</td><td>Passed</td></tr><tr><td>80-89</td><td>Benchmarking</td><td>Passed</td></tr>' +
    '<tr><td>75-79</td><td>Connecting</td><td>Passed</td></tr><tr><td>65-74</td><td>Developing</td><td>Failed</td></tr>' +
    '<tr><td>0-64</td><td>Emerging</td><td>Failed</td></tr></table>' +
    '</div>';
}

function sf9Page2(ctx, L) {
  var a = L.att || {}, months = a.months || {};
  var cell = function(m, k) { var x = months[m]; return x && x[k] !== undefined && x[k] !== null ? sf9Esc(x[k]) : ''; };
  var daysRow = SF9_MONTHS.map(function(m) { return '<td class="b">' + cell(m, 'days') + '</td>'; }).join('');
  var presRow = SF9_MONTHS.map(function(m) { return '<td>' + cell(m, 'present') + '</td>'; }).join('');
  var absRow = SF9_MONTHS.map(function(m) {
    var x = months[m]; return '<td>' + (x && x.days !== undefined && x.present !== undefined ? sf9Esc(Math.abs(x.days - x.present)) : '') + '</td>';
  }).join('');
  var tot = function(v) { return v === undefined || v === null || v === '' ? '' : sf9Esc(v); };
  var comments = ['Term 1', 'Term 2', 'Term 3'].map(function(t, i) {
    return '<tr><td style="border:1px solid #000;padding:1.5mm 2mm;height:25mm;vertical-align:top;font-size:10pt"><div class="b" style="font-size:9.5pt">' + t + '</div>' +
      '<div style="padding:1mm 3mm 0;line-height:1.35">' + sf9Esc(L.comments[i]) + '</div></td></tr>';
  }).join('');
  var sig = ['Term 1', 'Term 2', 'Term 3'].map(function(t) {
    return '<tr><td style="width:40%;text-align:right;padding:2mm 1mm 0" class="b">' + t + '</td><td style="width:44%" class="line"></td><td></td></tr>';
  }).join('');
  return '<div class="sheet back">' +
    '<div class="i" style="font-family:Arial,sans-serif;font-size:8pt;margin:0 0 3mm">' + sf9Esc(L.name) + '</div>' +
    '<table class="a"><tr><th style="width:15%">Month</th>' + SF9_MONTHS.map(function(m) { return '<th>' + m + '</th>'; }).join('') + '<th style="width:13%">Total</th></tr>' +
    '<tr><th>No. of Class Days</th>' + daysRow + '<td class="b">' + tot(a.totalDays) + '</td></tr>' +
    '<tr><th>No. of Days Present</th>' + presRow + '<td class="b">' + tot(a.present) + '</td></tr>' +
    '<tr><th>No. of Days Absent</th>' + absRow + '<td class="b">' + tot(a.absent) + '</td></tr></table>' +
    '<div class="c b" style="margin:6mm 0 1.5mm">TEACHER\'S COMMENTS / REMARKS</div>' +
    '<table style="width:100%;border-collapse:collapse">' + comments + '</table>' +
    '<div class="c b" style="margin:8mm 0 2mm">PARENT/S GUARDIAN\'S SIGNATURE</div>' +
    '<table style="width:100%;border-collapse:collapse;line-height:2">' + sig + '</table>' +
    '<div class="c b" style="margin:10mm 0 3mm">CERTIFICATE OF TRANSFER</div>' +
    '<div style="line-height:1.8">This is to certify that the above-named learner has satisfactorily completed the requirements for the grade level indicated.</div>' +
    '<div style="margin-top:3mm;line-height:1.9">Admitted to Grade: <span class="u" style="width:22mm"></span><br>Eligible for Admission to Grade: <span class="u" style="width:12mm"></span></div>' +
    '<table style="width:100%;border-collapse:collapse;margin-top:4mm"><tr><td style="width:50%;vertical-align:bottom">Approved:</td>' +
    '<td style="text-align:center"><div class="line" style="height:6mm"></div>Adviser</td></tr></table>' +
    '<div style="width:47%;margin-top:11mm;text-align:center"><div class="line"></div>' + sf9Esc(ctx.schoolHeadTitle) + '</div>' +
    '<div class="c b" style="margin:10mm 0 3mm">CANCELLATION OF ELIGIBILITY TO TRANSFER</div>' +
    '<div>Admitted in: <span class="u" style="width:65mm"></span> Date: <span class="u" style="width:45mm"></span></div>' +
    '<div style="width:47%;margin-top:11mm;text-align:center"><div class="line"></div>School Head</div>' +
    '</div>';
}

// Buksan ang isang print window na may SF9 ng lahat ng ibinigay na LRN
// Test print na may ruler: ang numerong tumatapat sa gilid ng papel ang ilalagay sa "Iusog"
function sf9RulerPage() {
  var h = '', i, v;
  var lab = 'position:absolute;font:bold 9px Arial,sans-serif;color:#000';
  // Pahalang na ruler (para sa <-): y = 70 mm, x = 0..110 mm
  for (i = 0; i <= 110; i++) {
    var len = i % 10 === 0 ? 7 : (i % 5 === 0 ? 4.5 : 2.5);
    h += '<div style="position:absolute;left:' + i + 'mm;top:70mm;width:0.25mm;height:' + len + 'mm;background:#000"></div>';
    if (i % 5 === 0) { v = i === 0 ? '0' : '-' + i; h += '<div style="' + lab + ';left:' + (i - 2) + 'mm;top:' + (70 + len + 0.5) + 'mm;width:5mm;text-align:center">' + v + '</div>'; }
  }
  h += '<div style="position:absolute;left:0;top:70mm;width:110mm;height:0.3mm;background:#000"></div>';
  // Patayong ruler (para sa ↑): x = 70 mm, y = 0..110 mm
  for (i = 0; i <= 110; i++) {
    var ln = i % 10 === 0 ? 7 : (i % 5 === 0 ? 4.5 : 2.5);
    h += '<div style="position:absolute;top:' + i + 'mm;left:70mm;height:0.25mm;width:' + ln + 'mm;background:#000"></div>';
    if (i % 5 === 0) { v = i === 0 ? '0' : '-' + i; h += '<div style="' + lab + ';top:' + (i - 1.3) + 'mm;left:' + (70 + ln + 0.8) + 'mm">' + v + '</div>'; }
  }
  h += '<div style="position:absolute;left:70mm;top:0;height:110mm;width:0.3mm;background:#000"></div>';
  h += '<div style="position:absolute;left:84mm;top:84mm;width:110mm;font:12px/1.5 Arial,sans-serif;color:#000">' +
    '<b style="font-size:14px">TEST PRINT (ruler)</b><br>' +
    '1. Tingnan ang <b>pahalang</b> na ruler: anong numero ang nasa mismong <b>kaliwang gilid ng papel</b>? Ilagay iyon sa <b>&larr;</b>.<br>' +
    '2. Tingnan ang <b>patayong</b> ruler: anong numero ang nasa mismong <b>itaas na gilid ng papel</b>? Ilagay iyon sa <b>&uarr;</b>.<br>' +
    '3. Kung putol ang simula ng ruler (hindi kita ang 0), gamitin ang 0.<br>' +
    '4. I-print ulit ang test para tiyakin, saka ang SF9.</div>';
  return '<div class="pg calpg"><div class="calbox">' + h + '</div></div>';
}

// Script ng print window (ginagawang string): pagpili ng papel, harap/likod, at pag-usog
function sf9PopupInit() {
  var $ = function(id) { return document.getElementById(id); };
  var load = function(k, d) { try { return localStorage.getItem(k) || d; } catch (e) { return d; } };
  var save = function(k, v) { try { localStorage.setItem(k, v); } catch (e) {} };
  var two = function() { return $('lay2').checked; };
  var ltr = function() { return $('lay3').checked; };
  window.sf9Show = function(mode) {
    var lay = two() ? 'two' : 'one', id = mode === 'cal' ? 'cal' : lay + '-' + mode;
    if (mode === 'back') id = lay + '-back' + (two() && !$('sw').checked ? 'ns' : '') + ($('rv').checked ? 'rev' : '');
    [].forEach.call(document.querySelectorAll('.set'), function(x) { x.style.display = x.id === id ? 'block' : 'none'; });
    document.body.classList.toggle('rot', two() && mode === 'back' && $('rt').checked);
    $('pagecss').textContent = '@page{size:' + (two() ? '11in 8.5in' : (ltr() ? '8.5in 11in' : '5.5in 8.5in')) + ';margin:0}';
  };
  window.sf9P = function(mode) { sf9Show(mode); setTimeout(function() { window.print(); }, 80); };
  window.onafterprint = function() { sf9Show('all'); };
  window.sf9Off = function() {
    var x = parseFloat($('ox').value) || 0, y = parseFloat($('oy').value) || 0, top = two() ? 4 : 2.5;
    $('offcss').textContent = '.sheet{left:' + ((4 - x) / 0.675).toFixed(2) + 'mm;top:' + ((top - y) / 0.675).toFixed(2) + 'mm}';
    save('sf9Off', x + ',' + y);
  };
  window.sf9Lay = function() {
    save('sf9Layout', two() ? 'two' : (ltr() ? 'ltr' : 'one'));
    document.body.classList.toggle('two', two());
    document.body.classList.toggle('ltr', ltr());
    sf9Off(); sf9Show('all');
  };
  window.sf9Opt = function() { save('sf9Back', ($('sw').checked ? 1 : 0) + ',' + ($('rt').checked ? 1 : 0) + ',' + ($('rv').checked ? 1 : 0)); };
  var o = load('sf9Off', '0,0').split(','); $('ox').value = o[0] || 0; $('oy').value = o[1] || 0;
  var bo = load('sf9Back', '1,0,0').split(','); $('sw').checked = bo[0] === '1'; $('rt').checked = bo[1] === '1'; $('rv').checked = bo[2] === '1';
  var lay = load('sf9Layout', 'two'); $(lay === 'one' ? 'lay1' : (lay === 'ltr' ? 'lay3' : 'lay2')).checked = true;
  sf9Lay();
}

// Buksan ang isang print window na may SF9 ng lahat ng ibinigay na LRN
//  - Kalahati ng letter (5.5 x 8.5): isang SF9 na pahina bawat papel
//  - 2 sa isang Letter (landscape): dalawang SF9 na magkatabi, may linya sa gitna para sa paggupit
function printSF9Batch(lrns, cls) {
  cls = cls || (document.getElementById('gradeClass') || {}).value;
  if (!cls) { toast('Pumili muna ng section.', 'er'); return; }
  if (!lrns || !lrns.length) { toast('Walang napiling learner.', 'er'); return; }
  // Bubuksan ang sf9-print.html (sariling address sa portal), na kukuha ng laman mula sa window._sf9Html
  var w = window.open('sf9-print.html?v=' + SF9_VERSION, '_blank');
  if (!w) { toast('Hinarangan ng browser ang print window. Payagan ang pop-ups para sa dbaminhs.org.', 'er'); return; }
  sf9LoadInfo(cls).then(function() { sf9BuildPrint(lrns, cls); });
}

function sf9BuildPrint(lrns, cls) {
  var ctx = sf9Context(cls);
  var learners = lrns.map(function(l) { return sf9Learner(ctx, l); });
  var F = learners.map(function(L) { return sf9Page1(ctx, L); }), B = learners.map(function(L) { return sf9Page2(ctx, L); });
  var n = learners.length, nSheets = Math.ceil(n / 2);
  var pg = function(h) { return '<div class="pg">' + h + '</div>'; };
  var lp = function(l, r) { return '<div class="lp"><div class="half">' + (l || '') + '</div><div class="half cut">' + (r || '') + '</div></div>'; };
  var set = function(id, html) { return '<div class="set" id="' + id + '">' + html + '</div>'; };
  var rev = function(a) { return a.slice().reverse(); };
  // Isang SF9 bawat papel
  var one = {all: [], front: F.map(pg), back: B.map(pg)};
  F.forEach(function(f, i) { one.all.push(pg(f), pg(B[i])); });
  // Dalawa sa isang Letter: sa likod, pinagpapalit ang kaliwa at kanan para tumapat kapag binaligtad ang papel
  var two = {all: [], front: [], back: [], backns: []};
  for (var k = 0; k < nSheets; k++) {
    var a = 2 * k, b = 2 * k + 1;
    two.front.push(lp(F[a], F[b]));
    two.back.push(lp(B[b], B[a]));
    two.backns.push(lp(B[a], B[b]));
    two.all.push(lp(F[a], F[b]), lp(B[b], B[a]));
  }
  var sets = set('cal', sf9RulerPage()) + set('one-all', one.all.join('')) + set('one-front', one.front.join('')) + set('one-back', one.back.join('')) +
    set('one-backrev', rev(one.back).join('')) +
    set('two-all', two.all.join('')) + set('two-front', two.front.join('')) + set('two-back', two.back.join('')) +
    set('two-backrev', rev(two.back).join('')) + set('two-backns', two.backns.join('')) + set('two-backnsrev', rev(two.backns).join(''));
  var cnt = function(c1, c2) { return '<span class="c1">' + c1 + '</span><span class="c2">' + c2 + '</span>'; };
  var title = n === 1 ? 'SF9 - ' + learners[0].name : 'SF9 - ' + cls + ' (' + n + ')';
  var inp = 'type="number" step="1" min="-120" max="120" value="0" oninput="sf9Off()" style="width:56px;padding:4px;border-radius:6px;border:none"';
  window._sf9Html = ('<!DOCTYPE html><html><head><meta charset="utf-8"><title>' + sf9Esc(title) + '</title><style>' + SF9_CSS + '</style>' +
    '<style id="pagecss"></style><style id="offcss"></style></head><body>' +
    '<div class="bar"><div class="row"><span>' + sf9Esc(cls) + ' &middot; ' + n + ' learner &middot; <b style="background:#E85D1A;padding:1px 6px;border-radius:4px">SF9 bersyon ' + SF9_VERSION + '</b></span>' +
    '<span class="grp">Papel: <label><input type="radio" name="lay" id="lay2" onchange="sf9Lay()"> 2 sa isang Letter (landscape, gugupitin)</label>' +
    '<label><input type="radio" name="lay" id="lay1" onchange="sf9Lay()"> Kalahati ng Letter (5.5 x 8.5)</label>' +
    '<label title="Para sa ginupit na kalahating papel habang Letter ang naka-set sa printer. Ilalagay sa itaas-kaliwang kanto; iusog para tumapat."><input type="radio" name="lay" id="lay3" onchange="sf9Lay()"> Ginupit na kalahati, printer naka-Letter</label></span></div>' +
    '<div class="row"><button onclick="sf9P(\'all\')" title="Para sa printer na kusang nagpi-print sa magkabilang side">&#128424;&#65039; Lahat ' +
    cnt('(' + (n * 2) + ' pahina)', '(' + (nSheets * 2) + ' pahina)') + '</button>' +
    '<button class="alt" onclick="sf9P(\'front\')">1&#65039;&#8419; Harap lang ' + cnt('(' + n + ')', '(' + nSheets + ' papel)') + '</button>' +
    '<button class="alt" onclick="sf9P(\'back\')">2&#65039;&#8419; Likod lang ' + cnt('(' + n + ')', '(' + nSheets + ' papel)') + '</button>' +
    '<button class="alt" onclick="sf9P(\'cal\')" title="Mag-print ng ruler para malaman ang eksaktong ilalagay sa Iusog">&#128207; Test print</button>' +
    '<span class="grp">Iusog: <label>&#8593; <input id="oy" ' + inp + '> mm</label><label>&#8592; <input id="ox" ' + inp + '> mm</label></span></div>' +
    '<div class="row small">Sa likod: <label class="c2i"><input type="checkbox" id="sw" onchange="sf9Opt()"> Pagpalitin ang kaliwa at kanan</label>' +
    '<label class="c2i"><input type="checkbox" id="rt" onchange="sf9Opt()"> Baligtarin (180&deg;)</label>' +
    '<label><input type="checkbox" id="rv" onchange="sf9Opt()"> Baligtarin ang order ng papel</label>' +
    '<span class="hint">Subukan muna sa 2 learner. Iusog: positibo = pataas/pakaliwa, negatibo = pababa/pakanan. Tatandaan ang setting.</span></div></div>' +
    sets + '<script>(' + sf9PopupInit.toString() + ')();<\/script></body></html>');
}

function printSF9(lrn) { printSF9Batch([lrn]); }
function printAllSF9() { selectStudentForSF9(true); }

// Piliin ang mga learner na ipi-print (may paalala kapag kulang ang grade)
function selectStudentForSF9(all) {
  var cls = (document.getElementById('gradeClass') || {}).value;
  if (!cls) { toast('Pumili muna ng section.', 'er'); return; }
  var list = sf9Students(cls);
  if (!list.length) { toast('Walang learner sa section na ito.', 'er'); return; }
  var ctx = sf9Context(cls);
  var rows = list.map(function(s, i) {
    var L = sf9Learner(ctx, s.lrn);
    var badge = L.missing.length
      ? '<span style="font-size:11px;background:#FEF3C7;color:#92400E;border-radius:6px;padding:2px 7px;white-space:nowrap">Kulang: ' + L.missing.join(', ') + '</span>'
      : (L.gen !== null ? '<span style="font-size:11px;background:#DCFCE7;color:#166534;border-radius:6px;padding:2px 7px">Gen. Ave. ' + L.gen + '</span>'
                        : '<span style="font-size:11px;background:#EEF2FF;color:#3730A3;border-radius:6px;padding:2px 7px">Kumpleto sa ngayon</span>');
    return '<label style="display:flex;align-items:center;gap:10px;padding:7px 8px;border-bottom:1px solid #F0F2F8;cursor:pointer">' +
      '<input type="checkbox" class="sf9Pick" value="' + sf9Esc(s.lrn) + '"' + (all ? ' checked' : '') + ' style="width:auto" onchange="sf9PickCount()">' +
      '<span style="flex:1;font-size:13px">' + (i + 1) + '. ' + sf9Esc(L.name) + '<br><span style="font-size:11px;color:#888">' + sf9Esc(s.lrn) + '</span></span>' + badge + '</label>';
  }).join('');
  var modal = document.getElementById('gradeEditModal');
  modal.dataset.lrn = '';
  document.getElementById('gradeEditModalContent').innerHTML =
    '<div style="font-size:16px;font-weight:700;color:#1B2A4A;margin-bottom:4px">&#128438; Print SF9 &mdash; ' + sf9Esc(cls) + '</div>' +
    '<div style="font-size:12px;color:#666;margin-bottom:10px">Pareho sa format ng SF9 sheet: dalawang pahina bawat learner (harap at likod), sa kalahati ng letter (5.5 x 8.5 in). Lalabas muna ang preview bago i-print.</div>' +
    '<button onclick="openTeacherSF1(\'' + sf9Esc(cls).replace(/'/g, '&#39;') + '\')" style="width:100%;margin-bottom:8px;padding:9px;background:#EEF2FF;color:#3730A3;border:1px solid #C7D2FE;border-radius:8px;font-size:13px;font-weight:600;cursor:pointer">&#128229; Import SF1 mula sa LIS (pangalan, middle name, birthdate)</button>' +
    '<button onclick="openSF9Info()" style="width:100%;margin-bottom:10px;padding:9px;background:#FEF3C7;color:#92400E;border:1px solid #FCD34D;border-radius:8px;font-size:13px;font-weight:600;cursor:pointer">&#128197; Edad at Attendance (birthdate at days present kada buwan)</button>' +
    '<div style="display:flex;gap:8px;margin-bottom:6px;flex-wrap:wrap"><button class="btn btn-s" style="padding:5px 10px;font-size:12px" onclick="sf9PickAll(true)">Piliin lahat</button>' +
    '<button class="btn btn-s" style="padding:5px 10px;font-size:12px" onclick="sf9PickAll(false)">Alisin lahat</button></div>' +
    '<div style="max-height:46vh;overflow:auto;border:1px solid #E0E4EF;border-radius:10px">' + rows + '</div>' +
    '<div style="display:flex;gap:10px;margin-top:14px">' +
    '<button id="sf9PrintBtn" onclick="sf9PrintPicked()" style="flex:1;padding:11px;background:#6B21A8;color:#fff;border:none;border-radius:8px;font-size:14px;font-weight:600;cursor:pointer">&#128438; I-preview at i-print</button>' +
    '<button onclick="closeGradeEditModal()" style="flex:0 0 110px;padding:11px;background:#F0F2F8;color:#1B2A4A;border:1px solid #D0D4E8;border-radius:8px;font-size:14px;font-weight:600;cursor:pointer">Cancel</button></div>';
  modal.style.display = 'flex';
  sf9PickCount();
}
function sf9PickAll(on) { document.querySelectorAll('.sf9Pick').forEach(function(c) { c.checked = on; }); sf9PickCount(); }
function sf9PickCount() {
  var n = document.querySelectorAll('.sf9Pick:checked').length, b = document.getElementById('sf9PrintBtn');
  if (b) { b.textContent = n ? '🖶 I-preview at i-print (' + n + ')' : 'Pumili ng learner'; b.disabled = !n; b.style.opacity = n ? '' : '.5'; }
}
function sf9PrintPicked() {
  var lrns = [].map.call(document.querySelectorAll('.sf9Pick:checked'), function(c) { return c.value; });
  if (!lrns.length) return;
  closeGradeEditModal();
  printSF9Batch(lrns);
}

// ============================================
// EDAD AT ATTENDANCE PARA SA SF9 (sf9info/{section}, guro lang ang makakabasa)
// { schoolDays: {Jun: 16, ...}, learners: { lrn: {birthdate: 'YYYY-MM-DD', present: {Jun: 16, ...}} } }
// Default na school days: galing sa ATTENDANCE sheet ng SF9 (SY 2026-2027)
// ============================================
var SF9_DEFAULT_DAYS = {Jun: 16, Jul: 23, Aug: 19, Sep: 20, Oct: 20, Nov: 20, Dec: 20, Jan: 20, Feb: 20, Mar: 20, Apr: 5};
var _sf9Info = {};
function sf9InfoKey(cls) { return String(cls).replace(/[\s\/]+/g, '_'); }
function sf9LoadInfo(cls) {
  if (_sf9Info[cls]) return Promise.resolve(_sf9Info[cls]);
  return db.collection('sf9info').doc(sf9InfoKey(cls)).get().then(function(d) {
    _sf9Info[cls] = d.exists ? (d.data() || {}) : {};
    return _sf9Info[cls];
  }).catch(function(e) { console.warn('sf9info:', e && e.code); return {}; });
}
// Tanggapin ang YYYY-MM-DD, MM/DD/YYYY, M/D/YY, at petsang galing sa Excel
function sf9ParseDate(v) {
  v = String(v || '').trim(); if (!v) return '';
  var m = v.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (m) return m[1] + '-' + ('0' + m[2]).slice(-2) + '-' + ('0' + m[3]).slice(-2);
  m = v.match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{2,4})$/);
  if (m) { var y = m[3].length === 2 ? (+m[3] > 30 ? '19' : '20') + m[3] : m[3]; return y + '-' + ('0' + m[1]).slice(-2) + '-' + ('0' + m[2]).slice(-2); }
  if (/^\d{5}$/.test(v)) { var dt = new Date(Math.round((+v - 25569) * 86400000)); return dt.toISOString().slice(0, 10); }
  var t = new Date(v); return isNaN(t) ? null : t.toISOString().slice(0, 10);
}
function sf9ShowDate(iso) { var m = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})$/); return m ? m[2] + '/' + m[3] + '/' + m[1] : (iso || ''); }
function sf9Age(iso) {
  var m = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})$/); if (!m) return '';
  var n = new Date(), y = +m[1], mo = +m[2], d = +m[3];
  return n.getFullYear() - y - ((n.getMonth() + 1 < mo || (n.getMonth() + 1 === mo && n.getDate() < d)) ? 1 : 0);
}

function openSF9Info() {
  var cls = (document.getElementById('gradeClass') || {}).value;
  if (!cls) { toast('Pumili muna ng section.', 'er'); return; }
  var list = sf9Students(cls);
  if (!list.length) { toast('Walang learner sa section na ito.', 'er'); return; }
  closeGradeEditModal();
  delete _sf9Info[cls];
  sf9LoadInfo(cls).then(function(info) { sf9RenderInfo(cls, list, info); });
}

function sf9RenderInfo(cls, list, info) {
  var days = Object.assign({}, SF9_DEFAULT_DAYS, info.schoolDays || {}), L = info.learners || {};
  var ov = document.getElementById('sf9InfoOv');
  if (!ov) { ov = document.createElement('div'); ov.id = 'sf9InfoOv'; document.body.appendChild(ov); }
  ov.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,.55);z-index:10001;display:flex;align-items:center;justify-content:center;padding:12px';
  var inp = function(cls2, attrs, val, w) { return '<input class="' + cls2 + '" ' + attrs + ' value="' + sf9Esc(val == null ? '' : val) + '" style="width:' + w + ';padding:4px 3px;font-size:12px;border:1px solid #CBD5E1;border-radius:5px;text-align:center">'; };
  var head = '<tr><th style="position:sticky;left:0;background:#F1F5F9;z-index:2;min-width:170px;text-align:left">Learner</th><th>Birthdate<br><span style="font-weight:400;font-size:10px">MM/DD/YYYY</span></th><th>Age</th>' +
    SF9_MONTHS.map(function(m) { return '<th>' + m + '</th>'; }).join('') + '<th>Present</th><th>Absent</th></tr>';
  var daysRow = '<tr style="background:#FEF3C7"><td style="position:sticky;left:0;background:#FEF3C7;font-weight:700">No. of School Days</td><td></td><td></td>' +
    SF9_MONTHS.map(function(m, j) { return '<td>' + inp('sd', 'data-c="' + j + '" inputmode="numeric"', days[m], '38px') + '</td>'; }).join('') + '<td id="sdTot" style="font-weight:700"></td><td></td></tr>';
  var rows = list.map(function(s, i) {
    var x = L[s.lrn] || {}, pr = x.present || {}, bd = x.birthdate || s.birthdate || '';
    return '<tr data-lrn="' + sf9Esc(s.lrn) + '"><td style="position:sticky;left:0;background:#fff;font-size:12px;white-space:nowrap">' + (i + 1) + '. ' + sf9Esc(String(s.name || '').toUpperCase()) + '</td>' +
      '<td>' + inp('bd', 'data-r="' + i + '" data-c="-1" placeholder="MM/DD/YYYY"', sf9ShowDate(bd), '92px') + '</td><td class="age" style="font-size:12px;text-align:center">' + sf9Age(bd) + '</td>' +
      SF9_MONTHS.map(function(m, j) { return '<td>' + inp('pr', 'data-r="' + i + '" data-c="' + j + '" inputmode="numeric"', pr[m], '38px') + '</td>'; }).join('') +
      '<td class="tp" style="font-weight:700;text-align:center;font-size:12px"></td><td class="ta" style="text-align:center;font-size:12px"></td></tr>';
  }).join('');
  ov.innerHTML = '<div style="background:#fff;border-radius:14px;width:100%;max-width:1150px;max-height:94vh;display:flex;flex-direction:column;box-shadow:0 10px 40px rgba(0,0,0,.3)">' +
    '<div style="padding:16px 18px 8px"><div style="font-size:17px;font-weight:700;color:#1B2A4A">&#128197; Edad at Attendance para sa SF9 &mdash; ' + sf9Esc(cls) + '</div>' +
    '<div style="font-size:12px;color:#555;margin-top:4px">Ilagay ang <strong>birthdate</strong> (para sa Age) at ang <strong>days present</strong> kada buwan. Ang Absent ay awtomatiko (school days &minus; present). ' +
    '<strong>Puwedeng i-paste mula sa Excel:</strong> kopyahin ang mga cell sa ATTENDANCE sheet, i-click ang unang kahon (hal. Jun ng unang learner), at pindutin ang Ctrl+V. ' +
    'Guro lang ang makakakita ng mga birthdate.</div>' +
    '<div style="display:flex;gap:8px;margin-top:8px;flex-wrap:wrap"><button class="btn btn-s" style="padding:5px 10px;font-size:12px" onclick="sf9FillPresent()">&#10004; Punuin ng buong present ang mga blangko</button></div></div>' +
    '<div style="overflow:auto;padding:0 18px;flex:1"><table class="tbl" id="sf9InfoT" style="width:100%;border-collapse:collapse;font-size:12px"><thead>' + head + '</thead><tbody>' + daysRow + rows + '</tbody></table></div>' +
    '<div style="display:flex;gap:10px;padding:12px 18px;border-top:1px solid #E2E8F0">' +
    '<button id="sf9InfoSave" onclick="sf9SaveInfo(\'' + sf9Esc(cls).replace(/'/g, "\\'") + '\')" style="flex:1;padding:11px;background:#1B2A4A;color:#fff;border:none;border-radius:8px;font-size:14px;font-weight:600;cursor:pointer">&#128190; I-save</button>' +
    '<button onclick="document.getElementById(\'sf9InfoOv\').remove()" style="flex:0 0 120px;padding:11px;background:#F0F2F8;color:#1B2A4A;border:1px solid #D0D4E8;border-radius:8px;font-size:14px;font-weight:600;cursor:pointer">Isara</button></div></div>';
  var t = document.getElementById('sf9InfoT');
  t.addEventListener('input', sf9InfoTotals);
  t.addEventListener('paste', sf9InfoPaste);
  sf9InfoTotals();
}

function sf9InfoTotals() {
  var t = document.getElementById('sf9InfoT'); if (!t) return;
  var sd = [].map.call(t.querySelectorAll('.sd'), function(x) { return parseInt(x.value, 10) || 0; });
  var tot = sd.reduce(function(a, b) { return a + b; }, 0);
  document.getElementById('sdTot').textContent = tot;
  [].forEach.call(t.querySelectorAll('tr[data-lrn]'), function(tr) {
    var p = 0, any = false, over = false;
    [].forEach.call(tr.querySelectorAll('.pr'), function(x, j) {
      if (x.value !== '') { any = true; var v = parseInt(x.value, 10) || 0; p += v; var bad = v > sd[j] || v < 0; x.style.background = bad ? '#FEE2E2' : ''; x.classList.toggle('bad', bad); if (bad) over = true; }
      else { x.style.background = ''; x.classList.remove('bad'); }
    });
    tr.querySelector('.tp').textContent = any ? p : '';
    tr.querySelector('.ta').textContent = any ? Math.max(0, tot - p) : '';
    var bd = tr.querySelector('.bd'), iso = sf9ParseDate(bd.value);
    bd.style.background = iso === null ? '#FEE2E2' : '';
    tr.querySelector('.age').textContent = iso ? sf9Age(iso) : '';
  });
}

// I-paste ang block mula sa Excel (tab = kasunod na column, newline = kasunod na learner)
function sf9InfoPaste(e) {
  var el = e.target; if (!el || !el.classList || !(el.classList.contains('pr') || el.classList.contains('bd') || el.classList.contains('sd'))) return;
  var text = (e.clipboardData || window.clipboardData).getData('text');
  if (!/[\t\n]/.test(text)) return;
  e.preventDefault();
  var lines = text.replace(/\r/g, '').replace(/\n+$/, '').split('\n');
  var t = document.getElementById('sf9InfoT');
  var rows = [].slice.call(t.querySelectorAll('tr[data-lrn]'));
  var startC = parseInt(el.getAttribute('data-c'), 10);
  if (el.classList.contains('sd')) {
    var sds = t.querySelectorAll('.sd');
    lines[0].split('\t').forEach(function(v, k) { if (sds[startC + k]) sds[startC + k].value = String(v).trim(); });
  } else {
    var startR = parseInt(el.getAttribute('data-r'), 10);
    lines.forEach(function(line, i) {
      var tr = rows[startR + i]; if (!tr) return;
      line.split('\t').forEach(function(v, k) {
        var c = startC + k; v = String(v).trim();
        var target = c === -1 ? tr.querySelector('.bd') : tr.querySelectorAll('.pr')[c];
        if (target) target.value = v;
      });
    });
  }
  sf9InfoTotals();
}

function sf9FillPresent() {
  var t = document.getElementById('sf9InfoT'); if (!t) return;
  var sd = [].map.call(t.querySelectorAll('.sd'), function(x) { return x.value; });
  [].forEach.call(t.querySelectorAll('tr[data-lrn] .pr'), function(x) { if (x.value === '') x.value = sd[+x.getAttribute('data-c')]; });
  sf9InfoTotals();
}

function sf9SaveInfo(cls) {
  var t = document.getElementById('sf9InfoT'); if (!t) return;
  var schoolDays = {}, learners = {}, bad = [];
  [].forEach.call(t.querySelectorAll('.sd'), function(x, j) { if (x.value !== '') schoolDays[SF9_MONTHS[j]] = parseInt(x.value, 10) || 0; });
  [].forEach.call(t.querySelectorAll('tr[data-lrn]'), function(tr) {
    var lrn = tr.getAttribute('data-lrn'), bd = sf9ParseDate(tr.querySelector('.bd').value), present = {};
    if (bd === null) bad.push(tr.cells[0].textContent);
    [].forEach.call(tr.querySelectorAll('.pr'), function(x, j) { if (x.value !== '') present[SF9_MONTHS[j]] = parseInt(x.value, 10) || 0; });
    if (bd || Object.keys(present).length) learners[lrn] = {birthdate: bd || '', present: present};
  });
  if (bad.length) { toast('Mali ang format ng birthdate: ' + bad.slice(0, 3).join(', ') + '. Gamitin ang MM/DD/YYYY.', 'er'); return; }
  if (t.querySelector('.pr.bad')) { toast('May days present na mas malaki sa school days (kulay pula). Pakitama muna.', 'er'); return; }
  var btn = document.getElementById('sf9InfoSave'); btn.disabled = true; btn.style.opacity = '.6';
  var u = (typeof curUser !== 'undefined' && curUser) || {};
  var data = {section: cls, schoolDays: schoolDays, learners: learners, updated: new Date().toISOString(), by: ((u.fname || '') + ' ' + (u.lname || '')).trim()};
  db.collection('sf9info').doc(sf9InfoKey(cls)).set(data).then(function() {
    _sf9Info[cls] = data;
    toast('Na-save ang edad at attendance ng ' + Object.keys(learners).length + ' learner.', 'su');
    document.getElementById('sf9InfoOv').remove();
  }).catch(function(err) {
    toast(err && err.code === 'permission-denied' ? 'Wala pang pahintulot sa database para dito. Sabihan ang admin na i-publish ang bagong Firestore rules.' : 'Hindi na-save: ' + (err && (err.code || err.message)), 'er');
  }).then(function() { if (btn) { btn.disabled = false; btn.style.opacity = ''; } });
}
