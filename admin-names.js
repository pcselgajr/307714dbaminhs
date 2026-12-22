// Pag-edit ng pangalan (Apelyido, Pangalan, Gitnang Pangalan, Ext) sa Students at Teachers,
// at pag-sync nito sa login account (at sa SF1 masterlist ng section, kung estudyante).
var NM_EXTS = ['', 'Jr.', 'Sr.', 'II', 'III', 'IV', 'V'];
function nmEsc(v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function(c) { return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]; }); }
function nmAccountFor(kind, x) {
  var id = kind === 's' ? x.lrn : x.eid; if (!id) return null;
  return (loadData('accounts', []) || []).find(function(a) {
    return kind === 's' ? (a.type === 'student' && String(a.lrn) === String(id)) : (a.type === 'teacher' && String(a.eid) === String(id));
  }) || null;
}
// Kinukuha ang mga bahagi ng pangalan: SF1 record > account > hula mula sa buong pangalan
function nmParts(kind, x) {
  if (x && (x.last || x.first)) return {last: x.last || '', first: x.first || '', mid: x.mid || '', ext: x.ext || ''};
  var a = x ? nmAccountFor(kind, x) : null;
  if (a && (a.fname || a.lname)) {
    var last = a.last || a.lname || '', ext = a.ext || '';
    if (!a.last) { var m = last.match(/\s+(Jr\.?|Sr\.?|II|III|IV|V)$/i); if (m) { ext = m[1]; last = last.slice(0, m.index); } }
    return {last: last, first: a.fname || '', mid: a.mname || '', ext: ext};
  }
  var n = String((x && x.name) || '').trim(); if (!n) return {last: '', first: '', mid: '', ext: ''};
  if (n.indexOf(',') > -1 && typeof sf1ParseName === 'function') { var p = sf1ParseName(n); if (p) return {last: p.last, first: p.first, mid: p.mid, ext: p.ext}; }
  var sp = splitName(n); return {last: sp.lastName || '', first: sp.firstName || '', mid: '', ext: ''};
}
function nmFields(kind, x) {
  var p = nmParts(kind, x), ext = NM_EXTS.indexOf(p.ext) > -1 ? NM_EXTS : NM_EXTS.concat([p.ext]);
  var inp = function(id, lab, v, ph) { return '<div class="fg"><label>' + lab + '</label><input id="' + id + '" value="' + nmEsc(v) + '" placeholder="' + ph + '"></div>'; };
  return '<div class="fg-row">' + inp('nmL', 'Apelyido *', p.last, 'Dela Cruz') + inp('nmF', 'Pangalan *', p.first, 'Juan') + '</div>' +
    '<div class="fg-row">' + inp('nmM', 'Gitnang Pangalan <span style="font-weight:400;color:var(--g5);font-size:11.5px">(buo; blangko kung wala)</span>', p.mid, 'Santos') +
    '<div class="fg" style="max-width:120px"><label>Ext.</label><select id="nmX">' + ext.map(function(e) { return '<option value="' + nmEsc(e) + '"' + (e === p.ext ? ' selected' : '') + '>' + (e || 'Wala') + '</option>'; }).join('') + '</select></div></div>';
}
function nmRead() {
  var g = function(id) { var e = document.getElementById(id); return e ? e.value.replace(/\s+/g, ' ').trim() : ''; };
  var o = {last: g('nmL'), first: g('nmF'), mid: g('nmM'), ext: g('nmX')};
  o.name = [o.first, o.mid, o.last, o.ext].filter(Boolean).join(' ');
  return o;
}
// Ina-update ang login account (at masterlist kung estudyante) para pare-pareho ang pangalan saanman
function nmSync(kind, rec, parts) {
  if (!rec || !parts || !parts.first) return;
  var id = kind === 's' ? rec.lrn : rec.eid; if (!id) return;
  var lname = [parts.last, parts.ext].filter(Boolean).join(' ');
  var a = nmAccountFor(kind, rec);
  if (a && (a.fname !== parts.first || (a.mname || '') !== parts.mid || a.lname !== lname)) {
    atomicAccounts(function(cur) {
      cur.forEach(function(x) {
        var hit = kind === 's' ? (x.type === 'student' && String(x.lrn) === String(id)) : (x.type === 'teacher' && String(x.eid) === String(id));
        if (hit) { x.fname = parts.first; x.mname = parts.mid; x.lname = lname; x.last = parts.last; x.ext = parts.ext; }
      });
      return cur;
    });
  }
  if (kind === 's' && rec.grade) {
    var key = 'masterlist_' + String(rec.grade).replace(/[\s\/]+/g, '_');
    var ml = loadData(key, null);
    var rows = ml && (Array.isArray(ml) ? ml : ml.rows);
    var r = rows && rows.find(function(z) { return String(z.lrn) === String(id); });
    if (r && (r.first !== parts.first || (r.mid || '') !== parts.mid || r.last !== parts.last || (r.ext || '') !== parts.ext)) {
      atomicUpdate(key, ml, function(cur) {
        var list = Array.isArray(cur) ? cur : (cur && cur.rows) || [];
        list.forEach(function(z) { if (String(z.lrn) === String(id)) { z.first = parts.first; z.mid = parts.mid; z.last = parts.last; z.ext = parts.ext; z.name = parts.name; } });
        return cur;
      }).catch(function(e) { console.warn('masterlist name sync:', e); });
    }
  }
}
