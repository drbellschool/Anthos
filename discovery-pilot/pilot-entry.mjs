// The route is selected from the authenticated enrollment kind, never from a URL parameter.
export function pilotEntryPath(kind){return kind==="paraclete"?"/paraclete-pilot/":"/discovery-pilot/"}
export function pilotEntryKind(path){return /^\/paraclete-pilot(?:\/|$)/.test(path)?"paraclete":"discovery"}
export function pilotRedirect(kind,path,token){return pilotEntryKind(path)===kind?null:pilotEntryPath(kind)+"#"+token}
