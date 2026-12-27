import fs from 'node:fs'; import {build} from 'esbuild';
let s=fs.readFileSync('src/hand-rig.js','utf8')+'\nexport {makeHand,fingers,profile};'; fs.writeFileSync('src/.hand-dump.js',s);
const r=await build({entryPoints:['src/.hand-dump.js'],bundle:true,format:'esm',write:false}); fs.unlinkSync('src/.hand-dump.js');
const m=await import('data:text/javascript;base64,'+Buffer.from(r.outputFiles[0].contents).toString('base64')); const h=m.makeHand();
fs.writeFileSync('/tmp/hand/low.json',JSON.stringify({...h,fingers:m.fingers})); const P=h.vertices; console.log('點',P.length,'面',h.faces.length/3,'關節',JSON.stringify(h.joints)); for(const k of 'xyz')console.log(k,Math.min(...P.map(p=>p[k])).toFixed(1),Math.max(...P.map(p=>p[k])).toFixed(1));
