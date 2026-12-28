// Real clip names and roster IDs; the selected signal never directs the AI.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {ROSTER} from '../src/roster.js';
import {signalOptions,chooseSignal,mirrorSignal} from '../src/live-signals.js';
const file=readFileSync(new URL('../../assets/mo.bin',import.meta.url));
const {clips}=JSON.parse(file.subarray(4,4+file.readUInt32LE(0)));
const db=Object.fromEntries(clips.map(c=>[c.n,c]));
const used=new Set();
let n=0;
for(const [team,roster] of ROSTER.slice(0,2).entries())for(const [,,,num] of roster){
  for(const side of [-1,1]){
    const opp=1-team;
    const p={team,num,facing:0,pos:{x:0,z:0},vel:{x:0,z:0},sta:1,canDunk:true,
      A:{bl:{on:false},an:{},reach:[null,null]},blh:[]};
    const h={team:opp,pos:{x:6*side,z:2}};
    const mark={team:opp,pos:{x:3*side,z:1},vel:{x:side,z:0},three:1};
    const b={state:'held',holder:h,pos:h.pos};
    const S={phase:'live',gameT:7,poss:opp,fc:true,screen:[],helpRot:[],defense:['man','man'],attack:[]};
    S.attack[opp]=side;
    const teamMates=[p],options=(gap=2,rim=6)=>signalOptions(p,b,S,mark,gap,rim,teamMates);
    // Previously the same six calls were available even with no threat.
    assert.equal(options(),undefined);
    mark.cutting=1;
    assert(options().includes('gTellD'));
    assert(!options(1.1));
    mark.cutting=0;
    mark.three=1.1;
    assert(options().includes('dThere'));
    assert(!options(2,11));
    S.trans={team:opp};
    assert(options().includes('gBack'));
    mark.vel.x=-side;
    assert(!options().includes('gBack'));
    S.trans=null;
    S.helpRot[team]={handler:h,helper:p};
    assert(options().includes('kHelp'));
    S.helpRot[team]={handler:h,rot:p};
    assert(options().includes('gRotate'));
    S.helpRot[team]=null;
    S.screen[opp]={handler:h,screener:mark};
    assert(options().includes('gRotate'));
    assert.equal(mirrorSignal('gTellD',p,mark),side<0);
    assert.equal(mirrorSignal('dThere',p,mark),side>0);
    h.team=S.poss=team;
    const open=options(),lob=options(2,2.7);
    assert(open.includes('kOpen')&&!open.includes('kRim'));
    assert(lob.includes('kRim'));
    assert(!options(1.6));
    p.canDunk=false;
    assert(!options(2,2.7).includes('kRim'));
    b.pos.x=10*side;
    const far=options();
    assert(far.includes('dWaveL'));
    const ov={};
    teamMates.push({blOn:{signal:h,O:ov},A:{an:{ov}}});
    assert(!options());
    teamMates.pop();
    for(const key of ['screening','boxing','cutting','action','oop','fallen']){
      p[key]=1;assert(!options());p[key]=0;
    }
    p.A.reach[1]={};assert(!options());p.A.reach[1]=null;
    b.state='pass';assert(!options());b.state='held';
    h.passTo=p;assert(!options());h.passTo=null;
    S.phase='inbound';assert(!options());
    for(const pool of [open,lob,far]){
      // A strict exclusion of the seven last clips would exhaust the pool.
      p.blh=[...pool];
      assert.equal(pool.filter(name=>!p.blh.includes(name)).length,0);
      const history=[];
      for(let i=0;i<18;i++){
        const name=chooseSignal(pool,p,history,db);
        assert(name && name!==p.blh.at(-1));
        assert(!db[name].j?.full && !db[name].j?.lp);
        used.add(name);
        p.blh.push(name);if(p.blh.length>7)p.blh.shift();
        history.push(name);
      }
      assert.equal(new Set(history).size,pool.length);
    }
    n++;
  }
}
assert.equal(n,40);
console.log(n,'mirrored roster cases, quiet defense, screen/rotation, transition and open calls passed');
