// All new customer experiences use the existing private Anthos entrypoint.
// Legacy Paraclete invitations remain valid; the authenticated row determines the experience.
const path="/discovery-pilot/";
export function pilotEntryPath(_kind){return path}
export function pilotEntryKind(pathname){return /^\/paraclete-pilot(?:\/|$)/.test(pathname)?"paraclete":"discovery"}
export function pilotRedirect(_kind,pathname,token){return pathname===path?null:path+"#"+token}
