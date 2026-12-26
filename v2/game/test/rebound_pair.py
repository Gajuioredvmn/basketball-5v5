"""Drive two opponents at one rebound location, without relying on a random missed shot."""
import asyncio
from pair_court import G, JS, probe

TAKE=r"""
window.jumpPair=([angle,one,two])=>{
  const p=g.roster[0].find(a=>a.num===3),q=g.roster[1].find(a=>a.num===9);
  const cx=10,cz=1,s=Math.sin(angle),c=Math.cos(angle);
  reset(731);
  g.startPractice(false);
  g.setPos(g.ctrl,-5,0,Math.PI/2);
  const players=[p,q],row=blank();
  for(const [h,t] of players.entries()){
    const k=h?1:-1;
    g.players.push(t);
    t.hidden=false;t.onCourt=true;t.idx=h+1;
    t.action=t.act=null;t.jy=0;t.fallen=false;
    t.A.body.cloth.reset();t.A.body.fabricTime=0;t.A.near=[];
    const x=cx+s*k*.79,z=cz+c*k*.79;
    t.scripted={x,z};
    g.setPos(t,x,z,angle+(h?Math.PI:0));
  }
  for(let i=0;i<18;i++)g.tick(1);
  for(const [h,t] of players.entries()){
    const name=h?two:one,clip=g.db.by[name],an=t.A.an;
    an.absorb();
    const target={x:cx,z:cz,yaw:angle+(h?Math.PI:0)};
    t.action='rebound';t.actT=0;t.evs={};
    const a=t.act=an.play(name,{from:Math.max(1,(clip.i.off??clip.i.grab-10)-5),key:'grab',mir:!!h,
      tgt:target,gain:1.7,rate:1.1,hs:1,keepBall:true,
      on:k=>{t.evs[k]=t.actT},end:()=>{t.act=t.action=null}});
    a.maxWarp=4.5;a.leap=1.7;a.steer=8;
    const grip={};g.db.ball(clip.s+clip.i.grab,!!h,grip);a.gw=[grip.wl,grip.wr];
    a.to=Math.min(a.to,a.ev.grab+17);
  }
  row.jumps=[0,0];row.air=0;row.takeoffs=[one,two].map(n=>g.db.by[n].i.off!=null);
  for(let f=0;f<100 && (p.action||q.action);f++){
    g.tick(1);g.render(1/60);
    if(f===0){
      const a=p.act.tgt,b=q.act.tgt;
      row.separation=Math.hypot(a.x-b.x,a.z-b.z);
    }
    const d=p.pos.distanceTo(q.pos);
    row.min=Math.min(d,row.min);
    for(const [h,t] of players.entries())row.jumps[h]=Math.max(row.jumps[h],t.jy);
    if(p.jy>.04 && q.jy>.04)row.air++;
    audit(row,p,q,f,new Map());
  }
  for(const t of players){t.hidden=true;t.onCourt=false;t.scripted=null}
  return row;
};
"""
async def main():
    async with G(port=8791,q='manual&fast&pr=1&norender&botinput&seed=7',size=(720,336)) as game:
        await game.ev(JS.replace('window.live=N=>{',TAKE+'window.live=N=>{'),probe())
        data=[]
        for angle,left,right in [(1.57,'rb1','rb2'),(-.6,'rb3','rb5'),(.3,'rb2','rb5'),(.3,'rb8','rb4')]:
            row=await game.ev('args=>jumpPair(args)',[angle,left,right])
            data.append(row)
            print(left,right,str(row)[:380],flush=True)
        assert not game.err,game.err
        assert sum(all(r['takeoffs']) for r in data)>=3
        for r in data:
            assert r['separation']>.72,r
            if all(r['takeoffs']):
                assert r['air']>1 and min(r['jumps'])>.08,r
            assert r['samples'] and r['self']==r['cross']==0,r

if __name__=='__main__':asyncio.run(main())
