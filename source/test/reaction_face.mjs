// Exercise the same expression track used by the game, independently of
// selection, procedural eye motion or which player wears each expression.
import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {fileURLToPath} from 'node:url';
import {book,profiles} from '../src/response-book.js';
import {PlayerReaction} from '../src/player-reaction.js';
const {outputFiles}=await build({
  entryPoints:[fileURLToPath(new URL('../src/face.js',import.meta.url))],
  bundle:true,write:false,format:'esm',platform:'node'
});
const {EX,KEYS,Face,faceUniforms,faceTrack}=await import('data:text/javascript;base64,'+
  Buffer.from(outputFiles[0].contents).toString('base64'));

const card={face:'wow',accent:'grin',fire:.8,poise:.6};
const names=Object.keys(EX),tracks=new Set(),out=new Float32Array(KEYS.length);
for(const face of names)for(const accent of names){
  if(face===accent)continue;
  // Fix all personality controls and omit IDs. Names, timing differences
  // between players, and tiny floating-point offsets cannot pass this test.
  const c={face,accent,fire:.5,poise:.5};
  const signature=[];
  for(const t of [.12,.26,.42,.58,.73,.86]){
    assert.equal(faceTrack(c,t,out),out);
    for(const x of out){
      assert(Number.isFinite(x) && Math.abs(x)<=1);
      signature.push(Math.round(x*10));
    }
  }
  const key=signature.join(' ');
  assert(!tracks.has(key),face+' / '+accent);
  tracks.add(key);
}
assert.equal(tracks.size,names.length*(names.length-1));
for(const t of [0,1])assert(faceTrack(card,t).every(x=>x===0));

// Even before an accent appears, athletes arriving at the same primary
// emotion should retain their own tell. Hold fire and poise fixed.
for(const face of names){
  const leads=new Set();
  for(let actor=0;actor<profiles.length;actor++){
    const c={...card,actor,face};
    const pose=faceTrack(c,.215);
    leads.add(Array.from(pose,x=>Math.round(x*20)).join(' '));
  }
  assert.equal(leads.size,profiles.length,face);
}

function model(boothSpeech=false){
  const f=new Face({userData:{boothSpeech,u:faceUniforms('p5')}});
  f.t=f.seed=f.ph=f.br=0;
  f.bk=f.st=50;
  return f;
}
const step=(f,dt)=>f.update(dt,null,null,true);
// The rendered uniforms (including expression limits) must also differ.
// Deliberately use one neutral face, one reaction state and a fixed clock
// for all 2,000 cards so morphology and random blinks cannot separate them.
const rendered=new Set();
for(const p of profiles){
  const cards=book(p.id);
  assert.equal(cards.length,100);
  for(const c of cards){
    const f=model(),signature=[];
    f.reaction=new PlayerReaction(7);
    assert(f.respond(c,1));
    for(let i=1;i<=52;i++){
      step(f,1/60);
      if(i===7||i===16||i===25||i===35||i===44||i===52){
        for(const e of f.E)for(const v of e.toArray()){
          assert(Number.isFinite(v));
          signature.push(Math.round(v*20));
        }
      }
    }
    const key=signature.join(' ');
    assert(!rendered.has(key),p.id+' / '+c.slot);
    rendered.add(key);
  }
}
assert.equal(rendered.size,100*profiles.length);
for(const hz of [30,60,90,120,144,165,240]){
  const f=model(),dt=1/hz;
  assert(f.respond(card,1.6,2));
  const [eyes,,jaw]=f.E;
  for(let i=1;i<=Math.ceil(1.8*hz);i++){
    step(f,dt);
    if(i===Math.round(.4*hz))assert(eyes.w>.65 && jaw.x>.42 && jaw.z<.1);
    if(i===hz)assert(eyes.w<.02 && jaw.x<.05 && jaw.z>.57);
    if(i===Math.ceil(1.8*hz))assert(!f.ev && Math.abs(jaw.z)<.08);
  }
}
const f=model();
assert(!f.respond({...card,accent:'missing'}));
assert(!f.respond(card,0));
assert(!model(true).respond(card));
f.play('pain',1,3);
assert(!f.respond(card,1,2));
assert.equal(f.ev.name,'pain');
assert(f.respond(card,1,3));
step(f,.235);
const open=f.E[2].x;
assert(f.respond({face:'press',accent:'grin'},1,3));
step(f,.01);
assert(Math.abs(f.E[2].x-open)<.04,'no snap when interrupted');
f.play('pain',1,4);
assert(!f.ev.card);
assert(f.respond(card,1,4));
f.update(1.1,null,null,false);
assert(!f.ev,'off-camera events must expire');

// Restarting play must fade the current pose, without jumping into the
// second expression or extending the fade on each subsequent update.
for(const hz of [30,60,120,240]){
  const f=model(),ref=model();
  for(const v of [f,ref]){
    v.respond(card,1.6);
    for(let i=0;i<hz*.3;i++)step(v,1/hz);
  }
  f.releaseResponse();
  for(let i=1;i<=Math.ceil(.15*hz);i++){
    f.releaseResponse();step(f,1/hz);step(ref,1/hz);
    if(i>=.15*hz)break;
    const t=i/(.15*hz),fade=t*t*(3-2*t);
    for(let j=0;j<KEYS.length;j++){
      const expect=ref.overlay[j]*(1-fade)+f.v[j]*fade;
      assert(Math.abs(f.overlay[j]-expect)<1e-6,KEYS[j]+' skipped ahead at '+hz+' Hz');
    }
  }
  step(f,1/hz);
  assert(!f.ev,'restart must release within 150 ms');
}

// Returning to a phoneme should not layer a raised lip or hold a shout.
const a=model(),b=model();
a.respond(card,1);
step(a,.25);step(b,.25);
assert.equal(a.bk,b.bk);
for(const q of [a,b]){
  q.talk={s:'m',t:0,d:1,a:.8};
  step(q,1/60);
  assert(!q.respond(card));
}
assert.deepEqual(a.E,b.E);
console.log(rendered.size,'distinct player responses,',tracks.size,'two-pose tracks, seven rates, priority, interruption and dialogue passed.');
