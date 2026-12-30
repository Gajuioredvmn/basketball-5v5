"""Catch, settle and swing to the opposite wing in live play.

Measure both sides of the transition at 200 ms, even after the receiver's
short impact timer expires. RELAY_ROSTER=1 runs every body on both sides.
"""
import asyncio
from itertools import product
import json
import os
from receive_low import G, SEED, START, SWAP, wing


RELAY = r"""([hz,seed,side,angle,wait])=>{
  resetRandom(seed);
  const g=__g,p=g.teams[0][4],to=g.teams[0][1],b=g.ball,a=p.A,dt=1/hz;
  const dist=(v,w)=>Math.hypot(v[0]-w[0],v[1]-w[1],v[2]-w[2]);
  const deg=x=>Math.round(Math.atan2(Math.sin(x),Math.cos(x))*180/Math.PI);
  let got=-1,sent=-1,base,prev,style,kind,hand,bounced=false,held=0,throwing=0;
  let lo=1,hi=-1,handSpeed=0,ballSpeed=0,wrist=0,finger=0;
  for(let i=0;i<3*hz;i++){
    if(g.CIN.p){g.CIN.skip=true;g.cineStep(dt)}
    if(got>=0 && sent<0 && (i-1-got)*dt>=wait){
      base=p.facing;
      const yaw=base+angle*Math.PI/180;
      // Keep the same 82 degree swing. A receiver turning toward
      // the baseline may otherwise place his teammate only 11 cm
      // from the end line, where the live pass is correctly refused.
      const dx=Math.sin(yaw),dz=Math.cos(yaw);
      const room=(x,v,edge)=>Math.abs(v)<.001?Infinity:
        (edge-.82-Math.sign(v)*x)/Math.abs(v);
      const range=Math.min(3.98,room(p.pos.x,dx,g.HX),room(p.pos.z,dz,g.HZ));
      if(!(range>=2.8))throw Error('short relay '+[p.model,range]);
      const x=p.pos.x+dx*range,z=p.pos.z+dz*range;
      g.setPos(to,x,z,base+Math.PI);to.scripted={x,z};
      g.doPass(p,to);
      sent=i;style=p.passKind;
      const stroke=a.an.act?.stroke || a.an.ov?.stroke;
      if(!stroke || stroke.pickup<0)throw Error('missing support '+[p.model,angle,style]);
      hand=stroke.hand;
    }
    g.tick(1,dt);
    if(g.S.phase!=='live')throw Error('interrupted relay '+g.S.phase);
    if(got<0 && b.state==='pass'){
      kind=b.pass.kind;
      bounced||=!!b.pass.bounced;
    }
    if(got<0 && b.holder===p){
      got=i;
      for(const defender of g.teams[1])defender.stealCD=1;
    }
    if(got<0)continue;
    const bl=a.bl,done=b.state==='pass';
    if(!done && (b.holder!==p || bl.fly))throw Error('lost possession '+p.model);
    const point=[bl.x,bl.y,bl.z],hands=[];
    let pad=1;
    for(let h=0;h<2;h++){
      const j=h?52:36,{D,fp}=a.body;
      const v=a.palm(h,[]),q=D.slice(j,j+4),f=fp[h].slice(0,12);
      const gap=a.handContact(h,[],null,bl)-.12;
      pad=Math.min(pad,gap);
      if(prev){
        const last=prev.hands[h];
        const dot=Math.abs(q.reduce((s,x,k)=>s+x*last.q[k],0));
        wrist=Math.max(wrist,hz*2*Math.acos(Math.min(1,dot)));
        handSpeed=Math.max(handSpeed,hz*dist(last.v,v));
        for(let k=0;k<f.length;k++)finger=Math.max(finger,hz*Math.abs(f[k]-last.f[k]));
      }
      hands.push({v,q,f,gap});
    }
    if(prev)ballSpeed=Math.max(ballSpeed,hz*dist(prev.point,point));
    prev={point,hands};
    if((i-got)*dt<.1)continue;
    lo=Math.min(lo,pad);hi=Math.max(hi,pad);
    if(sent>=0)throwing++;else held++;
    if(done){
      if(b.pass.to!==to || sent<0)throw Error('wrong target '+p.model);
      const rate=x=>+x.toFixed(2),mm=x=>Math.round(1000*x);
      return {model:p.model,hz,side,kind,bounced,angle,wait,style,hand,held,throwing,
        turn:deg(p.facing-base),flight:deg(Math.atan2(b.vel.x,b.vel.z)-base),
        lo:mm(lo),hi:mm(hi),pad:mm(hand<0?pad:hands[hand].gap),
        handSpeed:rate(handSpeed),ballSpeed:rate(ballSpeed),wrist:rate(wrist),finger:rate(finger)};
    }
  }
  throw Error('incomplete relay '+[p.model,hz,got,sent,kind,style]);
}"""


async def main():
    os.environ['INIT']=SEED
    rates=tuple(map(int,os.getenv('RELAY_HZ','30,60,144').split(',')))
    slots=[4,0,8,15]
    full=os.getenv('RELAY_ROSTER')=='1'
    if full:
        slots.extend(i for i in range(20) if i not in slots)
    bad=[]
    async with G(port=8854,size=(844,390),q='manual&fast&pr=.5&botinput&norender&seed=7') as game:
        assert (await game.ev(START))[0]=='live'
        await game.pg.wait_for_function('()=>__g.roster.flat().every(p=>p.A)',timeout=110000)
        for kind,i in product(('chest','passB'),slots):
            model=(await game.ev(SWAP,i))[0]
            try:
                for hz,side in product(rates,(1,-1)):
                    await game.ev("s=>{resetRandom(s);__g.newGame();__g.S.introT=99}",7+i)
                    await game.ev(wing(side),kind)
                    r=await game.ev(RELAY,[hz,7+i,side,side*82,.43])
                    print(json.dumps(r),flush=True)
                    assert r['model']==model and r['kind']==('passC' if kind=='chest' else kind),r
                    assert r['bounced']==(kind=='passB') and r['style']!='behind',r
                    assert r['held']>=.29*hz and r['throwing']>.1*hz,r
                    if not (r['lo']>=-20 and r['hi']<=12 and abs(r['pad'])<=12 and
                            r['handSpeed']<=15 and r['ballSpeed']<=15 and r['wrist']<=38 and
                            r['finger']<=22 and r['turn']*side>15 and abs(r['flight']-r['angle'])<=24):
                        bad.append(r)
            finally:
                await game.ev(SWAP,i)
        assert not game.err,game.err
        assert not bad,bad


if __name__=='__main__':
    asyncio.run(main())
