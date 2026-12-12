const $ = (selector) => document.querySelector(selector);
const loginView = $("#loginView"), appView = $("#appView"), toast = $("#toast");
const historyItems = [];
let grantedThisSession = 0, keyInputCount = 1, loadedUniverse = "";

function notify(message) {
  toast.textContent = message; toast.classList.add("show");
  window.setTimeout(() => toast.classList.remove("show"), 2800);
}
async function api(url, options = {}) {
  const response = await fetch(url, {...options, headers: {"Content-Type":"application/json", ...(options.headers||{})}});
  const data = await response.json().catch(()=>({}));
  if (!response.ok) throw new Error(data.error || `Request failed (${response.status})`);
  return data;
}
function showApp(){loginView.classList.add("hidden");appView.classList.remove("hidden");checkStatus();}
function showLogin(){appView.classList.add("hidden");loginView.classList.remove("hidden");}
async function checkStatus(){
  try {const s=await api("/api/status");$("#apiStatus").textContent=s.apiKeyConfigured?"Ready for per-experience keys":"Add experience keys";$("#apiStatus").style.color="#b5d2a7";}
  catch{showLogin();}
}
function openPanel(name){
  ["overview","permissions","activity"].forEach(id=>$(`#${id}Panel`).classList.toggle("hidden",id!==name));
  document.querySelectorAll(".nav-item[data-panel]").forEach(b=>b.classList.toggle("active",b.dataset.panel===name));
  $("#crumb").textContent=name.toUpperCase();window.scrollTo({top:0,behavior:"smooth"});
}
document.querySelectorAll("[data-panel]").forEach(b=>b.addEventListener("click",()=>openPanel(b.dataset.panel)));
document.querySelectorAll("[data-go]").forEach(b=>b.addEventListener("click",()=>openPanel(b.dataset.go)));
$("#loginForm").addEventListener("submit",async e=>{
  e.preventDefault();$("#loginError").textContent="";
  try{await api("/api/login",{method:"POST",body:JSON.stringify({password:$("#password").value})});$("#password").value="";showApp();}
  catch(err){$("#loginError").textContent=err.message;}
});
$("#logoutBtn").addEventListener("click",async()=>{try{await api("/api/logout",{method:"POST",body:"{}"});}catch{}showLogin();notify("Signed out.");});

function renderKeyInputs(count, existing=[]){
  keyInputCount=Math.max(1,Math.min(5,count));
  $("#keySlots").innerHTML=Array.from({length:keyInputCount},(_,i)=>`
    <div class="field"><label for="apiKey${i+1}">API key ${i+1}${existing[i]?.configured?" · saved":""}</label>
    <input id="apiKey${i+1}" type="password" autocomplete="new-password" placeholder="${existing[i]?.configured?"Saved key — leave blank to keep":"Paste Roblox Open Cloud API key"}"></div>`).join("");
  $("#keyCount").textContent=`${keyInputCount} / 5 INPUTS`;
}
function setKeyCount(count){
  if(count<1||count>5)return;
  const old=Array.from({length:keyInputCount},(_,i)=>$(`#apiKey${i+1}`)?.value||"");
  renderKeyInputs(count);
  old.slice(0,count).forEach((v,i)=>{if($(`#apiKey${i+1}`))$(`#apiKey${i+1}`).value=v;});
}
function parseAssetIds(value){return value.split(/[,\s]+/).map(v=>v.trim()).filter(Boolean);}
async function loadKeys(){
  const universeId=$("#universeId").value.trim();
  if(!/^[1-9]\d{0,19}$/.test(universeId)){loadedUniverse="";$("#keyStatus").textContent="Enter a valid Universe ID first.";return;}
  try{
    const data=await api(`/api/keys?universeId=${encodeURIComponent(universeId)}`);
    loadedUniverse=universeId;
    renderKeyInputs(Math.max(1,data.count),data.keys);
    $("#keyCount").textContent=`${data.count} / 5 SAVED`;
    $("#keyStatus").textContent=data.count?`${data.count} encrypted key(s) saved for this experience.`:"No keys saved for this experience yet.";
  }catch(err){$("#keyStatus").textContent=err.message;}
}
$("#universeId").addEventListener("change",loadKeys);
$("#universeId").addEventListener("blur",()=>{if($("#universeId").value.trim()!==loadedUniverse)loadKeys();});
$("#addKeyBtn").addEventListener("click",()=>{
  if(keyInputCount>=5){notify("Maximum of five API keys per experience.");return;}
  setKeyCount(keyInputCount+1);
});
$("#saveKeysBtn").addEventListener("click",async()=>{
  const universeId=$("#universeId").value.trim();
  if(!/^[1-9]\d{0,19}$/.test(universeId)){notify("Enter a valid Universe ID first.");return;}
  const apiKeys=Array.from({length:keyInputCount},(_,i)=>$(`#apiKey${i+1}`)?.value.trim()||"");
  if(!apiKeys.some(Boolean)){notify("Enter at least one new API key.");return;}
  const btn=$("#saveKeysBtn");btn.disabled=true;$("#keyStatus").textContent="Encrypting and saving keys…";
  try{
    const data=await api("/api/keys",{method:"PUT",body:JSON.stringify({universeId,apiKeys})});
    loadedUniverse=universeId;renderKeyInputs(Math.max(1,data.count),data.keys);
    $("#keyCount").textContent=`${data.count} / 5 SAVED`;
    $("#keyStatus").textContent=`Saved ${data.count} encrypted key(s) for Universe ${universeId}.`;
    notify("Experience API keys saved securely.");
  }catch(err){$("#keyStatus").textContent=err.message;notify(err.message);}
  finally{btn.disabled=false;}
});
function renderActivity(){
  const body=$("#activityRows");
  body.innerHTML=historyItems.length?historyItems.map(x=>`<tr><td>${x.time}</td><td>${x.universe}</td><td>${x.requested}</td><td>${x.granted}</td><td>${x.failed}</td></tr>`).join(""):'<tr><td colspan="5" class="empty">No activity yet.</td></tr>';
}
function escapeHtml(v){return String(v).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
function renderResult(data){
  $("#resultCard").classList.remove("hidden");$("#resultTitle").textContent=data.ok?"Permission run completed":"Permission run finished with issues";
  $("#resultBadge").textContent=data.ok?"ALL SUCCEEDED":"REVIEW ERRORS";$("#resultBadge").classList.toggle("bad",!data.ok);
  $("#requestedCount").textContent=data.requested;$("#grantedCount").textContent=data.granted;$("#failedCount").textContent=data.failed;
  const errors=data.results?.errors||[];
  $("#errorList").innerHTML=errors.length?errors.map(x=>`<div class="error-row"><b>Asset ${escapeHtml(x.assetId)} · ${escapeHtml(x.code)}</b><small>${escapeHtml(x.message)}</small></div>`).join(""):'<p class="muted">No errors returned by Roblox.</p>';
}
$("#grantForm").addEventListener("submit",async e=>{
  e.preventDefault();const universeId=$("#universeId").value.trim(),assetIds=parseAssetIds($("#assetIds").value);
  const btn=$("#grantBtn");btn.disabled=true;btn.textContent="Sending requests…";$("#grantStatus").textContent="Using the saved API key pool…";$("#resultCard").classList.add("hidden");
  try{
    const data=await api("/api/permissions/grant",{method:"POST",body:JSON.stringify({universeId,assetIds,grantDependencies:$("#grantDependencies").checked})});
    renderResult(data);grantedThisSession+=data.granted||0;$("#sessionGranted").textContent=grantedThisSession;
    historyItems.unshift({time:new Date().toLocaleTimeString(),universe:data.universeId,requested:data.requested,granted:data.granted,failed:data.failed});renderActivity();
    $("#grantStatus").textContent=`Completed using ${data.keysUsed} API key(s).`;notify(`Finished: ${data.granted} granted, ${data.failed} failed.`);
  }catch(err){$("#grantStatus").textContent=err.message;notify(err.message);}
  finally{btn.disabled=false;btn.innerHTML='Grant permissions <span>↗</span>';}
});
(async()=>{try{await api("/api/status");showApp();}catch{showLogin();}})();
