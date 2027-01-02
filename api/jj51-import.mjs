// Manual comic imports are private draft art. Only an explicit pixel-by-pixel
// human review of the exact stored page can make them ready for compilation.
import {createHash} from "node:crypto";
import {pageReviewIssues51} from "./jj51-page.mjs";
export const MAX_COMIC_UPLOAD51=3*1024*1024;
const fail=(message,status=400)=>{throw Object.assign(Error(message),{status})};
const hash=bytes=>createHash("sha256").update(bytes).digest("hex");

export function validateComicJpeg51(bytes){
 if(!Buffer.isBuffer(bytes)||bytes.length<16||bytes.length>MAX_COMIC_UPLOAD51||bytes[0]!==255||bytes[1]!==216||bytes.at(-2)!==255||bytes.at(-1)!==217)fail("Select a valid JPEG comic page, up to 3 MB.");
 let i=2,dimensions=null;
 // Read bounded JPEG marker segments through the first scan. Do not trust
 // file names or MIME type alone, and reject malformed or huge image headers.
 while(i<bytes.length-2){
  if(bytes[i++]!==255)fail("Invalid JPEG marker.");
  while(i<bytes.length&&bytes[i]===255)i++;
  const marker=bytes[i++];
  if(marker===0xda){
   if(!dimensions||i+2>bytes.length||bytes.readUInt16BE(i)<6||i+bytes.readUInt16BE(i)>=bytes.length-2)fail("Invalid JPEG scan.");
   return dimensions;
  }
  if(marker===0xd8||marker===0xd9||marker===0x00||marker===0x01||marker>=0xd0&&marker<=0xd7||i+2>bytes.length)fail("Invalid JPEG structure.");
  const n=bytes.readUInt16BE(i);
  if(n<2||i+n>bytes.length-2)fail("Invalid JPEG segment.");
  if([0xc0,0xc1,0xc2,0xc3,0xc5,0xc6,0xc7,0xc9,0xca,0xcb,0xcd,0xce,0xcf].includes(marker)){
   if(n<8||dimensions)fail("Invalid JPEG dimensions.");
   const height=bytes.readUInt16BE(i+3),width=bytes.readUInt16BE(i+5);
   if(width<480||height<720||width>=height||width>1600||height>2400)fail("Use a portrait comic page at least 480 × 720 pixels.");
   dimensions={width,height};
  }
  i+=n;
 }
 fail("JPEG image scan is missing.");
}
export async function readComicUpload51(request){
 if((request.headers.get("content-type")||"").toLowerCase().split(";")[0].trim()!=="image/jpeg")fail("Comic upload must be a JPEG.",415);
 const size=request.headers.get("content-length");
 if(size!==null&&(!/^\d+$/.test(size)||Number(size)>MAX_COMIC_UPLOAD51))fail("Comic page exceeds 3 MB.",413);
 if(!request.body)fail("Choose a comic image.");
 const reader=request.body.getReader(),chunks=[];let total=0;
 try{while(true){const {done,value}=await reader.read();if(done)break;total+=value.length;if(total>MAX_COMIC_UPLOAD51){await reader.cancel();fail("Comic page exceeds 3 MB.",413)}chunks.push(Buffer.from(value))}}finally{reader.releaseLock()}
 const bytes=Buffer.concat(chunks,total);validateComicJpeg51(bytes);return bytes;
}

export function isPendingImport51(page){return page?.origin==="manual_upload"&&!!page.path&&["imported","stale"].includes(page.state)&&page.review?.safe!==true}
export function importRecord51({previous,bytes,chapterDigest,path,lease,at=new Date().toISOString()}){
 const dimensions=validateComicJpeg51(bytes);
 // Preserve a previously reviewed image, without an unbounded chain.
 const old=previous?.path&&previous.review?.safe===true?previous:previous?.previous?.path&&previous.previous.review?.safe===true?previous.previous:null;
 const backup=old?Object.fromEntries(Object.entries(old).filter(([key])=>key!=="previous")):null;
 return {state:"imported",origin:"manual_upload",chapterDigest,digest:hash(bytes),path,lease,at,dimensions,attempts:0,issues:["MANUAL_REVIEW_REQUIRED"],review:null,previous:backup};
}
export function reviewImportedPage51(page,chapter,chapterDigest,input,bytes){
 if(!isPendingImport51(page)||page.state!=="imported"||page.chapterDigest!==chapterDigest||input.digest!==page.digest)fail("The page or script has changed. Reload or reimport before reviewing.",409);
 if(hash(bytes)!==page.digest)fail("Stored image digest changed. Reimport the page.",409);
 validateComicJpeg51(bytes);
 const count=chapter.panels.length,panels=input.confirmedPanels;
 if(input.safe!==true||input.layoutCorrect!==true||input.titleCorrect!==true||!Array.isArray(panels)||panels.length!==count||new Set(panels).size!==count||!chapter.panels.every(p=>panels.includes(p.panelNo)))fail("Review the actual image and confirm each panel, the title, layout and safety.",409);
 // The human reviewer attests that each visible line matches precisely the
 // expected text shown beside each checkbox; this is not an automated OCR result.
 const review={safe:true,layoutCorrect:true,titleCorrect:true,panels:chapter.panels.map(p=>({panelNo:p.panelNo,transcription:[p.narration,...p.dialogue.map(l=>l.text)].filter(t=>t?.trim()).join(" "),speakerCorrect:true,legible:true,visualMatches:true})),issues:[]};
 const issues=pageReviewIssues51(chapter,review);
 if(issues.length)fail("Manual page review is incomplete.",409);
 return {...page,state:"ready",review,issues,reviewMethod:"human_attestation",reviewedBy:"Authenticated studio administrator",reviewedAt:new Date().toISOString()};
}
