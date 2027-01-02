// Derive deterministic, canvas-free SVG shading layers from the existing
// approved encoded RGBA rope. This reproduces the original tint algorithm.
// Usage: node scripts/build-cord-textures.mjs (ImageMagick required).
import {execFileSync} from "node:child_process";
import {mkdirSync} from "node:fs";
const size=960,source=execFileSync("magick",["experience/rope-original-960.png","-depth","8","rgba:-"],{maxBuffer:8e6});
if(source.length!==size*size*4)throw Error("Unexpected approved rope dimensions");
const neutral=Buffer.alloc(source.length),layers=Array.from({length:3},()=>Buffer.alloc(source.length)),baseline=[225,195,183],tint=[181,162,140];
for(let i=0;i<source.length;i+=4){
 const a=source[i+3];if(!a)continue;
 const strand=source[i]<113?0:source[i]<188?1:2;
 const light=Math.max(.35,Math.min(1.43,source[i+1]/baseline[strand])),glint=Math.max(0,(145-source[i+2])/145)*.13;
 for(let c=0;c<3;c++)neutral[i+c]=Math.max(0,Math.min(255,Math.round(tint[c]*light*(1-glint)+255*glint)));
 neutral[i+3]=a;
 // R encodes light*(1-glint)/1.43, G encodes highlight, A alpha.
 // Each RGB output is computed by an sRGB SVG color matrix.
 const layer=layers[strand];layer[i]=Math.round(light*(1-glint)/1.43*255);layer[i+1]=Math.round(glint*255);layer[i+3]=a;
}
mkdirSync("experience/cord-texture",{recursive:true});
function save(buf,name){execFileSync("magick",["-size","960x960","-depth","8","rgba:-","-define","png:color-type=6","-define","png:compression-level=9","experience/cord-texture/"+name+".png"],{input:buf,maxBuffer:8e6})}
save(neutral,"unwoven");layers.forEach((buf,index)=>save(buf,"strand-"+(index+1)));
