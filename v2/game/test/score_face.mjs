import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {fileURLToPath} from 'node:url';
import {profiles,book} from '../src/response-book.js';
import {cueScoreFaces,applyScoreFace} from '../src/reaction-face.js';
import {PlayerReaction} from '../src/player-reaction.js';

const {outputFiles}=await build({
  entryPoints:[fileURLToPath(new URL('../src/face.js',import.meta.url))],
  bundle:true,write:false,format:'esm',platform:'node'
});
const {Face,faceUniforms}=await import('data:text/javascript;base64,'+
  Buffer.from(outputFiles[0].contents).toString('base64'));

function player(id){
  const face=new Face({userData:{u:faceUniforms('p5')}});
  face.t=face.seed=face.ph=face.br=0;
  face.bk=face.st=10;
  face.reaction=new PlayerReaction(id);
  return {team:id>=100?1:0,onCourt:true,face,A:{an:{reaction:face.reaction}}};
}
const state={mode:'game',phase:'dead',gameT:0};
const reset=()=>Object.assign(state,{mode:'game',phase:'dead',gameT:0});
function score(leader,partner,guard){
  const exchange={leader,partner,delay:.14,reply:.38,assisted:true,clutch:true};
  cueScoreFaces(leader,{exchange,team:leader.team,
    shot:{kind:'jump',tried:new Set([guard])}},state);
}
function sample(p,t,hz=60){
  state.gameT=t;
  const f=p.face;
  f.update(1/hz,null,null,true);
  const pose=()=>f.E.flatMap(q=>q.toArray());
  const base=pose();
  if(f.scoreBeat)applyScoreFace(p,state,true);
  return pose().map((n,i)=>n-base[i]);
}
const silent=d=>d.every(n=>Math.abs(n)<1e-8);
for(const {id} of profiles){
  reset();
  const p=player(id),d=player(p.team?7:109);
  const q=player(p.team?(id===101?105:101):(id===3?11:3));
  score(p,q,d);
  assert.equal(p.face.scoreBeat.role,'leader');
  assert.equal(q.face.scoreBeat.role,'partner');
  assert.equal(d.face.scoreBeat.role,'defender');
  assert(silent(sample(p,.13)));
  assert(sample(p,.27)[5]>.05);
  assert(silent(sample(q,.37)));
  assert(sample(q,.50)[0]>.12);
  const answer=sample(q,.67);
  assert(answer[14]>.08 && answer[10]>0);
  const loss=sample(d,.67);
  assert(loss[6]>0 && loss[10]<0 && loss[22]>0);
  for(const v of [p,q,d])assert(silent(sample(v,1.36)) && !v.face.scoreBeat);

  for(const hz of [30,60,120,240]){
    reset();score(p,q,d);
    p.face.respond(book(id)[(id+hz)%10],1.4);
    let previous;
    for(let i=0;i<hz*1.35;i++){
      const delta=sample(p,i/hz,hz);
      const [, ,mouth,gaze,lip]=p.face.E;
      assert(delta.every(Number.isFinite));
      assert(delta[12]===0 && delta[13]===0 && delta[23]===0);
      assert(gaze.z<=1 && mouth.x<=1);
      const room=1-.55*mouth.x;
      assert(Math.abs(mouth.y)<=.22*room+.0001 && Math.abs(lip.z)<=.35*room+.0001);
      if(previous)assert(delta.every((v,j)=>Math.abs(v-previous[j])<.20));
      previous=delta;
    }
  }
}
reset();
const cool=player(3),hot=player(7),guard=player(109);
score(cool,hot,guard);
const quiet=sample(cool,.45)[8];
reset();score(hot,cool,guard);
assert(sample(hot,.45)[8]>quiet+.09);
state.phase='live';
assert(!silent(sample(hot,.46)));
assert(silent(sample(hot,.60)) && !hot.face.scoreBeat);
reset();score(cool,hot,guard);
hot.face.talk={s:'a',t:0,d:.6,a:.5};
assert(silent(sample(hot,.55)) && !hot.face.scoreBeat);
cool.onCourt=false;
assert(silent(sample(cool,.55)) && !cool.face.scoreBeat);
reset();
const a=player(3),b=player(11),c=player(109);
state.mode='practice';score(a,b,c);
assert(!a.face.scoreBeat && !b.face.scoreBeat && !c.face.scoreBeat);
reset();score(a,b,c);
state.phase='timeout';
assert(silent(sample(b,.6)) && !b.face.scoreBeat);
console.log('Scorer, reply and close contest checked on 20 profiles; speech, substitutions and restart respected.');
