import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {ROSTER} from '../src/roster.js';
import {PlayerReaction} from '../src/player-reaction.js';
import {COURT_FACES,liveExpression,setCourtRead,courtFaceVisible,freeThrowExpression,screenFocus} from '../src/court-face.js';

const bundle=await build({entryPoints:[new URL('../src/face.js',import.meta.url).pathname],
  bundle:true,format:'esm',write:false,logLevel:'silent'});
const {Face,faceUniforms}=await import('data:text/javascript;base64,'+
  Buffer.from(bundle.outputFiles[0].contents).toString('base64'));

// Panning in/out at mobile pixel sizes must not make the face flicker.
for(const [px,was,on] of [[7,true,false],[9,false,false],[11,false,true],[9,true,true],[8,true,false]])
  assert.equal(courtFaceVisible(px,true,was),on);
assert.equal(courtFaceVisible(13,false,true),false);
assert.equal(courtFaceVisible(18,false,false),true);

for(const t of [0,1]){
  const make=(team,idx)=>({team,idx,guard:team!==t,A:{an:{goal:{brace:0}}}});
  const h=make(t,0),p=make(t,4),g=make(1-t,2),b=make(1-t,3);
  const sc={handler:h,screener:p,stage:'set',used:false};
  const s={shotClock:17,screen:[],cover:[],defense:['man','man']};
  s.screen[t]=sc;
  s[t?'dmap':'dmapB']=[1,2,0,4,3];
  const ball={holder:h,state:'held'};
  const read=(player,vel=0,pose='',action=null)=>liveExpression(player,s,ball,action,pose,vel);
  assert.equal(read(p,2,'sgF'),'call');
  p.A.an.goal.brace=.53;
  assert.equal(read(b),'warn');
  assert.equal(read(p),'shield');
  assert.notEqual(read(g),'warn');
  sc.stage='hold';
  const C=s.cover[1-t]={sc,g,b,k:'switch'};
  assert.equal(read(h),'survey');
  assert.equal(read(h,3),'chase');
  assert.equal(read(p),'shield');
  assert.notEqual(read(b),'warn');
  Object.assign(sc,{used:true,usedAt:.5,t:.53});
  assert.equal(read(p),'shield');
  sc.checked=g;sc.bumpAt=.51;
  assert.equal(read(p),'squeeze');
  assert.equal(read(g),'chase');
  assert.equal(read(b),'warn');
  C.k='drop';
  assert.notEqual(read(b),'warn');
  C.k='hedge';
  assert.equal(read(b),'chase');
  Object.assign(sc,{stage:'roll',t:.17});
  assert.equal(read(p),'chase');
  sc.t=.53;p.openH=.6;
  assert.equal(read(p),'show');
  h.action='pass';h.passTo=p;
  assert.equal(read(h,0,'','focus'),'feed');
  assert.equal(read(p),'catchEye');
  Object.assign(ball,{holder:null,state:'pass',pass:{to:p}});
  assert.equal(read(p),'catchEye');
  Object.assign(ball,{holder:p,state:'held'});
  p.A.receiveT=.16;
  assert.equal(read(p),'catchSet');
  assert.equal(read(p,0,'','strain'),null);
  ball.state='shot';ball.holder=null;
  p.boxing=true;
  assert.equal(read(p),'boxOut');
  assert.equal(read(b),'track');

  s.screen[t]=null;
  h.action=null;h.passTo=null;
  p.boxing=false;p.A.receiveT=0;
  ball.holder=h;ball.state='held';
  const r=make(t,1),d=make(1-t,0);
  const pad={handler:r,screener:p,stage:'set'};
  s.book=[];s.book[t]={pk:{pad,stage:'set'}};
  assert.equal(screenFocus(p,s,h),r);
  assert.equal(screenFocus(r,s,h),p);
  assert.equal(screenFocus(d,s,h),r);
  assert.equal(read(b),'warn');
  pad.stage='hold';
  assert.equal(read(d,2),'chase');
  assert.equal(screenFocus(r,s,h),h);
  h.passTo=r;
  assert.equal(screenFocus(p,s,h),null);

  h.passTo=null;
  s.book=[];
  s.off=[];s.off[t]={pad,stage:'show',run:r,big:p};
  r.openH=.43;
  assert.equal(screenFocus(p,s,h),null);
  assert.equal(screenFocus(d,s,h),null);
  assert.equal(screenFocus(r,s,h),h);
  assert.equal(read(r),'show');

  const ft={shooter:r,stage:'setup',t:0,b:{}};
  const line=(sh=r,a=null)=>freeThrowExpression(sh,ft,a);
  assert.equal(line(),'survey');
  ft.b.serve={};
  assert.equal(line(),'catchEye');
  ft.b=null;ft.stage='aim';
  assert.equal(line(),'catchSet');
  ft.t=.65;r.drib=true;
  assert.equal(line(),'settle');
  r.drib=false;
  assert.equal(line(),'lineSet');
  assert.equal(line(r,'aim'),null);
  ft.stage='flight';p.ftSpot={};
  assert.equal(line(p),'track');
  assert.equal(line(),'track');
}

// Test the actual expression vectors reaching the face shader, including
// timing and intensity variation from the player's own performance.
let count=0;
for(const [t,roster] of ROSTER.entries())for(const [model,,,num] of roster){
  const id=t*100+num;
  for(const hz of [30,60,120,144,240]){
    const f=new Face({userData:{u:faceUniforms(model)}},id);
    f.reaction=new PlayerReaction(id);
    f.t=f.seed=0;
    f.bk=f.st=20;
    const roles=new Set();
    const act=(name,duration=.28)=>{
      setCourtRead(f,name,f.reaction);
      for(let i=0;i<Math.ceil(duration*hz);i++){
        f.reaction.time+=1/hz;
        f.update(1/hz,null,null,true);
      }
      const v=f.E.flatMap(p=>p.toArray());
      assert.ok(v.every(Number.isFinite),model+' '+name);
      return v;
    };
    for(const name of Object.keys(COURT_FACES)){
      const v=act(name);
      assert.equal(f.cn,name);
      roles.add(v.slice(2,12).map(n=>Math.round(n*20)).join(','));
    }
    assert.equal(roles.size,Object.keys(COURT_FACES).length);
    const protect=act('shield'),warn=act('warn',.165);
    assert.ok(warn[8]>protect[8]+.075 && warn[5]>protect[5]+.08,model+' call '+hz);
    const ready=act('catchEye'),caught=act('catchSet',.155);
    assert.ok(caught[6]>ready[6]+.1,model+' receive '+hz);
    f.play('pain',.35,3);
    act('survey',.18);
    assert.equal(f.cn,'pain');
    act('survey',.27);
    assert.equal(f.cn,'survey');
    f.play('pain',.55,3);
    for(let i=0;i<hz;i++)f.update(1/hz,null,null,false,false);
    act('lineSet',.1);
    assert.equal(f.cn,'lineSet');
    count++;
  }
}
console.log('court expressions, defensive assignments and event priority passed',count);
