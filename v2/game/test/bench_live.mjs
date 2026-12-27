// Re-run close possessions against the real roster and the seated clip bank.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {BenchWatch,benchCue} from '../src/bench-reaction.js';
import {profiles,Rally} from '../src/response-book.js';

const buf=readFileSync(new URL('../../assets/mo.bin',import.meta.url));
const {clips}=JSON.parse(buf.subarray(4,4+buf.readUInt32LE()));
const by=new Map(clips.map(c=>[c.n,c]));
const rise=q=>q.n==='bUpA'||q.n==='bUp3';
const selected=new Set();
function row(event,t,beat,offset){
  const cues=[];
  for(let chair=0;chair<5;chair++){
    const profile=profiles[10*t+chair+offset];
    const cue=benchCue(event,profile,t,chair,beat),clip=by.get(cue.n);
    assert(clip?.sit && cue.t>0 && cue.t<.55 && cue.rate>=.9 && cue.rate<=1.2);
    assert(cue.start>=0 && cue.start<(cue.to??clip.l) && (cue.to??clip.l)<=clip.l);
    assert(!rise(cue)||cue.start<=14,'must begin seated');
    cues.push(cue);selected.add(profile.id);
  }
  assert(new Set(cues.map(q=>q.t)).size>=4,'avoid a synchronized cue');
  return cues;
}
let shots=0;
const random=Math.random;
Math.random=()=>{throw Error('reactions must not sample gameplay RNG')};
try{
  for(const team of [0,1])for(const hz of [30,60,120,240])for(const points of [1,2,3])for(const quarter of [4,5]){
    const rally=new Rally(),watch=new BenchWatch();
    const s={gameT:100,quarter,qlen:240,clock:1,score:[76,76],phase:points===1?'ft':'live',mode:quarter===5?'series':'game'};
    s.score[team]-=points-1;
    const shooter={team},shot={shooter,team,kind:points===1?'ft':'jump',three:points===3,
      get make(){throw Error('read planned outcome')},get finish(){throw Error('read planned contact')}};
    const ball={state:'shot',shot,pos:{y:3.22},vel:{y:.1}};
    const read=()=>watch.read(s,ball,rally);
    const waiting=read();
    assert.equal(waiting.kind,'watch');
    for(let i=0;i<hz;i++){
      s.gameT+=1/hz;
      if(i>hz*.4)ball.rimTouched=true;
      if(i>hz*.65 && points!==1){s.clock=0;s.pendingEnd=shot.buzzer=true}
      assert.equal(read(),undefined,'touching iron or hearing the horn is not a score');
    }
    s.score[team]+=points;
    rally.score(team,points,quarter,s.gameT,s,shot);
    s.gameT+=1/hz;
    ball.state='dead';ball.shot=null;s.phase='dead';
    const made=read();
    assert.equal(made.points,points);assert.equal(made.scorer,shooter);
    assert.equal(read(),undefined);
    s.phase='replay';assert.equal(read(),undefined);
    s.phase='dead';assert.equal(read(),undefined);
    for(let beat=0;beat<5;beat++)for(const offset of [0,5]){
      const seated=row(waiting,team,beat,offset);
      const opposite=row(waiting,1-team,beat,offset);
      assert(seated.every((q,i)=>q.n!==opposite[i].n),'mirrored benches');
      assert.equal(new Set(seated.map(q=>q.n)).size,5);
      assert(seated.every(q=>!rise(q) && q.n!=='bClap'));
      const own=row(made,team,beat,offset),other=row(made,1-team,beat,offset);
      assert(own.every(q=>q.look===shooter));
      assert(other.every(q=>!rise(q) && q.n!=='bClap'));
      const up=own.flatMap((q,i)=>rise(q)?[i]:[]);
      assert(up.length===2 && up[1]-up[0]>1);
      assert.equal(own.filter(q=>q.n==='bUp3').length,points===3?1:0);
    }
    shots++;
  }
  const w=new BenchWatch(),r=new Rally();
  const s={gameT:2,quarter:4,score:[11,13],clock:8,phase:'live',mode:'game'};
  const ball={shot:{team:0,kind:'dunk'},state:'shot',missed:true,vel:{y:-1},pos:{y:3.3}};
  const read=()=>w.read(s,ball,r);
  assert.equal(read().kind,'watch');
  assert.equal(read(),undefined,'no visible miss at the top of a dunk');
  ball.pos.y=2.6;
  const miss=read();
  assert.equal(miss.kind,'miss');
  for(const t of [0,1])assert(row(miss,t,1,5).every(q=>!rise(q)&&q.n!=='bClap'));
  assert.equal(read(),undefined);
  ball.state='held';ball.holder={team:1};
  const secured=read();
  assert.equal(secured.kind,'recovery');
  assert(row(secured,1,2,5).some(q=>q.n==='bClap'));
  assert.equal(read(),undefined);
  ball.state='shot';ball.shot={team:1};ball.missed=false;
  assert.equal(read().kind,'watch');
  s.phase='timeout';assert.equal(read(),undefined);
  s.phase='live';ball.state='held';assert.equal(read(),undefined);
  ball.state='shot';
  for(const patch of [{quarter:3},{clock:25},{mode:'practice'},{paused:true},{score:[10,16]}])
    assert.equal(w.read({...s,...patch},ball,r),undefined);
  const short={kind:'score',team:0,points:2,margin:-1,expired:true};
  assert(row(short,0,0,5).every(q=>!rise(q) && q.n!=='bClap'));
  assert.equal(selected.size,20);
}finally{Math.random=random}
console.log(shots,'late scores, 20 bench profiles, opening attention, misses, recovery and replay passed');
