// =====================================================================
// AWARDS, PROMOTION AT DESCRIPTORS (DepEd Order No. 15, s. 2026)
//  - Academic Excellence Award: GA >= 90 at walang FG < 80 (Grade 4-12);
//    alphabetical ang listahan; walang derogatory record (kumpirmahin ng AC).
//  - Excellence in a Specific Learning Area: pinakamataas na FG sa batch
//    (parehong grade level), hindi bababa sa 90; lahat ng magkatabla.
//  - Promotion: pasado lahat = Promoted; 1-2 bagsak = Summer Remedial Class;
//    higit sa 2 = Retained.
//  - Descriptors: 90-100 Advancing, 80-89 Benchmarking, 75-79 Connecting,
//    65-74 Developing, 0-64 Emerging.
//  Ginagamit ang parehong kuwenta ng Final Grade at GA ng SF9 (sf9.js).
// =====================================================================

function awEsc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function(c) { return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]; }); }

function gradeDescriptor(g) {
  if (g === null || g === undefined || g === '' || isNaN(g)) return '';
  g = Number(g);
  return g >= 90 ? 'Advancing' : g >= 80 ? 'Benchmarking' : g >= 75 ? 'Connecting' : g >= 65 ? 'Developing' : 'Emerging';
}
var AW_DESC_FIL = {Advancing: 'Namumukod-tangi', Benchmarking: 'Napapamalas', Connecting: 'Natutungo', Developing: 'Napauunlad', Emerging: 'Nagsisimula'};

function awGradeLevel(cls) {
  var m = String(cls).match(/GRADE\s*-?\s*(\d+)/i) || String(cls).match(/\b(4|5|6|7|8|9|10|11|12)\b/);
  return m ? +m[1] : null;
}
function awSections() {
  var st = loadData('settings', DEFAULT_SETTINGS) || {};
  return ((st.sections && st.sections.length) ? st.sections : DEFAULT_SECTIONS).map(function(s) { return typeof s === 'object' ? s.name : s; });
}

// Isang learner: mga learning area na may FG, GA, pinakamababang FG, mga bagsak
// provisional = gamitin ang average ng mga term na may grade na (para makita habang hindi pa tapos ang taon)
function awLearner(ctx, lrn, provisional) {
  var L = sf9Learner(ctx, lrn), areas = [], incomplete = [];
  L.rows.forEach(function(r) {
    if (r.sub) return;
    var has = r.t.filter(function(v) { return v !== null && v !== undefined; });
    if (!has.length) { if (r.key && !r.spa) incomplete.push(r.name); return; }
    var complete = has.length === r.t.length;
    var fg = complete ? (r.final !== null && r.final !== undefined ? r.final : sf9Avg(r.t)) : (provisional ? sf9Avg(r.t) : null);
    if (!complete) incomplete.push(r.name);
    if (fg === null) return;
    areas.push({name: r.name, fg: fg, units: r.units || 0, core: !!r.key && r.group !== 'elective', group: r.group || ''});
  });
  var ga = null;
  if (areas.length && (provisional || !incomplete.length)) {
    var withU = areas.filter(function(a) { return a.units; });
    if (withU.length === areas.length) { var su = 0, sw = 0; withU.forEach(function(a) { su += a.units; sw += a.fg * a.units; }); ga = Math.round(sw / su); }
    else ga = Math.round(areas.reduce(function(s, a) { return s + a.fg; }, 0) / areas.length);
  }
  var minFG = areas.length ? Math.min.apply(null, areas.map(function(a) { return a.fg; })) : null;
  var fails = areas.filter(function(a) { return a.fg < 75; });
  return {lrn: lrn, name: (typeof learnerFormName === 'function' ? learnerFormName(ctx.cls || '', lrn, L.name) : String(L.name).toUpperCase()), sex: L.sex,
          areas: areas, ga: ga, minFG: minFG, fails: fails, incomplete: incomplete};
}

function awStatus(x) {
  if (x.ga === null) return {s: 'Kulang pa ang grades', c: '#6b7280'};
  if (!x.fails.length) return {s: 'Promoted', c: '#166534'};
  if (x.fails.length <= 2) return {s: 'Summer Remedial Class', c: '#b45309'};
  return {s: 'Retained', c: '#991b1b'};
}

function awSectionData(cls, provisional) {
  var ctx = sf9Context(cls); ctx.cls = ctx.cls || cls;
  return sf9Students(cls).map(function(s) { return awLearner(ctx, s.lrn, provisional); });
}

var _aw = {cls: '', prov: true, tab: 'ae', excl: {}};

function openAwards() {
  var cls = (document.getElementById('gradeClass') || {}).value;
  if (!cls) { toast('Pumili muna ng section.', 'er'); return; }
  _aw.cls = cls; _aw.excl = {};
  var old = document.getElementById('awOv'); if (old) old.remove();
  var ov = document.createElement('div'); ov.id = 'awOv';
  ov.style.cssText = 'position:fixed;inset:0;background:rgba(15,23,42,.55);z-index:10050;display:flex;align-items:center;justify-content:center;padding:12px';
  ov.innerHTML = '<div style="background:#fff;border-radius:14px;max-width:980px;width:100%;max-height:94vh;display:flex;flex-direction:column;box-shadow:0 20px 50px rgba(0,0,0,.3)">' +
    '<div style="padding:16px 20px 10px;border-bottom:1px solid #E5E7EB">' +
    '<div style="display:flex;align-items:center;gap:10px"><div style="font-size:17px;font-weight:700;color:#1B2A4A;flex:1">&#127941; Awards at Promotion &mdash; ' + awEsc(cls) + '</div>' +
    '<button onclick="document.getElementById(\'awOv\').remove()" style="border:none;background:#F1F5F9;border-radius:8px;width:32px;height:32px;cursor:pointer;font-size:16px">&#10005;</button></div>' +
    '<div style="font-size:12px;color:#64748B;margin-top:4px">Batay sa DepEd Order No. 15, s. 2026. Ang Awards Committee pa rin ang magpapasya; batayan lang ito.</div>' +
    '<div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:10px;align-items:center">' +
    ['ae|Academic Excellence', 'la|Excellence in a Learning Area', 'pr|Promotion at Descriptors'].map(function(x) { var p = x.split('|'); return '<button data-awtab="' + p[0] + '" onclick="awTab(\'' + p[0] + '\')" class="no3d" style="padding:7px 12px;border-radius:8px;border:1px solid #CBD5E1;background:#fff;font-size:13px;cursor:pointer">' + p[1] + '</button>'; }).join('') +
    '<label style="margin-left:auto;font-size:12.5px;color:#334155;display:flex;align-items:center;gap:6px;cursor:pointer"><input type="checkbox" id="awProv" checked onchange="_aw.prov=this.checked;awRender()"> Pansamantala: gamitin ang mga term na may grade na</label>' +
    '</div></div>' +
    '<div id="awBody" style="padding:14px 20px;overflow:auto;flex:1"></div>' +
    '<div style="padding:10px 20px;border-top:1px solid #E5E7EB;display:flex;gap:8px;justify-content:flex-end">' +
    '<button onclick="awPrint()" style="padding:9px 16px;background:#1B2A4A;color:#fff;border:none;border-radius:8px;font-size:13px;font-weight:600;cursor:pointer">&#128424; Print / Excel</button></div></div>';
  document.body.appendChild(ov);
  _aw.prov = true;
  awTab('ae');
}

function awTab(t) {
  _aw.tab = t;
  [].forEach.call(document.querySelectorAll('[data-awtab]'), function(b) { var on = b.getAttribute('data-awtab') === t; b.style.background = on ? '#1B2A4A' : '#fff'; b.style.color = on ? '#fff' : '#1B2A4A'; });
  awRender();
}

function awNote(html, bg, bd) { return '<div style="background:' + (bg || '#F8FAFC') + ';border:1px solid ' + (bd || '#E2E8F0') + ';border-radius:10px;padding:10px 12px;font-size:12.5px;line-height:1.6;margin-bottom:12px">' + html + '</div>'; }

// Bumubuo ng {html, title} para sa kasalukuyang tab (ginagamit ng screen at ng print)
function awBuild(forPrint) {
  var cls = _aw.cls, prov = _aw.prov, data = awSectionData(cls, prov), gl = awGradeLevel(cls);
  var incompleteAny = data.some(function(x) { return x.incomplete.length; });
  var provNote = (prov && incompleteAny) ? awNote('&#9888;&#65039; <b>Pansamantala:</b> may learner na kulang pa ang term grades (hal. Term 3), kaya ang FG at GA ay average ng mga term na mayroon na. Alisin ang check sa itaas para makita lang ang may kumpletong grades.', '#FFFBEB', '#FDE68A') : '';
  var th = 'style="background:#F1F5F9;padding:7px 8px;border:1px solid #E2E8F0;font-size:12px;text-align:center"';
  var td = 'style="padding:6px 8px;border:1px solid #E2E8F0;font-size:12.5px;text-align:center"';
  var tdl = 'style="padding:6px 8px;border:1px solid #E2E8F0;font-size:12.5px;text-align:left"';

  if (_aw.tab === 'ae') {
    var title = 'ACADEMIC EXCELLENCE AWARD';
    if (gl !== null && gl < 4) return {title: title, html: awNote('Para sa Grade 4–12 lang ang Academic Excellence Award.')};
    var q = data.filter(function(x) { return x.ga !== null && x.ga >= 90 && x.minFG !== null && x.minFG >= 80; })
      .sort(function(a, b) { return a.name.localeCompare(b.name); });
    var near = data.filter(function(x) { return x.ga !== null && q.indexOf(x) < 0 && (x.ga >= 88 || (x.ga >= 90 && x.minFG < 80)); })
      .sort(function(a, b) { return a.name.localeCompare(b.name); });
    var shown = forPrint ? q.filter(function(x) { return !_aw.excl[x.lrn]; }) : q;
    var html = (forPrint ? '' : provNote + awNote('<b>Batayan:</b> GA na <b>90 pataas</b> at <b>walang Final Grade na mababa sa 80</b> sa alinmang learning area. Nakalista nang <b>alphabetical</b>, walang ranggo. Dapat <b>walang derogatory record o disciplinary case</b> sa taong ito: alisin ang check sa sinumang hindi kwalipikado dahil dito.')) +
      '<table style="width:100%;border-collapse:collapse"><thead><tr>' + (forPrint ? '' : '<th ' + th + '>Isama</th>') + '<th ' + th + '>#</th><th ' + th + '>LRN</th><th ' + th + ' style="text-align:left">Pangalan</th><th ' + th + '>GA</th><th ' + th + '>Pinakamababang FG</th><th ' + th + '>Descriptor</th></tr></thead><tbody>' +
      (shown.length ? shown.map(function(x, i) {
        return '<tr>' + (forPrint ? '' : '<td ' + td + '><input type="checkbox" ' + (_aw.excl[x.lrn] ? '' : 'checked') + ' onchange="_aw.excl[\'' + x.lrn + '\']=!this.checked"></td>') +
          '<td ' + td + '>' + (i + 1) + '</td><td ' + td + '>' + x.lrn + '</td><td ' + tdl + '>' + awEsc(x.name) + '</td><td ' + td + '><b>' + x.ga + '</b></td><td ' + td + '>' + x.minFG + '</td><td ' + td + '>' + gradeDescriptor(x.ga) + '</td></tr>';
      }).join('') : '<tr><td colspan="7" ' + td + '>Walang kwalipikado sa ngayon.</td></tr>') + '</tbody></table>' +
      (!forPrint && near.length ? '<div style="margin-top:14px;font-size:12.5px;color:#475569"><b>Malapit nang maging kwalipikado</b> (para sa adviser, hindi kasama sa print):<br>' +
        near.map(function(x) { var why = x.ga < 90 ? 'GA ' + x.ga : 'may FG na ' + x.minFG + ' (' + x.areas.filter(function(a) { return a.fg < 80; }).map(function(a) { return awEsc(a.name); }).join(', ') + ')'; return awEsc(x.name) + ' &mdash; ' + why; }).join('<br>') + '</div>' : '');
    return {title: title, html: html};
  }

  if (_aw.tab === 'la') {
    var title2 = 'EXCELLENCE IN A SPECIFIC LEARNING AREA';
    var batch = awSections().filter(function(s) { return awGradeLevel(s) === gl && !/\bdemo\b/i.test(s); });
    var best = {}, order = [];
    batch.forEach(function(sec) {
      awSectionData(sec, prov).forEach(function(x) {
        x.areas.forEach(function(a) {
          if (gl >= 11 && a.group === 'elective') return; // KS4: Core Subjects lang dito; elective clusters ay sa AC
          if (!best[a.name]) { best[a.name] = {fg: -1, list: []}; order.push(a.name); }
          var b = best[a.name];
          if (a.fg > b.fg) { b.fg = a.fg; b.list = [{name: x.name, sec: sec}]; }
          else if (a.fg === b.fg) b.list.push({name: x.name, sec: sec});
        });
      });
    });
    var rows = order.map(function(n) {
      var b = best[n], ok = b.fg >= 90;
      return '<tr><td ' + tdl + '>' + awEsc(n) + '</td><td ' + td + '><b>' + (b.fg >= 0 ? b.fg : '—') + '</b></td><td ' + tdl + '>' +
        (ok ? b.list.sort(function(p, q) { return p.name.localeCompare(q.name); }).map(function(p) { return awEsc(p.name) + ' <span style="color:#64748B">(' + awEsc(p.sec) + ')</span>'; }).join('<br>') : '<span style="color:#94A3B8">Walang awardee (mababa sa 90 ang pinakamataas)</span>') + '</td></tr>';
    }).join('');
    var html2 = (forPrint ? '' : provNote + awNote('<b>Batayan:</b> ang learner na may <b>pinakamataas na Final Grade sa buong batch</b> (lahat ng section ng Grade ' + gl + ': ' + batch.map(awEsc).join(', ') + ') sa isang learning area, basta <b>90 pataas</b>. Kapag magkatabla, lahat ay awardee.' +
      (gl >= 11 ? '<br><b>SHS:</b> Core Subjects ang nakalista dito. Ang award bawat <b>cluster ng electives</b> (kailangang may 3 elective sa cluster) ay suriin ng Awards Committee.' : ''))) +
      '<table style="width:100%;border-collapse:collapse"><thead><tr><th ' + th + ' style="text-align:left">Learning Area</th><th ' + th + '>Pinakamataas na FG</th><th ' + th + ' style="text-align:left">Awardee(s)</th></tr></thead><tbody>' +
      (rows || '<tr><td colspan="3" ' + td + '>Wala pang grades.</td></tr>') + '</tbody></table>';
    return {title: title2 + ' — GRADE ' + gl, html: html2, batch: true};
  }

  // Promotion at Descriptors
  var title3 = 'PROMOTION STATUS AT DESCRIPTORS';
  var cnt = {};
  var body = data.slice().sort(function(a, b) { return a.name.localeCompare(b.name); }).map(function(x, i) {
    var st = awStatus(x); cnt[st.s] = (cnt[st.s] || 0) + 1;
    return '<tr><td ' + td + '>' + (i + 1) + '</td><td ' + td + '>' + x.lrn + '</td><td ' + tdl + '>' + awEsc(x.name) + '</td><td ' + td + '><b>' + (x.ga === null ? '—' : x.ga) + '</b></td><td ' + td + '>' + gradeDescriptor(x.ga) + '</td><td ' + tdl + '>' +
      (x.fails.length ? x.fails.map(function(a) { return awEsc(a.name) + ' (' + a.fg + ')'; }).join(', ') : '—') + '</td><td ' + td + ' ><b style="color:' + st.c + '">' + st.s + '</b></td></tr>';
  }).join('');
  var summary = Object.keys(cnt).map(function(k) { return k + ': <b>' + cnt[k] + '</b>'; }).join(' &nbsp;·&nbsp; ');
  var html3 = (forPrint ? '' : provNote + awNote('<b>Batayan:</b> pasado sa lahat ng learning area (FG 75 pataas) = <b>Promoted</b>; bagsak sa <b>1–2</b> = <b>Summer Remedial Class</b>; bagsak sa <b>higit sa 2</b> = <b>Retained</b>. Ang MAPEH ay isang learning area (average ng mga component).<br>' +
    '<b>Descriptors:</b> 90–100 Advancing (Namumukod-tangi) · 80–89 Benchmarking (Napapamalas) · 75–79 Connecting (Natutungo) · 65–74 Developing (Napauunlad) · 0–64 Emerging (Nagsisimula).')) +
    '<div style="font-size:13px;margin-bottom:8px">' + summary + '</div>' +
    '<table style="width:100%;border-collapse:collapse"><thead><tr><th ' + th + '>#</th><th ' + th + '>LRN</th><th ' + th + ' style="text-align:left">Pangalan</th><th ' + th + '>GA</th><th ' + th + '>Descriptor</th><th ' + th + ' style="text-align:left">Bagsak na Learning Area (FG)</th><th ' + th + '>Status</th></tr></thead><tbody>' + body + '</tbody></table>';
  return {title: title3, html: html3};
}

function awRender() {
  var b = document.getElementById('awBody'); if (!b) return;
  try { b.innerHTML = awBuild(false).html; }
  catch (e) { console.error(e); b.innerHTML = '<p style="color:#b91c1c">Hindi makuwenta: ' + awEsc(e.message) + '</p>'; }
}

function awPrint() {
  var r = awBuild(true);
  var note = _aw.prov ? '<div style="font-size:11px;color:#92400E;margin:4px 0 8px">Pansamantala: batay sa mga term na may grade na.</div>' : '';
  var html = '<!DOCTYPE html><html><head><title>' + awEsc(r.title.replace(/<[^>]+>/g, '')) + ' - ' + awEsc(_aw.cls) + '</title>' + getPrintStyles() + '<style>@page{size:portrait}</style></head><body data-orient="portrait">' +
    getPrintHeader(r.title, r.batch ? ('Grade ' + awGradeLevel(_aw.cls)) : _aw.cls) + note + r.html +
    '<div class="sig-block" style="margin-top:40px"><div class="sig-line">___________________<br>Awards Committee Chairperson</div><div class="sig-line">___________________<br>School Head</div></div>' +
    '</body></html>';
  openPrintWindow(html);
}
