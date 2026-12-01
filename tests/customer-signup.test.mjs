import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createSignupLink,createOpenSignupLink,previewSignup,submitSignup} from "../api/customer-signup.mjs";
import signupApi from "../api/signup.mjs";
const id="85a6498d-a3c0-45fa-98dc-fba73accd9d7";
const prev=process.env.SUPABASE_SECRET_KEY,oldFetch=globalThis.fetch;
const prevSigning=process.env.THREEFOLD_SESSION_SECRET,prevSms=process.env.TELNYX_REGISTRATION_ENABLED;
process.env.THREEFOLD_SESSION_SECRET="synthetic-signing-fixture-not-for-production-0123456789";
process.env.TELNYX_REGISTRATION_ENABLED="false";
function verifyFixture(url,init){
 if(!String(url).endsWith("/rpc/anthos_phone_verification_begin"))return null;
 assert.equal(init.method,"POST");const body=JSON.parse(init.body);
 assert.match(body.p_token_hash,/^[a-f0-9]{64}$/);assert.match(body.p_code_hash,/^[a-f0-9]{64}$/);
 assert.ok(body.p_customer_id);assert.match(body.p_phone,/^\+1\d{10}$/);
 return new Response(JSON.stringify({ok:true}),{status:200});
}
test.after(()=>{
 globalThis.fetch=oldFetch;
 for(const [k,v] of [["THREEFOLD_SESSION_SECRET",prevSigning],["TELNYX_REGISTRATION_ENABLED",prevSms]]){if(v===undefined)delete process.env[k];else process.env[k]=v;}
 if(prev===undefined)delete process.env.SUPABASE_SECRET_KEY;
 else process.env.SUPABASE_SECRET_KEY=prev;
});
function mock(){
 process.env.SUPABASE_SECRET_KEY="sb_secret_test_no_real_data";
 let saved={id,email:"sample@example.test",display_name:"Sample Participant",
  phone_e164:null,email_opt_in_at:null,record_status:"pending",signup_token_hash:null,signup_token_consumed_at:null,signup_token_expires_at:null};
 const requests=[];
 globalThis.fetch=async(url,init)=>{
   const verification=verifyFixture(url,init);if(verification)return verification;
   if(String(url).includes("anthos_signup_invitations"))return new Response("[]",{status:200});
   assert.match(String(url),/supabase.co\/rest\/v1\/anthos_customer_directory/);
   assert.equal(init.headers.apikey,"sb_secret_test_no_real_data");
   const u=new URL(url);requests.push({method:init.method,query:u.searchParams,body:init.body?JSON.parse(init.body):null});
   if(init.method==="GET"){
     if(u.searchParams.has("signup_token_hash")&&(saved.signup_token_hash!==u.searchParams.get("signup_token_hash").slice(3)||saved.signup_token_consumed_at))return new Response("[]",{status:200});
     return new Response(JSON.stringify([saved]),{status:200});
   }
   const payload=JSON.parse(init.body);
   if(u.searchParams.has("signup_token_hash") &&
     (saved.signup_token_hash!==u.searchParams.get("signup_token_hash").slice(3)||saved.signup_token_consumed_at))
     return new Response("[]",{status:200});
   saved={...saved,...payload};
   return new Response(JSON.stringify([saved]),{status:200});
 };
 return {get saved(){return saved},requests};
}
const data={birthDate:"1990-04-20",weddingDate:"2010-05-12",postalCode:"75501",
 holidays:["valentines","christmas"],holidaysReviewed:true,phone:"(903) 555-1234",
 spouseFirstName:"Alex",spouseLastName:"Partner",spousePhone:"+19035555678",
 confirmPhone:true,smsConsent:true,adultAgreement:true,marriageAgreement:true,privacyAgreement:true};
test("Secure 72-hour single-use links are generated, hashed at rest and do not send messages",async()=>{
 const m=mock();
 const invite=await createSignupLink({id});
 assert.match(invite.link,/https:\/\/anthos\.love\/signup\/#t=[A-Za-z0-9_-]{16}$/);
 assert.equal(invite.sent,false);
 const token=invite.link.split("#t=")[1];
 assert.equal(m.saved.signup_token_hash.length,64);
 assert.notEqual(m.saved.signup_token_hash,token);
 assert.equal(m.requests.length,2);
 assert.ok(m.requests.every(q=>q.method==="GET"||q.method==="PATCH"));
 assert.ok(Date.parse(invite.expiresAt)>Date.now());
 const preview=await previewSignup(token);
 assert.equal(preview.email,"sample@example.test");
 assert.equal(preview.phone,"");
 const result=await submitSignup({action:"submit",token,...data});
 assert.equal(result.questionnaireComplete,true);assert.equal(result.phoneVerification.required,true);assert.equal(result.phoneVerification.sent,false);assert.match(result.phoneVerification.token,/^[A-Za-z0-9_-]{43}$/);
 assert.equal(result.smsConsent,"recorded_unverified");
 assert.equal(result.emailConsent,undefined);
 assert.equal(m.saved.phone_e164,"+19035551234");
 assert.equal(m.saved.birthday_month_day,"04-20");
 assert.equal(m.saved.birth_date,"1990-04-20");
 assert.equal(m.saved.spouse_first_name,"Alex");
 assert.equal(m.saved.spouse_last_name,"Partner");
 assert.equal(m.saved.wedding_date,"2010-05-12");
 assert.equal(m.saved.sms_disclosure_version,"anthos-sms-2026-11-v1");
 assert.equal(m.saved.signup_token_hash,null);
 await assert.rejects(()=>previewSignup(token),/expired or already been used/);
});
test("No marketing email opt-in is inferred and SMS opt-in remains optional",async()=>{
 const m=mock(),link=await createSignupLink({id}),token=link.link.split("#t=")[1];
 const res=await submitSignup({...data,token,smsConsent:false});
 assert.equal(res.smsConsent,"declined");assert.equal(m.saved.sms_consent_at,null);
 assert.equal(m.saved.email_opt_in_at,null);assert.equal(m.saved.phone_e164,"+19035551234");
});
test("Minor, malformed dates, unconfirmed phone and invalid holiday choices are rejected before storage",async()=>{
 const m=mock(),link=await createSignupLink({id}),token=link.link.split("#t=")[1];
 const count=()=>m.requests.filter(x=>x.method==="PATCH"&&x.query.has("signup_token_hash")).length;
 await assert.rejects(()=>submitSignup({...data,token,birthDate:"2015-04-20"}),/adult/);
 await assert.rejects(()=>submitSignup({...data,token,weddingDate:"2020-02-30"}),/valid/);
 await assert.rejects(()=>submitSignup({...data,token,confirmPhone:false}),/Confirm/);
 await assert.rejects(()=>submitSignup({...data,token,holidays:["none","christmas"]}),/celebration/);
 await assert.rejects(()=>submitSignup({...data,token,phone:"not-a-number"}),/phone/);
 assert.equal(count(),0);
});
test("Signup API enforces same-origin and non-GET requests",async()=>{
 const origin="https://anthos.love",url=origin+"/api/signup";
 let r=await signupApi.fetch(new Request(url,{method:"GET"}));assert.equal(r.status,405);
 r=await signupApi.fetch(new Request(url,{method:"POST",headers:{origin:"https://evil.example","Content-Type":"application/json"},
  body:JSON.stringify({action:"preview",token:"1".repeat(64)})}));
 assert.equal(r.status,403);
 r=await signupApi.fetch(new Request(url,{method:"POST",headers:{origin,"Content-Type":"text/plain"},body:"hello"}));
 assert.equal(r.status,400);
});
test("Customer UI offers explicit opt-ins without falsely labeling phone or billing verified",()=>{
 const form=readFileSync(new URL("../signup/index.html",import.meta.url),"utf8");
 const admin=readFileSync(new URL("../admin/index.html",import.meta.url),"utf8");
 const js=readFileSync(new URL("../admin/customers.js",import.meta.url),"utf8");
 for(const value of ["smsConsent","confirmPhone","adultAgreement","privacyAgreement",
   "birthDate","weddingDate","spousePhone","spouseFirstName","spouseLastName","specialDates","firstName","lastName"])assert.match(form,new RegExp(value));
 assert.match(form,/Reply STOP/);assert.match(form,/Verify your phone/);assert.match(form,/six-digit code/);assert.match(form,/if\(r\.verified\)showComplete\(\)/);
 assert.doesNotMatch(form,/name="emailConsent"/);
 assert.match(form,/Your birth date and wedding date are kept privately/);
 assert.match(form,/id="postalCode"[^>]+required/);
 assert.match(form,/id="spouseFirstName"[^>]+required/);
 assert.match(form,/id="spouseLastName"[^>]+required/);
 assert.match(form,/id="spousePhone"[^>]+required/);
 assert.match(form,/location\.hash/);
 for(const id of ["customerCountQuestionnaire","customerCountSms","customerCountCouples",
   "customerInvitePanel","customerEmailLink","customerTextLink"])assert.ok(admin.includes('id="'+id+'"'));
 assert.ok(!js.includes("innerHTML"));assert.match(js,/recorded_unverified/);
});

test("blank signup invitation creates no person until the recipient submits all data",async()=>{
 process.env.SUPABASE_SECRET_KEY="sb_secret_test_no_real_data";
 let invite=null,customers=[],events=[];
 globalThis.fetch=async(uri,opts)=>{
   const verification=verifyFixture(uri,opts);if(verification)return verification;
   const path=new URL(uri).pathname;
   events.push({path,method:opts.method});
   const args=opts.body?JSON.parse(opts.body):null;
   if(path.endsWith("/anthos_signup_invitations")){
     if(opts.method==="POST"){
       assert.equal(args.program,"standard");invite={...args,id};return new Response(JSON.stringify([invite]),{status:201});
     }
     if(opts.method==="GET"){
       const hash=new URL(uri).searchParams.get("token_hash").slice(3);
       return new Response(JSON.stringify(invite&&invite.token_hash===hash?[{...invite,redeemed_at:null}]:[]),{status:200});
     }
   }
   if(path.endsWith("/rpc/anthos_redeem_signup_v4")){
     assert.equal(opts.method,"POST");
     assert.equal(args.p_phone,"+19035551234");
     assert.equal(args.p_first_name,"Sample");
     assert.equal(args.p_last_name,"Participant");
     assert.equal(args.p_email,"sample@example.test");
     assert.equal(args.p_birth_date,"1990-04-20");
     assert.equal(args.p_postal_code,"75501");
     assert.equal(args.p_spouse_first_name,"Alex");
     assert.equal(args.p_spouse_last_name,"Partner");
     assert.equal(args.p_spouse_phone,"+19035555678");
     assert.equal(Object.hasOwn(args,"p_email_consent"),false);
     assert.equal(args.p_sms_consent,true);
     assert.equal(args.p_disclosure,"anthos-sms-2026-11-v1");
     customers.push({id,...args});invite=null;
     return new Response(JSON.stringify({customerId:id,partnerInvitePrepared:false}),{status:200,headers:{"content-type":"application/json"}});
   }
   if(path.endsWith("/anthos_customer_directory"))
     return new Response("[]",{status:200});
   throw Error("Unexpected database operation: "+path);
 };
 const issued=await createOpenSignupLink();
 assert.match(issued.link,/\/signup\/#t=[A-Za-z0-9_-]{16}$/);
 assert.equal(issued.sent,false);
 assert.equal(customers.length,0);
 assert.equal(events.length,1);
 const token=issued.link.split("#t=")[1],preview=await previewSignup(token);
 assert.equal(preview.mode,"new");assert.equal(preview.email,"");
 assert.equal(customers.length,0);
 const result=await submitSignup({...data,token,firstName:"Sample",lastName:"Participant",email:"sample@example.test"});
 assert.equal(result.ok,true);assert.equal(customers.length,1);
 assert.equal(result.smsConsent,"recorded_unverified");
 await assert.rejects(()=>previewSignup(token),/invalid|expired/i);
});
test("unverified phone identity is never marked verified by self-attestation or SMS opt-in",()=>{
 const sql=readFileSync(new URL("../supabase/migrations/20261101163850_verified_phone_identity_unique.sql",import.meta.url),"utf8");
 const intake=readFileSync(new URL("../supabase/migrations/20261101163457_signup_first_invitation_atomic_enrollment.sql",import.meta.url),"utf8");
 assert.match(sql,/where phone_verified_at is not null/i);
 assert.match(sql,/phone_verified_at is null or phone_e164 is not null/i);
 assert.match(intake,/security invoker/i);
 assert.match(intake,/redeemed_at is null and expires_at > v_now/i);
 assert.match(intake,/insert into public\.anthos_customer_directory/i);
 assert.doesNotMatch(intake,/phone_verified_at\s*=/i);
});

test("short links retain 96-bit randomness and old links remain recognized",async()=>{
 const html=readFileSync(new URL("../signup/index.html",import.meta.url),"utf8");
 const api=readFileSync(new URL("../api/customer-signup.mjs",import.meta.url),"utf8");
 assert.match(html,/\[A-Za-z0-9_-\]\{16\}/);
 assert.match(api,/randomBytes\(12\)\.toString\("base64url"\)/);
 assert.match(api,/\[0-9a-f\]\{64\}/);
 assert.match(api,/anthos_redeem_signup_v4/);
});
test("spouse first name and mobile number are not silently treated as opt-in",()=>{
 const html=readFileSync(new URL("../signup/index.html",import.meta.url),"utf8");
 const sql=readFileSync(new URL("../supabase/migrations/20261101170113_compact_couple_signup_special_dates.sql",import.meta.url),"utf8");
 assert.match(html,/spouseFirstName/);assert.match(html,/spouseLastName/);assert.match(html,/spousePhone/);
 assert.match(html,/share the link|Send this link yourself/i);
 assert.match(html,/legally married/);
 assert.match(sql,/intended_phone_e164/);
 assert.doesNotMatch(sql,/phone_verified_at\s*=/);
});


test("Incomplete spouse names or phone are rejected before signup completion",async()=>{
 process.env.SUPABASE_SECRET_KEY="sb_secret_test_no_real_data";
 let rpcCount=0;
 globalThis.fetch=async(uri,init)=>{
   const path=new URL(uri).pathname;
   if(path.endsWith("/anthos_signup_invitations")&&init.method==="GET"){
     return new Response(JSON.stringify([{token_hash:"x",expires_at:new Date(Date.now()+60000).toISOString(),redeemed_at:null,invited_by_customer_id:null}]),{status:200});
   }
   if(path.includes("/rpc/")){rpcCount++;throw Error("RPC should not be reached");}
   throw Error("unexpected call");
 };
 const token="abcdefghijklmnop";
 for(const input of [
  {spouseFirstName:""},{spouseLastName:""},{spousePhone:""},
  {spousePhone:"(903) 555-1234"},{spouseLastName:"<script>"}
 ]){
   await assert.rejects(()=>submitSignup({...data,...input,token,firstName:"Sample",lastName:"Participant",email:"sample@example.test"}));
 }
 assert.equal(rpcCount,0);
});
test("Full date of birth is stored privately and email marketing opt-in is not collected",()=>{
 const sql=readFileSync(new URL("../supabase/migrations/20261101171819_require_spouse_full_names_store_birthdate.sql",import.meta.url),"utf8");
 const api=readFileSync(new URL("../api/customer-signup.mjs",import.meta.url),"utf8");
 assert.match(sql,/add column if not exists birth_date date/);
 assert.match(sql,/spouse_last_name/);
 assert.match(sql,/email_opt_in_at,signup_token_consumed_at/);
 assert.match(sql,/null,v_now/);
 assert.match(api,/p_birth_date:fields\.birth_date/);
 assert.doesNotMatch(api,/p_email_consent/);
});

test("the current signup requires both spouse names and phone with U.S. national formatting",()=>{
 const form=readFileSync(new URL("../signup/index.html",import.meta.url),"utf8");
 const server=readFileSync(new URL("../api/customer-signup.mjs",import.meta.url),"utf8");
 const headers=JSON.parse(readFileSync(new URL("../vercel.json",import.meta.url),"utf8"));
 for(const id of ["spouseFirstName","spouseLastName","spousePhone"]){
   assert.match(form,new RegExp('id="'+id+'"[^>]*required'));
 }
 assert.doesNotMatch(form,/Spouse's (first name|mobile number) \(optional\)/);
 assert.doesNotMatch(form,/name="emailConsent"/);
 assert.match(form,/formatUSPhone/);
 assert.match(form,/placeholder="\(\d{3}\) \d{3}-\d{4}"/);
 assert.match(server,/if\(\/\^\\d\{10\}\$\/\.test\(number\)\)number="\+1"\+number/);
 for(const source of ["/signup","/signup/(.*)"]){
   const h=headers.headers.find(x=>x.source===source);
   assert.ok(h,"missing no-cache rule for "+source);
   assert.match(h.headers.find(x=>x.key==="Cache-Control").value,/no-store/);
 }
});

test("partner invitation previews shared dates and prefilled recipient identity only",async()=>{
 process.env.SUPABASE_SECRET_KEY="sb_secret_test_no_real_data";
 const {createHash}=await import("node:crypto");
 const token="ABCDEFGHIJKLMNOP", hash=createHash("sha256").update(token).digest("hex");
 const inviter={
   id,email:"private-inviter@example.test",birth_date:"1984-01-01",
   first_name:"Alissa",last_name:"Bell",phone_e164:"+19035551234",
   spouse_first_name:"Adam",spouse_last_name:"Bell",spouse_phone_e164:"+19035555678",
   wedding_date:"2010-05-12",meaningful_holidays:["valentines","christmas"],
   special_dates:[{label:"First date",date:"2009-02-14"}],record_status:"pending"
 };
 const calls=[];
 globalThis.fetch=async(uri,opts)=>{
   const url=new URL(uri);calls.push({path:url.pathname,method:opts.method});
   if(url.pathname.endsWith("/anthos_signup_invitations")){
     assert.equal(url.searchParams.get("token_hash"),"eq."+hash);
     return new Response(JSON.stringify([{token_hash:hash,expires_at:new Date(Date.now()+3600000).toISOString(),
       redeemed_at:null,invited_by_customer_id:id}]),{status:200});
   }
   if(url.pathname.endsWith("/anthos_customer_directory")){
     assert.equal(url.searchParams.get("id"),"eq."+id);
     return new Response(JSON.stringify([inviter]),{status:200});
   }
   throw Error("Unexpected request "+url.pathname);
 };
 const preview=await previewSignup(token);
 assert.equal(preview.mode,"partner");
 assert.equal(preview.invitedBy,"Alissa");
 assert.equal(preview.firstName,"Adam");
 assert.equal(preview.lastName,"Bell");
 assert.equal(preview.phone,"+19035555678");
 assert.equal(preview.weddingDate,"2010-05-12");
 assert.deepEqual(preview.holidays,["valentines","christmas"]);
 assert.deepEqual(preview.specialDates,[{label:"First date",date:"2009-02-14"}]);
 assert.equal(Object.hasOwn(preview,"birth_date"),false);
 assert.equal(Object.hasOwn(preview,"email"),false);
 assert.equal(JSON.stringify(preview).includes("private-inviter@example.test"),false);
 assert.equal(JSON.stringify(preview).includes("1984-01-01"),false);
 assert.equal(calls.length,2);
});
test("partner review submits without re-entering their spouse and cannot redirect household",async()=>{
 process.env.SUPABASE_SECRET_KEY="sb_secret_test_no_real_data";
 const {createHash}=await import("node:crypto");
 const token="ABCDEFGHIJKLMNOP", hash=createHash("sha256").update(token).digest("hex");
 const inviter={
   id,first_name:"Alissa",last_name:"Bell",phone_e164:"+19035551234",
   spouse_first_name:"Adam",spouse_last_name:"Bell",spouse_phone_e164:"+19035555678",
   wedding_date:"2010-05-12",meaningful_holidays:["christmas"],
   special_dates:[{label:"Engagement",date:"2009-10-01"}],record_status:"pending"
 };
 let storedArgs=null;
 globalThis.fetch=async(uri,opts)=>{
   const verification=verifyFixture(uri,opts);if(verification)return verification;
   const url=new URL(uri);
   if(url.pathname.endsWith("/anthos_signup_invitations"))
     return new Response(JSON.stringify([{token_hash:hash,expires_at:new Date(Date.now()+3600000).toISOString(),
       redeemed_at:null,invited_by_customer_id:id}]),{status:200});
   if(url.pathname.endsWith("/anthos_customer_directory"))return new Response(JSON.stringify([inviter]),{status:200});
   if(url.pathname.endsWith("/rpc/anthos_redeem_signup_v4")){
     storedArgs=JSON.parse(opts.body);
     return new Response(JSON.stringify({customerId:"480ac509-5093-4180-8e44-d0f7d4647988",
       partnerInvitePrepared:false}),{status:200});
   }
   throw Error("Unexpected request "+url.pathname);
 };
 // No spouse fields in the review form; malicious overrides are ignored.
 const result=await submitSignup({...data,token,firstName:"Adam",lastName:"Bell",
   phone:"9035555678",email:"adam@example.test",weddingDate:"2010-05-13",
   holidays:["christmas","valentines"],
   specialDates:[{label:"Engagement",date:"2009-10-01"},{label:"Our hike",date:"2015-06-01"}],
   spouseFirstName:"Attacker",spouseLastName:"Wrong",spousePhone:"+19039999999"});
 assert.equal(result.ok,true);assert.equal(result.partnerInviteLink,null);
 assert.equal(storedArgs.p_first_name,"Adam");
 assert.equal(storedArgs.p_phone,"+19035555678");
 assert.equal(storedArgs.p_spouse_first_name,"Alissa");
 assert.equal(storedArgs.p_spouse_last_name,"Bell");
 assert.equal(storedArgs.p_spouse_phone,"+19035551234");
 assert.equal(storedArgs.p_partner_token_hash,null);
 assert.equal(storedArgs.p_wedding_date,"2010-05-13");
 assert.equal(storedArgs.p_special_dates.length,2);
});
test("spouse review is short, reuses marriage dates, and does not require repeat spouse fields",()=>{
 const markup=readFileSync(new URL("../signup/index.html",import.meta.url),"utf8");
 assert.match(markup,/r\.mode==="partner"/);
 assert.match(markup,/\$\("spouseSection"\)\.hidden=true/);
 assert.match(markup,/input\.required=false;input\.disabled=true/);
 assert.match(markup,/r\.weddingDate/);
 assert.match(markup,/r\.holidays/);
 assert.match(markup,/r\.specialDates/);
 assert.match(markup,/Confirm my details/);
 assert.match(markup,/correct a date/i);
});

test("ZIP validation is required and invalid ZIP never reaches signup RPC",async()=>{
 process.env.SUPABASE_SECRET_KEY="sb_secret_test_no_real_data";
 let called=false;
 globalThis.fetch=async(uri,opts)=>{
  const path=new URL(uri).pathname;
  if(path.endsWith("/anthos_signup_invitations"))return new Response(JSON.stringify([{expires_at:new Date(Date.now()+60000).toISOString(),redeemed_at:null,invited_by_customer_id:null}]),{status:200});
  called=true;throw Error("unexpected RPC");
 };
 for(const zip of ["","12","ABCDE","7550112","90210! "]){
  await assert.rejects(()=>submitSignup({...data,token:"ABCDEFGHIJKLMNOP",postalCode:zip}),/ZIP/);
 }
 assert.equal(called,false);
});
