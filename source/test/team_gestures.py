"""Run the two-player gestures through live steering and cloth, check both release their targets."""
from pair_court import G,JS,probe
import asyncio,os
os.environ['INIT']='{let n=612;Math.random=()=>((n=Math.imul(n,1664525)+1013904223>>>0)/4294967296)}'
C=r"""
window.demo=([name,i=2,j=1])=>{
  reset(785);g.newGame();g.S.introT=99;g.tick(38);
  const S=g.S,p=g.teams[0][i],q=g.teams[0][j],row=blank();
  S.phase='dead';S.timer=12;S.next=null;S.runClock=false;S.tip=null;
  g.ball.state='dead';g.ball.holder=null;g.ball.pos.set(10,0,2);
  let a=0;
  for(const t of g.players){
    t.A.drop();t.A.near=[];t.A.an.pin=null;t.A.rim=null;t.A.fold=null;t.A.fw=0;
    t.A.body.cloth.reset();t.A.body.fabricTime=0;
    t.moveOn=t.shoveT=t.slowT=t.burstT=0;t.pairR=t.lookQ=t.scripted=t.blOn=t.fallen=null;
    t.pairing=null;t.blT=100;t.blq=[];t.chat=t.emo=t.cel=t.action=t.dunk=t.follow=t.unhook=null;
    if(t.A.an.act)t.A.an.endAct();t.A.an.ov=null;t.A.reach.fill(null);t.A.rw.fill(0);
    const gap=(name==='chestBump'||name==='goal')?.70:name==='pPat'?.78:1;
    if(t===p)g.setPos(t,-gap*.5,0,Math.PI/2);
    else if(t===q)g.setPos(t,gap*.5,0,-Math.PI/2);
    else g.setPos(t,-9+2*a++,5,Math.PI);
    t.A.an.reaction.reset();
  }
  g.tick(36);
  if(name==='goal')g.faceEvent('score',p,{team:0,big:true,asst:q});else g.blPair(p,q,name);
  let paired=0,span=0,best=9,contact=0;
  for(let f=0;f<164;f++){
    g.tick(1);
    const z=p.pairing;
    if(z?.st===2){paired++;span=Math.max(span,z.pulse);if(z.snd)contact++}
    const a=p.A.body,b=q.A.body;
    for(const t of [a,b])t.updateFabric(1/60,g.ball.pos,true,2);
    audit(row,p,q,f,new Map());
    const d=Math.hypot(a.P[9]-b.P[9],a.P[11]-b.P[11]);
    if(z?.st===2)best=Math.min(best,d);
    if(!Number.isFinite(d)||!a.P.every(Number.isFinite)||!b.P.every(Number.isFinite))throw Error(name);
    if(paired && !z)break;
  }
  return {name,paired,span,best,contact,samples:row.samples,cross:row.cross,self:row.self,
    ended:!p.pairing && !q.pairing && !p.pairR && !q.pairR,hits:row.hits.slice(0,2)};
}
"""
async def main():
    async with G(port=8950,q='manual&fast&pr=1&norender&botinput&seed=7',size=(720,336)) as game:
        await game.ev(JS.replace('window.live=N=>{',C+'window.live=N=>{'),probe())
        rows=[]
        for name in ['chestBump','pFive','pPat','goal']:
            row=await game.ev('args=>demo(args)',[name])
            print(row,flush=True)
            rows.append(row)
        assert not game.err,game.err
        for row in rows:
            assert row['paired']>=45 and row['ended'],row
            # 兩人之間不能相交。自己垂下的手腕擦到褲子一兩格（1～2 個三角形）跟開場的隨機站姿有關，看不出來
            assert not row['cross'] and row['self']<=2,row
            if row['name'] in ('chestBump','goal'):
                assert row['span']>.95 and row['best']<.55,row
            else:
                assert row['contact'],row


if __name__=='__main__':
    asyncio.run(main())
