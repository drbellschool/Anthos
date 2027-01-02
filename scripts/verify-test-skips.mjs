// An unexpected runtime skip must fail engineering CI. Historical assertions remain in source.
import {readFileSync} from "node:fs";
import {pathToFileURL} from "node:url";
export const readRegister=()=>JSON.parse(readFileSync(new URL("../docs/launch-readiness/LEGACY-SKIP-REGISTER.json",import.meta.url),"utf8"));
export function auditSkips(tap,register){
 const actual=tap.split(/\r?\n/).flatMap(line=>{
  const match=line.match(/^\s*ok\s+\d+\s+-\s+(.+?)\s+# SKIP(?:\s|$)/i);return match?[match[1]]:[];
 }).sort();
 const expected=register.skips.map(row=>row.title).sort();
 const summary=tap.match(/^# skipped\s+(\d+)\s*$/m);
 const passed=!!summary&&Number(summary[1])===actual.length&&JSON.stringify(actual)===JSON.stringify(expected);
 return {passed,actual,expected,unexpected:actual.filter(x=>!expected.includes(x)),missing:expected.filter(x=>!actual.includes(x)),reported:summary?Number(summary[1]):null};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 if(!process.argv[2]){console.error("TAP report required");process.exit(1)}
 const result=auditSkips(readFileSync(process.argv[2],"utf8"),readRegister());
 if(!result.passed){console.error("Unexpected or unaccounted test skips:",JSON.stringify(result));process.exit(1)}
 console.log("Exactly "+result.actual.length+" documented legacy UI assertions skipped; zero unknown runtime skips. This is not release certification.");
}
