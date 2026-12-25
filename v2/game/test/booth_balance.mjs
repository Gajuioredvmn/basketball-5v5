// Exercise the real face controller at the camera cut and between syllables.
// Read the same lip controls that the vertex shader uses (unit face scale).
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { Vector4 } from 'three';
import { fileURLToPath } from 'node:url';
const {outputFiles} = await build({
  entryPoints:[fileURLToPath(new URL('../src/face.js',import.meta.url))],
  bundle:true,write:false,format:'esm',platform:'node'
});
const {Face} = await import('data:text/javascript;base64,'+Buffer.from(outputFiles[0].contents).toString('base64'));
function sample(boothSpeech, hz) {
  const E = Array.from({length:6},()=>new Vector4());
  const f = new Face({userData:{boothSpeech,u:{uE:{value:E},uF:{value:[new Vector4()]}}}});
  let tilt=0,shift=0,vowel=0,closed=0;
  for(const expression of ['smirk','think','smile','joy','calm']){
    f.base=expression;
    for(let frame=0;frame<hz*3;frame++){
      const t=frame/hz;
      f.talk=t>=1 && t<2?{s:'maeoiumm',t:t-1,d:1,a:.94}:null;
      f.update(1/hz,null,null,true);
      assert(E.every(q=>q.toArray().every(Number.isFinite)));
      tilt=Math.max(tilt,21*Math.abs(E[4].z));
      shift=Math.max(shift,16*Math.abs(E[2].y));
      if(t>=1.15 && t<=1.6)vowel=Math.max(vowel,E[2].x);
      if(t>1.93 && t<2)closed=Math.max(closed,E[2].x);
    }
  }
  return {tilt,shift,vowel,closed};
}
for(const hz of [30,60,120]){
  const v=sample(true,hz);
  console.log(hz,v);
  assert(v.tilt<1.2 && v.shift<1);
  assert(v.vowel>.2 && v.closed<.09);
}
assert(sample(false,60).tilt>10,'Only the broadcast host should use the new mouth profile');
