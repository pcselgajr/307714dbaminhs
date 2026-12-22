var N, E, S, T, P, PWRESET, SETTINGS;

function initData() {
  N = loadData('news', DEFAULT_NEWS);
  E = loadData('events', DEFAULT_EVENTS);
  S = loadData('students', DEFAULT_STUDENTS);
  T = loadData('teachers', DEFAULT_TEACHERS);
  P = loadData('pending', DEFAULT_PENDING);
  PWRESET = loadData('passwordResetRequests', []);
  SETTINGS = loadData('settings', DEFAULT_SETTINGS);
}

function initFromFirebase(callback) {
  loadAllFromFirebase(function() {
    initData();
    // Default na datos: isinusulat LAMANG kapag kumpirmado ng SERVER na wala talaga ang document.
    // (Huwag umasa sa _cache: puwedeng kulang ito habang naglo-load, at mabubura ang totoong datos.)
    [['news', N], ['events', E], ['students', S], ['teachers', T], ['pending', P], ['settings', SETTINGS]].forEach(function(x) {
      if (_cache[x[0]]) return;
      db.collection('portal_data').doc(x[0]).get({source: 'server'}).then(function(d) {
        if (!d.exists) saveData(x[0], x[1]);
      }).catch(function(e) { console.warn('default check ' + x[0] + ':', e && e.code); });
    });
    console.log('Admin data initialized!');
    if (callback) callback();
    // Listen for real-time changes (e.g. new signups from portal)
    listenForChanges(function() {
      N = loadData('news', DEFAULT_NEWS);
      E = loadData('events', DEFAULT_EVENTS);
      S = loadData('students', DEFAULT_STUDENTS);
      T = loadData('teachers', DEFAULT_TEACHERS);
      P = loadData('pending', DEFAULT_PENDING);
      PWRESET = loadData('passwordResetRequests', []);
      SETTINGS = loadData('settings', DEFAULT_SETTINGS);
      renderAll();
      console.log('Admin auto-refreshed from Firebase!');
    });
  });
}

// Ang tunay na login ay nasa admin-password-patch.js (admin accounts na may role)
function doLogin(){ toast('Naglo-load pa ang login system, subukan ulit.','er'); }

function adminName(){ return (window.currentAdmin && window.currentAdmin.name) ? window.currentAdmin.name : 'Admin'; }

function enterAdminApp(){
  document.getElementById('loginPage').style.display='none';
  document.getElementById('app').classList.add('act');
  initFromFirebase(function() {
    renderAll();
    toast('Welcome, ' + adminName() + '!','su');
  });
}
// ---------- Ligtas na pag-save ng accounts at pending (transaction) ----------
function atomicAccounts(mutate, okMsg) {
  if (window.currentAdmin && currentAdmin.role === 'viewer') { toast('Wala kang permiso na baguhin ito (Viewer).', 'er'); return Promise.resolve(); }
  return atomicUpdate('accounts', [], mutate).then(function() {
    if (okMsg) toast(okMsg, 'su');
  }).catch(function(e) { console.error('accounts update error:', e); toast('Hindi na-save sa server. Subukan ulit.', 'er'); });
}
// I-sync ang Pending Signups: tinatanggal lang ang mga in-approve/reject, hindi binubura ang mga bagong dating
function syncPending(newP) {
  var keep = {};
  (newP || []).forEach(function(x) { keep[x.id] = true; });
  var removed = (loadData('pending', []) || []).filter(function(x) { return !keep[x.id]; }).map(function(x) { return x.id; });
  if (window.currentAdmin && currentAdmin.role === 'viewer') { saveData('pending', newP); return; } // hinaharang ng role check
  return atomicUpdate('pending', [], function(cur) {
    return cur.filter(function(x) { return removed.indexOf(x.id) === -1; });
  }).then(function(n) {
    P = n;
    try { rP(); uS(); } catch (e) {}
  }).catch(function(e) { console.error('pending update error:', e); toast('Hindi na-save ang Pending Signups. I-refresh at subukan ulit.', 'er'); });
}

function doLogout(){document.getElementById('app').classList.remove('act');document.getElementById('loginPage').style.display='flex'}
document.getElementById('lp').addEventListener('keydown',function(e){if(e.key==='Enter')doLogin()});

function go(p,el){
  document.querySelectorAll('.pg').forEach(function(x){x.classList.remove('act')});
  document.getElementById('pg-'+p).classList.add('act');
  document.querySelectorAll('.sl').forEach(function(x){x.classList.remove('act')});
  el.classList.add('act');
  var t={dash:'Dashboard',news:'News & Announcements',events:'Events & Calendar',students:'Student Management',teachers:'Teachers & Staff',parents:'Parents Directory',pending:'Pending Signups',enrollments:'Online Enrollments',gradelock:'Grade Lock',elibrary:'E-Library',admins:'Admin Accounts',resources:'Teacher Resources',settings:'Portal Settings'};
  document.getElementById('pt').textContent=t[p]||p;
  if(p==='gradelock'&&typeof loadGradeLocks==='function')loadGradeLocks();
  if(p==='elibrary'&&typeof renderELibAdmin==='function')renderELibAdmin();
  document.getElementById('sidebar').classList.remove('open');
  if(p==='parents') rParents();
  if(p==='enrollments') rEnrollments();
}

// ===== Bukas/sarado ang Online Enrollment (config/enrollment) =====
function enEsc(x){ return String(x==null?'':x).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];}); }
function rEnrollCfg(){
  var el=document.getElementById('enrollCfg'); if(!el) return;
  db.collection('config').doc('enrollment').get().then(function(d){
    var c=d.exists?d.data():{}; var open=c.open===true;
    var sy=c.sy||(SETTINGS&&SETTINGS.schoolYear)||'';
    el.innerHTML='<div style="border:1px solid '+(open?'#A7F3D0':'#FDE68A')+';background:'+(open?'#ECFDF5':'#FFFBEB')+';border-radius:12px;padding:14px 16px">'+
      '<div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:10px">'+
      '<strong style="font-size:15px">'+(open?'&#128994; BUKAS ang Online Enrollment':'&#128274; SARADO ang Online Enrollment')+'</strong>'+
      '<span style="font-size:12px;color:var(--g5)">'+(open?'Tumatanggap ng bagong application ang enrollment form.':'Hindi tumatanggap ng application; nakatago rin ang "Mag-Enroll Online" sa homepage.')+'</span></div>'+
      '<div style="display:grid;grid-template-columns:180px 1fr;gap:10px;align-items:end">'+
      '<div class="fg" style="margin:0"><label>School Year</label><input id="enCfgSY" value="'+enEsc(sy)+'" placeholder="2027-2028"></div>'+
      '<div class="fg" style="margin:0"><label>Mensahe kapag sarado (opsyonal)</label><input id="enCfgNote" value="'+enEsc(c.note||'')+'" placeholder="Hal. Magbubukas ang enrollment sa Hunyo 2027. Abangan ang anunsyo."></div></div>'+
      '<div style="display:flex;gap:8px;margin-top:10px;flex-wrap:wrap">'+
      (open?'<button class="btn btn-sm" style="background:#FEE2E2;color:#991B1B;border:1px solid #FCA5A5" onclick="saveEnrollCfg(false)">&#128274; Isara ang Enrollment</button>'
           :'<button class="btn btn-sm" style="background:#DCFCE7;color:#166534;border:1px solid #86EFAC" onclick="saveEnrollCfg(true)">&#128275; Buksan ang Enrollment</button>')+
      '<button class="btn btn-sm" onclick="saveEnrollCfg('+open+')">&#128190; I-save ang SY at mensahe</button></div></div>';
  }).catch(function(err){ el.innerHTML='<div style="color:var(--da);font-size:13px">Hindi ma-load ang enrollment setting: '+enEsc(err&&err.code)+'</div>'; });
}
function saveEnrollCfg(open){
  var sy=(document.getElementById('enCfgSY').value||'').trim(), note=(document.getElementById('enCfgNote').value||'').trim().slice(0,300);
  if(open && !/^\d{4}-\d{4}$/.test(sy)){ toast('Ilagay ang School Year (hal. 2027-2028) bago buksan.','er'); return; }
  if(open && !confirm('Bubuksan ang Online Enrollment para sa SY '+sy+'.\n\nSiguraduhing may opisyal na anunsyo na. Ituloy?')) return;
  db.collection('config').doc('enrollment').set({open:!!open, sy:sy, note:note, updated:firebase.firestore.FieldValue.serverTimestamp()})
    .then(function(){ toast(open?'Bukas na ang Online Enrollment.':'Na-save. Sarado ang Online Enrollment.','su'); rEnrollCfg(); })
    .catch(function(err){ toast('Hindi na-save: '+(err&&(err.code||err.message)),'er'); });
}

function rEnrollments(){
  rEnrollCfg();
  var tbody = document.getElementById('enrollB');
  if(!tbody) return;
  tbody.innerHTML = '<tr><td colspan="9" style="text-align:center;padding:20px;color:var(--g5)">Loading...</td></tr>';
  db.collection('portal_data').doc('enrollments').get().then(function(doc){
    if(!doc.exists || !doc.data().data){
      tbody.innerHTML = '<tr><td colspan="9" style="text-align:center;padding:20px;color:var(--g5)">Walang enrollment applications pa.</td></tr>';
      var c=document.getElementById('enrollCount'); if(c) c.textContent=0; return;
    }
    var parsed = JSON.parse(doc.data().data);
    var enrollments = Array.isArray(parsed) ? parsed : Object.values(parsed);
    var c=document.getElementById('enrollCount'); if(c) c.textContent=enrollments.length;
    if(enrollments.length===0){ tbody.innerHTML='<tr><td colspan="9" style="text-align:center;padding:20px;color:var(--g5)">Walang enrollment applications pa.</td></tr>'; return; }
    tbody.innerHTML = enrollments.map(function(e,i){
      var typeLabel = e.enrollType==='no_lrn'?'<span class="badge b-pu">No LRN</span>':e.enrollType==='with_lrn'?'<span class="badge b-b">With LRN</span>':'<span class="badge b-fe">Balik-Aral</span>';
      var methodLabel = e.submissionMethod==='email'?'📧 Email':'🏫 Personal';
      var statusBadge = e.status==='Approved'?'<span class="badge b-ac">Approved</span>':e.status==='Rejected'?'<span class="badge b-r">Rejected</span>':'<span class="badge b-pe">Pending</span>';
      var date = e.dateSubmitted ? new Date(e.dateSubmitted).toLocaleDateString('en-PH') : '';
      var trackStrand = (e.track?e.track:'')+(e.strand?' - '+e.strand.split(' ')[0]:'');
      return '<tr>'+
        '<td style="font-family:monospace;font-size:11px">'+(e.refNum||'—')+'</td>'+
        '<td><strong>'+(e.fullName||e.lastName+', '+e.firstName)+'</strong><br><span style="font-size:11px;color:var(--g5)">'+(e.lrn?'LRN: '+e.lrn:'No LRN')+'</span></td>'+
        '<td>'+(e.gradeLevel||'—')+'</td>'+
        '<td>'+typeLabel+'</td>'+
        '<td style="font-size:11px">'+(trackStrand||'—')+'</td>'+
        '<td>'+methodLabel+'</td>'+
        '<td style="font-size:11px">'+date+'</td>'+
        '<td>'+statusBadge+'</td>'+
        '<td><div class="ab">'+
        '<button class="abtn apv" title="View" onclick="viewEnrollment('+i+')">&#128065;</button>'+
        '<button class="abtn edt" title="Print form" onclick="printEnrollmentForms(['+i+'])">&#128424;</button>'+
        (e.status==='Pending'?'<button class="abtn apv" title="Approve" onclick="approveEnrollment('+i+')">&#10003;</button>':'')+
        (e.status==='Pending'?'<button class="abtn del" title="Reject" onclick="rejectEnrollment('+i+')">&#10005;</button>':'')+
        '<button class="abtn del" title="Delete" onclick="deleteEnrollment('+i+')">&#128465;</button>'+
        '</div></td></tr>';
    }).join('');
  }).catch(function(err){ tbody.innerHTML='<tr><td colspan="9" style="text-align:center;padding:20px;color:var(--da)">Error: '+err.message+'</td></tr>'; });
}

function viewEnrollment(idx){
  db.collection('portal_data').doc('enrollments').get().then(function(doc){
    var parsed=JSON.parse(doc.data().data);
    var enrollments=Array.isArray(parsed)?parsed:Object.values(parsed);
    var e=enrollments[idx]; if(!e) return;
    var html='<div style="font-size:12px;line-height:2">'+
      '<strong>Ref #:</strong> '+e.refNum+'<br>'+
      '<strong>Name:</strong> '+e.lastName+', '+e.firstName+' '+(e.middleName||'')+' '+(e.extName||'')+'<br>'+
      '<strong>LRN:</strong> '+(e.lrn||'—')+'<br>'+
      '<strong>PSA No.:</strong> '+(e.psaNo||'—')+'<br>'+
      '<strong>Birthdate:</strong> '+(e.birthdate||'—')+' | Sex: '+(e.sex||'—')+' | Age: '+(e.age||'—')+'<br>'+
      '<strong>Mother Tongue:</strong> '+(e.motherTongue||'—')+'<br>'+
      '<strong>IP:</strong> '+(e.ipCommunity||'No')+(e.ipSpecify?' — '+e.ipSpecify:'')+'<hr style="margin:8px 0">'+
      '<strong>Address:</strong> '+[e.street,e.barangay,e.city,e.zipCode].filter(Boolean).join(', ')+'<hr style="margin:8px 0">'+
      '<strong>Father:</strong> '+(e.fatherName||'—')+'<br>'+
      '<strong>Mother:</strong> '+(e.motherName||'—')+'<br>'+
      '<strong>Guardian:</strong> '+(e.guardianName||'—')+'<br>'+
      '<strong>Cell:</strong> '+(e.cellphone||'—')+' | Email: '+(e.email||'—')+'<hr style="margin:8px 0">'+
      '<strong>Grade Level:</strong> '+(e.gradeLevel||'—')+'<br>'+
      (e.track?'<strong>Track:</strong> '+e.track+'<br>':'')+
      (e.strand?'<strong>Strand:</strong> '+e.strand+'<br>':'')+
      '<strong>Type:</strong> '+(e.enrollType||'—')+' | Submission: '+(e.submissionMethod==='email'?'📧 Email':'🏫 Personal')+'<br>'+
      (e.prevSchool?'<hr style="margin:8px 0"><strong>Prev School:</strong> '+e.prevSchool+'<br><strong>Last Grade:</strong> '+(e.lastGrade||'—')+' | Last SY: '+(e.lastSY||'—')+'<br>':'')+
      '</div>';
    opM('📋 Enrollment — '+(e.fullName||e.lastName), html);
  });
}

function approveEnrollment(idx){
  if(!confirm('Approve this enrollment?')) return;
  db.collection('portal_data').doc('enrollments').get().then(function(doc){
    var parsed=JSON.parse(doc.data().data);
    var enrollments=Array.isArray(parsed)?parsed:Object.values(parsed);
    enrollments[idx].status='Approved';
    enrollments[idx].approvedDate=new Date().toISOString();
    return db.collection('portal_data').doc('enrollments').set({data:JSON.stringify(enrollments),updated:firebase.firestore.FieldValue.serverTimestamp()});
  }).then(function(){rEnrollments();toast('Enrollment approved!','su');});
}

function rejectEnrollment(idx){
  if(!confirm('Reject this enrollment?')) return;
  db.collection('portal_data').doc('enrollments').get().then(function(doc){
    var parsed=JSON.parse(doc.data().data);
    var enrollments=Array.isArray(parsed)?parsed:Object.values(parsed);
    enrollments[idx].status='Rejected';
    return db.collection('portal_data').doc('enrollments').set({data:JSON.stringify(enrollments),updated:firebase.firestore.FieldValue.serverTimestamp()});
  }).then(function(){rEnrollments();toast('Enrollment rejected.','su');});
}

function deleteEnrollment(idx){
  if(!confirm('Delete this enrollment application? This cannot be undone.')) return;
  db.collection('portal_data').doc('enrollments').get().then(function(doc){
    var parsed=JSON.parse(doc.data().data);
    var enrollments=Array.isArray(parsed)?parsed:Object.values(parsed);
    enrollments.splice(idx,1);
    return db.collection('portal_data').doc('enrollments').set({data:JSON.stringify(enrollments),updated:firebase.firestore.FieldValue.serverTimestamp()});
  }).then(function(){rEnrollments();toast('Enrollment deleted.','su');});
}

// CSV cell: laging may panipi; doble ang panipi sa loob; hinaharang ang formula (=, +, -, @)
function csvCell(v){
  v = (v === undefined || v === null) ? '' : String(v).replace(/\r?\n/g, ' ').trim();
  if (/^[=+\-@\t\r]/.test(v)) v = "'" + v;
  return '"' + v.replace(/"/g, '""') + '"';
}
// Para sa numerong dapat manatiling text sa Excel (LRN, cellphone, PSA No.): ="09171234567"
function csvText(v){
  v = (v === undefined || v === null) ? '' : String(v).replace(/\r?\n/g, ' ').trim();
  if (!v) return '""';
  if (!/^[0-9A-Za-z\- \/]+$/.test(v)) return csvCell(v);
  return '"=""' + v + '"""';
}
function exportEnrollments(){
  db.collection('portal_data').doc('enrollments').get().then(function(doc){
    if(!doc.exists||!doc.data().data){toast('No enrollments to export.','er');return;}
    var parsed=JSON.parse(doc.data().data);
    var enrollments=Array.isArray(parsed)?parsed:Object.values(parsed);
    if(!enrollments.length){toast('No enrollments to export.','er');return;}
    var typeLabel={no_lrn:'No LRN (New)',with_lrn:'With LRN',balik_aral:'Balik-Aral'};
    var fmtDate=function(d){ if(!d) return ''; var x=new Date(d); if(isNaN(x)) return d;
      var z=function(n){return ('0'+n).slice(-2)}; return x.getFullYear()+'-'+z(x.getMonth()+1)+'-'+z(x.getDate())+' '+z(x.getHours())+':'+z(x.getMinutes()); };
    var headers=['Ref #','Last Name','First Name','Middle Name','Ext','LRN','PSA No','Birthdate','Age','Sex','Mother Tongue','Street','Barangay','City','Zip','Father','Mother','Guardian','Cellphone','Email','Grade Level','Track','Strand','Enrollment Type','Submission','Status','Date Submitted'];
    var rows=[headers.map(csvCell).join(',')];
    enrollments.forEach(function(e){
      if(!e) return;
      rows.push([
        csvCell(e.refNum), csvCell(e.lastName), csvCell(e.firstName), csvCell(e.middleName), csvCell(e.extName),
        csvText(e.lrn), csvText(e.psaNo), csvCell(e.birthdate), csvCell(e.age), csvCell(e.sex), csvCell(e.motherTongue),
        csvCell(e.street), csvCell(e.barangay), csvCell(e.city), csvText(e.zipCode),
        csvCell(e.fatherName), csvCell(e.motherName), csvCell(e.guardianName),
        csvText(e.cellphone), csvCell(e.email), csvCell(e.gradeLevel), csvCell(e.track), csvCell(e.strand),
        csvCell(typeLabel[e.enrollType]||e.enrollType||''), csvCell(e.submissionMethod==='email'?'Email':(e.submissionMethod?'Personal':'')),
        csvCell(e.status), csvCell(fmtDate(e.dateSubmitted))
      ].join(','));
    });
    var st=loadData('settings',{})||{};
    var sy=String(st.schoolYear||'').replace(/^S\.?Y\.?\s*/i,'').trim()||'2026-2027';
    var csv='﻿'+rows.join('\r\n');
    var blob=new Blob([csv],{type:'text/csv;charset=utf-8'});
    var url=URL.createObjectURL(blob);
    var a=document.createElement('a');
    a.href=url;a.download='DBAMINHS_Enrollments_'+sy+'.csv';document.body.appendChild(a);a.click();a.remove();
    setTimeout(function(){URL.revokeObjectURL(url);},1000);
    toast(enrollments.length+' enrollment(s) exported!','su');
  });
}

function renderAll(){rN();rE();rS();rT();rP();rPwReset();rParents();rEnrollments();uS();loadSettings();loadResources();loadGallery();loadAchievements();loadHistory();loadAlumni();loadDTRDashboard();loadGradeLocks();if(typeof renderELibAdmin==='function')renderELibAdmin();setTimeout(updateDashChart,100)}
function uS(){
  document.getElementById('sS').textContent=S.length.toLocaleString();
  document.getElementById('sT').textContent=T.length;
  document.getElementById('sN').textContent=N.filter(function(x){return x.status==='Published'}).length;
  document.getElementById('sP').textContent=P.length;
  document.getElementById('pendCount').textContent=P.length;
}

function rN(){document.getElementById('nB').innerHTML=N.map(function(n){return '<tr><td><strong>'+n.title+'</strong></td><td><span class="badge '+(n.cat==='Achievement'?'b-fe':'b-pu')+'">'+n.cat+'</span></td><td>'+formatDate(n.date)+'</td><td><span class="badge '+(n.status==='Published'?'b-ac':'b-dr')+'">'+n.status+'</span></td><td><div class="ab"><button class="abtn" title="Edit" onclick="edN('+n.id+')">&#9998;</button><button class="abtn del" title="Delete" onclick="del(\'n\','+n.id+')">&#128465;</button></div></td></tr>'}).join('')}

function rE(){document.getElementById('eB').innerHTML=E.map(function(e){return '<tr><td><strong>'+e.name+'</strong></td><td>'+formatDate(e.date)+'</td><td>'+e.time+'</td><td>'+(e.venue||'')+'</td><td><span class="badge b-ac">'+e.status+'</span></td><td><div class="ab"><button class="abtn" title="Edit" onclick="edE('+e.id+')">&#9998;</button><button class="abtn del" title="Delete" onclick="del(\'e\','+e.id+')">&#128465;</button></div></td></tr>'}).join('')}

function rS(){
  var sorted = sortByLastName(S);
  document.getElementById('sB').innerHTML=sorted.map(function(s){
    var genderBadge = s.gender ? '<span style="font-size:11px;padding:2px 8px;border-radius:10px;background:'+(s.gender==='Male'?'#dbeafe':'#fce7f3')+';color:'+(s.gender==='Male'?'#1d4ed8':'#be185d')+'">'+s.gender+'</span>' : '<span style="color:var(--g5);font-size:11px">—</span>';
    return '<tr><td><input type="checkbox" class="sCb" value="'+s.id+'" onchange="updateSelectedCount()"></td><td style="font-family:monospace;font-size:12px">'+s.lrn+'</td><td><strong>'+s.name.toUpperCase()+'</strong>'+(s.sf1?' <span title="Galing sa SF1 masterlist" style="font-size:10px;padding:1px 6px;border-radius:8px;background:#dcfce7;color:#166534">SF1</span>':'')+'</td><td>'+s.grade+'</td><td>'+genderBadge+'</td><td>'+s.contact+'</td><td><span class="badge '+(s.status==='Active'?'b-ac':'b-in')+'">'+s.status+'</span></td><td><div class="ab"><button class="abtn" title="Edit" onclick="edS('+s.id+')">&#9998;</button><button class="abtn del" title="Delete" onclick="del(\'s\','+s.id+')">&#128465;</button></div></td></tr>';
  }).join('');
  populateSectionFilter();
  updateSelectedCount();
}

function rT(){try{if(typeof renderSubjectLoads==='function')setTimeout(renderSubjectLoads,0);}catch(e){}document.getElementById('tB').innerHTML=T.map(function(t){var secLabel=(t.sections&&t.sections.length>0)?t.sections.join(', '):'<span style="color:var(--g5)">All sections</span>';return '<tr><td style="font-family:monospace;font-size:12px">'+t.eid+'</td><td><strong>'+t.name+'</strong></td><td>'+t.dept+'</td><td>'+t.pos+'</td><td>'+t.contact+'</td><td style="font-size:12px">'+secLabel+'</td><td><div class="ab"><button class="abtn" title="Edit" onclick="edT('+t.id+')">&#9998;</button><button class="abtn del" title="Delete" onclick="del(\'t\','+t.id+')">&#128465;</button></div></td></tr>'}).join('')}

function rParents(){
  var tbody = document.getElementById('parB');
  if (!tbody) return;
  tbody.innerHTML = '<tr><td colspan="7" style="text-align:center;padding:20px;color:var(--g5)">Loading...</td></tr>';
  // Always fetch fresh from Firestore to avoid cache format issues
  db.collection('portal_data').doc('accounts').get().then(function(doc) {
    if (!doc.exists || !doc.data().data) {
      tbody.innerHTML = '<tr><td colspan="7" style="text-align:center;padding:20px;color:var(--g5)">No parent accounts yet.</td></tr>';
      return;
    }
    var parsed = JSON.parse(doc.data().data);
    var accts = Array.isArray(parsed) ? parsed : Object.values(parsed);
    var parents = accts.filter(function(a){ return a.type === 'parent'; });
    var countEl = document.getElementById('parentCount');
    if (countEl) countEl.textContent = parents.length;
    if (parents.length === 0) {
      tbody.innerHTML = '<tr><td colspan="7" style="text-align:center;padding:20px;color:var(--g5)">No parent accounts yet.</td></tr>';
      return;
    }
    tbody.innerHTML = parents.map(function(p) {
      var parentName = '';
      if (p.fname || p.lname) {
        parentName = ((p.fname||'') + ' ' + (p.lname||'')).trim();
      } else if (p.name) {
        parentName = p.name;
      } else {
        parentName = p.email || '—';
      }
      var childLrn = p.childLrn || '—';
      var childRecord = S.find(function(s){ return s.lrn === p.childLrn; });
      var childName = childRecord ? childRecord.name : (p.childName && p.childName !== 'Your Child' ? p.childName : '—');
      var childSection = childRecord ? childRecord.grade : '<span style="color:var(--g5)">—</span>';
      var contact = p.email || '—';
      return '<tr>' +
        '<td><strong>' + parentName.toUpperCase() + '</strong></td>' +
        '<td>' + childName + '</td>' +
        '<td style="font-family:monospace;font-size:12px">' + childLrn + '</td>' +
        '<td style="font-size:12px">' + childSection + '</td>' +
        '<td>' + contact + '</td>' +
        '<td><span class="badge b-ac">Active</span></td>' +
        '<td><div class="ab"><button class="abtn del" title="Delete" onclick="deleteParentAccount(\'' + (p.id||p.email) + '\')">&#128465;</button></div></td>' +
        '</tr>';
    }).join('');
  }).catch(function(err) {
    tbody.innerHTML = '<tr><td colspan="7" style="text-align:center;padding:20px;color:var(--da)">Error loading parents: ' + err.message + '</td></tr>';
  });
}

function deleteParentAccount(pid) {
  if (!confirm('Delete this parent account? They will need to sign up again. This does not affect their child\'s records.')) return;
  var accts = loadData('accounts', []);
  var before = accts.length;
  accts = accts.filter(function(a){ return a.type !== 'parent' || (a.id !== pid && a.email !== pid); });
  if (accts.length < before) {
    atomicAccounts(function(cur){ return cur.filter(function(a){ return a.type !== 'parent' || (a.id !== pid && a.email !== pid); }); });
    rParents();
    uS();
    toast('Parent account deleted.', 'su');
  } else {
    toast('Account not found.', 'er');
  }
}

// ---------- Pag-iwas sa dobleng pangalan ----------
// Pinaghahambing ang pangalan nang hindi pinapansin ang malaki/maliit na titik, espasyo, tuldok at kuwit,
// at kahit magkaiba ang ayos ("Juan Dela Cruz" = "DELA CRUZ, JUAN").
function nameKey(n){return String(n||'').toLowerCase().replace(/[^a-zñ\s]/g,' ').split(/\s+/).filter(Boolean).sort().join(' ');}
function findDupStudent(name,lrn){var k=nameKey(name);if(!k)return null;return S.find(function(x){return nameKey(x.name)===k&&String(x.lrn||'')!==String(lrn||'')})||null;}
function findDupTeacher(name,eid){var k=nameKey(name);if(!k)return null;return T.find(function(x){return nameKey(x.name)===k&&String(x.eid||'')!==String(eid||'')})||null;}
function dupOf(p){return p.type==='Student'?findDupStudent(p.name,p.idnum):p.type==='Teacher'?findDupTeacher(p.name,p.idnum):null;}
function confirmNotDup(d,kind){
  if(!d)return true;
  var info=kind==='Student'?('LRN '+(d.lrn||'—')+', '+(d.grade||'walang section')):('Employee ID '+(d.eid||'—')+', '+(d.dept||''));
  return confirm('POSIBLENG DOBLE: May '+(kind==='Student'?'student':'teacher')+' na sa listahan na ganito rin ang pangalan:\n\n'+d.name+' ('+info+')\n\nSigurado ka bang ibang tao ito at gusto mo pa ring ituloy?');
}

function rP(){document.getElementById('pB').innerHTML=P.map(function(p){var d=dupOf(p);return '<tr><td><strong>'+p.name+'</strong>'+(d&&!(d.sf1)?'<div style="font-size:11px;color:#b45309;margin-top:3px" title="May kaparehong pangalan na sa listahan">&#9888;&#65039; Posibleng doble: '+d.name+' ('+(p.type==='Student'?'LRN '+(d.lrn||'—')+', '+(d.grade||''):'EID '+(d.eid||'—'))+')</div>':'')+(typeof sf1Badge==='function'?sf1Badge(p):'')+'</td><td><span class="badge b-pe">'+p.type+'</span></td><td>'+p.email+'</td><td style="font-family:monospace;font-size:12px">'+p.idnum+'</td><td>'+formatDate(p.date)+'</td><td><div class="ab"><button class="abtn apv" title="Approve" onclick="apv('+p.id+')">&#10003;</button><button class="abtn del" title="Reject" onclick="rej('+p.id+')">&#10005;</button></div></td></tr>'}).join('')}

// Na-reset na ng adviser (portal_data/adviserResets) pagkatapos ng request: hindi na kailangang aksyunan
function pwDoneByAdviser(r){
  var d=(loadData('adviserResets',{})||{})[r.accountId];
  return !!(d && r.requestedAt && String(d.at||'').slice(0,10) >= String(r.requestedAt).slice(0,10));
}
function rPwReset(){
  var pending = PWRESET.filter(function(r){ return r.status==='pending' && !pwDoneByAdviser(r); });
  var countEl = document.getElementById('pwResetCount');
  if (countEl) countEl.textContent = pending.length;
  var tbody = document.getElementById('pwB');
  if (!tbody) return;
  if (pending.length === 0) {
    tbody.innerHTML = '<tr><td colspan="5" style="text-align:center;padding:20px;color:var(--g5)">No pending password reset requests.</td></tr>';
    return;
  }
  tbody.innerHTML = pending.map(function(r){
    return '<tr><td><strong>'+r.name+'</strong></td><td><span class="badge b-pe">'+r.accountType+'</span></td><td style="font-family:monospace;font-size:12px">'+r.lookupId+'</td><td>'+formatDate(r.requestedAt)+'</td><td><div class="ab"><button class="abtn apv" title="Approve" onclick="approvePwReset('+r.id+')">&#10003;</button><button class="abtn del" title="Reject" onclick="rejectPwReset('+r.id+')">&#10005;</button></div></td></tr>';
  }).join('');
}

function approvePwReset(id){
  var req = PWRESET.find(function(r){ return r.id===id; });
  if (!req) return;
  if (!confirm('Approve password reset for "'+req.name+'"?\n\nThis will immediately change their password to the one they requested. Make sure you have verified their identity first.')) return;
  
  var accts = loadData('accounts', []);
  var idx = accts.findIndex(function(a){ return a.id===req.accountId; });
  if (idx === -1) {
    toast('Could not find that account anymore \u2014 it may have been deleted.', 'er');
    req.status = 'rejected';
    saveData('passwordResetRequests', PWRESET);
    rPwReset();
    return;
  }
  accts[idx].pw = req.newPassword;
  atomicAccounts(function(cur){ cur.forEach(function(a){ if (a.id === req.accountId) a.pw = req.newPassword; }); return cur; });
  
  req.status = 'approved';
  saveData('passwordResetRequests', PWRESET);
  rPwReset();
  toast('Password updated for '+req.name, 'su');
}

function rejectPwReset(id){
  var req = PWRESET.find(function(r){ return r.id===id; });
  if (!req) return;
  if (!confirm('Reject this password reset request for "'+req.name+'"?')) return;
  req.status = 'rejected';
  saveData('passwordResetRequests', PWRESET);
  rPwReset();
  toast('Request rejected', 'su');
}

// === MODALS ===
function opM(t,b){document.getElementById('mT').textContent=t;document.getElementById('mB').innerHTML=b;document.getElementById('modal').classList.add('act')}
function clM(){document.getElementById('modal').classList.remove('act')}

function openNM(d){
  var x=d||{title:'',cat:'Announcement',date:new Date().toISOString().split('T')[0],status:'Draft',content:'',image:''};
  var e=!!d;
  var imgHtml='';
  if(x.image){imgHtml='<img src="'+x.image+'" style="max-width:200px;max-height:120px;border-radius:8px;border:1px solid var(--g2)">';}
  opM(e?'Edit News':'Add News',
    '<div class="fg"><label>Title</label><input id="mf1" value="'+x.title+'"></div>'+
    '<div class="fg-row"><div class="fg"><label>Category</label><select id="mf2">'+
    '<option'+(x.cat==='Announcement'?' selected':'')+'>Announcement</option>'+
    '<option'+(x.cat==='Achievement'?' selected':'')+'>Achievement</option>'+
    '<option'+(x.cat==='Academic'?' selected':'')+'>Academic</option>'+
    '<option'+(x.cat==='Community'?' selected':'')+'>Community</option>'+
    '</select></div><div class="fg"><label>Date</label><input type="date" id="mf3" value="'+x.date+'"></div></div>'+
    '<div class="fg"><label>Image (optional)</label>'+
    '<div style="display:flex;gap:10px;align-items:center">'+
    '<label class="btn btn-s btn-sm" style="cursor:pointer">&#128247; Choose Image '+
    '<input type="file" id="mfImg" accept="image/*" onchange="previewImg(event)" style="display:none">'+
    '</label><span id="imgName" style="font-size:12px;color:var(--g5)">'+(x.image?'Has image':'No image selected')+'</span></div>'+
    '<div id="imgPreview" style="margin-top:8px">'+imgHtml+'</div>'+
    '<input type="hidden" id="mfImgData" value="'+(x.image||'')+'">'+
    '</div>'+
    '<div class="fg"><label>Content</label><textarea id="mf4" placeholder="Write content...">'+(x.content||'')+'</textarea></div>'+
    '<div class="fg"><label>Status</label><select id="mf5">'+
    '<option'+(x.status==='Published'?' selected':'')+'>Published</option>'+
    '<option'+(x.status==='Draft'?' selected':'')+'>Draft</option>'+
    '</select></div>'+
    '<div style="display:flex;gap:10px;margin-top:18px">'+
    '<button class="btn btn-p" onclick="svN('+(e?x.id:'null')+')">'+(e?'Update':'Publish')+' &#10148;</button>'+
    '<button class="btn btn-s" onclick="clM()">Cancel</button></div>'
  );
}

function openEM(d){var x=d||{name:'',date:new Date().toISOString().split('T')[0],time:'8:00 AM',venue:'',status:'Upcoming',desc:''};var e=!!d;opM(e?'Edit Event':'Add Event','<div class="fg"><label>Event Name</label><input id="mf1" value="'+x.name+'"></div><div class="fg-row"><div class="fg"><label>Date</label><input type="date" id="mf2" value="'+x.date+'"></div><div class="fg"><label>Time</label><input id="mf3" value="'+x.time+'"></div></div><div class="fg"><label>Venue</label><input id="mf4" value="'+(x.venue||'')+'"></div><div class="fg"><label>Description</label><input id="mf6" value="'+(x.desc||'')+'"></div><div class="fg"><label>Status</label><select id="mf5"><option'+(x.status==='Upcoming'?' selected':'')+'>Upcoming</option><option'+(x.status==='Completed'?' selected':'')+'>Completed</option><option'+(x.status==='Cancelled'?' selected':'')+'>Cancelled</option></select></div><div style="display:flex;gap:10px;margin-top:18px"><button class="btn btn-p" onclick="svE('+(e?x.id:'null')+')">'+(e?'Update':'Add')+' &#10148;</button><button class="btn btn-s" onclick="clM()">Cancel</button></div>')}

function openSM(d){var x=d||{lrn:'',name:'',grade:'',contact:'',status:'Active',gender:''};var e=!!d;opM(e?'Edit Student':'Add Student','<div class="fg"><label>LRN</label><input id="mf1" value="'+x.lrn+'" placeholder="136789012345"></div>'+nmFields('s',e?x:null)+'<div class="fg-row"><div class="fg"><label>Grade &amp; Section</label><input id="mf3" value="'+x.grade+'" placeholder="Grade 7 - Rizal"></div><div class="fg"><label>Gender</label><select id="mf6"><option value="">Select Gender</option><option value="Male"'+(x.gender==="Male"?' selected':'')+'>Male</option><option value="Female"'+(x.gender==="Female"?' selected':'')+'>Female</option></select></div></div><div class="fg-row"><div class="fg"><label>Contact</label><input id="mf4" value="'+x.contact+'" placeholder="09XX XXX XXXX"></div><div class="fg"><label>Status</label><select id="mf5"><option'+(x.status==="Active"?' selected':'')+'>Active</option><option'+(x.status==="Inactive"?' selected':'')+'>Inactive</option></select></div></div><div style="display:flex;gap:10px;margin-top:18px"><button class="btn btn-p" onclick="svS('+(e?x.id:'null')+')">'+(e?'Update':'Add')+' &#10148;</button><button class="btn btn-s" onclick="clM()">Cancel</button></div>')}

function openTM(d){var x=d||{eid:'',name:'',dept:'Mathematics',pos:'',contact:'',sections:[]};var e=!!d;var secs=getSections();var secChecks=secs.map(function(s){var name=typeof s==='object'?s.name:s;var checked=(x.sections||[]).indexOf(name)>-1;return '<label style="display:flex;align-items:center;gap:6px;padding:4px 0;font-size:13px"><input type="checkbox" class="advSecCb" value="'+name+'"'+(checked?' checked':'')+'> '+name+'</label>';}).join('');opM(e?'Edit Teacher':'Add Teacher','<div class="fg"><label>Employee ID</label><input id="mf1" value="'+x.eid+'" placeholder="T-2024-006"></div>'+nmFields('t',e?x:null)+'<div class="fg-row"><div class="fg"><label>Department</label><select id="mf3"><option'+(x.dept==='Mathematics'?' selected':'')+'>Mathematics</option><option'+(x.dept==='Science'?' selected':'')+'>Science</option><option'+(x.dept==='English'?' selected':'')+'>English</option><option'+(x.dept==='Filipino'?' selected':'')+'>Filipino</option><option'+(x.dept==='TLE'?' selected':'')+'>TLE</option><option'+(x.dept==='MAPEH'?' selected':'')+'>MAPEH</option><option'+(x.dept==='Araling Panlipunan'?' selected':'')+'>Araling Panlipunan</option><option'+(x.dept==='Values Education'?' selected':'')+'>Values Education</option></select></div><div class="fg"><label>Position</label><input id="mf4" value="'+x.pos+'" placeholder="Teacher I"></div></div><div class="fg"><label>Contact</label><input id="mf5v" value="'+x.contact+'" placeholder="09XX XXX XXXX"></div><div class="fg"><label>Advisory Section(s)</label><p style="font-size:12px;color:var(--g5);margin-bottom:6px">Check the section(s) this teacher can upload grades/attendance for. Leave all unchecked to allow access to all sections.</p><div style="max-height:160px;overflow-y:auto;border:1.5px solid var(--g2);border-radius:8px;padding:8px 12px">'+secChecks+'</div></div><div style="display:flex;gap:10px;margin-top:18px"><button class="btn btn-p" onclick="svT('+(e?x.id:'null')+')">'+(e?'Update':'Add')+' &#10148;</button><button class="btn btn-s" onclick="clM()">Cancel</button></div>')}

// === SAVE (with localStorage sync) ===
function svN(eid){var o={title:document.getElementById('mf1').value,cat:document.getElementById('mf2').value,date:document.getElementById('mf3').value,content:document.getElementById('mf4').value,status:document.getElementById('mf5').value,image:(document.getElementById('mfImgData')?document.getElementById('mfImgData').value:'')||''};if(!o.title){toast('Enter title','er');return};if(eid){var i=N.findIndex(function(x){return x.id===eid});if(i>-1)N[i]=Object.assign(N[i],o)}else{o.id=getNextId(N);N.unshift(o)};saveData('news',N);clM();rN();uS();toast(eid?'News updated! Portal synced.':'News published! Portal synced.','su')}

function svE(eid){var o={name:document.getElementById('mf1').value,date:document.getElementById('mf2').value,time:document.getElementById('mf3').value,venue:document.getElementById('mf4').value,desc:document.getElementById('mf6')?document.getElementById('mf6').value:'',status:document.getElementById('mf5').value};if(!o.name){toast('Enter event name','er');return};if(eid){var i=E.findIndex(function(x){return x.id===eid});if(i>-1)E[i]=Object.assign(E[i],o)}else{o.id=getNextId(E);E.unshift(o)};saveData('events',E);clM();rE();toast(eid?'Event updated! Portal synced.':'Event added! Portal synced.','su')}

function svS(eid){var nm=nmRead();if(!nm.last||!nm.first){toast('Ilagay ang Apelyido at Pangalan.','er');return}var o={lrn:document.getElementById('mf1').value,name:nm.name,last:nm.last,first:nm.first,mid:nm.mid,ext:nm.ext,grade:document.getElementById('mf3').value,contact:document.getElementById('mf4').value,status:document.getElementById('mf5').value,gender:document.getElementById('mf6')?document.getElementById('mf6').value:''};if(!o.name){toast('Enter name','er');return};if(eid){var i=S.findIndex(function(x){return x.id===eid});if(i>-1)S[i]=Object.assign(S[i],o)}else{if(o.lrn&&S.find(function(x){return x.lrn===o.lrn})){toast('Cannot add — LRN "'+o.lrn+'" is already in the Students Directory.','er');return;}if(!confirmNotDup(findDupStudent(o.name,o.lrn),'Student'))return;o.id=getNextId(S);S.unshift(o)};saveData('students',S);if(eid)nmSync('s',S.find(function(x){return x.id===eid}),nm);clM();rS();uS();toast(eid?'Student updated!':'Student added!','su')}

function svT(eid){var nm=nmRead();if(!nm.last||!nm.first){toast('Ilagay ang Apelyido at Pangalan.','er');return}var o={eid:document.getElementById('mf1').value,name:nm.name,last:nm.last,first:nm.first,mid:nm.mid,ext:nm.ext,dept:document.getElementById('mf3').value,pos:document.getElementById('mf4').value,contact:document.getElementById('mf5v')?document.getElementById('mf5v').value:'',sections:Array.prototype.slice.call(document.querySelectorAll('.advSecCb:checked')).map(function(cb){return cb.value})};if(!o.name){toast('Enter name','er');return};if(eid){var i=T.findIndex(function(x){return x.id===eid});if(i>-1)T[i]=Object.assign(T[i],o)}else{if(o.eid&&T.find(function(x){return String(x.eid)===String(o.eid)})){toast('Cannot add — Employee ID "'+o.eid+'" is already in the Teachers Directory.','er');return;}if(!confirmNotDup(findDupTeacher(o.name,o.eid),'Teacher'))return;o.id=getNextId(T);T.unshift(o)};saveData('teachers',T);if(eid)nmSync('t',T.find(function(x){return x.id===eid}),nm);clM();rT();uS();toast(eid?'Teacher updated!':'Teacher added!','su')}

function edN(id){var d=N.find(function(x){return x.id===id});if(d)openNM(d)}
function edE(id){var d=E.find(function(x){return x.id===id});if(d)openEM(d)}
function edS(id){var d=S.find(function(x){return x.id===id});if(d)openSM(d)}
function edT(id){var d=T.find(function(x){return x.id===id});if(d)openTM(d)}

function del(type,id){
  if(type==='t'){
    var teacherRecord = T.find(function(x){return x.id===id});
    if(!teacherRecord){return}
    var msg = 'Delete "'+teacherRecord.name+'"?\n\nThis will also remove their login account (they will no longer be able to log in or sign up again with the same Employee ID).\n\nNote: any grades/attendance they already uploaded will NOT be deleted automatically. If needed, use the Orphaned Data Cleanup tool afterward to remove leftover section data.';
    if(!confirm(msg))return;
    T=T.filter(function(x){return x.id!==id});
    saveData('teachers',T);
    if(teacherRecord.eid){
      var accts = loadData('accounts', []);
      var before = accts.length;
      accts = accts.filter(function(a){return a.eid!==teacherRecord.eid});
      if(accts.length < before){
        atomicAccounts(function(cur){ return cur.filter(function(a){return a.eid!==teacherRecord.eid}); });
      }
    }
    rT();
    uS();
    toast('Teacher and login account deleted','su');
    return;
  }
  if(type==='s'){
    var studentRecord = S.find(function(x){return x.id===id});
    if(!studentRecord){return}
    var msg = 'Delete "'+studentRecord.name+'"?\n\nThis will also remove their login account (they will no longer be able to log in, and the LRN will be free to sign up again).\n\nNote: any grades/attendance already recorded for this student under their section will NOT be deleted automatically.';
    if(!confirm(msg))return;
    S=S.filter(function(x){return x.id!==id});
    saveData('students',S);
    if(studentRecord.lrn){
      var accts2 = loadData('accounts', []);
      var before2 = accts2.length;
      accts2 = accts2.filter(function(a){return a.lrn!==studentRecord.lrn});
      if(accts2.length < before2){
        atomicAccounts(function(cur){ return cur.filter(function(a){return a.lrn!==studentRecord.lrn}); });
      }
    }
    rS();
    uS();
    toast('Student and login account deleted','su');
    return;
  }
  if(!confirm('Delete this item?'))return;
  if(type==='n'){N=N.filter(function(x){return x.id!==id});saveData('news',N);rN()}
  if(type==='e'){E=E.filter(function(x){return x.id!==id});saveData('events',E);rE()}
  uS();toast('Deleted & synced','su')
}

function apv(id){
  var p=P.find(function(x){return x.id===id});
  if(!p) return;
  
  if(p.type==='Student'&&typeof sf1ApvStudent==='function'){sf1ApvStudent(p);return;}
  if(p.type==='Student'){
    opM('Approve Student: '+p.name,
      '<p style="margin-bottom:16px;color:var(--g5)">Assign details for <strong>'+p.name+'</strong> before approving:</p>'+
      '<div class="fg"><label>LRN</label><input id="apvLrn" value="'+p.idnum+'"></div>'+
      '<div class="fg-row"><div class="fg"><label>Grade Level &amp; Section</label><select id="apvGrade">' +
      (function(){ var secs=getSections(); var opts=''; secs.forEach(function(s){ var name=typeof s==='object'?s.name:s; var sel=(p.grade && p.grade===name)?' selected':''; opts+='<option value="'+name+'"'+sel+'>'+name+'</option>'; }); return opts; })() +
      '</select></div>'+
      '<div class="fg"><label>Status</label><select id="apvStatus"><option>Active</option><option>Inactive</option></select></div></div>'+
      '<div style="display:flex;gap:10px;margin-top:18px">'+
      '<button class="btn btn-p" onclick="confirmApvStudent('+id+')">&#10003; Approve &amp; Add to Students</button>'+
      '<button class="btn btn-s" onclick="clM()">Cancel</button></div>'
    );
  } else if(p.type==='Teacher'){
    opM('Approve Teacher: '+p.name,
      '<p style="margin-bottom:16px;color:var(--g5)">Assign details for <strong>'+p.name+'</strong> before approving:</p>'+
      '<div class="fg-row"><div class="fg"><label>Employee ID</label><input id="apvEid" value="'+p.idnum+'"></div>'+
      '<div class="fg"><label>Full Name</label><input id="apvName" value="'+p.name+'"></div></div>'+
      '<div class="fg-row"><div class="fg"><label>Department</label><select id="apvDept">'+
      '<option>Mathematics</option><option>Science</option><option>English</option><option>Filipino</option>'+
      '<option>TLE</option><option>MAPEH</option><option>Araling Panlipunan</option><option>Values Education</option>'+
      '<option>Senior High - ABM</option><option>Senior High - HUMSS</option><option>Senior High - STEM</option><option>Senior High - TVL</option>'+
      '</select></div>'+
      '<div class="fg"><label>Position</label><select id="apvPos">'+
      '<option>Teacher I</option><option>Teacher II</option><option>Teacher III</option>'+
      '<option>Head Teacher I</option><option>Head Teacher III</option>'+
      '<option>Master Teacher I</option><option>Master Teacher II</option>'+
      '</select></div></div>'+
      '<div style="display:flex;gap:10px;margin-top:18px">'+
      '<button class="btn btn-p" onclick="confirmApvTeacher('+id+')">&#10003; Approve &amp; Add to Teachers</button>'+
      '<button class="btn btn-s" onclick="clM()">Cancel</button></div>'
    );
  } else if(p.type==='Parent'){
    if(confirm('Approve '+p.name+' as Parent? They will be able to login and view their child\'s records.')){
      P=P.filter(function(x){return x.id!==id});
      syncPending(P);
      rP();uS();
      activatePending(p);
      toast(p.name+' (Parent) approved! Can now login.','su');
    }
  }
}

function confirmApvStudent(id){
  var p=P.find(function(x){return x.id===id});
  if(!p) return;
  var lrn=document.getElementById('apvLrn').value;
  var grade=document.getElementById('apvGrade').value||'TBA';
  var status=document.getElementById('apvStatus').value;
  // Duplicate LRN check
  if(S.find(function(x){return x.lrn===lrn})){
    toast('Cannot approve — LRN "'+lrn+'" is already in the Students Directory. Delete the existing record first if you want to re-enroll this student.','er');
    return;
  }
  if(!confirmNotDup(findDupStudent(p.name,lrn),'Student'))return;
  S.unshift({id:getNextId(S),lrn:lrn,name:p.name,grade:grade,gender:p.gender||'',contact:p.email,status:status});
  saveData('students',S);
  P=P.filter(function(x){return x.id!==id});
  syncPending(P);
  activatePending(p,{lrn:lrn,grade:grade});
  clM();rS();rP();uS();
  toast(p.name+' approved and added to Students!','su');
}

function confirmApvTeacher(id){
  var p=P.find(function(x){return x.id===id});
  if(!p) return;
  var eid=document.getElementById('apvEid').value;
  var name=document.getElementById('apvName').value||p.name;
  var dept=document.getElementById('apvDept').value;
  var pos=document.getElementById('apvPos').value;
  if(T.find(function(x){return String(x.eid)===String(eid)})){toast('Cannot approve — Employee ID "'+eid+'" is already in the Teachers Directory.','er');return;}
  if(!confirmNotDup(findDupTeacher(name,eid),'Teacher'))return;
  var pa=p.account||{};var tr={id:getNextId(T),eid:eid,name:name,dept:dept,pos:pos,contact:p.email};if(name===p.name&&pa.fname){tr.first=pa.fname;tr.mid=pa.mname||'';tr.last=pa.last||pa.lname||'';tr.ext=pa.ext||'';}T.unshift(tr);
  saveData('teachers',T);
  P=P.filter(function(x){return x.id!==id});
  syncPending(P);
  activatePending(p,{eid:eid});
  clM();rT();rP();uS();
  toast(p.name+' approved and added to Teachers!','su');
}
function rej(id){if(!confirm('Reject this signup?'))return;P=P.filter(function(x){return x.id!==id});syncPending(P);rP();uS();toast('Signup rejected','su')}
function approveAll(){
  if(!confirm('Approve all '+P.length+' pending signups?\n\nHindi isasama ang may parehong LRN/Employee ID o posibleng dobleng pangalan; maiiwan sila sa listahan para isa-isahin mo.'))return;
  var skipped=[],approved=[],sf1Auto=[];
  P.forEach(function(p){
    if(p.type==='Student'&&typeof sf1Match==='function'){
      var m=sf1Match(p.name,p.idnum,p.grade);
      if(m&&m.exact&&m.nameOk&&!m.claimed){sf1Auto.push([p,m.exact]);approved.push(p);return;}
      if(m&&(m.exact||m.sugg.length||sf1Master().some(function(s){return s.grade===p.grade;}))){skipped.push(p.name+' (hindi tugma sa SF1)');return;}
    }
    if(p.type==='Student'){
      if(S.find(function(x){return x.lrn===p.idnum})){skipped.push(p.name+' (parehong LRN)');return;}
      if(findDupStudent(p.name,p.idnum)){skipped.push(p.name+' (posibleng doble)');return;}
      S.unshift({id:getNextId(S),lrn:p.idnum,name:p.name,grade:(p.grade && p.grade!=='') ? p.grade : 'TBA',gender:p.gender||'',contact:p.email,status:'Active'});
    } else if(p.type==='Teacher'){
      if(T.find(function(x){return String(x.eid)===String(p.idnum)})){skipped.push(p.name+' (parehong Employee ID)');return;}
      if(findDupTeacher(p.name,p.idnum)){skipped.push(p.name+' (posibleng doble)');return;}
      T.unshift({id:getNextId(T),eid:p.idnum,name:p.name,dept:'TBA',pos:'Teacher I',contact:p.email});
    }
    approved.push(p);
  });
  saveData('students',S);
  saveData('teachers',T);
  var sf1Set=sf1Auto.map(function(x){return x[0];});
  sf1Auto.forEach(function(x){ sf1DoApprove(x[0],x[1].lrn,x[1].name,x[1].grade,'Active'); });
  saveData('students',S);
  approved.forEach(function(p){ if(sf1Set.indexOf(p)===-1) activatePending(p); });
  var ids=approved.map(function(p){return p.id;});
  P=P.filter(function(p){return ids.indexOf(p.id)===-1;});
  if(skipped.length>0) toast(approved.length+' ang na-approve. Naiwan para suriin: '+skipped.join(', '),'er');
  else toast('All signups approved!','su');
  syncPending(P);
  rP();rS();rT();uS();
}

function ft(tid,q){var rows=document.getElementById(tid).querySelectorAll('tbody tr');var ql=q.toLowerCase();rows.forEach(function(r){r.style.display=r.textContent.toLowerCase().indexOf(ql)>-1?'':'none'})}

function loadSettings(){
  document.getElementById('setName').value=SETTINGS.schoolName||'';
  document.getElementById('setId').value=SETTINGS.schoolId||'';
  document.getElementById('setSY').value=SETTINGS.schoolYear||'';
  document.getElementById('setAddr').value=SETTINGS.address||'';
  document.getElementById('setPhone').value=SETTINGS.phone||'';
  document.getElementById('setEmail').value=SETTINGS.email||'';
  document.getElementById('setMotto').value=SETTINGS.motto||'';
  document.getElementById('setPrincipal').value=SETTINGS.principal||'';
  document.getElementById('setDiv').value=SETTINGS.division||'';
  document.getElementById('setStat1').value=SETTINGS.stat1||'1,200+';
  document.getElementById('setStat2').value=SETTINGS.stat2||'65+';
  document.getElementById('setStat3').value=SETTINGS.stat3||'17';
  document.getElementById('setStat4').value=SETTINGS.stat4||'98%';
  if(document.getElementById('setG7'))document.getElementById('setG7').value=SETTINGS.g7||'210';
  renderSections();
  if(document.getElementById('setG8'))document.getElementById('setG8').value=SETTINGS.g8||'198';
  if(document.getElementById('setG9'))document.getElementById('setG9').value=SETTINGS.g9||'185';
  if(document.getElementById('setG10'))document.getElementById('setG10').value=SETTINGS.g10||'172';
  if(document.getElementById('setG11'))document.getElementById('setG11').value=SETTINGS.g11||'250';
  if(document.getElementById('setG12'))document.getElementById('setG12').value=SETTINGS.g12||'232';
}
function saveSettings(){
  SETTINGS={schoolName:document.getElementById('setName').value,schoolId:document.getElementById('setId').value,schoolYear:document.getElementById('setSY').value,address:document.getElementById('setAddr').value,phone:document.getElementById('setPhone').value,email:document.getElementById('setEmail').value,motto:document.getElementById('setMotto').value,principal:document.getElementById('setPrincipal').value,division:document.getElementById('setDiv').value,stat1:document.getElementById('setStat1').value,stat2:document.getElementById('setStat2').value,stat3:document.getElementById('setStat3').value,stat4:document.getElementById('setStat4').value,
  sections:SETTINGS.sections||[],g7:document.getElementById('setG7')?document.getElementById('setG7').value:'210',
  g8:document.getElementById('setG8')?document.getElementById('setG8').value:'198',
  g9:document.getElementById('setG9')?document.getElementById('setG9').value:'185',
  g10:document.getElementById('setG10')?document.getElementById('setG10').value:'172',
  g11:document.getElementById('setG11')?document.getElementById('setG11').value:'250',
  g12:document.getElementById('setG12')?document.getElementById('setG12').value:'232'};
  saveData('settings',SETTINGS);toast('Settings saved & synced!','su');
}
function resetData(){if(!confirm('Reset ALL data to defaults? This cannot be undone.'))return;resetAllData();initData();renderAll();toast('All data reset to defaults!','su')}

var tt;function toast(m,c){var t=document.getElementById('toast');t.textContent=m;t.className='toast '+c+' show';clearTimeout(tt);tt=setTimeout(function(){t.classList.remove('show')},3000)}


function previewImg(event){
  var file=event.target.files[0];
  if(!file)return;
  if(file.size>5000000){toast('Image too large! Max 5MB.','er');return}
  document.getElementById('imgName').textContent=file.name;
  
  var reader=new FileReader();
  reader.onload=function(e){
    var img=new Image();
    img.onload=function(){
      var canvas=document.createElement('canvas');
      var maxW=800,maxH=600;
      var w=img.width,h=img.height;
      if(w>maxW){h=h*(maxW/w);w=maxW}
      if(h>maxH){w=w*(maxH/h);h=maxH}
      canvas.width=w;canvas.height=h;
      canvas.getContext('2d').drawImage(img,0,0,w,h);
      var dataUrl=canvas.toDataURL('image/jpeg',0.7);
      document.getElementById('mfImgData').value=dataUrl;
      document.getElementById('imgPreview').innerHTML='<img src="'+dataUrl+'" style="max-width:200px;max-height:120px;border-radius:8px;border:1px solid var(--g2)">';
      console.log('Image compressed:',Math.round(dataUrl.length/1024)+'KB');
    };
    img.src=e.target.result;
  };
  reader.readAsDataURL(file);
}


function updateDashChart(){
  var bars=document.querySelectorAll('.bcol');
  if(!bars||bars.length<6)return;
  var vals=[SETTINGS.g7||'210',SETTINGS.g8||'198',SETTINGS.g9||'185',SETTINGS.g10||'172',SETTINGS.g11||'250',SETTINGS.g12||'232'];
  var max=0;
  vals.forEach(function(v){var n=parseInt(v)||0;if(n>max)max=n;});
  if(max===0)max=1;
  for(var i=0;i<6&&i<bars.length;i++){
    var bv=bars[i].querySelector('.bv');
    var bar=bars[i].querySelector('.bar');
    if(bv)bv.textContent=vals[i];
    if(bar)bar.style.height=Math.round((parseInt(vals[i])||0)/max*100)+'%';
  }
}


// ============================================
// SECTIONS MANAGEMENT
// ============================================
var DEFAULT_SECTIONS = [
  {name:'Grade 7 - Bonifacio',cluster:'JHS'},{name:'Grade 8 - Luna',cluster:'JHS'},
  {name:'Grade 9 - Mabini',cluster:'JHS'},{name:'Grade 10 - Rizal',cluster:'JHS'},
  {name:'Grade 11 - ABM',cluster:'Business'},{name:'Grade 11 - HUMSS',cluster:'ASSH'},
  {name:'Grade 12 - ABM',cluster:'Business'},{name:'Grade 12 - HUMSS',cluster:'ASSH'}
];

function getSections() {
  var secs = (SETTINGS && SETTINGS.sections && SETTINGS.sections.length > 0) ? SETTINGS.sections : DEFAULT_SECTIONS;
  // Convert old string format to new object format
  return secs.map(function(s) {
    if (typeof s === 'string') return {name: s, cluster: (s.indexOf('Grade 7')>-1||s.indexOf('Grade 8')>-1||s.indexOf('Grade 9')>-1||s.indexOf('Grade 10')>-1) ? 'JHS' : 'ASSH'};
    return s;
  });
}

function renderSections() {
  var el = document.getElementById('sectionsList');
  if (!el) return;
  var secs = getSections();
  var clusterColors = {JHS:'#e8733a',ASSH:'#7c3aed',Business:'#0891b2',STEM:'#059669',Sports:'#dc2626',ICT:'#2563eb'};
  var html = '';
  secs.forEach(function(s, i) {
    var color = clusterColors[s.cluster] || '#666';
    var hasCustom = s.subjects && s.subjects.length > 0;
    html += '<div style="display:flex;flex-direction:column;gap:4px;padding:8px 12px;background:var(--g1);border-radius:8px;margin-bottom:6px;border:1px solid var(--g2)">';
    html += '<div style="display:flex;align-items:center;gap:8px">';
    html += '<span style="flex:1;font-size:14px">' + s.name + '</span>';
    html += '<span style="font-size:11px;padding:3px 8px;border-radius:12px;background:' + color + '20;color:' + color + ';font-weight:600">' + s.cluster + '</span>';
    html += '<button class="abtn" title="Edit Subjects (bawat term sa SHS)" onclick="editSectionSubjects(' + i + ')" style="width:28px;height:28px;font-size:12px">&#9998;</button>';
    html += '<button class="abtn del" title="Remove" onclick="removeSection(' + i + ')" style="width:28px;height:28px;font-size:12px">&#10005;</button>';
    html += '</div>';
    if (s.subjectsByTerm) {
      ['Term_1','Term_2','Term_3'].forEach(function(t){
        var l = s.subjectsByTerm[t];
        html += '<div style="font-size:12px;color:var(--g5);padding-left:2px"><b>' + t.replace('_',' ') + ':</b> ' + (l && l.length ? subjEsc(l.join(', ')) : '<i>default</i>') + '</div>';
      });
    } else if (hasCustom) {
      html += '<div style="font-size:12px;color:var(--g5);padding-left:2px">Specialized Subjects: ' + subjEsc(s.subjects.join(', ')) + '</div>';
    }
    html += '</div>';
  });
  if (secs.length === 0) {
    html = '<div style="text-align:center;padding:16px;color:var(--g5);font-size:13px">No sections added yet.</div>';
  }
  el.innerHTML = html;
}

function addSection() {
  var input = document.getElementById('newSection');
  var cluster = document.getElementById('newCluster').value;
  var subjInput = document.getElementById('newSectionSubjects');
  var name = input.value.trim();
  if (!name) { toast('Enter section name','er'); return; }
  
  if (!SETTINGS.sections) SETTINGS.sections = getSections().slice();
  
  // Check duplicate
  var dup = SETTINGS.sections.find(function(s) { return (typeof s === 'object' ? s.name : s) === name; });
  if (dup) { toast('Section already exists!','er'); return; }
  
  var newSec = {name: name, cluster: cluster};
  var subjRaw = subjInput ? subjInput.value.trim() : '';
  if (subjRaw) {
    newSec.subjects = subjRaw.split(',').map(function(s) { return s.trim(); }).filter(function(s) { return s.length > 0; });
  }
  
  SETTINGS.sections.push(newSec);
  saveData('settings', SETTINGS);
  input.value = '';
  if (subjInput) subjInput.value = '';
  renderSections();
  toast(name + ' (' + cluster + ') added!', 'su');
}

function subjEsc(v){return String(v==null?'':v).replace(/[&<>"]/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c];});}
function parseSubjectList(raw){
  // Isang subject bawat linya (puwede ring hiwalay sa kuwit kung iisang linya lang)
  var parts = raw.indexOf('\n') > -1 ? raw.split('\n') : raw.split(',');
  var out = [];
  parts.forEach(function(s){ s = s.trim(); if (s && out.indexOf(s) === -1) out.push(s); });
  return out;
}
function editSectionSubjects(index) {
  if (!SETTINGS.sections) SETTINGS.sections = getSections().slice();
  var sec = SETTINGS.sections[index];
  if (typeof sec !== 'object') return;
  var ta = 'width:100%;min-height:110px;padding:10px 14px;border:1.5px solid var(--g2);border-radius:8px;font-size:13px;font-family:var(--fb);box-sizing:border-box';
  var current = (sec.subjects && sec.subjects.length > 0) ? sec.subjects.join('\n') : '';
  var body;
  if (sec.cluster === 'JHS') {
    body = '<p style="font-size:13px;color:var(--g5);margin-bottom:12px">Subjects ng <b>' + subjEsc(sec.name) + '</b>, isa bawat linya. Iwanang blangko para gamitin ang default na JHS subjects.</p>' +
      '<textarea id="editSubjectsInput" style="' + ta + '">' + subjEsc(current) + '</textarea>';
  } else {
    var byT = sec.subjectsByTerm || {};
    body = '<p style="font-size:13px;color:var(--g5);margin-bottom:12px">Sa SHS, magkakaiba ang subjects bawat term. Ilagay ang <b>BUONG listahan</b> ng subjects (core at specialized) ng <b>' + subjEsc(sec.name) + '</b> para sa bawat term, <b>isa bawat linya</b>. Kapag blangko ang isang term, gagamitin ang default na listahan sa ibaba.</p>';
    ['Term_1','Term_2','Term_3'].forEach(function(t){
      var v = (byT[t] && byT[t].length) ? byT[t].join('\n') : '';
      body += '<div style="margin-bottom:10px"><label style="font-size:13px;font-weight:700">' + t.replace('_',' ') + '</label>' +
        '<textarea id="editSubj_' + t + '" placeholder="Hal.\nGeneral Mathematics\nEarth and Life Science" style="' + ta + '">' + subjEsc(v) + '</textarea></div>';
    });
    body += '<details style="margin-bottom:6px"><summary style="font-size:12px;color:var(--g5);cursor:pointer">Default na specialized subjects (kapag blangko ang term)</summary>' +
      '<textarea id="editSubjectsInput" style="' + ta + ';min-height:70px;margin-top:6px">' + subjEsc(current) + '</textarea></details>';
  }
  body += '<div style="display:flex;gap:10px;margin-top:14px"><button class="btn btn-p" onclick="saveSectionSubjects(' + index + ')">&#128190; Save</button><button class="btn btn-s" onclick="clM()">Cancel</button></div>';
  opM('Subjects: ' + sec.name, body);
}

function saveSectionSubjects(index) {
  if (!SETTINGS.sections) SETTINGS.sections = getSections().slice();
  var sec = SETTINGS.sections[index];
  var input = document.getElementById('editSubjectsInput');
  var raw = input ? input.value.trim() : '';
  if (raw) sec.subjects = parseSubjectList(raw); else delete sec.subjects;
  if (sec.cluster !== 'JHS') {
    var byT = {};
    ['Term_1','Term_2','Term_3'].forEach(function(t){
      var el = document.getElementById('editSubj_' + t);
      var list = el ? parseSubjectList(el.value.trim()) : [];
      if (list.length) byT[t] = list;
    });
    if (Object.keys(byT).length) sec.subjectsByTerm = byT; else delete sec.subjectsByTerm;
  }
  saveData('settings', SETTINGS);
  clM();
  renderSections();
  toast('Subjects updated for ' + sec.name, 'su');
}

function removeSection(index) {
  if (!SETTINGS.sections) SETTINGS.sections = getSections().slice();
  var sec = SETTINGS.sections[index];
  var name = typeof sec === 'object' ? sec.name : sec;
  if (!confirm('Remove "' + name + '"?')) return;
  SETTINGS.sections.splice(index, 1);
  saveData('settings', SETTINGS);
  renderSections();
  toast(name + ' removed', 'su');
}

// ============================================
// ORPHANED DATA CLEANUP
// ============================================

function scanOrphanedData() {
  var currentSections = getSections().map(function(s) { return typeof s === 'object' ? s.name : s; });
  var prefixes = ['grades_', 'attendance_', 'schedule_'];
  var orphans = {}; // sectionName -> {grades: bool, attendance: bool, schedule: bool, students: n}
  
  Object.keys(_cache).forEach(function(key) {
    prefixes.forEach(function(prefix) {
      if (key.indexOf(prefix) === 0) {
        var sectionName = key.substring(prefix.length).replace(/_/g, ' ');
        if (currentSections.indexOf(sectionName) === -1) {
          if (!orphans[sectionName]) orphans[sectionName] = {grades: false, attendance: false, schedule: false, students: 0};
          var type = prefix.replace('_', '');
          orphans[sectionName][type] = true;
          var data = _cache[key];
          if (data && typeof data === 'object') {
            orphans[sectionName].students = Math.max(orphans[sectionName].students, Object.keys(data).length);
          }
        }
      }
    });
  });
  
  var names = Object.keys(orphans);
  var el = document.getElementById('orphanedList');
  if (names.length === 0) {
    el.innerHTML = '<div style="text-align:center;padding:16px;color:var(--g5);font-size:13px;background:var(--g1);border-radius:8px">&#9989; No orphaned data found. Everything is clean!</div>';
    return;
  }
  
  var html = '<div style="font-size:12px;color:var(--g5);margin-bottom:8px">Found ' + names.length + ' section(s) with leftover data not linked to any current section:</div>';
  names.forEach(function(name) {
    var o = orphans[name];
    var types = [];
    if (o.grades) types.push('Grades');
    if (o.attendance) types.push('Attendance');
    if (o.schedule) types.push('Schedule');
    html += '<div style="display:flex;align-items:center;gap:8px;padding:10px 12px;background:#fef2f2;border:1px solid #fecaca;border-radius:8px;margin-bottom:6px">';
    html += '<div style="flex:1"><strong style="font-size:14px">' + name + '</strong><div style="font-size:12px;color:var(--g5)">' + types.join(', ') + (o.students ? ' &middot; ~' + o.students + ' student record(s)' : '') + '</div></div>';
    html += '<button class="btn btn-d btn-sm" onclick="deleteOrphanedData(\'' + name.replace(/'/g, "\\'") + '\')">&#128465; Delete</button>';
    html += '</div>';
  });
  el.innerHTML = html;
}

function deleteOrphanedData(sectionName) {
  if (!confirm('Permanently delete all leftover grades/attendance/schedule data for "' + sectionName + '"?\n\nThis cannot be undone.')) return;
  var key = sectionName.replace(/\s/g, '_');
  ['grades_', 'attendance_', 'schedule_'].forEach(function(prefix) {
    var docKey = prefix + key;
    delete _cache[docKey];
    db.collection('portal_data').doc(docKey).delete();
  });
  toast('Orphaned data for "' + sectionName + '" deleted', 'su');
  scanOrphanedData();
}


// ============================================
// TEACHER RESOURCES MANAGEMENT
// ============================================

function loadResources() {
  var res = loadData('resources', {password:'', links:[]});
  var pwEl = document.getElementById('resPassword');
  if (pwEl) pwEl.value = res.password || '';
  renderResources();
}

function saveResPassword() {
  var res = loadData('resources', {password:'', links:[]});
  res.password = document.getElementById('resPassword').value;
  saveData('resources', res);
  toast('Password saved!', 'su');
}

function renderResources() {
  var res = loadData('resources', {password:'', links:[]});
  var links = res.links || [];
  var el = document.getElementById('resourcesList');
  if (!el) return;
  
  if (links.length === 0) {
    el.innerHTML = '<div style="text-align:center;padding:32px;color:var(--g5)"><div style="font-size:48px;margin-bottom:12px">&#128194;</div><p>No resources added yet. Click "+ Add Link" to add your first resource.</p></div>';
    return;
  }
  
  var html = '<table><thead><tr><th>Title</th><th>Category</th><th>Link</th><th>Actions</th></tr></thead><tbody>';
  links.forEach(function(l, i) {
    html += '<tr><td><strong>' + l.title + '</strong>';
    if (l.desc) html += '<br><span style="font-size:12px;color:var(--g5)">' + l.desc + '</span>';
    html += '</td>';
    html += '<td><span class="badge b-b">' + (l.category || 'General') + '</span></td>';
    html += '<td><a href="' + l.url + '" target="_blank" style="color:var(--p);font-size:13px">Open &#8599;</a></td>';
    html += '<td><div style="display:flex;gap:4px"><button class="abtn edt" onclick="editResource(' + i + ')">&#9998;</button><button class="abtn del" onclick="deleteResource(' + i + ')">&#128465;</button></div></td></tr>';
  });
  html += '</tbody></table>';
  el.innerHTML = html;
}

function openAddResource(data) {
  var x = data || {title:'', url:'', category:'Modules', desc:''};
  var isEdit = !!data;
  var idx = isEdit ? (data._index || 0) : -1;
  opM(isEdit ? 'Edit Resource' : 'Add Resource Link',
    '<div class="fg"><label>Title</label><input id="resTitle" value="' + x.title + '" placeholder="e.g. Grade 7 Math Modules"></div>' +
    '<div class="fg"><label>Link / URL</label><input id="resUrl" value="' + x.url + '" placeholder="https://drive.google.com/..."></div>' +
    '<div class="fg-row"><div class="fg"><label>Category</label><select id="resCat">' +
    '<option' + (x.category === 'Modules' ? ' selected' : '') + '>Modules</option>' +
    '<option' + (x.category === 'Textbooks' ? ' selected' : '') + '>Textbooks</option>' +
    '<option' + (x.category === 'Handouts' ? ' selected' : '') + '>Handouts</option>' +
    '<option' + (x.category === 'Worksheets' ? ' selected' : '') + '>Worksheets</option>' +
    '<option' + (x.category === 'Training' ? ' selected' : '') + '>Training</option>' +
    '<option' + (x.category === 'Forms' ? ' selected' : '') + '>Forms</option>' +
    '<option' + (x.category === 'General' ? ' selected' : '') + '>General</option>' +
    '</select></div></div>' +
    '<div class="fg"><label>Description (optional)</label><input id="resDesc" value="' + (x.desc || '') + '" placeholder="Brief description"></div>' +
    '<div style="display:flex;gap:10px;margin-top:18px">' +
    '<button class="btn btn-p" onclick="saveResource(' + idx + ')">Save &#10148;</button>' +
    '<button class="btn btn-s" onclick="clM()">Cancel</button></div>'
  );
}

function saveResource(idx) {
  var title = document.getElementById('resTitle').value;
  var url = document.getElementById('resUrl').value;
  var cat = document.getElementById('resCat').value;
  var desc = document.getElementById('resDesc').value;
  if (!title || !url) { toast('Enter title and URL', 'er'); return; }
  
  var res = loadData('resources', {password:'', links:[]});
  if (!res.links) res.links = [];
  
  var link = {title: title, url: url, category: cat, desc: desc};
  
  if (idx >= 0) {
    res.links[idx] = link;
  } else {
    res.links.unshift(link);
  }
  
  saveData('resources', res);
  clM();
  renderResources();
  toast(idx >= 0 ? 'Resource updated!' : 'Resource added!', 'su');
}

function editResource(idx) {
  var res = loadData('resources', {password:'', links:[]});
  var link = res.links[idx];
  if (!link) return;
  link._index = idx;
  openAddResource(link);
}

function deleteResource(idx) {
  var res = loadData('resources', {password:'', links:[]});
  var link = res.links[idx];
  if (!confirm('Delete "' + link.title + '"?')) return;
  res.links.splice(idx, 1);
  saveData('resources', res);
  renderResources();
  toast('Resource deleted', 'su');
}

// ============================================
// PHOTO GALLERY MANAGEMENT
// ============================================
function loadGallery() {
  var data = loadData('gallery', []);
  var el = document.getElementById('galleryList');
  if (!el) return;
  if (data.length === 0) {
    el.innerHTML = '<div style="text-align:center;padding:32px;color:var(--g5)"><div style="font-size:48px;margin-bottom:12px">&#128248;</div><p>No albums yet. Click "+ Add Album" to add a photo album.</p></div>';
    return;
  }
  var html = '<table><thead><tr><th>Album Title</th><th>Category</th><th>Date</th><th>Actions</th></tr></thead><tbody>';
  data.forEach(function(a, i) {
    html += '<tr><td><strong>' + a.title + '</strong>';
    if (a.desc) html += '<br><span style="font-size:12px;color:var(--g5)">' + a.desc + '</span>';
    html += '</td><td><span class="badge b-pu">' + (a.cat || 'General') + '</span></td>';
    html += '<td>' + (a.date || '') + '</td>';
    html += '<td><div style="display:flex;gap:4px"><button class="abtn edt" onclick="editGallery(' + i + ')">&#9998;</button><button class="abtn del" onclick="deleteGallery(' + i + ')">&#128465;</button></div></td></tr>';
  });
  html += '</tbody></table>';
  el.innerHTML = html;
}

function openGalleryM(data) {
  var x = data || {title:'',url:'',cover:'',cat:'Events',desc:'',date:new Date().toISOString().split('T')[0]};
  var idx = data ? (data._index || 0) : -1;
  opM(data ? 'Edit Album' : 'Add Photo Album',
    '<div class="fg"><label>Album Title</label><input id="gTitle" value="' + x.title + '" placeholder="e.g. Graduation 2026"></div>' +
    '<div class="fg"><label>Album Link (Google Drive / Facebook)</label><input id="gUrl" value="' + x.url + '" placeholder="https://drive.google.com/... or Facebook album link"></div>' +
    '<div class="fg"><label>Cover Image URL (optional)</label><input id="gCover" value="' + (x.cover||'') + '" placeholder="https://... direct image link"></div>' +
    '<div class="fg-row"><div class="fg"><label>Category</label><select id="gCat">' +
    '<option' + (x.cat==='Events'?' selected':'') + '>Events</option>' +
    '<option' + (x.cat==='Graduation'?' selected':'') + '>Graduation</option>' +
    '<option' + (x.cat==='Activities'?' selected':'') + '>Activities</option>' +
    '<option' + (x.cat==='Sports'?' selected':'') + '>Sports</option>' +
    '<option' + (x.cat==='General'?' selected':'') + '>General</option>' +
    '</select></div><div class="fg"><label>Date</label><input type="date" id="gDate" value="' + x.date + '"></div></div>' +
    '<div class="fg"><label>Description (optional)</label><input id="gDesc" value="' + (x.desc||'') + '"></div>' +
    '<div style="display:flex;gap:10px;margin-top:18px">' +
    '<button class="btn btn-p" onclick="saveGallery(' + idx + ')">Save &#10148;</button>' +
    '<button class="btn btn-s" onclick="clM()">Cancel</button></div>'
  );
}

function saveGallery(idx) {
  var o = {title:document.getElementById('gTitle').value,url:document.getElementById('gUrl').value,cover:document.getElementById('gCover').value,cat:document.getElementById('gCat').value,date:document.getElementById('gDate').value,desc:document.getElementById('gDesc').value};
  if (!o.title || !o.url) { toast('Enter title and link','er'); return; }
  var data = loadData('gallery', []);
  if (idx >= 0) data[idx] = o; else data.unshift(o);
  saveData('gallery', data);
  clM(); loadGallery();
  toast(idx >= 0 ? 'Album updated!' : 'Album added!', 'su');
}

function editGallery(i) { var d = loadData('gallery',[]); d[i]._index = i; openGalleryM(d[i]); }
function deleteGallery(i) { var d = loadData('gallery',[]); if(!confirm('Delete "'+d[i].title+'"?'))return; d.splice(i,1); saveData('gallery',d); loadGallery(); toast('Deleted','su'); }

// ============================================
// ACHIEVEMENTS MANAGEMENT
// ============================================
function loadAchievements() {
  var data = loadData('achievements', []);
  var el = document.getElementById('achieveList');
  if (!el) return;
  if (data.length === 0) {
    el.innerHTML = '<div style="text-align:center;padding:32px;color:var(--g5)"><div style="font-size:48px;margin-bottom:12px">&#127942;</div><p>No achievements yet. Click "+ Add Achievement" to showcase school awards.</p></div>';
    return;
  }
  var html = '<table><thead><tr><th>Achievement</th><th>Category</th><th>Year</th><th>Actions</th></tr></thead><tbody>';
  data.forEach(function(a, i) {
    html += '<tr><td><strong>' + a.title + '</strong>';
    if (a.desc) html += '<br><span style="font-size:12px;color:var(--g5)">' + a.desc + '</span>';
    html += '</td><td><span class="badge b-fe">' + (a.cat || 'General') + '</span></td>';
    html += '<td>' + (a.year || '') + '</td>';
    html += '<td><div style="display:flex;gap:4px"><button class="abtn edt" onclick="editAchieve(' + i + ')">&#9998;</button><button class="abtn del" onclick="deleteAchieve(' + i + ')">&#128465;</button></div></td></tr>';
  });
  html += '</tbody></table>';
  el.innerHTML = html;
}

function openAchieveM(data) {
  var x = data || {title:'',desc:'',cat:'Academic',year:new Date().getFullYear(),icon:'🏆'};
  var idx = data ? (data._index || 0) : -1;
  opM(data ? 'Edit Achievement' : 'Add Achievement',
    '<div class="fg"><label>Achievement Title</label><input id="aTitle" value="' + x.title + '" placeholder="e.g. Regional Science Fair Champion"></div>' +
    '<div class="fg-row"><div class="fg"><label>Category</label><select id="aCat">' +
    '<option' + (x.cat==='Academic'?' selected':'') + '>Academic</option>' +
    '<option' + (x.cat==='Sports'?' selected':'') + '>Sports</option>' +
    '<option' + (x.cat==='Arts'?' selected':'') + '>Arts</option>' +
    '<option' + (x.cat==='Community'?' selected':'') + '>Community</option>' +
    '<option' + (x.cat==='School'?' selected':'') + '>School</option>' +
    '</select></div><div class="fg"><label>Year</label><input id="aYear" value="' + x.year + '" type="number"></div></div>' +
    '<div class="fg"><label>Description</label><textarea id="aDesc" placeholder="Details about the achievement...">' + (x.desc||'') + '</textarea></div>' +
    '<div style="display:flex;gap:10px;margin-top:18px">' +
    '<button class="btn btn-p" onclick="saveAchieve(' + idx + ')">Save &#10148;</button>' +
    '<button class="btn btn-s" onclick="clM()">Cancel</button></div>'
  );
}

function saveAchieve(idx) {
  var o = {title:document.getElementById('aTitle').value,cat:document.getElementById('aCat').value,year:document.getElementById('aYear').value,desc:document.getElementById('aDesc').value};
  if (!o.title) { toast('Enter title','er'); return; }
  var data = loadData('achievements', []);
  if (idx >= 0) data[idx] = o; else data.unshift(o);
  saveData('achievements', data);
  clM(); loadAchievements();
  toast(idx >= 0 ? 'Updated!' : 'Achievement added!', 'su');
}

function editAchieve(i) { var d = loadData('achievements',[]); d[i]._index = i; openAchieveM(d[i]); }
function deleteAchieve(i) { var d = loadData('achievements',[]); if(!confirm('Delete?'))return; d.splice(i,1); saveData('achievements',d); loadAchievements(); toast('Deleted','su'); }

// ============================================
// SCHOOL HISTORY MANAGEMENT
// ============================================
function loadHistory() {
  var data = loadData('history', []);
  var el = document.getElementById('historyList');
  if (!el) return;
  if (data.length === 0) {
    el.innerHTML = '<div style="text-align:center;padding:32px;color:var(--g5)"><div style="font-size:48px;margin-bottom:12px">&#128220;</div><p>No milestones yet. Click "+ Add Milestone" to build the school timeline.</p></div>';
    return;
  }
  var html = '<table><thead><tr><th>Year</th><th>Milestone</th><th>Actions</th></tr></thead><tbody>';
  data.sort(function(a,b){return (a.year||0)-(b.year||0);});
  data.forEach(function(a, i) {
    html += '<tr><td><strong>' + (a.year||'') + '</strong></td><td><strong>' + a.title + '</strong>';
    if (a.desc) html += '<br><span style="font-size:12px;color:var(--g5)">' + a.desc + '</span>';
    html += '</td><td><div style="display:flex;gap:4px"><button class="abtn edt" onclick="editHistory(' + i + ')">&#9998;</button><button class="abtn del" onclick="deleteHistory(' + i + ')">&#128465;</button></div></td></tr>';
  });
  html += '</tbody></table>';
  el.innerHTML = html;
}

function openHistoryM(data) {
  var x = data || {year:'',title:'',desc:''};
  var idx = data ? (data._index || 0) : -1;
  opM(data ? 'Edit Milestone' : 'Add Milestone',
    '<div class="fg-row"><div class="fg"><label>Year</label><input id="hYear" value="' + (x.year||'') + '" type="number" placeholder="e.g. 2008"></div><div class="fg"><label>Title</label><input id="hTitle" value="' + x.title + '" placeholder="e.g. School Founded"></div></div>' +
    '<div class="fg"><label>Description</label><textarea id="hDesc" placeholder="Details about this milestone...">' + (x.desc||'') + '</textarea></div>' +
    '<div style="display:flex;gap:10px;margin-top:18px">' +
    '<button class="btn btn-p" onclick="saveHistory(' + idx + ')">Save &#10148;</button>' +
    '<button class="btn btn-s" onclick="clM()">Cancel</button></div>'
  );
}

function saveHistory(idx) {
  var o = {year:document.getElementById('hYear').value,title:document.getElementById('hTitle').value,desc:document.getElementById('hDesc').value};
  if (!o.title) { toast('Enter title','er'); return; }
  var data = loadData('history', []);
  if (idx >= 0) data[idx] = o; else data.push(o);
  saveData('history', data);
  clM(); loadHistory();
  toast(idx >= 0 ? 'Updated!' : 'Milestone added!', 'su');
}

function editHistory(i) { var d = loadData('history',[]); d[i]._index = i; openHistoryM(d[i]); }
function deleteHistory(i) { var d = loadData('history',[]); if(!confirm('Delete?'))return; d.splice(i,1); saveData('history',d); loadHistory(); toast('Deleted','su'); }

// ============================================
// ALUMNI MANAGEMENT
// ============================================
function loadAlumni() {
  var data = loadData('alumni', []);
  var el = document.getElementById('alumniList');
  if (!el) return;
  if (data.length === 0) {
    el.innerHTML = '<div style="text-align:center;padding:32px;color:var(--g5)"><div style="font-size:48px;margin-bottom:12px">&#127891;</div><p>No alumni batches yet. Click "+ Add Batch" to add alumni information.</p></div>';
    return;
  }
  var html = '<table><thead><tr><th>Batch</th><th>Title</th><th>Link</th><th>Actions</th></tr></thead><tbody>';
  data.sort(function(a,b){return (b.year||0)-(a.year||0);});
  data.forEach(function(a, i) {
    html += '<tr><td><strong>Batch ' + (a.year||'') + '</strong></td><td>' + (a.title||'') + '';
    if (a.desc) html += '<br><span style="font-size:12px;color:var(--g5)">' + a.desc + '</span>';
    html += '</td><td>' + (a.url ? '<a href="'+a.url+'" target="_blank" style="color:var(--p)">Open &#8599;</a>' : '-') + '</td>';
    html += '<td><div style="display:flex;gap:4px"><button class="abtn edt" onclick="editAlumni(' + i + ')">&#9998;</button><button class="abtn del" onclick="deleteAlumni(' + i + ')">&#128465;</button></div></td></tr>';
  });
  html += '</tbody></table>';
  el.innerHTML = html;
}

function openAlumniM(data) {
  var x = data || {year:'',title:'',url:'',desc:''};
  var idx = data ? (data._index || 0) : -1;
  opM(data ? 'Edit Batch' : 'Add Alumni Batch',
    '<div class="fg-row"><div class="fg"><label>Batch Year</label><input id="alYear" value="' + (x.year||'') + '" type="number" placeholder="e.g. 2024"></div><div class="fg"><label>Batch Name / Title</label><input id="alTitle" value="' + (x.title||'') + '" placeholder="e.g. Batch 2024 - Resilient"></div></div>' +
    '<div class="fg"><label>Link (Facebook Group / Google Form)</label><input id="alUrl" value="' + (x.url||'') + '" placeholder="https://facebook.com/groups/..."></div>' +
    '<div class="fg"><label>Description / Notable Alumni</label><textarea id="alDesc" placeholder="e.g. 120 graduates, top performer: Juan Dela Cruz">' + (x.desc||'') + '</textarea></div>' +
    '<div style="display:flex;gap:10px;margin-top:18px">' +
    '<button class="btn btn-p" onclick="saveAlumni(' + idx + ')">Save &#10148;</button>' +
    '<button class="btn btn-s" onclick="clM()">Cancel</button></div>'
  );
}

function saveAlumni(idx) {
  var o = {year:document.getElementById('alYear').value,title:document.getElementById('alTitle').value,url:document.getElementById('alUrl').value,desc:document.getElementById('alDesc').value};
  if (!o.year) { toast('Enter batch year','er'); return; }
  var data = loadData('alumni', []);
  if (idx >= 0) data[idx] = o; else data.unshift(o);
  saveData('alumni', data);
  clM(); loadAlumni();
  toast(idx >= 0 ? 'Updated!' : 'Batch added!', 'su');
}

function editAlumni(i) { var d = loadData('alumni',[]); d[i]._index = i; openAlumniM(d[i]); }
function deleteAlumni(i) { var d = loadData('alumni',[]); if(!confirm('Delete?'))return; d.splice(i,1); saveData('alumni',d); loadAlumni(); toast('Deleted','su'); }

// ============================================
// STUDENT BULK ACTIONS
// ============================================

function populateSectionFilter() {
  var el = document.getElementById('filterSection');
  if (!el) return;
  var sections = {};
  S.forEach(function(s) { if (s.grade) sections[s.grade] = true; });
  var current = el.value;
  el.innerHTML = '<option value="">All Sections (' + S.length + ')</option>';
  Object.keys(sections).sort().forEach(function(sec) {
    var count = S.filter(function(s) { return s.grade === sec; }).length;
    el.innerHTML += '<option value="' + sec + '">' + sec + ' (' + count + ')</option>';
  });
  if (current) el.value = current;
}

function filterStudents() {
  var sec = document.getElementById('filterSection').value;
  var rows = document.querySelectorAll('#sB tr');
  rows.forEach(function(row) {
    if (!sec) { row.style.display = ''; return; }
    var gradeCell = row.cells[3];
    if (gradeCell && gradeCell.textContent.trim() === sec) {
      row.style.display = '';
    } else {
      row.style.display = 'none';
    }
  });
}

function toggleAllStudents(cb) {
  var checkboxes = document.querySelectorAll('.sCb');
  checkboxes.forEach(function(c) {
    if (c.closest('tr').style.display !== 'none') {
      c.checked = cb.checked;
    }
  });
  updateSelectedCount();
}

function updateSelectedCount() {
  var checked = document.querySelectorAll('.sCb:checked').length;
  var el = document.getElementById('selectedCount');
  if (el) el.textContent = checked > 0 ? checked + ' selected' : '';
}

function getSelectedIds() {
  var ids = [];
  document.querySelectorAll('.sCb:checked').forEach(function(c) {
    ids.push(parseInt(c.value));
  });
  return ids;
}

// Removes login accounts matching any of the given LRNs (used after bulk student deletion,
// so the LRNs become free to sign up again instead of being silently stuck).
// ============================================
// BACKUP & RESTORE
// ============================================

function exportBackup() {
  // Collect all important keys from the cache
  var backupKeys = [
    'students', 'teachers', 'accounts', 'pending', 'settings',
    'news', 'events', 'resources', 'quizzes', 'passwordResetRequests',
    'dtr_employees', 'dtr_settings', 'dtr_staff', 'gradeLock', 'gradeRelease', 'scheduleMeta', 'elibrary', 'assignments', 'announcements'
  ];

  // Also include all grades_, attendance_, schedule_ documents
  Object.keys(_cache).forEach(function(key) {
    if (key.startsWith('grades_') || key.startsWith('attendance_') || key.startsWith('schedule_') || key.startsWith('gradeReq_')) {
      if (backupKeys.indexOf(key) === -1) backupKeys.push(key);
    }
  });

  var backup = { exportedAt: new Date().toISOString(), version: '1.0', data: {} };
  backupKeys.forEach(function(key) {
    var val = loadData(key, null);
    if (val !== null) backup.data[key] = val;
  });

  var json = JSON.stringify(backup, null, 2);
  var blob = new Blob([json], { type: 'application/json' });
  var url = URL.createObjectURL(blob);
  var a = document.createElement('a');
  a.href = url;
  a.download = 'DBAMINHS_Backup_' + new Date().toISOString().split('T')[0] + '.json';
  a.click();
  URL.revokeObjectURL(url);
  toast('Backup downloaded successfully!', 'su');
}

function importBackup() {
  var fileInput = document.getElementById('restoreFile');
  if (!fileInput.files || fileInput.files.length === 0) {
    toast('Please select a backup JSON file first.', 'er');
    return;
  }
  if (!confirm('WARNING: This will overwrite ALL current data with the backup file.\n\nAre you sure you want to continue? This cannot be undone.')) return;
  if (!confirm('Last chance — are you REALLY sure? All current data will be replaced.')) return;

  var reader = new FileReader();
  reader.onload = function(e) {
    try {
      var backup = JSON.parse(e.target.result);
      if (!backup.data) { toast('Invalid backup file format.', 'er'); return; }

      var keys = Object.keys(backup.data);
      var count = 0;
      keys.forEach(function(key) {
        saveData(key, backup.data[key]);
        count++;
      });

      toast('Restored ' + count + ' data sets from backup. Reloading...', 'su');
      setTimeout(function() { location.reload(); }, 2000);
    } catch(err) {
      toast('Error reading backup file: ' + err.message, 'er');
    }
  };
  reader.readAsText(fileInput.files[0]);
}

function removeAccountsByLrns(lrns) {
  if (!lrns || lrns.length === 0) return;
  var accts = loadData('accounts', []);
  var before = accts.length;
  accts = accts.filter(function(a){ return lrns.indexOf(a.lrn) === -1; });
  if (accts.length < before) {
    atomicAccounts(function(cur){ return cur.filter(function(a){ return lrns.indexOf(a.lrn) === -1; }); });
  }
}

function deleteSelected() {
  var ids = getSelectedIds();
  if (ids.length === 0) { toast('No students selected. Check the boxes first.', 'er'); return; }
  if (!confirm('Delete ' + ids.length + ' selected student(s)? This will also remove their login accounts, freeing up their LRNs to sign up again. This cannot be undone.')) return;
  var deletedLrns = S.filter(function(s) { return ids.indexOf(s.id) > -1; }).map(function(s) { return s.lrn; });
  S = S.filter(function(s) { return ids.indexOf(s.id) === -1; });
  saveData('students', S);
  removeAccountsByLrns(deletedLrns);
  rS(); uS();
  document.getElementById('selectAllStudents').checked = false;
  toast(ids.length + ' student(s) and their login accounts deleted!', 'su');
}

function deleteBySection() {
  var sec = document.getElementById('filterSection').value;
  if (!sec) { toast('Select a section first from the dropdown.', 'er'); return; }
  var count = S.filter(function(s) { return s.grade === sec; }).length;
  if (count === 0) { toast('No students in this section.', 'er'); return; }
  if (!confirm('Delete ALL ' + count + ' students in "' + sec + '"? This will also remove their login accounts, freeing up their LRNs to sign up again. This cannot be undone.')) return;
  var deletedLrns2 = S.filter(function(s) { return s.grade === sec; }).map(function(s) { return s.lrn; });
  S = S.filter(function(s) { return s.grade !== sec; });
  saveData('students', S);
  removeAccountsByLrns(deletedLrns2);
  document.getElementById('filterSection').value = '';
  rS(); uS();
  toast(count + ' students in ' + sec + ' and their login accounts deleted!', 'su');
}

function clearAllStudents() {
  if (S.length === 0) { toast('No students to delete.', 'er'); return; }
  if (!confirm('DELETE ALL ' + S.length + ' STUDENTS? This will also remove all of their login accounts. This cannot be undone!')) return;
  if (!confirm('Are you REALLY sure? This will remove ALL student records and login accounts.')) return;
  var allLrns = S.map(function(s) { return s.lrn; });
  S = [];
  saveData('students', S);
  removeAccountsByLrns(allLrns);
  rS(); uS();
  toast('All students and their login accounts cleared!', 'su');
}

// ============================================
// DTR SYSTEM MANAGEMENT
// ============================================

function generateDailyCode() {
  var chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  var code = '';
  for (var i = 0; i < 6; i++) code += chars.charAt(Math.floor(Math.random() * chars.length));
  
  var today = new Date();
  var key = today.getFullYear() + '-' + (today.getMonth()+1<10?'0':'') + (today.getMonth()+1) + '-' + (today.getDate()<10?'0':'') + today.getDate();
  
  saveData('dtr_daily_code', {code: code, date: key});
  
  document.getElementById('todayQRCode').textContent = code;
  document.getElementById('todayQRDate').textContent = 'Generated: ' + key;
  renderQRImage(code);
  toast('Daily code generated: ' + code, 'su');
}

function loadDTRDashboard() {
  var todayCode = loadData('dtr_daily_code', {});
  var today = new Date();
  var key = today.getFullYear() + '-' + (today.getMonth()+1<10?'0':'') + (today.getMonth()+1) + '-' + (today.getDate()<10?'0':'') + today.getDate();
  
  var codeEl = document.getElementById('todayQRCode');
  var dateEl = document.getElementById('todayQRDate');
  if (codeEl) {
    if (todayCode.code && todayCode.date === key) {
      codeEl.textContent = todayCode.code;
      dateEl.textContent = 'Date: ' + key;
      renderQRImage(todayCode.code);
    } else {
      codeEl.textContent = '------';
      dateEl.textContent = 'No code generated today. Click Generate.';
    }
  }
  
  // Set date picker to today
  var datePicker = document.getElementById('dtrViewDate');
  if (datePicker) datePicker.value = key;
  
  // Load today's count
  var records = loadData('dtr_' + key, {});
  var countEl = document.getElementById('todayDTRCount');
  if (countEl) countEl.textContent = Object.keys(records).length;
  
  loadDTRRecords();
  loadDTRMode();
  loadDTRSchedule();
  loadDTRLocation();
  loadDTRAccess();
}

function loadDTRRecords() {
  var date = document.getElementById('dtrViewDate');
  if (!date) return;
  var key = 'dtr_' + date.value;
  var records = loadData(key, {});
  var ids = Object.keys(records);
  var el = document.getElementById('dtrRecordsTable');
  if (!el) return;
  
  if (ids.length === 0) {
    el.innerHTML = '<div style="text-align:center;padding:24px;color:var(--g5)">No records for this date.</div>';
    return;
  }
  
  var html = '<table><thead><tr><th>Employee ID</th><th>Name</th><th>Time In</th><th>Time Out</th><th>Hours</th><th>Status</th></tr></thead><tbody>';
  
  ids.forEach(function(id) {
    var r = records[id];
    var hours = '--';
    var status = 'b-pe';
    var statusText = 'Incomplete';
    
    if (r.timeIn && r.timeOut) {
      var inP = r.timeIn.match(/(\d+):(\d+)/);
      var outP = r.timeOut.match(/(\d+):(\d+)/);
      if (inP && outP) {
        var diff = (parseInt(outP[1])*60+parseInt(outP[2])) - (parseInt(inP[1])*60+parseInt(inP[2]));
        hours = Math.floor(diff/60) + 'h ' + (diff%60) + 'm';
      }
      status = 'b-ac';
      statusText = 'Complete';
    } else if (r.timeIn) {
      statusText = 'Timed In';
      status = 'b-pu';
    }
    
    // Check if late based on settings
    var dtrSched = loadData('dtr_settings', {startTime:'07:00', endTime:'16:00'});
    var schedStart = (dtrSched.startTime || '07:00').split(':');
    var schedEnd = (dtrSched.endTime || '16:00').split(':');
    var startH = parseInt(schedStart[0]), startM = parseInt(schedStart[1]);
    var endH = parseInt(schedEnd[0]), endM = parseInt(schedEnd[1]);
    
    if (r.timeIn) {
      var tParts = r.timeIn.match(/(\d+):(\d+)/);
      if (tParts && (parseInt(tParts[1]) > startH || (parseInt(tParts[1]) === startH && parseInt(tParts[2]) > startM))) {
        statusText += ' (Late)';
        status = 'b-fe';
      }
    }
    if (r.timeOut) {
      var oParts = r.timeOut.match(/(\d+):(\d+)/);
      if (oParts && (parseInt(oParts[1]) < endH || (parseInt(oParts[1]) === endH && parseInt(oParts[2]) < endM))) {
        statusText += ' (Undertime)';
        if (status !== 'b-fe') status = 'b-pe';
      }
    }
    
    html += '<tr>';
    html += '<td style="font-family:monospace;font-size:12px">' + id + '</td>';
    html += '<td><strong>' + (r.name || id) + '</strong></td>';
    html += '<td style="color:var(--su);font-weight:600">' + (r.timeIn || '--') + '</td>';
    html += '<td style="color:var(--da);font-weight:600">' + (r.timeOut || '--') + '</td>';
    html += '<td>' + hours + '</td>';
    html += '<td><span class="badge ' + status + '">' + statusText + '</span></td>';
    html += '</tr>';
  });
  
  html += '</tbody></table>';
  el.innerHTML = html;
}


// DTR QR content: URL para kapag na-scan gamit ang phone camera, diretso sa DTR page na may code na
function dtrQRText(code) {
  var base = (location.protocol.indexOf('http') === 0)
    ? location.origin + location.pathname.replace(/[^\/]*$/, '')
    : 'https://dbaminhs.org/';
  return base + 'dtr.html?code=' + encodeURIComponent(code);
}

function renderQRImage(code) {
  var el = document.getElementById('todayQRImage');
  if (!el) return;
  el.innerHTML = '';
  new QRCode(el, {
    text: dtrQRText(code),
    width: 180,
    height: 180,
    colorDark: '#1B2A4A',
    colorLight: '#ffffff',
    correctLevel: QRCode.CorrectLevel.H
  });
}

function printQR() {
  var code = document.getElementById('todayQRCode').textContent;
  if (code === '------') { toast('Generate a code first!','er'); return; }
  var qrImg = document.querySelector('#todayQRImage img');
  var imgSrc = qrImg ? qrImg.src : '';
  var date = document.getElementById('todayQRDate').textContent;
  var w = window.open('','_blank');
  w.document.write('<html><head><title>DTR QR Code</title><style>body{font-family:Arial,sans-serif;text-align:center;padding:40px}h1{font-size:24px;color:#1B2A4A}h2{font-size:48px;color:#E85D1A;letter-spacing:6px;margin:16px 0}.info{color:#888;font-size:14px}img{margin:20px}</style></head><body>');
  w.document.write('<h1>DBAMINHS Daily Time Record</h1>');
  w.document.write('<p class="info">' + date + '</p>');
  if (imgSrc) w.document.write('<img src="' + imgSrc + '" width="250" height="250">');
  w.document.write('<h2>' + code + '</h2>');
  w.document.write('<p class="info">Scan this QR code or enter the code above to Time In/Out</p>');
  w.document.write('<p class="info" style="margin-top:40px">Dr. Bonifacio A. Masilungan Integrated National High School</p>');
  w.document.write('</body></html>');
  w.document.close();
  setTimeout(function() { w.print(); }, 500);
}


function saveDTRMode() {
  var mode = document.getElementById('dtrMode').value;
  var dtrSettings = loadData('dtr_settings', {mode:'qr+gps', radius:200});
  dtrSettings.mode = mode;
  saveData('dtr_settings', dtrSettings);
  toast('DTR mode updated: ' + mode, 'su');
}

function loadDTRMode() {
  var dtrSettings = loadData('dtr_settings', {mode:'qr+gps', radius:200});
  var el = document.getElementById('dtrMode');
  if (el) el.value = dtrSettings.mode || 'qr+gps';
}

// ============================================
// DTR ADVANCED CONTROLS
// ============================================

function toggleDTRView() {
  var mode = document.getElementById('dtrViewMode').value;
  document.getElementById('dtrDailyPicker').style.display = mode === 'daily' ? 'block' : 'none';
  document.getElementById('dtrMonthPicker').style.display = mode === 'monthly' ? 'block' : 'none';
  if (mode === 'daily') {
    loadDTRRecords();
  } else {
    var now = new Date();
    var monthInput = document.getElementById('dtrViewMonth');
    if (!monthInput.value) monthInput.value = now.getFullYear() + '-' + (now.getMonth()+1<10?'0':'') + (now.getMonth()+1);
    loadMonthlyDTR();
  }
}

function populateDTREmployeeFilter() {
  var el = document.getElementById('dtrFilterEmp');
  if (!el) return;
  var employees = loadData('dtr_employees', {});
  var current = el.value;
  el.innerHTML = '<option value="">All Employees</option>';
  Object.keys(employees).forEach(function(eid) {
    var name = employees[eid].name || eid;
    el.innerHTML += '<option value="' + eid + '">' + name + ' (' + eid + ')</option>';
  });
  if (current) el.value = current;
}

function filterDTRByEmployee() {
  var mode = document.getElementById('dtrViewMode').value;
  if (mode === 'daily') loadDTRRecords();
  else loadMonthlyDTR();
}

function loadMonthlyDTR() {
  var month = document.getElementById('dtrViewMonth').value;
  if (!month) return;
  var filterEmp = document.getElementById('dtrFilterEmp').value;
  var year = parseInt(month.split('-')[0]);
  var mon = parseInt(month.split('-')[1]);
  var daysInMonth = new Date(year, mon, 0).getDate();
  var months = ['','January','February','March','April','May','June','July','August','September','October','November','December'];
  
  // Collect all employees from the month
  var allEmployees = {};
  for (var d = 1; d <= daysInMonth; d++) {
    var dateKey = 'dtr_' + year + '-' + (mon<10?'0':'') + mon + '-' + (d<10?'0':'') + d;
    var records = loadData(dateKey, {});
    Object.keys(records).forEach(function(eid) {
      if (filterEmp && eid !== filterEmp) return;
      if (!allEmployees[eid]) allEmployees[eid] = {name: records[eid].name || eid, days: {}, totalMinutes: 0, daysPresent: 0, daysLate: 0};
      allEmployees[eid].days[d] = records[eid];
      if (records[eid].timeIn) {
        allEmployees[eid].daysPresent++;
        var schedS = loadData('dtr_settings', {startTime:'07:00'});
        var sH = parseInt((schedS.startTime||'07:00').split(':')[0]);
        var sM = parseInt((schedS.startTime||'07:00').split(':')[1]);
        var tParts = records[eid].timeIn.match(/(\d+):(\d+)/);
        if (tParts && (parseInt(tParts[1]) > sH || (parseInt(tParts[1]) === sH && parseInt(tParts[2]) > sM))) {
          allEmployees[eid].daysLate++;
        }
      }
      if (records[eid].timeIn && records[eid].timeOut) {
        var inP = records[eid].timeIn.match(/(\d+):(\d+)/);
        var outP = records[eid].timeOut.match(/(\d+):(\d+)/);
        if (inP && outP) {
          allEmployees[eid].totalMinutes += (parseInt(outP[1])*60+parseInt(outP[2])) - (parseInt(inP[1])*60+parseInt(inP[2]));
        }
      }
    });
  }
  
  populateDTREmployeeFilter();
  
  var eids = Object.keys(allEmployees);
  var el = document.getElementById('dtrRecordsTable');
  if (!el) return;
  
  if (eids.length === 0) {
    el.innerHTML = '<div style="text-align:center;padding:24px;color:var(--g5)">No records for ' + months[mon] + ' ' + year + '.</div>';
    return;
  }
  
  var html = '<h4 style="margin-bottom:12px">&#128203; Monthly Summary &mdash; ' + months[mon] + ' ' + year + '</h4>';
  html += '<table><thead><tr><th>Employee ID</th><th>Name</th><th>Days Present</th><th>Days Late</th><th>Total Hours</th><th>Avg Hours/Day</th></tr></thead><tbody>';
  
  eids.forEach(function(eid) {
    var e = allEmployees[eid];
    var totalH = Math.floor(e.totalMinutes/60);
    var totalM = e.totalMinutes % 60;
    var avgH = e.daysPresent > 0 ? Math.round(e.totalMinutes / e.daysPresent) : 0;
    var avgHours = Math.floor(avgH/60);
    var avgMins = avgH % 60;
    
    html += '<tr>';
    html += '<td style="font-family:monospace;font-size:12px">' + eid + '</td>';
    html += '<td><strong>' + e.name + '</strong></td>';
    html += '<td style="text-align:center"><strong style="color:var(--su)">' + e.daysPresent + '</strong> / ' + daysInMonth + '</td>';
    html += '<td style="text-align:center;color:' + (e.daysLate > 0 ? 'var(--da)' : 'var(--su)') + ';font-weight:600">' + e.daysLate + '</td>';
    html += '<td style="text-align:center"><strong>' + totalH + 'h ' + totalM + 'm</strong></td>';
    html += '<td style="text-align:center">' + avgHours + 'h ' + avgMins + 'm</td>';
    html += '</tr>';
  });
  
  html += '</tbody></table>';
  
  // Daily breakdown per employee
  if (filterEmp && allEmployees[filterEmp]) {
    var e = allEmployees[filterEmp];
    html += '<h4 style="margin:20px 0 12px">&#128197; Daily Breakdown &mdash; ' + e.name + '</h4>';
    html += '<table><thead><tr><th>Date</th><th>Time In</th><th>Time Out</th><th>Hours</th><th>Status</th></tr></thead><tbody>';
    
    for (var d = 1; d <= daysInMonth; d++) {
      var rec = e.days[d];
      if (!rec) continue;
      var dateStr = year + '-' + (mon<10?'0':'') + mon + '-' + (d<10?'0':'') + d;
      var hours = '--';
      if (rec.timeIn && rec.timeOut) {
        var inP = rec.timeIn.match(/(\d+):(\d+)/);
        var outP = rec.timeOut.match(/(\d+):(\d+)/);
        if (inP && outP) {
          var diff = (parseInt(outP[1])*60+parseInt(outP[2])) - (parseInt(inP[1])*60+parseInt(inP[2]));
          hours = Math.floor(diff/60) + 'h ' + (diff%60) + 'm';
        }
      }
      var late = false;
      var schedChk = loadData('dtr_settings', {startTime:'07:00'});
      var chkH = parseInt((schedChk.startTime||'07:00').split(':')[0]);
      var chkM = parseInt((schedChk.startTime||'07:00').split(':')[1]);
      if (rec.timeIn) {
        var tP = rec.timeIn.match(/(\d+):(\d+)/);
        if (tP && (parseInt(tP[1]) > chkH || (parseInt(tP[1]) === chkH && parseInt(tP[2]) > chkM))) late = true;
      }
      html += '<tr><td>' + dateStr + '</td>';
      html += '<td style="color:var(--su)">' + (rec.timeIn || '--') + '</td>';
      html += '<td style="color:var(--da)">' + (rec.timeOut || '--') + '</td>';
      html += '<td>' + hours + '</td>';
      html += '<td><span class="badge ' + (late ? 'b-fe' : 'b-ac') + '">' + (late ? 'Late' : 'On Time') + '</span></td></tr>';
    }
    html += '</tbody></table>';
  }
  
  el.innerHTML = html;
}

function clearDayRecords() {
  var date = document.getElementById('dtrViewDate').value;
  if (!date) { toast('Select a date first', 'er'); return; }
  if (!confirm('Delete all DTR records for ' + date + '?')) return;
  var key = 'dtr_' + date;
  saveData(key, {});
  loadDTRRecords();
  loadDTRDashboard();
  toast('Records for ' + date + ' cleared!', 'su');
}

function clearAllDTR() {
  if (!confirm('DELETE ALL DTR RECORDS? This cannot be undone!')) return;
  if (!confirm('Are you REALLY sure?')) return;
  var keys = Object.keys(_cache).filter(function(k) { return k.startsWith('dtr_2'); });
  keys.forEach(function(k) {
    db.collection('portal_data').doc(k).delete();
    delete _cache[k];
  });
  loadDTRRecords();
  loadDTRDashboard();
  toast('All DTR records cleared!', 'su');
}

function clearDTREmployees() {
  if (!confirm('Reset all employee registrations? They will need to re-login with default PIN 1234.')) return;
  saveData('dtr_employees', {});
  toast('All employee registrations cleared!', 'su');
}

function exportDTR() {
  var mode = document.getElementById('dtrViewMode').value;
  var csv = '';
  
  if (mode === 'daily') {
    var date = document.getElementById('dtrViewDate').value;
    var key = 'dtr_' + date;
    var records = loadData(key, {});
    csv = 'Employee ID,Name,Time In,Time Out,Hours\n';
    Object.keys(records).forEach(function(eid) {
      var r = records[eid];
      var hours = '';
      if (r.timeIn && r.timeOut) {
        var inP = r.timeIn.match(/(\d+):(\d+)/);
        var outP = r.timeOut.match(/(\d+):(\d+)/);
        if (inP && outP) {
          var diff = (parseInt(outP[1])*60+parseInt(outP[2])) - (parseInt(inP[1])*60+parseInt(inP[2]));
          hours = Math.floor(diff/60) + 'h ' + (diff%60) + 'm';
        }
      }
      csv += eid + ',' + (r.name||eid) + ',' + (r.timeIn||'') + ',' + (r.timeOut||'') + ',' + hours + '\n';
    });
  } else {
    var month = document.getElementById('dtrViewMonth').value;
    var year = parseInt(month.split('-')[0]);
    var mon = parseInt(month.split('-')[1]);
    var daysInMonth = new Date(year, mon, 0).getDate();
    csv = 'Employee ID,Name,Days Present,Days Late,Total Hours\n';
    
    var allEmp = {};
    for (var d = 1; d <= daysInMonth; d++) {
      var dateKey = 'dtr_' + year + '-' + (mon<10?'0':'') + mon + '-' + (d<10?'0':'') + d;
      var recs = loadData(dateKey, {});
      Object.keys(recs).forEach(function(eid) {
        if (!allEmp[eid]) allEmp[eid] = {name:recs[eid].name||eid,present:0,late:0,mins:0};
        if (recs[eid].timeIn) {
          allEmp[eid].present++;
          var tP = recs[eid].timeIn.match(/(\d+):(\d+)/);
          if (tP && (parseInt(tP[1])>8||(parseInt(tP[1])===8&&parseInt(tP[2])>0))) allEmp[eid].late++;
        }
        if (recs[eid].timeIn && recs[eid].timeOut) {
          var iP = recs[eid].timeIn.match(/(\d+):(\d+)/);
          var oP = recs[eid].timeOut.match(/(\d+):(\d+)/);
          if (iP && oP) allEmp[eid].mins += (parseInt(oP[1])*60+parseInt(oP[2]))-(parseInt(iP[1])*60+parseInt(iP[2]));
        }
      });
    }
    Object.keys(allEmp).forEach(function(eid) {
      var e = allEmp[eid];
      csv += eid + ',' + e.name + ',' + e.present + ',' + e.late + ',' + Math.floor(e.mins/60) + 'h ' + (e.mins%60) + 'm\n';
    });
  }
  
  var blob = new Blob([csv], {type:'text/csv'});
  var url = URL.createObjectURL(blob);
  var a = document.createElement('a');
  a.href = url;
  a.download = 'DTR_' + (mode === 'daily' ? document.getElementById('dtrViewDate').value : document.getElementById('dtrViewMonth').value) + '.csv';
  a.click();
  URL.revokeObjectURL(url);
  toast('CSV exported!', 'su');
}


function saveDTRSchedule() {
  var dtrSettings = loadData('dtr_settings', {mode:'qr+gps', radius:200, startTime:'07:00', endTime:'16:00'});
  dtrSettings.startTime = document.getElementById('dtrStartTime').value;
  dtrSettings.endTime = document.getElementById('dtrEndTime').value;
  saveData('dtr_settings', dtrSettings);
  toast('Work schedule saved: ' + dtrSettings.startTime + ' - ' + dtrSettings.endTime, 'su');
}

function loadDTRSchedule() {
  var dtrSettings = loadData('dtr_settings', {mode:'qr+gps', radius:200, startTime:'07:00', endTime:'16:00'});
  var startEl = document.getElementById('dtrStartTime');
  var endEl = document.getElementById('dtrEndTime');
  if (startEl) startEl.value = dtrSettings.startTime || '07:00';
  if (endEl) endEl.value = dtrSettings.endTime || '16:00';
}


function generateWeeklyCodes() {
  var today = new Date();
  var day = today.getDay();
  // Find Monday of this week
  var monday = new Date(today);
  monday.setDate(today.getDate() - (day === 0 ? 6 : day - 1));
  
  var chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  var days = ['Monday','Tuesday','Wednesday','Thursday','Friday'];
  var codes = [];
  
  for (var i = 0; i < 5; i++) {
    var d = new Date(monday);
    d.setDate(monday.getDate() + i);
    var dateKey = d.getFullYear() + '-' + (d.getMonth()+1<10?'0':'') + (d.getMonth()+1) + '-' + (d.getDate()<10?'0':'') + d.getDate();
    
    var code = '';
    for (var j = 0; j < 6; j++) code += chars.charAt(Math.floor(Math.random() * chars.length));
    
    // Save each day's code
    saveData('dtr_code_' + dateKey, {code: code, date: dateKey});
    
    // Also set today's code if this is today
    var todayKey = today.getFullYear() + '-' + (today.getMonth()+1<10?'0':'') + (today.getMonth()+1) + '-' + (today.getDate()<10?'0':'') + today.getDate();
    if (dateKey === todayKey) {
      saveData('dtr_daily_code', {code: code, date: dateKey});
      document.getElementById('todayQRCode').textContent = code;
      document.getElementById('todayQRDate').textContent = 'Date: ' + dateKey;
      renderQRImage(code);
    }
    
    codes.push({day: days[i], date: dateKey, code: code});
  }
  
  // Show print preview with all codes
  var w = window.open('','_blank');
  w.document.write('<html><head><title>Weekly QR Codes</title>');
  w.document.write('<script src="https://cdnjs.cloudflare.com/ajax/libs/qrcodejs/1.0.0/qrcode.min.js"><\/script>');
  w.document.write('<style>');
  w.document.write('body{font-family:Arial,sans-serif;text-align:center;padding:20px}');
  w.document.write('.card{display:inline-block;border:2px solid #ddd;border-radius:16px;padding:24px;margin:10px;width:280px;vertical-align:top;page-break-inside:avoid}');
  w.document.write('.day{font-size:18px;font-weight:700;color:#1B2A4A;margin-bottom:4px}');
  w.document.write('.date{font-size:13px;color:#888;margin-bottom:16px}');
  w.document.write('.code{font-size:32px;font-weight:800;color:#E85D1A;letter-spacing:4px;margin-top:12px}');
  w.document.write('.qr{margin:10px auto}');
  w.document.write('h1{color:#1B2A4A;margin-bottom:4px}');
  w.document.write('.sub{color:#888;font-size:14px;margin-bottom:20px}');
  w.document.write('@media print{body{padding:10px}.card{margin:8px;padding:16px}}');
  w.document.write('</style></head><body>');
  w.document.write('<h1>DBAMINHS Weekly DTR Codes</h1>');
  w.document.write('<p class="sub">Week of ' + codes[0].date + ' to ' + codes[4].date + '</p>');
  
  codes.forEach(function(c, i) {
    w.document.write('<div class="card">');
    w.document.write('<div class="day">' + c.day + '</div>');
    w.document.write('<div class="date">' + c.date + '</div>');
    w.document.write('<div class="qr" id="qr' + i + '"></div>');
    w.document.write('<div class="code">' + c.code + '</div>');
    w.document.write('</div>');
  });
  
  w.document.write('<p style="margin-top:20px;color:#888;font-size:12px">Dr. Bonifacio A. Masilungan Integrated National High School<br>Cut along the borders. Post one QR code per day at the school entrance.</p>');
  
  w.document.write('<script>');
  w.document.write('window.onload=function(){');
  codes.forEach(function(c, i) {
    w.document.write('new QRCode(document.getElementById("qr' + i + '"),{text:"' + dtrQRText(c.code) + '",width:150,height:150,colorDark:"#1B2A4A",colorLight:"#ffffff",correctLevel:QRCode.CorrectLevel.H});');
  });
  w.document.write('setTimeout(function(){window.print();},1000);');
  w.document.write('};');
  w.document.write('<\/script>');
  w.document.write('</body></html>');
  w.document.close();
  
  toast('Weekly codes generated! Print window opening...', 'su');
}


function printEmployeeDTR() {
  var filterEmp = document.getElementById('dtrFilterEmp').value;
  var month = document.getElementById('dtrViewMonth').value;
  
  if (!filterEmp) { toast('Select an employee first from the dropdown.', 'er'); return; }
  if (!month) { toast('Select a month first.', 'er'); return; }
  
  var year = parseInt(month.split('-')[0]);
  var mon = parseInt(month.split('-')[1]);
  var daysInMonth = new Date(year, mon, 0).getDate();
  var months = ['','January','February','March','April','May','June','July','August','September','October','November','December'];
  
  var dtrSched = loadData('dtr_settings', {startTime:'07:00', endTime:'16:00'});
  var schedStart = dtrSched.startTime || '07:00';
  var schedEnd = dtrSched.endTime || '16:00';
  var startH = parseInt(schedStart.split(':')[0]);
  var startM = parseInt(schedStart.split(':')[1]);
  var endH = parseInt(schedEnd.split(':')[0]);
  var endM = parseInt(schedEnd.split(':')[1]);
  
  var empName = '';
  var empDept = '';
  var empPos = '';
  var teachers = loadData('teachers', []);
  teachers.forEach(function(t) {
    if (String(t.eid) === String(filterEmp)) {
      empName = t.name;
      empDept = t.dept || '';
      empPos = t.pos || '';
    }
  });
  var employees = loadData('dtr_employees', {});
  if (!empName && employees[filterEmp]) empName = employees[filterEmp].name;
  if (!empName) empName = filterEmp;
  
  var settings = loadData('settings', {});
  var schoolName = settings.schoolName || 'Dr. Bonifacio A. Masilungan Integrated National High School';
  
  var totalUndertimeMin = 0;
  var totalLate = 0;
  var rows = '';
  
  for (var d = 1; d <= daysInMonth; d++) {
    var dateKey = 'dtr_' + year + '-' + (mon<10?'0':'') + mon + '-' + (d<10?'0':'') + d;
    var records = loadData(dateKey, {});
    var rec = records[filterEmp];
    var dayOfWeek = new Date(year, mon-1, d).getDay();
    var isWeekend = dayOfWeek === 0 || dayOfWeek === 6;
    var dayLabel = dayOfWeek === 0 ? 'SUNDAY' : (dayOfWeek === 6 ? 'SATURDAY' : '');
    
    var amIn = '', amOut = '', pmIn = '', pmOut = '', utH = '', utM = '';
    
    if (rec && rec.timeIn) {
      var tIn = rec.timeIn;
      var tOut = rec.timeOut || '';
      
      // Parse time in
      var inParts = tIn.match(/(\d+):(\d+):(\d+)/);
      if (inParts) {
        var inH = parseInt(inParts[1]);
        var inMn = parseInt(inParts[2]);
        // AM Arrival
        amIn = (inH > 12 ? inH-12 : inH) + ':' + (inMn<10?'0':'') + inMn;
        // AM Departure = 12:00 (lunch)
        amOut = '12:00';
        // PM Arrival = 1:00 (after lunch)
        pmIn = '1:00';
      }
      
      if (tOut) {
        var outParts = tOut.match(/(\d+):(\d+):(\d+)/);
        if (outParts) {
          var outH = parseInt(outParts[1]);
          var outMn = parseInt(outParts[2]);
          pmOut = (outH > 12 ? outH-12 : outH) + ':' + (outMn<10?'0':'') + outMn;
          
          // Calculate undertime
          var schedEndMin = endH * 60 + endM;
          var actualEndMin = outH * 60 + outMn;
          if (actualEndMin < schedEndMin) {
            var ut = schedEndMin - actualEndMin;
            totalUndertimeMin += ut;
            utH = Math.floor(ut / 60) || '';
            utM = ut % 60 || '';
          }
        }
      }
      
      // Check late
      if (inParts) {
        var inH2 = parseInt(inParts[1]);
        var inMn2 = parseInt(inParts[2]);
        if (inH2 > startH || (inH2 === startH && inMn2 > startM)) {
          totalLate++;
        }
      }
    }
    
    var bg = isWeekend ? '#f5f5f5' : '#fff';
    rows += '<tr style="background:' + bg + '">';
    rows += '<td>' + d + '</td>';
    
    if (isWeekend || dayLabel) {
      rows += '<td colspan="4" style="text-align:center;font-style:italic;color:#999;font-size:10px">' + dayLabel + '</td>';
      rows += '<td></td><td></td>';
    } else if (!rec || !rec.timeIn) {
      rows += '<td></td><td></td><td></td><td></td><td></td><td></td>';
    } else {
      rows += '<td>' + amIn + '</td>';
      rows += '<td>' + amOut + '</td>';
      rows += '<td>' + pmIn + '</td>';
      rows += '<td>' + pmOut + '</td>';
      rows += '<td style="text-align:center">' + utH + '</td>';
      rows += '<td style="text-align:center">' + utM + '</td>';
    }
    rows += '</tr>';
  }
  
  var totalUtH = Math.floor(totalUndertimeMin / 60);
  var totalUtM = totalUndertimeMin % 60;
  
  var w = window.open('','_blank');
  w.document.write('<html><head><title>DTR - ' + empName + '</title>');
  w.document.write('<style>');
  w.document.write('*{margin:0;padding:0;box-sizing:border-box}');
  w.document.write('body{font-family:"Times New Roman",serif;padding:20px 30px;font-size:11px;color:#000}');
  w.document.write('.header{text-align:center;margin-bottom:12px}');
  w.document.write('.header h3{font-size:12px;margin-bottom:2px;font-weight:400}');
  w.document.write('.header h2{font-size:14px;font-weight:700;margin-bottom:2px}');
  w.document.write('.header h1{font-size:16px;font-weight:700;letter-spacing:2px}');
  w.document.write('.info-row{display:flex;justify-content:space-between;margin-bottom:4px;font-size:11px}');
  w.document.write('.info-row .label{font-weight:400}');
  w.document.write('.info-row .value{border-bottom:1px solid #000;min-width:200px;text-align:center;font-weight:700}');
  w.document.write('table{width:100%;border-collapse:collapse;margin:8px 0}');
  w.document.write('th,td{border:1px solid #000;padding:2px 4px;text-align:center;font-size:10px}');
  w.document.write('th{background:#f0f0f0;font-weight:700;font-size:9px}');
  w.document.write('.total-row td{font-weight:700;border-top:2px solid #000}');
  w.document.write('.cert{font-size:11px;margin:12px 0 8px;text-indent:30px;line-height:1.6}');
  w.document.write('.sig{display:grid;grid-template-columns:1fr 1fr;gap:30px;margin-top:20px}');
  w.document.write('.sig-box{text-align:center}');
  w.document.write('.sig-line{border-bottom:1px solid #000;margin-top:30px;padding-bottom:2px;font-weight:700}');
  w.document.write('.sig-label{font-size:10px;margin-top:2px}');
  w.document.write('@media print{body{padding:10px 20px}}');
  w.document.write('</style></head><body>');
  
  // Header
  w.document.write('<div class="header">');
  w.document.write('<h3>Civil Service Form No. 48</h3>');
  w.document.write('<h1>DAILY TIME RECORD</h1>');
  w.document.write('</div>');
  
  // Employee Info
  w.document.write('<div class="info-row"><span class="label">Name:</span><span class="value">' + empName + '</span></div>');
  w.document.write('<div class="info-row"><span class="label">Department:</span><span class="value">' + empDept + '</span><span class="label" style="margin-left:20px">Position:</span><span class="value">' + empPos + '</span></div>');
  w.document.write('<div class="info-row"><span class="label">For the month of:</span><span class="value">' + months[mon] + ' ' + year + '</span><span class="label" style="margin-left:20px">Employee No.:</span><span class="value">' + filterEmp + '</span></div>');
  w.document.write('<div class="info-row"><span class="label">Official hours of arrival and departure:</span><span class="value">' + schedStart + ' - ' + schedEnd + '</span></div>');
  
  // Table
  w.document.write('<table>');
  w.document.write('<thead>');
  w.document.write('<tr><th rowspan="2" style="width:30px">Day</th><th colspan="2">A.M.</th><th colspan="2">P.M.</th><th colspan="2">UNDERTIME</th></tr>');
  w.document.write('<tr><th>Arrival</th><th>Departure</th><th>Arrival</th><th>Departure</th><th>Hours</th><th>Minutes</th></tr>');
  w.document.write('</thead><tbody>');
  w.document.write(rows);
  
  // Total row
  w.document.write('<tr class="total-row"><td colspan="5" style="text-align:right;letter-spacing:8px;padding-right:10px">T O T A L</td>');
  w.document.write('<td>' + (totalUtH || '') + '</td><td>' + (totalUtM || '') + '</td></tr>');
  w.document.write('</tbody></table>');
  
  // Certification
  w.document.write('<div class="cert">I certify on my honor that the above is a true and correct report of the hours of work performed, record of which was made daily at the time of arrival and departure from office.</div>');
  
  // Signatures
  w.document.write('<div class="sig">');
  w.document.write('<div class="sig-box"><div class="sig-line">&nbsp;</div><div class="sig-label">Verified as to the prescribed office hours</div></div>');
  w.document.write('<div class="sig-box"><div class="sig-line">' + empName + '</div><div class="sig-label">Employee\'s Signature</div></div>');
  w.document.write('</div>');
  
  w.document.write('<div class="sig" style="margin-top:16px">');
  w.document.write('<div class="sig-box"><div class="sig-line">&nbsp;</div><div class="sig-label">In charge</div></div>');
  w.document.write('<div class="sig-box"><div class="sig-line">' + (settings.principal || '') + '</div><div class="sig-label">School Head / Principal</div></div>');
  w.document.write('</div>');
  
  w.document.write('</body></html>');
  w.document.close();
  setTimeout(function() { w.print(); }, 500);
}

// ============================================
// DTR SCHOOL LOCATION (GPS) - manual setting
// ============================================
var DTR_DEFAULT_LOC = {lat: 13.86327, lng: 121.07819, radius: 200};

function loadDTRLocation() {
  var st = loadData('dtr_settings', {mode:'qr+gps', radius:200});
  var lat = (st.lat !== undefined && st.lat !== '') ? st.lat : DTR_DEFAULT_LOC.lat;
  var lng = (st.lng !== undefined && st.lng !== '') ? st.lng : DTR_DEFAULT_LOC.lng;
  var rad = st.radius || DTR_DEFAULT_LOC.radius;
  var a = document.getElementById('dtrLat'), b = document.getElementById('dtrLng'), c = document.getElementById('dtrRadius');
  if (a && document.activeElement !== a) a.value = lat;
  if (b && document.activeElement !== b) b.value = lng;
  if (c && document.activeElement !== c) c.value = rad;
  var stEl = document.getElementById('dtrLocStatus');
  if (stEl) stEl.innerHTML = 'Kasalukuyang setting: <strong>' + lat + ', ' + lng + '</strong> &middot; radius <strong>' + rad + 'm</strong>' + ((st.lat === undefined) ? ' (default)' : '');
}

function saveDTRLocation() {
  var latEl = document.getElementById('dtrLat');
  var raw = String(latEl.value || '').trim();
  var lat, lng;
  // Payagan ang pag-paste ng "lat, lng" sa iisang field
  if (raw.indexOf(',') > -1) {
    var parts = raw.split(',');
    lat = parseFloat(parts[0]); lng = parseFloat(parts[1]);
  } else {
    lat = parseFloat(raw);
    lng = parseFloat(document.getElementById('dtrLng').value);
  }
  var rad = parseInt(document.getElementById('dtrRadius').value, 10);
  if (isNaN(lat) || lat < -90 || lat > 90) { toast('Mali ang Latitude', 'er'); return; }
  if (isNaN(lng) || lng < -180 || lng > 180) { toast('Mali ang Longitude', 'er'); return; }
  if (isNaN(rad) || rad < 20 || rad > 5000) { toast('Radius dapat 20 - 5000 meters', 'er'); return; }
  var st = loadData('dtr_settings', {mode:'qr+gps', radius:200});
  st.lat = Math.round(lat * 1e6) / 1e6;
  st.lng = Math.round(lng * 1e6) / 1e6;
  st.radius = rad;
  saveData('dtr_settings', st);
  loadDTRLocation();
  toast('School location saved!', 'su');
}

function useCurrentLocationDTR() {
  var stEl = document.getElementById('dtrLocStatus');
  if (!navigator.geolocation) { toast('GPS not supported sa device na ito', 'er'); return; }
  if (stEl) stEl.textContent = 'Kinukuha ang location... (payagan ang location permission)';
  navigator.geolocation.getCurrentPosition(function(pos) {
    document.getElementById('dtrLat').value = pos.coords.latitude.toFixed(6);
    document.getElementById('dtrLng').value = pos.coords.longitude.toFixed(6);
    if (stEl) stEl.innerHTML = '&#9989; Nakuha! Accuracy: ~' + Math.round(pos.coords.accuracy) + 'm. I-click ang <strong>Save Location</strong> para i-save.' +
      (pos.coords.accuracy > 50 ? ' <span style="color:#c62828">(Mababa ang accuracy &mdash; subukan sa labas o gamit ang phone)</span>' : '');
  }, function(err) {
    if (stEl) stEl.textContent = 'Hindi makuha ang location: ' + (err.message || 'permission denied');
  }, {enableHighAccuracy: true, timeout: 15000, maximumAge: 0});
}

function viewDTRLocationMap() {
  var lat = document.getElementById('dtrLat').value, lng = document.getElementById('dtrLng').value;
  if (!lat || !lng) { toast('Walang coordinates', 'er'); return; }
  window.open('https://www.google.com/maps?q=' + encodeURIComponent(lat + ',' + lng), '_blank');
}

// ============================================
// DTR ACCESS: Non-teaching staff + PIN reset
// ============================================
function dtrEsc(v) {
  return String(v == null ? '' : v).replace(/[&<>"']/g, function(c) {
    return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];
  });
}

function findDTRPerson(eid) {
  var key = String(eid).trim().toLowerCase();
  var teachers = loadData('teachers', []) || [];
  for (var i = 0; i < teachers.length; i++) {
    if (String(teachers[i].eid || '').trim().toLowerCase() === key) return {name: teachers[i].name, type: 'Teacher'};
  }
  var staff = loadData('dtr_staff', []) || [];
  for (var j = 0; j < staff.length; j++) {
    if (String(staff[j].eid || '').trim().toLowerCase() === key) return {name: staff[j].name, type: 'Staff'};
  }
  return null;
}

function loadDTRAccess() {
  var staffEl = document.getElementById('dtrStaffList');
  var accEl = document.getElementById('dtrAccountList');
  var th = 'text-align:left;padding:8px;border-bottom:1px solid var(--g2);font-size:12px;color:var(--g5)';
  var td = 'padding:8px;border-bottom:1px solid var(--g2);font-size:13px';

  if (staffEl) {
    var staff = loadData('dtr_staff', []) || [];
    if (!staff.length) {
      staffEl.innerHTML = '<div style="font-size:13px;color:var(--g5)">Wala pang naidagdag na non-teaching staff.</div>';
    } else {
      var h = '<div style="overflow-x:auto"><table style="width:100%;border-collapse:collapse;background:var(--w);border-radius:8px"><thead><tr><th style="' + th + '">Employee ID</th><th style="' + th + '">Name</th><th style="' + th + '">Position</th><th style="' + th + '"></th></tr></thead><tbody>';
      staff.forEach(function(x, i) {
        h += '<tr><td style="' + td + '">' + dtrEsc(x.eid) + '</td><td style="' + td + '">' + dtrEsc(x.name) + '</td><td style="' + td + '">' + dtrEsc(x.pos) + '</td>' +
             '<td style="' + td + ';text-align:right"><button class="btn btn-s" style="padding:6px 12px;font-size:12px" onclick="removeDTRStaff(' + i + ')">Remove</button></td></tr>';
      });
      staffEl.innerHTML = h + '</tbody></table></div>';
    }
  }

  if (accEl) {
    var employees = loadData('dtr_employees', {}) || {};
    var ids = Object.keys(employees).sort();
    if (!ids.length) {
      accEl.innerHTML = '<div style="font-size:13px;color:var(--g5)">Wala pang nakapag-login sa DTR.</div>';
      return;
    }
    var h2 = '<div style="overflow-x:auto"><table style="width:100%;border-collapse:collapse;background:var(--w);border-radius:8px"><thead><tr><th style="' + th + '">Employee ID</th><th style="' + th + '">Name</th><th style="' + th + '">Uri</th><th style="' + th + '">PIN</th><th style="' + th + '"></th></tr></thead><tbody>';
    ids.forEach(function(eid) {
      var e = employees[eid] || {};
      var person = findDTRPerson(eid);
      var typeLabel = person ? person.type : '<span style="color:#b91c1c;font-weight:600">Hindi kilala</span>';
      var isDefault = e.mustChangePin || !e.pin || e.pin === '1234';
      var pinLabel = isDefault ? '<span style="color:#b45309;font-weight:600">Default (1234)</span>' : '<span style="color:#15803d;font-weight:600">Sariling PIN</span>';
      h2 += '<tr><td style="' + td + '">' + dtrEsc(eid) + '</td><td style="' + td + '">' + dtrEsc((person && person.name) || e.name || '') + '</td><td style="' + td + '">' + typeLabel + '</td><td style="' + td + '">' + pinLabel + '</td>' +
            '<td style="' + td + ';text-align:right;white-space:nowrap">' +
            '<button class="btn btn-s" style="padding:6px 12px;font-size:12px" data-eid="' + dtrEsc(eid) + '" onclick="resetDTRPin(this.getAttribute(\'data-eid\'))">Reset PIN</button>' +
            (person ? '' : ' <button class="btn btn-s" style="padding:6px 12px;font-size:12px;color:#b91c1c" data-eid="' + dtrEsc(eid) + '" onclick="removeDTRAccount(this.getAttribute(\'data-eid\'))">Remove</button>') +
            '</td></tr>';
    });
    accEl.innerHTML = h2 + '</tbody></table></div>' +
      '<div style="font-size:12px;color:var(--g5);margin-top:8px">&#9432; Ang &quot;Hindi kilala&quot; ay mga ID na wala sa Teachers Directory o Staff list. Hindi na sila makakapag-login hangga&#39;t hindi naidadagdag.</div>';
  }
}

function addDTRStaff() {
  var eid = document.getElementById('staffEid').value.trim();
  var name = document.getElementById('staffName').value.trim();
  var pos = document.getElementById('staffPos').value.trim();
  if (!eid || !name) { toast('Ilagay ang Employee ID at Name', 'er'); return; }
  if (findDTRPerson(eid)) { toast('Nakarehistro na ang Employee ID na ito', 'er'); return; }
  var staff = loadData('dtr_staff', []) || [];
  staff.push({eid: eid, name: name, pos: pos, added: new Date().toISOString()});
  saveData('dtr_staff', staff);
  document.getElementById('staffEid').value = '';
  document.getElementById('staffName').value = '';
  document.getElementById('staffPos').value = '';
  loadDTRAccess();
  toast('Staff added: ' + name, 'su');
}

function removeDTRStaff(i) {
  var staff = loadData('dtr_staff', []) || [];
  if (!staff[i]) return;
  if (!confirm('Tanggalin si ' + staff[i].name + ' sa DTR staff list? Hindi na siya makakapag-login sa DTR.')) return;
  staff.splice(i, 1);
  saveData('dtr_staff', staff);
  loadDTRAccess();
  toast('Staff removed', 'su');
}

function resetDTRPin(eid) {
  var employees = loadData('dtr_employees', {}) || {};
  if (!employees[eid]) return;
  if (!confirm('I-reset ang PIN ng ' + (employees[eid].name || eid) + ' sa 1234? Kailangan niyang gumawa ng bagong PIN sa susunod na login.')) return;
  employees[eid].pin = '1234';
  employees[eid].mustChangePin = true;
  employees[eid].pinReset = new Date().toISOString();
  saveData('dtr_employees', employees);
  loadDTRAccess();
  toast('PIN reset to 1234', 'su');
}

function removeDTRAccount(eid) {
  var employees = loadData('dtr_employees', {}) || {};
  if (!employees[eid]) return;
  if (!confirm('Burahin ang DTR account na ' + eid + '? (Mananatili ang mga lumang DTR records.)')) return;
  delete employees[eid];
  saveData('dtr_employees', employees);
  loadDTRAccess();
  toast('Account removed', 'su');
}

// ============================================
// GRADE LOCK (Admin)
// ============================================
function glEsc(v) {
  return String(v == null ? '' : v).replace(/[&<>"']/g, function(c) {
    return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];
  });
}

// Lahat ng section+term na may grades (galing sa grades_<SECTION>_Term_N)
function getGradeSheets() {
  var out = [];
  Object.keys(_cache).forEach(function(k) {
    var m = k.match(/^grades_(.+)_(Term_[123])$/);
    if (!m) return;
    var d = _cache[k] || {};
    out.push({key: m[1] + '_' + m[2], section: m[1].replace(/_/g, ' '), term: m[2], count: Object.keys(d).length});
  });
  out.sort(function(a, b) { return a.section.localeCompare(b.section) || a.term.localeCompare(b.term); });
  return out;
}

function loadGradeLocks() {
  var el = document.getElementById('gradeLockList');
  var locks = loadData('gradeLock', {}) || {};
  var sheets = getGradeSheets();
  var lockedCount = sheets.filter(function(x) { return locks[x.key] && locks[x.key].locked; }).length;
  var badge = document.getElementById('gradeLockCount');
  if (badge) badge.textContent = getAdminGradeRequests().filter(function(r) { return r.status === 'pending'; }).length;
  renderAdminGradeRequests();
  if (!el) return;
  var q = (document.getElementById('glSearch') || {}).value || '';
  q = q.trim().toLowerCase();
  var f = (document.getElementById('glFilter') || {}).value || '';
  var rows = sheets.filter(function(x) {
    var isL = !!(locks[x.key] && locks[x.key].locked);
    if (q && x.section.toLowerCase().indexOf(q) === -1) return false;
    if (f === 'locked' && !isL) return false;
    if (f === 'open' && isL) return false;
    return true;
  });
  if (!sheets.length) { el.innerHTML = '<div style="padding:20px;text-align:center;color:var(--g5)">Wala pang na-upload na grades.</div>'; return; }
  if (!rows.length) { el.innerHTML = '<div style="padding:20px;text-align:center;color:var(--g5)">Walang tugma.</div>'; return; }
  var th = 'text-align:left;padding:8px;border-bottom:1px solid var(--g2);font-size:12px;color:var(--g5)';
  var td = 'padding:8px;border-bottom:1px solid var(--g2);font-size:13px';
  var h = '<div style="overflow-x:auto"><table style="width:100%;border-collapse:collapse"><thead><tr>' +
    '<th style="' + th + '">Section</th><th style="' + th + '">Term</th><th style="' + th + '">Learners</th><th style="' + th + '">Status</th><th style="' + th + '">Detalye</th><th style="' + th + '"></th></tr></thead><tbody>';
  rows.forEach(function(x) {
    var l = locks[x.key];
    var isL = !!(l && l.locked);
    var detail = '';
    if (isL) detail = (l.by ? 'ni ' + glEsc(l.by) : 'ni Admin') + (l.at ? ' &middot; ' + new Date(l.at).toLocaleString('en-PH', {dateStyle:'medium', timeStyle:'short'}) : '');
    else if (l && l.unlockedAt) detail = 'Na-unlock' + (l.unlockedBy ? ' ni ' + glEsc(l.unlockedBy) : '') + ' ' + new Date(l.unlockedAt).toLocaleString('en-PH', {dateStyle:'medium', timeStyle:'short'});
    h += '<tr><td style="' + td + ';font-weight:600">' + glEsc(x.section) + '</td>' +
      '<td style="' + td + '">' + x.term.replace('_', ' ') + '</td>' +
      '<td style="' + td + '">' + x.count + '</td>' +
      '<td style="' + td + '">' + (isL ? '<span style="color:#b45309;font-weight:700">&#128274; Locked</span>' : '<span style="color:#15803d;font-weight:700">&#128275; Bukas</span>') + '</td>' +
      '<td style="' + td + ';font-size:12px;color:var(--g5)">' + detail + '</td>' +
      '<td style="' + td + ';text-align:right"><button class="btn btn-s btn-sm" data-k="' + glEsc(x.key) + '" onclick="toggleGradeLockAdmin(this.getAttribute(\'data-k\'))">' + (isL ? 'Unlock' : 'Lock') + '</button></td></tr>';
  });
  el.innerHTML = h + '</tbody></table></div>';
}

function toggleGradeLockAdmin(key) {
  var locks = loadData('gradeLock', {}) || {};
  var cur = locks[key] || {};
  var label = key.replace(/_(Term_[123])$/, ' ($1)').replace(/_/g, ' ');
  if (cur.locked) {
    if (!confirm('I-unlock ang grades ng ' + label + '?\n\nMakakapag-edit ulit ang adviser hanggang i-lock ulit.')) return;
    locks[key] = {locked: false, by: cur.by || '', at: cur.at || '', unlockedAt: new Date().toISOString(), unlockedBy: adminName()};
    toast('Unlocked: ' + label, 'su');
  } else {
    if (!confirm('I-lock ang grades ng ' + label + '?')) return;
    locks[key] = {locked: true, by: adminName(), at: new Date().toISOString()};
    toast('Locked: ' + label, 'su');
  }
  saveData('gradeLock', locks);
  loadGradeLocks();
}

function lockAllGradesForTerm() {
  var term = document.getElementById('glTermAll').value;
  var locks = loadData('gradeLock', {}) || {};
  var targets = getGradeSheets().filter(function(x) { return x.term === term && !(locks[x.key] && locks[x.key].locked); });
  if (!targets.length) { toast('Walang bukas na grades para sa ' + term.replace('_', ' '), 'er'); return; }
  if (!confirm('I-lock ang ' + targets.length + ' section para sa ' + term.replace('_', ' ') + '?')) return;
  var now = new Date().toISOString();
  targets.forEach(function(x) { locks[x.key] = {locked: true, by: adminName(), at: now}; });
  saveData('gradeLock', locks);
  loadGradeLocks();
  toast(targets.length + ' section ang naka-lock na.', 'su');
}

function getAdminGradeRequests() {
  var out = [];
  Object.keys(_cache).forEach(function(k) {
    if (k.indexOf('gradeReq_') === 0 && _cache[k] && _cache[k].id) out.push(_cache[k]);
  });
  out.sort(function(a, b) { return String(b.at).localeCompare(String(a.at)); });
  return out;
}

function renderAdminGradeRequests() {
  var el = document.getElementById('gradeReqAdminList');
  if (!el) return;
  var all = getAdminGradeRequests();
  var pending = all.filter(function(r) { return r.status === 'pending'; });
  var done = all.filter(function(r) { return r.status !== 'pending'; }).slice(0, 10);
  var fmt = function(d) { return d ? new Date(d).toLocaleString('en-PH', {dateStyle:'medium', timeStyle:'short'}) : ''; };
  var h = '';
  if (!pending.length) h += '<div style="padding:14px;text-align:center;color:var(--g5);background:var(--g1);border-radius:10px">Walang pending na request.</div>';
  pending.forEach(function(r) {
    var sheet = _cache['grades_' + r.sheetKey] || {};
    var cur = ((sheet[r.lrn] || {}).grades || {})[r.subject];
    var changed = (cur === undefined ? null : cur) !== r.oldGrade;
    h += '<div style="border:1.5px solid #F59E0B;background:#FFFBEB;border-radius:10px;padding:12px 14px;margin-bottom:10px">' +
      '<div style="display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap">' +
      '<div><div style="font-weight:700">' + glEsc(r.name) + ' <span style="font-weight:400;color:var(--g5);font-size:12px">LRN ' + glEsc(r.lrn) + '</span></div>' +
      '<div style="font-size:13px;color:var(--g5)">' + glEsc(r.section) + ' &middot; ' + glEsc(String(r.term).replace('_', ' ')) + '</div></div>' +
      '<div style="font-size:12px;color:var(--g5);text-align:right">ni ' + glEsc(r.by || 'Adviser') + '<br>' + fmt(r.at) + '</div></div>' +
      '<div style="margin:8px 0;font-size:15px"><strong>' + glEsc(r.subject) + ':</strong> ' + (r.oldGrade !== null ? r.oldGrade : 'wala') + ' &rarr; <strong style="color:#166534">' + r.newGrade + '</strong></div>' +
      '<div style="font-size:13px;background:#fff;border-radius:8px;padding:8px 10px;margin-bottom:8px"><strong>Dahilan:</strong> ' + glEsc(r.reason) + '</div>' +
      (changed ? '<div style="font-size:12px;color:#b91c1c;margin-bottom:8px">&#9888; Nagbago na ang grade mula nang i-request (ngayon: ' + (cur !== undefined ? cur : 'wala') + ').</div>' : '') +
      '<div style="display:flex;gap:8px"><button class="btn btn-p btn-sm" data-id="' + glEsc(r.id) + '" onclick="decideGradeRequest(this.getAttribute(\'data-id\'), true)">&#10003; Approve</button>' +
      '<button class="btn btn-s btn-sm" data-id="' + glEsc(r.id) + '" onclick="decideGradeRequest(this.getAttribute(\'data-id\'), false)">&#10007; Reject</button></div></div>';
  });
  if (done.length) {
    h += '<details style="margin-top:6px"><summary style="cursor:pointer;font-size:13px;color:var(--g5)">Kasaysayan (huling ' + done.length + ')</summary><div style="margin-top:8px">';
    done.forEach(function(r) {
      h += '<div style="font-size:12px;padding:6px 0;border-bottom:1px solid var(--g2)">' + (r.status === 'approved' ? '&#9989;' : '&#10060;') + ' ' +
        glEsc(r.name) + ' &middot; ' + glEsc(r.section) + ' ' + glEsc(String(r.term).replace('_', ' ')) + ' &middot; ' + glEsc(r.subject) + ': ' +
        (r.oldGrade !== null ? r.oldGrade : 'wala') + ' &rarr; ' + r.newGrade + ' <span style="color:var(--g5)">(' + (r.decidedBy ? glEsc(r.decidedBy) + ', ' : '') + fmt(r.decidedAt) + ')</span></div>';
    });
    h += '</div></details>';
  }
  el.innerHTML = h;
}

function decideGradeRequest(id, approve) {
  var key = 'gradeReq_' + id;
  var r = _cache[key];
  if (!r || r.status !== 'pending') return;
  if (approve) {
    var gkey = 'grades_' + r.sheetKey;
    var sheet = _cache[gkey] || {};
    var cur = ((sheet[r.lrn] || {}).grades || {})[r.subject];
    var msg = 'I-approve? Papalitan ang ' + r.subject + ' ni ' + r.name + ' (' + r.section + ', ' + String(r.term).replace('_', ' ') + ') mula ' + (cur !== undefined ? cur : 'wala') + ' papuntang ' + r.newGrade + '.';
    if (!confirm(msg)) return;
    if (!sheet[r.lrn]) sheet[r.lrn] = {name: r.name, grades: {}};
    if (!sheet[r.lrn].grades) sheet[r.lrn].grades = {};
    sheet[r.lrn].grades[r.subject] = r.newGrade;
    saveData(gkey, sheet);
    r.status = 'approved';
    r.appliedFrom = (cur !== undefined ? cur : null);
    toast('Approved — naitama na ang grade.', 'su');
  } else {
    var note = prompt('Dahilan ng pag-reject (makikita ng adviser):', '');
    if (note === null) return;
    r.status = 'rejected';
    r.adminNote = note.trim();
    toast('Request rejected.', 'su');
  }
  r.decidedAt = new Date().toISOString();
  r.decidedBy = adminName();
  saveData(key, r);
  loadGradeLocks();
}

// ============================================
// E-LIBRARY (Admin)
// ============================================
var ELIB_LEVELS_A = ['Lahat ng antas', 'Grade 7', 'Grade 8', 'Grade 9', 'Grade 10', 'Grade 11', 'Grade 12'];
var ELIB_TYPES_A = ['Module', 'Textbook', 'Reviewer', 'Activity Sheet', 'Video', 'Reference', 'Iba pa'];
function elEsc(v) {
  return String(v == null ? '' : v).replace(/[&<>"']/g, function(c) {
    return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];
  });
}

function renderELibAdmin() {
  var items = loadData('elibrary', []) || [];
  var badge = document.getElementById('elibCountBadge');
  if (badge) badge.textContent = items.length;
  var el = document.getElementById('elibAdminList');
  if (!el) return;
  var q = ((document.getElementById('elibAdminSearch') || {}).value || '').trim().toLowerCase();
  var list = items.filter(function(it) {
    return !q || (String(it.title) + ' ' + String(it.subject || '') + ' ' + String(it.level || '') + ' ' + String(it.type || '')).toLowerCase().indexOf(q) > -1;
  });
  if (!items.length) {
    el.innerHTML = '<div style="text-align:center;padding:32px;color:var(--g5)"><div style="font-size:44px;margin-bottom:8px">&#128218;</div>Wala pang laman. I-click ang "+ Add Item" para magdagdag ng libro o module.</div>';
    return;
  }
  var h = '<div style="overflow-x:auto"><table><thead><tr><th>Pamagat</th><th>Grade Level</th><th>Subject</th><th>Uri</th><th>Para kanino</th><th>Link</th><th></th></tr></thead><tbody>';
  list.forEach(function(it) {
    var url = /^https?:\/\//i.test(String(it.link || '')) ? it.link : '';
    h += '<tr><td><strong>' + elEsc(it.title) + '</strong>' + (it.desc ? '<br><span style="font-size:12px;color:var(--g5)">' + elEsc(it.desc) + '</span>' : '') + '</td>' +
      '<td>' + elEsc(it.level) + '</td><td>' + elEsc(it.subject) + '</td>' +
      '<td><span class="badge b-b">' + elEsc(it.type) + '</span></td>' +
      '<td>' + (it.audience === 'teachers' ? 'Teachers lang' : 'Lahat ng naka-login') + '</td>' +
      '<td>' + (url ? '<a href="' + elEsc(url) + '" target="_blank" rel="noopener noreferrer" style="color:var(--p);font-size:13px">Open &#8599;</a>' : '<span style="color:#b91c1c;font-size:12px">Invalid</span>') + '</td>' +
      '<td><div style="display:flex;gap:4px"><button class="abtn edt" data-id="' + elEsc(it.id) + '" onclick="openELibItem(this.getAttribute(\'data-id\'))">&#9998;</button>' +
      '<button class="abtn del" data-id="' + elEsc(it.id) + '" onclick="deleteELibItem(this.getAttribute(\'data-id\'))">&#128465;</button></div></td></tr>';
  });
  el.innerHTML = h + '</tbody></table></div>';
}

function openELibItem(id) {
  var items = loadData('elibrary', []) || [];
  var x = id ? items.filter(function(i) { return String(i.id) === String(id); })[0] : null;
  var isEdit = !!x;
  x = x || {title: '', link: '', subject: '', level: 'Lahat ng antas', type: 'Module', audience: 'all', desc: ''};
  var subjects = [];
  items.forEach(function(i) { if (i.subject && subjects.indexOf(i.subject) === -1) subjects.push(i.subject); });
  var opt = function(arr, cur) { return arr.map(function(v) { return '<option' + (v === cur ? ' selected' : '') + '>' + elEsc(v) + '</option>'; }).join(''); };
  opM(isEdit ? 'Edit E-Library Item' : 'Add E-Library Item',
    '<div class="fg"><label>Pamagat</label><input id="elTitle" value="' + elEsc(x.title) + '" placeholder="hal. General Mathematics Module 1"></div>' +
    '<div class="fg"><label>Link</label><input id="elLink" value="' + elEsc(x.link) + '" placeholder="https://drive.google.com/..."></div>' +
    '<div class="fg-row"><div class="fg"><label>Grade Level</label><select id="elLevel">' + opt(ELIB_LEVELS_A, x.level) + '</select></div>' +
    '<div class="fg"><label>Uri</label><select id="elType">' + opt(ELIB_TYPES_A, x.type) + '</select></div></div>' +
    '<div class="fg-row"><div class="fg"><label>Subject</label><input id="elSubject" list="elSubjList" value="' + elEsc(x.subject) + '" placeholder="hal. Mathematics"><datalist id="elSubjList">' +
      subjects.map(function(sb) { return '<option value="' + elEsc(sb) + '">'; }).join('') + '</datalist></div>' +
    '<div class="fg"><label>Para kanino</label><select id="elAudience"><option value="all"' + (x.audience !== 'teachers' ? ' selected' : '') + '>Lahat ng naka-login</option><option value="teachers"' + (x.audience === 'teachers' ? ' selected' : '') + '>Teachers lang</option></select></div></div>' +
    '<div class="fg"><label>Maikling paglalarawan (opsyonal)</label><input id="elDesc" value="' + elEsc(x.desc) + '" placeholder="hal. Quarter 1, Week 1-2"></div>' +
    '<div style="display:flex;gap:10px;margin-top:18px"><button class="btn btn-p" data-id="' + elEsc(isEdit ? x.id : '') + '" onclick="saveELibItem(this.getAttribute(\'data-id\'))">Save &#10148;</button>' +
    '<button class="btn btn-s" onclick="clM()">Cancel</button></div>');
}

function saveELibItem(id) {
  var title = document.getElementById('elTitle').value.trim();
  var link = document.getElementById('elLink').value.trim();
  if (!title) { toast('Ilagay ang pamagat', 'er'); return; }
  if (!/^https?:\/\//i.test(link)) { toast('Ang link ay dapat nagsisimula sa https://', 'er'); return; }
  var item = {
    title: title, link: link,
    subject: document.getElementById('elSubject').value.trim(),
    level: document.getElementById('elLevel').value,
    type: document.getElementById('elType').value,
    audience: document.getElementById('elAudience').value,
    desc: document.getElementById('elDesc').value.trim()
  };
  var items = loadData('elibrary', []) || [];
  if (id) {
    var i = items.findIndex(function(x) { return String(x.id) === String(id); });
    if (i === -1) { toast('Hindi mahanap ang item', 'er'); return; }
    item.id = items[i].id; item.added = items[i].added; item.addedBy = items[i].addedBy;
    item.updated = new Date().toISOString();
    items[i] = item;
  } else {
    item.id = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    item.added = new Date().toISOString();
    item.addedBy = (typeof adminName === 'function') ? adminName() : 'Admin';
    items.unshift(item);
  }
  saveData('elibrary', items);
  clM();
  renderELibAdmin();
  toast(id ? 'Na-update ang item!' : 'Naidagdag sa E-Library!', 'su');
}

function deleteELibItem(id) {
  var items = loadData('elibrary', []) || [];
  var it = items.filter(function(x) { return String(x.id) === String(id); })[0];
  if (!it || !confirm('Burahin ang "' + it.title + '" sa E-Library?')) return;
  saveData('elibrary', items.filter(function(x) { return String(x.id) !== String(id); }));
  renderELibAdmin();
  toast('Nabura ang item', 'su');
}

// ============================================
// ENROLLMENT PRINTING — listahan (landscape) at form bawat learner (portrait)
// ============================================
function epEsc(v) {
  return String(v == null ? '' : v).replace(/[&<>"']/g, function(c) {
    return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];
  });
}
function epLoad() {
  return epGetLogo().then(function() { return db.collection('portal_data').doc('enrollments').get(); }).then(function(doc) {
    if (!doc.exists || !doc.data().data) return [];
    var parsed = JSON.parse(doc.data().data);
    return Array.isArray(parsed) ? parsed : Object.values(parsed);
  });
}
function epType(t) { return t === 'no_lrn' ? 'No LRN (New)' : t === 'with_lrn' ? 'With LRN' : t === 'balik_aral' ? 'Balik-Aral' : (t || ''); }
function epName(e) { return [e.lastName, ', ' + (e.firstName || ''), e.middleName ? ' ' + e.middleName : '', e.extName ? ' ' + e.extName : ''].join('').replace(/^, /, ''); }
function epGradeNum(g) { var m = String(g || '').match(/(\d+)/); return m ? parseInt(m[1], 10) : 99; }
function epSchool() {
  var st = loadData('settings', {}) || {};
  return {
    name: st.schoolName || 'Dr. Bonifacio A. Masilungan Integrated National High School',
    id: st.schoolId || '307714',
    addr: st.address || 'Brgy. Lalayat, San Jose, Batangas',
    sy: String(st.schoolYear || '').replace(/^S\.?Y\.?\s*/i, '').trim() || '2026-2027',
    principal: st.principal || ''
  };
}
// Ang logo ay inilalagay bilang data URL para siguradong lumabas sa print window
var _epLogo = '';
function epGetLogo() {
  if (_epLogo) return Promise.resolve(_epLogo);
  return fetch('school-logo.png').then(function(r) { return r.ok ? r.blob() : null; }).then(function(b) {
    if (!b) return '';
    return new Promise(function(res) { var fr = new FileReader(); fr.onload = function() { _epLogo = fr.result; res(_epLogo); }; fr.onerror = function() { res(''); }; fr.readAsDataURL(b); });
  }).catch(function() { return ''; });
}
function epHeader(sc, title, sub) {
  return '<div class="hdr">' + (_epLogo ? '<img src="' + _epLogo + '" alt="" class="logo">' : '') + '<div>' +
    '<div class="small">Republic of the Philippines &bull; Department of Education</div>' +
    '<div class="school">' + epEsc(sc.name) + '</div>' +
    '<div class="small">' + epEsc(sc.addr) + ' &bull; School ID: ' + epEsc(sc.id) + '</div></div></div>' +
    '<div class="title">' + title + '</div>' + (sub ? '<div class="sub">' + sub + '</div>' : '');
}
var EP_CSS = 'body{font-family:Arial,Helvetica,sans-serif;color:#111;margin:0}' +
  '.hdr{display:flex;align-items:center;justify-content:center;gap:14px;text-align:center}' +
  '.logo{width:58px;height:58px}.small{font-size:10.5px}.school{font-size:15px;font-weight:700;text-transform:uppercase}' +
  '.title{text-align:center;font-size:15px;font-weight:700;margin:10px 0 2px}.sub{text-align:center;font-size:11px;margin-bottom:10px;color:#333}' +
  'table{width:100%;border-collapse:collapse}th,td{border:1px solid #555;padding:4px 5px;font-size:10.5px;vertical-align:top}' +
  'th{background:#e9edf5;text-align:left}thead{display:table-header-group}tr{page-break-inside:avoid}' +
  '.foot{font-size:10px;color:#444;margin-top:8px}.sig{display:flex;justify-content:space-between;gap:30px;margin-top:34px}' +
  '.sig div{flex:1;text-align:center;font-size:11px}.sig .line{border-top:1px solid #000;padding-top:3px;font-weight:700;min-height:14px}' +
  '.noprint{position:fixed;top:10px;right:10px}.noprint button{padding:8px 16px;font-size:14px;cursor:pointer}' +
  '@media print{.noprint{display:none}}';

// Binubuksan agad ang window sa mismong click para hindi i-block ng browser bilang pop-up
function epPrepWindow() {
  var w = window.open('', '_blank');
  if (w) { w.document.write('<p style="font-family:Arial;padding:20px">Inihahanda ang ipi-print...</p>'); w.document.close(); }
  return w;
}
function epOpenWindow(html, landscape, w) {
  w = w || window.open('', '_blank');
  if (!w) { toast('Pinigilan ng browser ang print window. Payagan ang pop-ups para sa site na ito.', 'er'); return; }
  w.document.open();
  w.document.write('<!DOCTYPE html><html><head><meta charset="utf-8"><title>DBAMINHS Enrollment</title><base href="' + location.href.replace(/[^\/]*$/, '') + '">' +
    '<style>@page{size:A4 ' + (landscape ? 'landscape' : 'portrait') + ';margin:12mm}' + EP_CSS + '</style></head><body>' +
    '<div class="noprint"><button onclick="window.print()">&#128424; Print</button></div>' + html +
    '<script>window.onload=function(){setTimeout(function(){window.print()},400)}<\/script></body></html>');
  w.document.close();
}

function openPrintEnrollments() {
  epLoad().then(function(list) {
    if (!list.length) { toast('Walang enrollment na ipi-print.', 'er'); return; }
    var grades = [];
    list.forEach(function(e) { if (e && e.gradeLevel && grades.indexOf(e.gradeLevel) === -1) grades.push(e.gradeLevel); });
    grades.sort(function(x, y) { return epGradeNum(x) - epGradeNum(y); });
    opM('Print Enrollments',
      '<div class="fg"><label>Ano ang ipi-print</label><select id="epKind">' +
        '<option value="list">Listahan (landscape, isang row bawat learner)</option>' +
        '<option value="forms">Enrollment form ng bawat learner (isang pahina bawat isa)</option></select></div>' +
      '<div class="fg-row"><div class="fg"><label>Grade Level</label><select id="epGrade"><option value="">Lahat</option>' +
        grades.map(function(g) { return '<option>' + epEsc(g) + '</option>'; }).join('') + '</select></div>' +
      '<div class="fg"><label>Status</label><select id="epStatus"><option value="">Lahat</option><option>Pending</option><option selected>Approved</option><option>Rejected</option></select></div></div>' +
      '<div class="fg"><label>Pagkakasunod</label><select id="epSort"><option value="name">Apelyido (A-Z)</option><option value="grade">Grade level, tapos apelyido</option><option value="date">Petsa ng pag-submit</option></select></div>' +
      '<div style="display:flex;gap:10px;margin-top:18px"><button class="btn btn-p" onclick="runPrintEnrollments()">&#128424; Print</button><button class="btn btn-s" onclick="clM()">Cancel</button></div>');
  });
}

function runPrintEnrollments() {
  var kind = document.getElementById('epKind').value, g = document.getElementById('epGrade').value,
      stt = document.getElementById('epStatus').value, sort = document.getElementById('epSort').value;
  var w = epPrepWindow();
  if (!w) { toast('Pinigilan ng browser ang print window. Payagan ang pop-ups para sa site na ito.', 'er'); return; }
  epLoad().then(function(list) {
    var idx = [];
    list.forEach(function(e, i) {
      if (!e) return;
      if (g && e.gradeLevel !== g) return;
      if (stt && (e.status || 'Pending') !== stt) return;
      idx.push(i);
    });
    var cmpName = function(a, b) { return epName(list[a]).localeCompare(epName(list[b])); };
    idx.sort(sort === 'grade' ? function(a, b) { return (epGradeNum(list[a].gradeLevel) - epGradeNum(list[b].gradeLevel)) || cmpName(a, b); }
           : sort === 'date' ? function(a, b) { return String(list[a].dateSubmitted || '').localeCompare(String(list[b].dateSubmitted || '')); }
           : cmpName);
    if (!idx.length) { w.close(); toast('Walang tugmang enrollment sa napiling filter.', 'er'); return; }
    clM();
    if (kind === 'forms') printEnrollmentForms(idx, list, w);
    else printEnrollmentList(idx, list, g, stt, w);
  });
}

function printEnrollmentList(idx, list, g, stt, w) {
  var sc = epSchool();
  var sub = 'School Year ' + epEsc(sc.sy) + ' &bull; ' + (g ? epEsc(g) : 'Lahat ng grade level') + ' &bull; ' + (stt ? epEsc(stt) : 'Lahat ng status') + ' &bull; ' + idx.length + ' learner' + (idx.length === 1 ? '' : 's');
  var male = 0, female = 0;
  var rows = idx.map(function(i, n) {
    var e = list[i];
    if (e.sex === 'Male') male++; else if (e.sex === 'Female') female++;
    var strand = [e.track, e.strand].filter(Boolean).join(' / ');
    var addr = [e.street, e.barangay, e.city].filter(Boolean).join(', ');
    var parent = e.guardianName || e.motherName || e.fatherName || '';
    return '<tr><td style="text-align:center">' + (n + 1) + '</td><td>' + epEsc(e.refNum) + '</td><td><b>' + epEsc(epName(e)) + '</b></td>' +
      '<td>' + epEsc(e.lrn || '—') + '</td><td>' + epEsc(e.sex) + '</td><td style="text-align:center">' + epEsc(e.age) + '</td>' +
      '<td>' + epEsc(e.gradeLevel) + '</td><td>' + epEsc(strand) + '</td><td>' + epEsc(epType(e.enrollType)) + '</td>' +
      '<td>' + epEsc(addr) + '</td><td>' + epEsc(parent) + '</td><td style="white-space:nowrap">' + epEsc(e.cellphone) + '</td>' +
      '<td>' + epEsc(e.status || 'Pending') + '</td></tr>';
  }).join('');
  var html = epHeader(sc, 'LIST OF ENROLLEES', sub) +
    '<table><thead><tr><th>#</th><th>Ref #</th><th>Name (Last, First Middle)</th><th>LRN</th><th>Sex</th><th>Age</th><th>Grade</th><th>Track / Strand</th><th>Type</th><th>Address</th><th>Parent / Guardian</th><th>Contact</th><th>Status</th></tr></thead>' +
    '<tbody>' + rows + '</tbody></table>' +
    '<div class="foot">Male: <b>' + male + '</b> &nbsp; Female: <b>' + female + '</b> &nbsp; Total: <b>' + idx.length + '</b> &nbsp;&bull;&nbsp; Printed: ' + epEsc(new Date().toLocaleString('en-PH')) + '</div>' +
    '<div class="sig"><div><div class="line">&nbsp;</div>Prepared by</div><div><div class="line">' + epEsc((sc.principal || '').toUpperCase()) + '</div>School Head</div></div>';
  epOpenWindow(html, true, w);
}

function printEnrollmentForms(idx, listOpt, wOpt) {
  var w = wOpt || epPrepWindow();
  if (!w) { toast('Pinigilan ng browser ang print window. Payagan ang pop-ups para sa site na ito.', 'er'); return; }
  var go = function(list) {
    var sc = epSchool();
    var row = function(label, value, wide) { return '<tr><th style="width:' + (wide ? '22%' : '18%') + '">' + label + '</th><td>' + (value ? epEsc(value) : '&nbsp;') + '</td></tr>'; };
    var pages = idx.map(function(i, n) {
      var e = list[i]; if (!e) return '';
      var addr = [e.street, e.barangay, e.city, e.country, e.zipCode].filter(Boolean).join(', ');
      var block = function(title, rows) { return '<div style="font-weight:700;font-size:12px;margin:10px 0 3px;background:#1B2A4A;color:#fff;padding:3px 6px">' + title + '</div><table>' + rows + '</table>'; };
      return '<div style="' + (n < idx.length - 1 ? 'page-break-after:always;' : '') + '">' +
        epHeader(sc, 'LEARNER ENROLLMENT FORM', 'School Year ' + epEsc(e.schoolYear || sc.sy) + ' &bull; Ref #: <b>' + epEsc(e.refNum) + '</b> &bull; Status: <b>' + epEsc(e.status || 'Pending') + '</b>') +
        block('ENROLLMENT', row('Grade Level', e.gradeLevel) + row('Track / Strand', [e.track, e.strand].filter(Boolean).join(' / ')) +
          (e.semester ? row('Semester / Term', e.semester) : '') + row('Enrollment Type', epType(e.enrollType)) +
          row('Submission', e.submissionMethod === 'email' ? 'Email' : (e.submissionMethod ? 'Personal' : '')) +
          row('Date Submitted', e.dateSubmitted ? new Date(e.dateSubmitted).toLocaleString('en-PH') : '')) +
        block('LEARNER INFORMATION', row('Last Name', e.lastName) + row('First Name', e.firstName) + row('Middle Name', e.middleName) + row('Extension', e.extName) +
          row('LRN', e.lrn) + row('PSA Birth Cert. No.', e.psaNo) + row('Birthdate', e.birthdate) + row('Age', e.age) + row('Sex', e.sex) +
          row('Mother Tongue', e.motherTongue) + row('Indigenous People', (e.ipCommunity || 'No') + (e.ipSpecify ? ' — ' + e.ipSpecify : ''))) +
        block('ADDRESS AND CONTACT', row('Address', addr) + row('Cellphone', e.cellphone) + (e.telephone ? row('Telephone', e.telephone) : '') + row('Email', e.email)) +
        block('PARENTS / GUARDIAN', row('Father', e.fatherName) + row('Mother (maiden name)', e.motherName) + row('Guardian', e.guardianName)) +
        ((e.prevSchool || e.lastGrade || e.lastSY) ? block('FOR RETURNING / TRANSFEREE LEARNERS', row('Last Grade Completed', e.lastGrade) + row('Last School Year', e.lastSY) +
          row('Previous School', e.prevSchool) + (e.prevSchoolId ? row('School ID', e.prevSchoolId) : '') + (e.prevSchoolAddr ? row('School Address', e.prevSchoolAddr) : '')) : '') +
        '<div class="sig"><div><div class="line">&nbsp;</div>Signature of Parent / Guardian over Printed Name</div><div><div class="line">&nbsp;</div>Received by (Enrolling Teacher / Adviser)</div></div>' +
        '<div class="foot" style="margin-top:14px">Printed from the DBAMINHS School Portal on ' + epEsc(new Date().toLocaleString('en-PH')) + '.</div>' +
        '</div>';
    }).join('');
    epOpenWindow(pages, false, w);
  };
  if (listOpt) go(listOpt); else epLoad().then(go);
}
