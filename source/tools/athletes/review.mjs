import fs from 'node:fs';
import {build} from 'esbuild';
const [dir,out,shot]=process.argv.slice(2);
const read=f=>fs.readFileSync(dir+'/'+f);
const frame=JSON.parse(read('motion.json')).slice(17);
const base64=b=>b.toString('base64');
const matrices=52*16, stride=matrices+3+5+24+1;
if(!frame.every(f=>f.mat.length===matrices && f.kit.length===5 && f.facial.length===24))throw Error('Recapture motion with motion.py');
// Compare the actual two takes. Match takeoff, release and let-go despite varying hang durations.
const encode=frames=>base64(Buffer.from(new Float32Array(frames.flatMap(f=>[...f.mat,...f.ball,...f.kit,...f.facial,f.tilt||0])).buffer));
const before=fs.existsSync(dir+'/before.json')?JSON.parse(read('before.json')).slice(17):null;
const lift=frames=>frames.findIndex(f=>f.style);
const leave=frames=>frames.findIndex(f=>f.un===0);
function paired(i) {
  const first=lift(frame), last=leave(frame), a=lift(before), b=leave(before);
  const k=i<=first?i-first+a:i>=last?b+i-last:Math.round(a+(b-a)*(i-first)/(last-first));
  return before[Math.min(before.length-1,Math.max(0,k))];
}
const first=before?encode(frame.map((f,i)=>paired(i))):null;
const payload={matrices,stride,first,mesh:base64(fs.readFileSync('../assets/hu50.bin')), type:base64(read('type.png')),
  motion:encode(frame),release:lift(frame),leave:leave(frame),
  freeze:frame.findIndex(f=>f.stage==='ink1'),count:frame.length,
  shots:['old','out',shot].map(k=>['body','face'].map(s=>'data:image/jpeg;base64,'+base64(read(k+'-'+s+'.jpg'))))};
const js=(await build({entryPoints:['tools/athletes/studio.js'],bundle:true,write:false,format:'iife',minify:true})).outputFiles[0].text;
const html=fs.readFileSync('tools/athletes/studio.html','utf8');
fs.writeFileSync(out,html+'<script type="text/plain" id="credits">'+fs.readFileSync('../THIRD_PARTY.md','utf8')+'</script><script>window.PACK='+JSON.stringify(payload)+';'+js.replace(/<\/script/gi,'<\\/script')+'</script>');
