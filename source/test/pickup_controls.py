"""A floor pickup still owns the animation when the player taps shoot or pass.

Place a loose ball in live play, wait until the palms have it, then use
the real HUD without waiting for the player's knees to straighten.
"""
import asyncio
import json
import os
from itertools import product

from paint_finish import G, SEED, START, SWAP, reset

PLAY = reset.replace("kind=>{","([s,hz,which,gap])=>{").replace(
    "const s=S.attack[0];","S.attack=[s,-s];") + r"""
  const b=g.ball,dt=1/hz;
  const tick=()=>{
    if(g.CIN.p){g.CIN.skip=true;g.cineStep(dt)}
    g.tick(1,dt);
  };
  const touch=(key,type)=>document.getElementById(key).dispatchEvent(new PointerEvent(type,{
    pointerId:15,pointerType:'touch',bubbles:true,cancelable:true}));
  Object.assign(I,{b1Down:false,b1Up:false,b2Down:false,b3Down:false,b3Up:false});
  for(const p of g.players){
    p.scripted={x:p.pos.x,z:p.pos.z};p.noGrabT=p.stealCD=6;p._arr=false;
  }
  g.setPos(h,9*s,4*s,s*1.57);h.scripted={x:h.pos.x,z:h.pos.z};
  q.scripted=null;q.noGrabT=0;g.setPos(q,7*s,0,s*Math.PI/2);g.setCtrl(q);
  Object.assign(b,{state:'loose',holder:null,pass:null,missed:false,shot:null,lastTeam:0});
  b.pos.set((7+gap)*s,.23,0);b.vel.set(-s*.5,0,0);
  let caught,press,act,send,done,clip,pressed,elapsed=null;
  let palm=0,pad=0,depth=0,step=0,hip=0,approach=0,hands;
  const mm=v=>Math.round(1000*v);
  const key=which==='pass'?'b2':'b1';
  for(let i=0;i<hz*3;i++){
    if(caught!=null && press==null){
      press=i;pressed=q.action;
      touch(key,'pointerdown');
      if(!I[key+'Down'])throw Error('button missed');
    }else if(press!=null && (i===press+1 && (key==='b2'||which==='tap') ||
             key==='b1' && q.sh && q.sh.t>=q.sh.T-.015)){
      touch(key,'pointerup');
    }
    tick();
    if(q.action==='pickup')clip=q.act?.c.n;
    if(caught==null && b.holder===q)caught=i;
    const a=q.A;
    if(q.action==='pickup'){
      const pts=[0,1].map(h=>a.palm(h,[]));
      if(hands)for(let h=0;h<2;h++)step=Math.max(step,
            Math.round(100*hz*Math.hypot(...pts[h].map((x,j)=>x-hands[h][j])))/100);
      hands=pts;
      hip=Math.max(hip,mm(a.an.receiveDrop*a.k));
      const gap=h=>a.handContact(h,[],null,b.pos)-.12;
      if(b.holder!==q)approach=Math.min(approach,mm(Math.min(gap(0),gap(1))));
      if(b.holder===q){
        const d=h=>Math.hypot(pts[h][0]-b.pos.x,pts[h][1]-b.pos.y,pts[h][2]-b.pos.z);
        depth=Math.min(depth,mm(Math.min(gap(0),gap(1))));
        pad=Math.max(pad,mm(Math.min(gap(0),gap(1))));
        palm=Math.max(palm,mm(Math.min(d(0),d(1))));
      }
    }
    if(caught!=null && done==null && q.action!=='pickup')done=i;
    if(!act && ['shoot','pass','layup'].includes(q.action)){
      act=q.action;elapsed=i;
    }
    if(act && (b.state==='pass'||b.state==='shot')){send=i;break}
    if(S.phase!=='live' || caught==null && i>hz*1.5)break;
  }
  touch(key,'pointerup');
  return {model:q.model,s,hz,which,gap,clip,caught,press,pressed,done,act,elapsed,send,
          pad,palm,depth,step,hip,approach,state:b.state,controlled:g.ctrl===q,lag:Math.round((elapsed-done)*1000/hz)};
}"""

async def main():
    os.environ['INIT']=SEED
    rates=map(int,os.getenv('HZ','30,120').split(','))
    slots=map(int,os.getenv('SLOTS','4,2').split(','))
    cases=os.getenv('TYPES','hold,tap,pass').split(',')
    gaps=map(float,os.getenv('GAPS','.68').split(','))
    view=tuple(map(int,os.getenv('VIEW','915,412').split(',')))
    bad=[]
    async with G(port=9121,size=view,q='manual&fast&pr=.5&botinput&norender&seed=7') as game:
        assert (await game.ev(START))[0]=='live'
        await game.pg.wait_for_function('()=>__g.roster.flat().every(p=>p.A)',timeout=120000)
        matrix=list(product(rates,cases,gaps,(1,-1)))
        for i in slots:
            model=(await game.ev(SWAP,i))[0]
            try:
                for hz,kind,gap,side in matrix:
                    await game.ev('n=>{resetRandom(n);__g.newGame();__g.S.introT=99}',7+i)
                    r=await game.ev(PLAY,[side,hz,kind,gap])
                    print(json.dumps(r),flush=True)
                    assert r['model']==model
                    if (r.get('pressed')!='pickup' or r.get('send') is None or
                            r['act']!=('pass' if kind=='pass' else 'shoot') or
                            r['state']!=('pass' if kind=='pass' else 'shot') or r['lag']>35 or
                            r['approach'] < -14 or r['pad'] > 12 or r['depth'] < -17 or
                            r['step'] > 18 or r['caught'] > .65*hz):
                        bad.append(r)
            finally:
                await game.ev(SWAP,i)
        assert not game.err,game.err
    assert not bad,(len(bad),bad[:2])

if __name__=='__main__':
    asyncio.run(main())
