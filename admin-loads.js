// ============================================
// SUBJECT LOADS (Admin): kung anong subject at section ang hawak ng bawat guro
// portal_data/subjectLoads = [{eid, name, section, subject}]
// Ginagamit ng "Encode Grades" ng guro (grade-encode.js).
// ============================================
function slEsc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function(c) { return {'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]; }); }
function slSections() {
  var st = loadData('settings', DEFAULT_SETTINGS) || {};
  return ((st.sections && st.sections.length) ? st.sections : DEFAULT_SECTIONS).map(function(s) { return typeof s === 'object' ? s.name : s; }).filter(Boolean);
}
function slSubjects(sec) {
  var st = loadData('settings', DEFAULT_SETTINGS) || {};
  var secs = (st.sections && st.sections.length) ? st.sections : DEFAULT_SECTIONS, all = [];
  ['Term_1', 'Term_2', 'Term_3'].forEach(function(t) {
    (getSubjectsForSection(sec, secs, t) || []).forEach(function(x) { if (all.indexOf(x) === -1) all.push(x); });
  });
  return all;
}
function slTeachers() { return (loadData('teachers', []) || []).filter(function(t) { return t && t.eid; }).sort(function(a, b) { return String(a.name).localeCompare(String(b.name)); }); }

function renderSubjectLoads() {
  var el = document.getElementById('slPanel'); if (!el) return;
  var loads = loadData('subjectLoads', []) || [];
  var teachers = slTeachers(), secs = slSections();
  var selT = (document.getElementById('slTeacher') || {}).value || '', selS = (document.getElementById('slSection') || {}).value || '';
  var byT = {};
  loads.forEach(function(l) { (byT[l.eid] = byT[l.eid] || []).push(l); });
  var list = Object.keys(byT).sort(function(a, b) { return String(byT[a][0].name).localeCompare(String(byT[b][0].name)); }).map(function(eid) {
    var items = byT[eid].sort(function(a, b) { return (a.section + a.subject).localeCompare(b.section + b.subject); });
    return '<tr><td style="white-space:nowrap"><strong>' + slEsc(items[0].name) + '</strong><div style="font-size:11px;color:var(--g5)">' + slEsc(eid) + '</div></td><td>' +
      items.map(function(l) {
        var stale = slSubjects(l.section).indexOf(l.subject) < 0;
        return '<span' + (stale ? ' title="Wala na ang subject na ito sa Settings ng section. Alisin at piliin ang bagong pangalan ng subject."' : '') + ' style="display:inline-flex;align-items:center;gap:6px;background:' + (stale ? '#FEF2F2;color:#B91C1C;border:1px dashed #FCA5A5' : '#EEF2FF') + ';border-radius:14px;padding:3px 4px 3px 10px;margin:2px;font-size:12px">' + (stale ? '&#9888;&#65039; ' : '') + slEsc(l.section) + ' &middot; ' + slEsc(l.subject) + (stale ? ' (wala na sa Settings)' : '') +
          '<button title="Alisin" onclick="removeSubjectLoad(\'' + slEsc(l.eid) + '\',\'' + slEsc(l.section).replace(/'/g, "\\'") + '\',\'' + slEsc(l.subject).replace(/'/g, "\\'") + '\')" style="border:none;background:#fff;border-radius:50%;width:18px;height:18px;cursor:pointer;color:#B91C1C;font-size:11px;line-height:1">&#10005;</button></span>';
      }).join('') + '</td></tr>';
  }).join('');
  var subjBoxes = '';
  if (selT && selS) {
    subjBoxes = slSubjects(selS).map(function(sub) {
      var mine = loads.some(function(l) { return l.eid === selT && l.section === selS && l.subject === sub; });
      var other = loads.filter(function(l) { return l.eid !== selT && l.section === selS && l.subject === sub; }).map(function(l) { return l.name; });
      return '<label style="display:flex;gap:8px;align-items:center;padding:5px 8px;border:1px solid #E2E8F0;border-radius:8px;cursor:pointer;font-size:13px">' +
        '<input type="checkbox" class="slSub" value="' + slEsc(sub) + '"' + (mine ? ' checked' : '') + ' style="width:auto">' + slEsc(sub) +
        (other.length ? '<span style="font-size:11px;color:#92400E">(kay ' + slEsc(other.join(', ')) + ')</span>' : '') + '</label>';
    }).join('') || '<div style="color:var(--g5);font-size:13px">Walang subject ang section na ito sa Settings.</div>';
  }
  el.innerHTML = '<div class="ph"><h3>&#128218; Subject Loads (para sa Encode Grades)</h3></div><div style="padding:16px 18px">' +
    '<p style="font-size:13px;color:var(--g5);margin:0 0 12px">Piliin ang guro at section, saka i-check ang mga subject na hawak niya. Ang mga ito lang ang makikita at maie-encode niya sa portal (Encode Grades). Puwede pa ring mag-upload ng CSV ang adviser.</p>' +
    '<div style="display:flex;gap:10px;flex-wrap:wrap;margin-bottom:10px">' +
    '<select id="slTeacher" onchange="renderSubjectLoads()" style="flex:1;min-width:220px;padding:8px;border-radius:8px;border:1px solid #CBD5E1"><option value="">&mdash; Guro &mdash;</option>' +
    teachers.map(function(t) { return '<option value="' + slEsc(t.eid) + '"' + (t.eid === selT ? ' selected' : '') + '>' + slEsc(t.name) + ' (' + slEsc(t.eid) + ')</option>'; }).join('') + '</select>' +
    '<select id="slSection" onchange="renderSubjectLoads()" style="flex:1;min-width:220px;padding:8px;border-radius:8px;border:1px solid #CBD5E1"><option value="">&mdash; Section &mdash;</option>' +
    secs.map(function(s) { return '<option value="' + slEsc(s) + '"' + (s === selS ? ' selected' : '') + '>' + slEsc(s) + '</option>'; }).join('') + '</select></div>' +
    (subjBoxes ? '<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(260px,1fr));gap:6px;margin-bottom:10px">' + subjBoxes + '</div>' +
      '<button class="btn btn-p btn-sm" onclick="saveSubjectLoads()">&#128190; I-save ang load sa section na ito</button>' : '') +
    '<div style="margin-top:16px"><table style="width:100%"><thead><tr><th style="width:220px">Guro</th><th>Mga hawak na subject</th></tr></thead><tbody>' +
    (list || '<tr><td colspan="2" style="text-align:center;color:var(--g5);padding:14px">Wala pang naka-assign na load.</td></tr>') + '</tbody></table></div></div>';
}

function saveSubjectLoads() {
  var eid = document.getElementById('slTeacher').value, sec = document.getElementById('slSection').value;
  if (!eid || !sec) return;
  var t = slTeachers().find(function(x) { return x.eid === eid; }) || {};
  var picked = [].map.call(document.querySelectorAll('.slSub:checked'), function(x) { return x.value; });
  atomicUpdate('subjectLoads', [], function(cur) {
    cur = (cur || []).filter(function(l) { return !(l.eid === eid && l.section === sec); });
    picked.forEach(function(sub) { cur.push({eid: eid, name: t.name || eid, section: sec, subject: sub}); });
    return cur;
  }).then(function() { toast('Na-save ang load ni ' + (t.name || eid) + ' sa ' + sec + ' (' + picked.length + ' subject).', 'su'); renderSubjectLoads(); })
    .catch(function(e) { toast('Hindi na-save: ' + (e && (e.code || e.message)), 'er'); });
}
function removeSubjectLoad(eid, sec, sub) {
  if (!confirm('Alisin ang ' + sub + ' (' + sec + ') sa load?')) return;
  atomicUpdate('subjectLoads', [], function(cur) {
    return (cur || []).filter(function(l) { return !(l.eid === eid && l.section === sec && l.subject === sub); });
  }).then(function() { renderSubjectLoads(); }).catch(function(e) { toast('Hindi naalis: ' + (e && (e.code || e.message)), 'er'); });
}
