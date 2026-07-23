const KEY='gi_loading_v5';
const USER_KEY='gi_loading_users_v5';
const RULE_KEY='gi_loading_courier_rules_v5';

let state=JSON.parse(localStorage.getItem(KEY)||'{"sessions":[]}');
let users=JSON.parse(localStorage.getItem(USER_KEY)||'null')||[
 {username:'admin',password:'admin123',displayName:'Administrator',role:'admin'},
 {username:'user',password:'user123',displayName:'Warehouse User',role:'user'}
];
let courierRules=JSON.parse(localStorage.getItem(RULE_KEY)||'null')||[
 {courier:'Shopee Express',prefixes:['SPX','SPE','MYMP']},
 {courier:'Lazada Express',prefixes:['LEX','LZD','LP']},
 {courier:'J&T',prefixes:['JT','JNT','6']},
 {courier:'GDex',prefixes:['GDEX','MYG','GD']},
 {courier:'Line Clear',prefixes:['LCS','LC']},
 {courier:'City-Link',prefixes:['CIT','CL']},
 {courier:'Pos Malaysia',prefixes:['EP','ER','RR','PL']},
 {courier:'Ninja Van',prefixes:['NJV','NV']}
];

let selectedLoginRole=null,currentUser=null,currentId=null;
let stream=null,detector=null,timer=null,lastDetected='',lastDetectedAt=0,torchOn=false;
let signatureData='',proofData='';

function persistUsers(){localStorage.setItem(USER_KEY,JSON.stringify(users))}
function persistRules(){localStorage.setItem(RULE_KEY,JSON.stringify(courierRules))}
function save(){localStorage.setItem(KEY,JSON.stringify(state));renderAll()}
function current(){return state.sessions.find(s=>s.id===currentId)}
function toast(m){const t=document.getElementById('toast');t.textContent=m;t.classList.add('show');setTimeout(()=>t.classList.remove('show'),1800)}
function showView(id){document.querySelectorAll('.view').forEach(v=>v.classList.remove('active'));document.getElementById(id).classList.add('active');window.scrollTo(0,0)}
function makeId(){const d=new Date().toISOString().slice(0,10).replaceAll('-','');const n=state.sessions.filter(s=>s.id.startsWith(d)).length+1;return `LD-${d}-${String(n).padStart(4,'0')}`}

function openLogin(role){
 selectedLoginRole=role;
 loginTitle.textContent=role==='admin'?'Admin Login':'User Login';
 loginSubtitle.textContent=role==='admin'?'管理层登录':'普通员工登录';
 loginUsername.value='';loginPassword.value='';loginError.textContent='';
 showView('loginView');
}

loginForm.addEventListener('submit',e=>{
 e.preventDefault();
 const u=users.find(x=>x.username===loginUsername.value.trim()&&x.password===loginPassword.value&&x.role===selectedLoginRole);
 if(!u){loginError.textContent='Incorrect username, password or login type.';return}
 currentUser=u;appHeader.classList.remove('hidden');headerRole.textContent=`${u.displayName} · ${u.role.toUpperCase()}`;
 if(u.role==='admin')showView('adminDashboard');else showView('userHome');
 renderAll();
});

function logout(){stopCamera();currentUser=null;currentId=null;appHeader.classList.add('hidden');showView('roleSelect')}

function renderAll(){renderAdmin();renderUsers();renderRules();renderUserHome()}

function renderAdmin(){
 if(!document.getElementById('adminOpen'))return;
 adminOpen.textContent=state.sessions.filter(s=>s.status==='OPEN').length;
 adminCompleted.textContent=state.sessions.filter(s=>s.status==='COMPLETED').length;
 adminScanned.textContent=state.sessions.reduce((a,s)=>a+s.awbs.length,0);
 adminExceptions.textContent=state.sessions.reduce((a,s)=>a+s.duplicates.length+s.wrongCourier.length,0);

 const active=state.sessions.find(s=>s.status==='OPEN');
 bayStatus.textContent=active?'OCCUPIED':'AVAILABLE';
 bayDetail.textContent=active?`${active.detectedCourier||'Detecting courier'} · ${active.preparedBy} · ${active.awbs.length} parcels`:'No active loading';

 adminSessionList.innerHTML=state.sessions.length?state.sessions.map(s=>`
 <div class="list-item"><div><h4>${s.id} · ${s.detectedCourier||'Courier not detected'}</h4>
 <p>${s.awbs.length} parcels · ${s.status} · ${s.preparedBy}</p></div>
 <button class="btn ghost" onclick="${s.status==='COMPLETED'?`viewManifest('${s.id}')`:`adminOpenSession('${s.id}')`}">${s.status==='COMPLETED'?'Manifest':'View'}</button></div>`).join(''):'<div class="list-item"><p>No sessions.</p></div>';
}

function searchAwb(){
 const code=awbSearchInput.value.trim().toUpperCase();
 const found=state.sessions.find(s=>s.awbs.some(a=>a.code===code));
 awbSearchResult.innerHTML=found?`<div class="search-result"><b>${code}</b><br>Loading ID: ${found.id}<br>Courier: ${found.detectedCourier||'-'}<br>Loaded By: ${found.preparedBy}<br>Status: ${found.status}</div>`:`<div class="search-result">No record found.</div>`;
}

function adminOpenSession(id){currentId=id;renderScanner();showView('scannerView');startCamera()}

function renderUsers(){
 userList.innerHTML=users.filter(u=>u.role==='user').map(u=>`
 <div class="list-item"><div><h4>${u.displayName}</h4><p>Username: ${u.username}</p></div>
 <button class="btn ghost" onclick="deleteUser('${u.username}')">Delete</button></div>`).join('')||'<div class="list-item"><p>No users.</p></div>';
}

addUserForm.addEventListener('submit',e=>{
 e.preventDefault();
 const username=newUsername.value.trim();
 if(users.some(u=>u.username===username)){toast('Username already exists');return}
 users.push({username,password:newPassword.value,displayName:newDisplayName.value.trim(),role:'user'});
 persistUsers();e.target.reset();renderUsers();toast('User added');
});
function deleteUser(username){if(confirm('Delete this user?')){users=users.filter(u=>u.username!==username);persistUsers();renderUsers()}}

function renderRules(){
 courierRuleList.innerHTML=courierRules.map((r,i)=>`
 <div class="list-item"><div><h4>${r.courier}</h4><p>Prefixes: ${r.prefixes.join(', ')}</p></div>
 <button class="btn ghost" onclick="editRule(${i})">Edit</button></div>`).join('');
}
function editRule(i){
 const r=courierRules[i];
 const value=prompt(`Prefixes for ${r.courier}, separated by comma`,r.prefixes.join(','));
 if(value!==null){r.prefixes=value.split(',').map(x=>x.trim().toUpperCase()).filter(Boolean);persistRules();renderRules();toast('Rule updated')}
}

function renderUserHome(){
 if(!currentUser||currentUser.role!=='user')return;
 welcomeUser.textContent=`Welcome, ${currentUser.displayName}`;
 const mine=state.sessions.filter(s=>s.preparedBy===currentUser.displayName);
 userOpen.textContent=mine.filter(s=>s.status==='OPEN').length;
 userCompleted.textContent=mine.filter(s=>s.status==='COMPLETED').length;
 userScanned.textContent=mine.reduce((a,s)=>a+s.awbs.length,0);
 userSessionList.innerHTML=mine.length?mine.map(s=>`
 <div class="list-item"><div><h4>${s.id} · ${s.detectedCourier||'Courier not detected'}</h4><p>${s.awbs.length} parcels · ${s.status}</p></div>
 <button class="btn ghost" onclick="${s.status==='COMPLETED'?`viewManifest('${s.id}')`:`resume('${s.id}')`}">${s.status==='COMPLETED'?'Manifest':'Open'}</button></div>`).join(''):'<div class="list-item"><p>No sessions.</p></div>';
}

function continueFromChecklist(){
 const all=[...document.querySelectorAll('.check-item')].every(x=>x.checked);
 if(!all){toast('Please complete all checklist items');return}
 showView('createSession');
}

createForm.addEventListener('submit',e=>{
 e.preventDefault();
 const expected=expectedQty.value?Number(expectedQty.value):null;
 const s={
   id:makeId(),expectedQty:expected,zone:zone.value,preparedBy:currentUser.displayName,username:currentUser.username,
   driverName:driverName.value.trim(),vehicleNo:vehicleNo.value.trim(),shippingNoteNo:shippingNoteNo.value.trim(),
   detectedCourier:null,awbs:[],duplicates:[],wrongCourier:[],status:'OPEN',createdAt:new Date().toISOString(),completedAt:null,
   proofPhoto:null,signature:null
 };
 state.sessions.unshift(s);save();currentId=s.id;e.target.reset();openScanner();
});

function resume(id){currentId=id;openScanner()}
async function openScanner(){showView('scannerView');renderScanner();await startCamera()}

function detectCourier(code){
 const c=code.toUpperCase();
 for(const r of courierRules){
   if(r.prefixes.some(p=>c.startsWith(p)))return r.courier;
 }
 return 'Unknown';
}

function renderScanner(){
 const s=current();if(!s)return;
 sessionId.textContent=s.id;sessionCourier.textContent=s.detectedCourier||'Courier not detected';
 counterDisplay.textContent=s.expectedQty?`${s.awbs.length} / ${s.expectedQty}`:`${s.awbs.length}`;
 missingText.textContent=s.expectedQty?`Remaining ${Math.max(0,s.expectedQty-s.awbs.length)}`:'No expected quantity set';
 latestScans.innerHTML=s.awbs.slice(-5).reverse().map(a=>`<div class="scan-item"><code>${a.code}</code><span>${new Date(a.time).toLocaleTimeString()}</span></div>`).join('')||'<p>No scans yet.</p>';
}

async function startCamera(){
 if(stream)return;
 if(!('BarcodeDetector' in window)){cameraMessage.textContent='Use latest Chrome on Android.';scanAlert.className='alert bad';scanAlert.textContent='Camera scanner not supported';return}
 try{
  detector=new BarcodeDetector({formats:['code_128','code_39','ean_13','ean_8','qr_code','data_matrix','pdf417','itf']});
  stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'},width:{ideal:1920},height:{ideal:1080}}});
  video.srcObject=stream;await video.play();startBtn.textContent='Camera Running';startBtn.disabled=true;cameraMessage.textContent='Aim AWB barcode inside gold frame';timer=setInterval(detectFrame,220);
 }catch(e){cameraMessage.textContent='Please allow camera permission.';scanAlert.className='alert bad';scanAlert.textContent='Cannot open camera'}
}
async function detectFrame(){
 if(!detector||video.readyState<2)return;
 try{
  const codes=await detector.detect(video);if(!codes.length)return;
  const value=String(codes[0].rawValue||'').trim().replace(/\s+/g,'').toUpperCase();const now=Date.now();
  if(!value||(value===lastDetected&&now-lastDetectedAt<2200))return;
  lastDetected=value;lastDetectedAt=now;addAwb(value);
 }catch(e){}
}
function addAwb(code){
 const s=current();if(!s||s.status!=='OPEN')return;

 if(s.awbs.some(a=>a.code===code)){
   const old=s.awbs.find(a=>a.code===code);
   s.duplicates.unshift({code,time:new Date().toISOString()});
   save();renderScanner();scanAlert.className='alert bad';
   scanAlert.textContent=`DUPLICATE: ${code} · First scan ${new Date(old.time).toLocaleTimeString()}`;
   navigator.vibrate?.([220,100,220]);return;
 }

 const detected=detectCourier(code);

 if(!s.detectedCourier){
   s.detectedCourier=detected;
 }else if(detected!=='Unknown' && detected!==s.detectedCourier){
   s.wrongCourier.unshift({code,detected,time:new Date().toISOString()});
   save();renderScanner();scanAlert.className='alert bad';
   scanAlert.textContent=`WRONG COURIER: ${detected} parcel. Expected ${s.detectedCourier}`;
   navigator.vibrate?.([300,100,300]);return;
 }

 s.awbs.push({code,courier:detected,time:new Date().toISOString()});
 save();renderScanner();scanAlert.className='alert ok';
 scanAlert.textContent=`OK: ${code} · ${detected}`;
 navigator.vibrate?.(80);
}
function undoLast(){const s=current();if(!s||!s.awbs.length)return;s.awbs.pop();if(!s.awbs.length)s.detectedCourier=null;save();renderScanner();scanAlert.className='alert neutral';scanAlert.textContent='Last scan removed'}
async function toggleTorch(){if(!stream)return toast('Start camera first');try{const track=stream.getVideoTracks()[0];const caps=track.getCapabilities();if(!caps.torch)return toast('Torch not supported');torchOn=!torchOn;await track.applyConstraints({advanced:[{torch:torchOn}]});torchBtn.textContent=torchOn?'Torch On':'Torch'}catch(e){toast('Torch unavailable')}}
function stopCamera(){if(timer)clearInterval(timer);timer=null;if(stream)stream.getTracks().forEach(t=>t.stop());stream=null;startBtn.disabled=false;startBtn.textContent='Start Camera'}

function requestComplete(){
 const s=current();if(!s||!s.awbs.length){toast('No parcels scanned');return}
 stopCamera();
 summaryContent.innerHTML=`
 <div class="manifest-grid">
 <div class="box"><b>Loading ID</b><br>${s.id}</div>
 <div class="box"><b>Courier</b><br>${s.detectedCourier||'-'}</div>
 <div class="box"><b>Total Scanned</b><br>${s.awbs.length}</div>
 <div class="box"><b>Expected Quantity</b><br>${s.expectedQty||'Not set'}</div>
 <div class="box"><b>Duplicates</b><br>${s.duplicates.length}</div>
 <div class="box"><b>Wrong Courier Attempts</b><br>${s.wrongCourier.length}</div>
 <div class="box"><b>Loaded By</b><br>${s.preparedBy}</div>
 <div class="box"><b>Driver / Vehicle</b><br>${s.driverName||'-'} / ${s.vehicleNo||'-'}</div>
 </div>`;
 proofData='';signatureData='';proofPreview.classList.add('hidden');clearSignature();showView('completeSummary');
}

proofPhoto.addEventListener('change',e=>{
 const file=e.target.files[0];if(!file)return;
 const reader=new FileReader();reader.onload=()=>{proofData=reader.result;proofPreview.src=proofData;proofPreview.classList.remove('hidden')};reader.readAsDataURL(file);
});

const canvas=document.getElementById('signatureCanvas');
const ctx=canvas.getContext('2d');ctx.lineWidth=3;ctx.lineCap='round';ctx.strokeStyle='#0B1F3A';
let drawing=false;
function pos(e){const r=canvas.getBoundingClientRect();const p=e.touches?e.touches[0]:e;return {x:(p.clientX-r.left)*(canvas.width/r.width),y:(p.clientY-r.top)*(canvas.height/r.height)}}
function startDraw(e){drawing=true;const p=pos(e);ctx.beginPath();ctx.moveTo(p.x,p.y);e.preventDefault()}
function draw(e){if(!drawing)return;const p=pos(e);ctx.lineTo(p.x,p.y);ctx.stroke();e.preventDefault()}
function endDraw(){drawing=false}
['mousedown','touchstart'].forEach(ev=>canvas.addEventListener(ev,startDraw));
['mousemove','touchmove'].forEach(ev=>canvas.addEventListener(ev,draw));
['mouseup','mouseleave','touchend'].forEach(ev=>canvas.addEventListener(ev,endDraw));
function clearSignature(){ctx.clearRect(0,0,canvas.width,canvas.height)}
function confirmComplete(){
 const s=current();if(!s)return;
 signatureData=canvas.toDataURL('image/png');
 s.status='COMPLETED';s.completedAt=new Date().toISOString();s.proofPhoto=proofData||null;s.signature=signatureData;
 save();renderManifest();showView('manifestView');
}

function renderManifest(){
 const s=current();if(!s)return;
 manifestPaper.innerHTML=`<h2>GI DIGITAL LOADING MANIFEST</h2><div class="manifest-grid">
 <div class="box"><b>Loading ID</b><br>${s.id}</div><div class="box"><b>Courier</b><br>${s.detectedCourier||'-'}</div>
 <div class="box"><b>Shipping Note</b><br>${s.shippingNoteNo||'-'}</div><div class="box"><b>Zone</b><br>${s.zone}</div>
 <div class="box"><b>Expected Quantity</b><br>${s.expectedQty||'Not set'}</div><div class="box"><b>Total Scanned</b><br>${s.awbs.length}</div>
 <div class="box"><b>Loaded By</b><br>${s.preparedBy}</div><div class="box"><b>Driver / Vehicle</b><br>${s.driverName||'-'} / ${s.vehicleNo||'-'}</div>
 <div class="box"><b>Started</b><br>${new Date(s.createdAt).toLocaleString()}</div><div class="box"><b>Completed</b><br>${new Date(s.completedAt).toLocaleString()}</div>
 </div>
 ${s.proofPhoto?`<h3>Photo Proof</h3><img class="proof-preview" src="${s.proofPhoto}">`:''}
 ${s.signature?`<h3>Courier Signature</h3><img class="proof-preview" src="${s.signature}">`:''}
 <table class="manifest-table"><thead><tr><th>No.</th><th>AWB</th><th>Courier Detected</th><th>Scan Time</th></tr></thead><tbody>${s.awbs.map((a,i)=>`<tr><td>${i+1}</td><td>${a.code}</td><td>${a.courier}</td><td>${new Date(a.time).toLocaleString()}</td></tr>`).join('')}</tbody></table>`;
}
function viewManifest(id){currentId=id;renderManifest();showView('manifestView')}
function backFromManifest(){if(currentUser?.role==='admin')showView('adminDashboard');else showView('userHome')}

function exportCurrentCSV(){const s=current();const rows=[['Loading ID','Courier','Zone','Expected','Scanned','Loaded By','Driver','Vehicle'],[s.id,s.detectedCourier,s.zone,s.expectedQty||'',s.awbs.length,s.preparedBy,s.driverName,s.vehicleNo],[],['No','AWB','Courier Detected','Scan Time']];s.awbs.forEach((a,i)=>rows.push([i+1,a.code,a.courier,a.time]));downloadCSV(`GI_Manifest_${s.id}.csv`,rows)}
function exportAllCSV(){const rows=[['Loading ID','Courier','Zone','Expected','Scanned','Status','Loaded By','Created','Completed']];state.sessions.forEach(s=>rows.push([s.id,s.detectedCourier||'',s.zone,s.expectedQty||'',s.awbs.length,s.status,s.preparedBy,s.createdAt,s.completedAt||'']));downloadCSV('GI_All_Loading_Sessions.csv',rows)}
function downloadCSV(name,rows){const csv=rows.map(r=>r.map(v=>`"${String(v??'').replaceAll('"','""')}"`).join(',')).join('\n');const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([csv],{type:'text/csv'}));a.download=name;a.click();URL.revokeObjectURL(a.href)}

persistUsers();persistRules();renderAll();
