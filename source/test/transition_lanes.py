"""Five defenders after a live baseline restart. Keep press and half-court tactics distinct."""
import asyncio
import json
import os
from itertools import product

from receive_low import G, SEED, SETUP, START

setup, sep, _ = SETUP.partition('    g.setPos(h,')
assert sep
PLAY = setup.replace("kind=>{", "([s,sign,scheme,hz,seed])=>{").replace(
    "const s=S.attack[0];", "S.attack=[s,-s];") + r"""
  const d=g.teams[0],a=g.teams[1],b=g.ball;
  const place=(p,x,z,run=0)=>{
    g.setPos(p,s*x,sign*z,s*Math.PI/2);
    p.vel.set(s*run,0,0);
    p.scripted=null;
  };
  resetRandom(seed);
  // The wing ran back. Two defenders and a cutter were in the paint.
  [[4.4,4.4],[7.2,-4.3],[11.5,2.5],[9.65,.8],[12.18,-.62]]
     .forEach((v,i)=>place(d[i],...v,i===4?2.7:0));
  [[10.4,3.55],[6.8,-3.2],[8.7,1.1],[11.9,-2.2],[13.2,.65]]
     .forEach((v,i)=>place(a[i],...v));
  g.ctrl=h;S.defense[0]=scheme;
  Object.assign(S,{poss:1,phase:'dead',timer:.94,ft:null,rb:null,ib:null,pendingEnd:false,
       next:{team:1,kind:'baseline',live:true,x:s*(g.HX+.5),z:1.75*sign}});
  Object.assign(b,{state:'dead',holder:null,shot:null,pass:null,missed:false,lastTeam:0});
  b.pos.set(s*12.725,2.8,0);b.vel.set(0,-3,0);
  const ai=()=>d.filter(p=>p!==g.ctrl),rounded=v=>Math.round(v*10)/10;
  const goals=()=>ai().map(p=>{
    const w=g.aiTarget(p);
    return [rounded(w.x*s),rounded(w.z*sign)];
  });
  // While the opponent collects the ball, every unmarked runner
  // needs a lane. Reaching a lane must not trigger a return sprint.
  const start=goals();

  const check={};
  for(const p of ai()){
    const x=p.pos.x*s,z=p.pos.z*sign;
    place(p,-4,z);
    const w=g.aiTarget(p);
    check[p.model]=rounded(w.x*s);
    place(p,x,z);
  }

  let rush=0,inside=0,pack=0,reverse=0,near=0,approach=0,live=0;
  let firstLive,spread=999,late=0,ib,receiver,outlet,collect,legal;
  // Start at the pickup, not when the five-second clock finally
  // starts. A stalled back-step can leave that clock frozen at .05.
  for(let i=0;i<6.8*hz;i++){
    if(g.CIN.p){g.CIN.skip=true;g.cineStep(1/hz)}
    g.tick(1,1/hz);
    if(S.ib){
      ib=S.ib.thrower;
      if(S.ib.step==='wait' && !ib.action)collect??=i;
      if(S.ib.at)legal??=i;
    }
    const t=i/hz,P=(b.holder||b).pos,A=ai(),dist=p=>Math.hypot(p.pos.x-P.x,p.pos.z-P.z);
    if(S.phase==='live'&&b.holder?.team===1){
      live++;
      if(firstLive==null){firstLive=rounded(t);receiver=b.holder.model;outlet=ib?.model}
    }
    if(t>.3&&S.poss===1&&P.x*s>2.5){
      const flood=A.filter(p=>p.pos.x*s>3&&p.vel.x*s>1.1);
      const target=A.filter(p=>p.pos.x*s>3&&p.A.an.goal.vx*s>.9&&p.A.an.goal.tx*s>2.5);
      if(target.length>1)rush++;
      if(flood.length>1)approach++;
      if(t>.75&&A.filter(p=>dist(p)<2.5).length>1)near++;
      if(t>1.5&&A.filter(p=>p.pos.x*s>4).length>2)pack++;
      if(t>1.75)late=Math.max(late,...A.map(p=>p.pos.x*s));
      if(t>2.4)inside=Math.max(inside,A.filter(p=>p.pos.x*s>3).length);
      if(t>1.4&&A.filter(p=>p.pos.x*s>2.5&&p.A.an.goal.tx*s>3).length>=2)reverse++;
      if(t>1.8){
        const z=A.map(p=>p.pos.z);
        spread=Math.min(spread,Math.max(...z)-Math.min(...z));
      }
    }
    if(t>4.5&&S.phase==='live'&&P.x*s<2.5)break;
  }
  return {s,sign,scheme,hz,seed,start,check,rush,approach,reverse,pack,near,late:rounded(late),inside,
        spread:rounded(spread),firstLive,receiver,outlet,live,
        walk:legal==null||collect==null?null:Math.round(1000*(legal-collect)/hz)};
}"""


# With two low forwards and three players close enough to follow their
# shot, check the actual first step of all four computer-controlled men.
GLASS = setup.replace("kind=>{", "([s,sign,side])=>{").replace(
    "const s=S.attack[0];", "S.attack=[s,-s];") + r"""
  const d=g.teams[0],b=g.ball,bx=12.725*s,Z=sign*side;
  const pad=[[6.8,2.8],[3.8,-.6],[3.65,.4],[1.6,2.05],[1.9,-1.25]];
  for(let j=0;j<5;j++){
    const p=d[j],v=pad[j],x=bx-s*v[0],z=sign*v[1];
    g.setPos(p,x,z,Math.atan2(bx-x,-z));p.scripted=null;
    const q=g.teams[1][j];
    g.setPos(q,-4*s,(j-2)*2,0);q.scripted={x:q.pos.x,z:q.pos.z};
  }
  g.ctrl=h;
  Object.assign(S,{phase:'live',poss:0,fc:true,ft:null,rb:null,ib:null,trans:null});
  const target={x:bx,z:.24*Z};
  Object.assign(b,{state:'shot',holder:null,pass:null,lastTeam:0,missed:false,shot:{
      team:0,kind:'jump',shooter:h,t:.29,tried:new Set(),three:false}});
  b.pos.set(bx-s*3,4.3,1.4*Z);
  b.vel.set(4*s,-.3,-1.5*Z);
  const ch={set:new Set([d[3],d[4]]),lp:target};
  const w=d.slice(1).map(p=>g.aiTarget(p,ch));
  const deep=w.filter(q=>Math.hypot(q.x-bx,q.z)<2.4);
  const gap=(q,t)=>Math.hypot(q.x-t.x,q.z-t.z);
  return {s,sign,side,goals:w.map(p=>[Math.round((bx-p.x)*s*10),Math.round(p.z*10)]),
        deep:deep.length,safety:w.filter(p=>(bx-p.x)*s>8).length,
        width:deep.length===2 ? Math.round(100*gap(...deep)) : null};
}"""

async def main():
    os.environ['INIT'] = SEED
    async with G(port=8994, size=(844,390), q='manual&fast&pr=.45&botinput&norender&seed=7') as g:
        assert (await g.ev(START))[0] == 'live'
        await g.pg.wait_for_function('()=>__g.roster.flat().every(p=>p.A)',timeout=170000)
        errors=[]
        for s,sign,side in product((1,-1),repeat=3):
            await g.ev('()=>{resetRandom();__g.newGame();__g.S.introT=99}')
            r=await g.ev(GLASS,[s,sign,side])
            print(json.dumps(r),flush=True)
            if r['deep']!=2 or r['safety']<1 or r['width']<95:
                errors.append(r)
        rates=map(int,os.getenv('T_HZ','30,120').split(','))
        for scheme,s,sign,hz in product(os.getenv('T_SCHEME','man,zone,press').split(','),(1,-1),(1,-1),rates):
            await g.ev('()=>{resetRandom();__g.newGame();__g.S.introT=99}')
            r=await g.ev(PLAY,[s,sign,scheme,hz,7+(1 if sign<0 else 0)])
            print(json.dumps(r),flush=True)
            if scheme!='press':
                zs=[t[1] for t in r['start']]
                if (any(t[0]>=0 for t in r['start']) or max(zs)-min(zs)<6 or
                    max(r['check'].values())>=0 or r['rush'] or not r.get('receiver') or
                    r['walk'] is None or not 0<=r['walk']<4000):
                    errors.append(r)
        assert not g.err,g.err
        assert not errors,(len(errors),errors[:2])

if __name__=='__main__':
    asyncio.run(main())
