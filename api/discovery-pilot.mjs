import {readPilot,statusPilot,updatePilot} from "./discovery-pilot-core.mjs";
import {mobileSessionHash} from "../lib/mobile-session-cookie.mjs";
const headers={"Content-Type":"application/json; charset=utf-8","Cache-Control":"private, no-store","Referrer-Policy":"no-referrer","X-Robots-Tag":"noindex, nofollow"};
const json=(body,status=200)=>new Response(JSON.stringify(body),{status,headers});
export default {async fetch(request){
 if(request.method!=="POST")return json({error:"Method not allowed."},405);
 const origin=request.headers.get("origin"),url=new URL(request.url);
 if(origin!==url.origin)return json({error:"Origin verification failed."},403);
 if(!request.headers.get("content-type")?.startsWith("application/json"))return json({error:"JSON required."},415);
 const token=(request.headers.get("authorization")||"").match(/^Bearer ([A-Za-z0-9_-]{43})$/)?.[1];
 if(!token)return json({error:"Invalid or expired pilot invitation."},401);
 try{const raw=await request.text();if(raw.length>310000)return json({error:"Request too large."},413);const b=JSON.parse(raw);if(!b||typeof b!=="object"||Array.isArray(b))return json({error:"Invalid request."},400);if(raw.length>30000&&b.action!=="concierge-photo-upload")return json({error:"Request too large."},413);const sessionHash=mobileSessionHash(request);return json(b.action==="read"?await readPilot(token,sessionHash):b.action==="status"?await statusPilot(token,sessionHash):await updatePilot(token,b,sessionHash));}
 catch(e){return json({error:e.status?e.message:"Discovery is temporarily unavailable. Please refresh."},e.status||502)}
}};

