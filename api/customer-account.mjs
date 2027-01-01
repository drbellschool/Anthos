// Explicitly isolated, invite-only account pilot. No production config fallback,
// no customer-directory matching, no SMS/pilot keys and no privileged DB key.
const LAB="https://ktkjyrgooylksyhfajyj.supabase.co";
const COOKIE="__Host-anthos-account";
const VERSION="phase1-private-pilot-v1";
const ACTIONS=new Set(["status","profile","create-invite","review-invite","accept-invite","reject-invite","revoke-invite","unlink"]);
const JOURNEY_ACTIONS=new Set(["journey-status","journey-pause","journey-resume","journey-approve-history","journey-withdraw-history"]);
const headers={"Content-Type":"application/json; charset=utf-8","Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff","Referrer-Policy":"no-referrer","X-Robots-Tag":"noindex, nofollow"};
const response=(body,status=200,extra={})=>new Response(JSON.stringify(body),{status,headers:{...headers,...extra}});
const emailOf=value=>typeof value==="string"?value.trim().toLowerCase():"";
const validEmail=e=>e.length<=254&&/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(e);
const tokenOf=value=>typeof value==="string"&&/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(value)&&value.length<=3500?value:null;
const deleteCookie=COOKIE+"=; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=0";
function sessionCookie(token,expires){
 const age=Math.min(3600,Math.floor(Number(expires)));
 if(!tokenOf(token)||!Number.isFinite(age)||age<1)throw Error("Invalid provider session");
 return COOKIE+"="+token+"; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age="+age;
}
function readCookie(req){
 const matches=(req.headers.get("cookie")||"").split(";").map(s=>s.trim()).filter(s=>s.startsWith(COOKIE+"="));
 return matches.length===1?tokenOf(matches[0].slice(COOKIE.length+1)):null;
}
export function accountConfig(env){
 const mail=new Set((env.ANTHOS_ACCOUNT_PILOT_EMAILS||"").split(",").map(emailOf).filter(validEmail));
 const url=(env.ANTHOS_ACCOUNT_SUPABASE_URL||"").trim().replace(/\/$/,"");
 const key=(env.ANTHOS_ACCOUNT_SUPABASE_PUBLISHABLE_KEY||"").trim();
 // Only the existing isolated Quality Lab and Vercel Preview environment.
 // Changing this boundary for production requires a separately reviewed release.
 return env.VERCEL_ENV==="preview"&&env.ANTHOS_ACCOUNT_PILOT_ENABLED==="true"&&url===LAB&&/^sb_publishable_[A-Za-z0-9_-]+$/.test(key)&&mail.size>0
  ?{url,key,mail}:null;
}
async function provider(config,path,body,token,fetcher){
 return fetcher(config.url+path,{method:"POST",headers:{apikey:config.key,"Content-Type":"application/json",
  ...(token?{Authorization:"Bearer "+token}:{})},body:JSON.stringify(body),cache:"no-store",redirect:"error",signal:AbortSignal.timeout(9000)});
}
async function rpc(config,action,payload,token,fetcher){
 const r=await provider(config,JOURNEY_ACTIONS.has(action)?"/rest/v1/rpc/anthos_customer_journey_action":"/rest/v1/rpc/anthos_customer_account_action",{p_action:action,p_payload:payload},token,fetcher);
 const b=await r.json().catch(()=>null);
 if(r.ok&&b?.ok===true)return {body:b,status:200};
 if(r.status===401||r.status===403||b?.code==="42501")return {body:{error:"Sign in with your approved account."},status:401};
 if(b?.code==="22023"||b?.code==="23505")return {body:{error:"That account action is unavailable. Check your invitation or current account status."},status:409};
 return {body:{error:"The private account service is temporarily unavailable."},status:503};
}
function payloadFor(action,body){
 const str=(k,max)=>typeof body[k]==="string"&&body[k].length<=max?body[k]:"";
 if(action==="profile")return {displayName:str("displayName",80),adult:body.adult===true,married:body.married===true,consent:body.consent===true,consentVersion:body.consentVersion===VERSION?VERSION:""};
 if(action==="create-invite")return {email:emailOf(str("email",254)),confirm:body.confirm===true};
 if(["review-invite","accept-invite","reject-invite"].includes(action))return {token:str("token",64),confirm:body.confirm===true};
 if(action==="unlink")return {confirm:body.confirm===true};
 if(action==="journey-pause"||action==="journey-resume")return {monthKey:str("monthKey",10),commandId:str("commandId",36),expectedRevision:Number.isSafeInteger(body.expectedRevision)&&body.expectedRevision>=0?body.expectedRevision:null};
 if(action==="journey-approve-history"||action==="journey-withdraw-history")return {confirm:body.confirm===true,expectedHistoryRevision:Number.isSafeInteger(body.expectedHistoryRevision)&&body.expectedHistoryRevision>=0?body.expectedHistoryRevision:null};
 return {};
}
export function createAccountHandler(env=process.env,fetcher=fetch){
 return async req=>{
  if(req.method!=="POST")return response({error:"Use the private account form."},405);
  if(req.headers.get("origin")!==new URL(req.url).origin)return response({error:"Cross-origin requests are blocked."},403);
  if(!(req.headers.get("content-type")||"").toLowerCase().startsWith("application/json"))return response({error:"JSON required."},400);
  if(Number(req.headers.get("content-length")||0)>4000)return response({error:"Request too large."},413);
  let body;try{const raw=await req.text();if(raw.length>4000)return response({error:"Request too large."},413);body=JSON.parse(raw);if(!body||typeof body!=="object"||Array.isArray(body))throw Error()}catch{return response({error:"Invalid account request."},400)}
  const config=accountConfig(env);
  if(!config)return response({error:"Private account pilot is not enabled.",available:false},503,body.action==="sign-out"?{"Set-Cookie":deleteCookie}:{});
  const action=body.action;
  try{
   if(action==="request-code"){
    const email=emailOf(body.email);
    if(validEmail(email)&&config.mail.has(email)){
     // Provider rate limits apply; the user explicitly requests a sign-in code.
     const r=await provider(config,"/auth/v1/otp",{email,create_user:true},null,fetcher);
     if(r.status===429)return response({error:"Please wait before requesting another code."},429);
     if(!r.ok)return response({error:"The sign-in service is temporarily unavailable."},503);
    }
    // Never disclose enrolment/allowlist status.
    return response({ok:true,message:"If this is your approved email, check your inbox for your sign-in code."});
   }
   if(action==="confirm-code"){
    const email=emailOf(body.email),code=body.code;
    if(!validEmail(email)||!config.mail.has(email)||typeof code!=="string"||!/^\d{6}$/.test(code))return response({error:"Invalid or expired sign-in code."},401);
    const r=await provider(config,"/auth/v1/verify",{email,token:code,type:"email"},null,fetcher);
    const b=await r.json().catch(()=>null);const token=tokenOf(b?.access_token);
    if(!r.ok||!token)return response({error:"Invalid or expired sign-in code."},401);
    // The actual database RPC checks verified email, current session, non-anonymous
    // identity and DB allowlist. Do not issue a browser cookie if any check fails.
    const state=await rpc(config,"status",{},token,fetcher);
    if(state.status!==200)return response(state.body,state.status);
    return response({ok:true,account:state.body},200,{"Set-Cookie":sessionCookie(token,b.expires_in)});
   }
   const token=readCookie(req);
   if(action==="sign-out"){
    if(token){
     const r=await provider(config,"/auth/v1/logout?scope=local",{},token,fetcher);
     if(!r.ok&&r.status!==401)return response({error:"Signed out on this device; server revocation was not confirmed."},503,{"Set-Cookie":deleteCookie});
    }
    return response({ok:true},200,{"Set-Cookie":deleteCookie});
   }
   if(!ACTIONS.has(action)&&!JOURNEY_ACTIONS.has(action))return response({error:"Unknown account action."},400);
   if(!token)return response({error:"Sign in with your approved account."},401);
   const result=await rpc(config,action,payloadFor(action,body),token,fetcher);
   return response(result.body,result.status,result.status===401?{"Set-Cookie":deleteCookie}:{});
  }catch{
   return response({error:"The private account service is temporarily unavailable."},503,action==="sign-out"?{"Set-Cookie":deleteCookie}:{});
  }
 };
}
export default {fetch:createAccountHandler()};
