import "dotenv/config";
import express from "express";
import helmet from "helmet";
import rateLimit from "express-rate-limit";
import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const app=express(), root=path.dirname(fileURLToPath(import.meta.url));
const PORT=Number(process.env.PORT||3000);
const ADMIN_PASSWORD=process.env.ADMIN_PASSWORD||"ItzRealBitzy2000!";
const SESSION_SECRET=process.env.SESSION_SECRET||"";
const KEY_ENCRYPTION_SECRET=process.env.KEY_ENCRYPTION_SECRET||"";
const KEY_STORE_PATH=process.env.KEY_STORE_PATH||path.join(root,"keys.enc");
const COOKIE_SECURE=process.env.COOKIE_SECURE==="true";
const COOKIE="be_session";
const PERMISSIONS_URL="https://apis.roblox.com/asset-permissions-api/v1/assets/permissions";

if(!ADMIN_PASSWORD||SESSION_SECRET.length<32||KEY_ENCRYPTION_SECRET.length<32){
  console.error("Set ADMIN_PASSWORD, SESSION_SECRET, and KEY_ENCRYPTION_SECRET (each secret at least 32 characters) in .env.");
  process.exit(1);
}
app.disable("x-powered-by");
app.use(helmet({contentSecurityPolicy:{directives:{
  defaultSrc:["'self'"],scriptSrc:["'self'"],styleSrc:["'self'","https://fonts.googleapis.com"],
  fontSrc:["'self'","https://fonts.gstatic.com","data:"],imgSrc:["'self'","data:","https:"],
  connectSrc:["'self'"],objectSrc:["'none'"],frameAncestors:["'none'"]
}}}));
app.use(express.json({limit:"2mb"}));

const safeEqual=(a,b)=>{const x=Buffer.from(String(a)),y=Buffer.from(String(b));return x.length===y.length&&crypto.timingSafeEqual(x,y);};
const sign=v=>crypto.createHmac("sha256",SESSION_SECRET).update(v).digest("base64url");
function sessionToken(){const payload=Buffer.from(JSON.stringify({exp:Date.now()+12*60*60*1000})).toString("base64url");return `${payload}.${sign(payload)}`;}
function authenticated(req){
  const entry=(req.headers.cookie||"").split(";").map(v=>v.trim()).find(v=>v.startsWith(`${COOKIE}=`));if(!entry)return false;
  const [payload,signature]=decodeURIComponent(entry.slice(COOKIE.length+1)).split(".");
  if(!payload||!signature||!safeEqual(signature,sign(payload)))return false;
  try{return JSON.parse(Buffer.from(payload,"base64url").toString()).exp>Date.now();}catch{return false;}
}
function requireAuth(req,res,next){if(!authenticated(req))return res.status(401).json({error:"Sign in to continue."});next();}
const loginLimiter=rateLimit({windowMs:15*60*1000,limit:8,standardHeaders:"draft-7",legacyHeaders:false,message:{error:"Too many sign-in attempts. Try again later."}});
app.post("/api/login",loginLimiter,(req,res)=>{
  if(typeof req.body?.password!=="string"||!safeEqual(req.body.password,ADMIN_PASSWORD))return res.status(401).json({error:"Incorrect password."});
  res.setHeader("Set-Cookie",[`${COOKIE}=${encodeURIComponent(sessionToken())}`,"HttpOnly","Path=/","SameSite=Strict","Max-Age=43200",...(COOKIE_SECURE?["Secure"]:[])].join("; "));
  res.json({ok:true});
});
app.post("/api/logout",requireAuth,(_req,res)=>{
  res.setHeader("Set-Cookie",[`${COOKIE}=`,"HttpOnly","Path=/","SameSite=Strict","Max-Age=0",...(COOKIE_SECURE?["Secure"]:[])].join("; "));res.json({ok:true});
});
app.get("/api/status",requireAuth,(_req,res)=>res.json({ok:true,apiKeyConfigured:true,session:"authenticated"}));

const encryptionKey=crypto.createHash("sha256").update(KEY_ENCRYPTION_SECRET).digest();
async function readVault(){
  try{
    const packed=JSON.parse(await fs.readFile(KEY_STORE_PATH,"utf8"));
    const decipher=crypto.createDecipheriv("aes-256-gcm",encryptionKey,Buffer.from(packed.iv,"base64"));
    decipher.setAuthTag(Buffer.from(packed.tag,"base64"));
    const clear=Buffer.concat([decipher.update(Buffer.from(packed.data,"base64")),decipher.final()]);
    const value=JSON.parse(clear.toString("utf8"));
    return value&&typeof value==="object"?value:{};
  }catch(error){if(error.code==="ENOENT")return{};throw new Error("Could not decrypt the API key vault. Check KEY_ENCRYPTION_SECRET and persistent storage.");}
}
async function writeVault(value){
  const iv=crypto.randomBytes(12),cipher=crypto.createCipheriv("aes-256-gcm",encryptionKey,iv);
  const encrypted=Buffer.concat([cipher.update(JSON.stringify(value),"utf8"),cipher.final()]);
  const packed=JSON.stringify({iv:iv.toString("base64"),tag:cipher.getAuthTag().toString("base64"),data:encrypted.toString("base64")});
  await fs.mkdir(path.dirname(KEY_STORE_PATH),{recursive:true});
  const temp=`${KEY_STORE_PATH}.${crypto.randomUUID()}.tmp`;
  await fs.writeFile(temp,packed,{mode:0o600});
  await fs.rename(temp,KEY_STORE_PATH);
}
function validUniverse(value){const id=String(value||"").trim();if(!/^[1-9]\d{0,19}$/.test(id))throw new Error("Enter a valid Roblox Universe ID.");return id;}
function publicKeyList(keys){return keys.map((_,i)=>({configured:true,index:i+1}));}
app.get("/api/keys",requireAuth,async(req,res)=>{
  try{const universeId=validUniverse(req.query.universeId);const vault=await readVault();const keys=vault[universeId]||[];res.json({universeId,count:keys.length,keys:publicKeyList(keys)});}
  catch(e){res.status(400).json({error:e.message});}
});
app.put("/api/keys",requireAuth,async(req,res)=>{
  try{
    const universeId=validUniverse(req.body?.universeId),incoming=req.body?.apiKeys;
    if(!Array.isArray(incoming)||incoming.length>5)return res.status(400).json({error:"Provide up to five API key slots."});
    const vault=await readVault(),old=vault[universeId]||[];
    const next=[];
    for(let i=0;i<Math.max(old.length,incoming.length);i++){
      const value=typeof incoming[i]==="string"?incoming[i].trim():"";
      if(value)next.push(value);
      else if(old[i])next.push(old[i]);
    }
    if(next.length>5)return res.status(400).json({error:"An experience can have at most five API keys."});
    if(!next.length)return res.status(400).json({error:"Add at least one API key."});
    vault[universeId]=next;await writeVault(vault);
    res.json({ok:true,universeId,count:next.length,keys:publicKeyList(next)});
  }catch(e){res.status(400).json({error:e.message});}
});

function validateIds(input){
  if(!Array.isArray(input)||!input.length)throw new Error("Add at least one asset ID.");
  if(input.length>5000)throw new Error("A run can contain at most 5,000 asset IDs.");
  const ids=input.map(v=>String(v).trim());
  if(ids.some(v=>!/^[1-9]\d{0,19}$/.test(v)))throw new Error("Asset IDs must be positive whole numbers.");
  return [...new Set(ids)];
}
const pause=ms=>new Promise(r=>setTimeout(r,ms));
async function requestGrant(apiKey,universeId,assetIds,grantDependencies){
  const response=await fetch(PERMISSIONS_URL,{method:"PATCH",headers:{"x-api-key":apiKey,"Content-Type":"application/json"},
    body:JSON.stringify({subjectType:"Universe",subjectId:universeId,action:"Use",requests:assetIds.map(assetId=>({assetId:Number(assetId),grantToDependencies:grantDependencies}))})});
  const raw=await response.text();let data={};try{data=raw?JSON.parse(raw):{};}catch{data={message:raw};}
  return {response,data};
}
app.post("/api/permissions/grant",requireAuth,async(req,res)=>{
  let universeId,ids;
  try{universeId=validUniverse(req.body?.universeId);ids=validateIds(req.body?.assetIds);}
  catch(e){return res.status(400).json({error:e.message});}
  let vault;
  try{vault=await readVault();}catch(e){return res.status(500).json({error:e.message});}
  const keys=vault[universeId]||[];
  if(!keys.length)return res.status(400).json({error:"No API keys saved for this Universe ID. Add one or more in the API key vault."});
  const grantDependencies=req.body?.grantDependencies===true;
  const granted=[],errors=[];
  // Small batches rotate across all saved keys. If one key is rejected, try the
  // remaining keys for that batch so a key with the right scope can still succeed.
  const chunks=[];for(let i=0;i<ids.length;i+=10)chunks.push(ids.slice(i,i+10));
  for(let chunkIndex=0;chunkIndex<chunks.length;chunkIndex++){
    const batch=chunks[chunkIndex],pending=[...batch];let lastErrors=[];
    for(let attempt=0;attempt<keys.length&&pending.length;attempt++){
      const keyIndex=(chunkIndex+attempt)%keys.length;
      try{
        const {response,data}=await requestGrant(keys[keyIndex],universeId,pending,grantDependencies);
        if(!response.ok){
          lastErrors=pending.map(assetId=>({assetId,code:`HTTP_${response.status}`,message:data?.message||data?.error?.message||`Roblox API returned HTTP ${response.status}.`}));
          if(response.status!==401&&response.status!==403)break;
          continue;
        }
        const success=(data.successAssetIds||[]).map(String),apiErrors=data.errors||[];
        granted.push(...success);
        const reported=new Map(apiErrors.map(x=>[String(x.assetId),{assetId:String(x.assetId),code:x.code||"UNKNOWN",message:x.message||"Roblox rejected this asset."}]));
        const succeeded=new Set(success);
        const stillPending=pending.filter(id=>!succeeded.has(id));
        lastErrors=stillPending.map(id=>reported.get(id)||({assetId:id,code:"NO_RESULT",message:"No result was returned for this asset."}));
        pending.splice(0,pending.length,...stillPending);
      }catch(e){lastErrors=pending.map(assetId=>({assetId,code:"NETWORK_ERROR",message:e.message||"Network request failed."}));}
      if(pending.length&&attempt<keys.length-1)await pause(350);
    }
    errors.push(...lastErrors.filter(e=>!granted.includes(String(e.assetId))));
    if(chunkIndex<chunks.length-1)await pause(350);
  }
  const uniqueGranted=[...new Set(granted)];
  const uniqueErrors=[...new Map(errors.filter(e=>!uniqueGranted.includes(String(e.assetId))).map(e=>[String(e.assetId),e])).values()];
  res.json({ok:uniqueErrors.length===0,universeId,requested:ids.length,granted:uniqueGranted.length,failed:uniqueErrors.length,keysUsed:keys.length,grantDependencies,results:{successAssetIds:uniqueGranted,errors:uniqueErrors}});
});

app.use(express.static(root,{extensions:["html"],maxAge:"1h",index:"index.html"}));
app.get("*",(_req,res)=>res.sendFile(path.join(root,"index.html")));
app.listen(PORT,()=>console.log(`Bronze Empire console running on port ${PORT}`));
