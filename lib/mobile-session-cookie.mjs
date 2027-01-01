// The verified browser token is never accepted as a body parameter or exposed
// to page JS. Reject ambiguous duplicated cookies instead of guessing an actor.
import {createHash} from "node:crypto";
export const MOBILE_COOKIE="__Host-anthos-mobile";
export function readMobileCookie(req){
 const values=(req.headers.get("cookie")||"").split(";").map(t=>t.trim()).filter(t=>t.startsWith(MOBILE_COOKIE+"="));
 const token=values.length===1?values[0].slice(MOBILE_COOKIE.length+1):null;
 return token&&/^[A-Za-z0-9_-]{43}$/.test(token)?token:null;
}
export function mobileSessionHash(req){
 const token=readMobileCookie(req);return token?createHash("sha256").update(token).digest("hex"):null;
}
