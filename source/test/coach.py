"""Check both sidelines on club changes, tactical signals and timeout huddles.

Exercise the live club selector and loaded skeletons. The bend is the angle
between the forearm segment and the longitudinal axis of the hand bone.
"""
import asyncio
import os
from play import G
from receive_low import SEED, START


RUN = r"""async ([a,b,hz])=>{
  const g=__g,S=g.S,coaches=g.side.coaches;
  const old=coaches.map(c=>c.A.body.group);
  await g.useClubs(a,b,false);
  const dt=1/hz,rows=[];
  for(const c of coaches){
    const {side,coach,A}=c,id=S.clubs[side],body=A.body;
    if(coach.id!==id || id!==[a,b][side] || body.c.name!==coach.model ||
       old[side]!==body.group && old[side].parent)throw Error('old coach on court');
    const u=body.mat.userData.u;
    const look=[...u.uCoachForm.value.toArray(),...u.uCoachCut.value.toArray()];
    const kit=['uJacket','uShirt','uSuit','uClubPin','uCoachHair','uComplexion'].map(
      k=>u[k].value.getHex());
    if(kit.some((k,j)=>k!==coach.kit[j]))throw Error('wrong club colours');
    for(const clip of coach.signals)if(!g.db.by[clip])throw Error('missing '+clip);
    rows.push({id,side,look,kit,frames:0,wrist:0,elbow:0,spread:0,clap:1});
    c.react=c.tx=null;c.wait=c.elapsed=c.due=0;
  }
  const angle=(x,y,z,u,v,w)=>Math.acos(Math.min(1,Math.max(-1,
    (x*u+y*v+z*w)/(Math.hypot(x,y,z)*Math.hypot(u,v,w)))))*180/Math.PI;
  function advance(t,n){
    for(let j=0;j<Math.round(t*hz);j++){
      for(const c of coaches){c.hidden=false;c.A.body.seen=true}
      g.extras.update(dt,false);
      for(const c of coaches){
        // The staff mesh stays hidden until the first scheduled update.
        if(c.due>0 && !rows[c.side].frames)continue;
        const r=rows[c.side],{P,D}=c.A.body;
        if(!P.every(Number.isFinite)||!D.every(Number.isFinite))throw Error('invalid pose');
        for(let h=0;h<2;h++){
          const i=h?36:24,k=h?52:36,d=h?-1:1;
          const x=P[i+3]-P[i],y=P[i+4]-P[i+1],z=P[i+5]-P[i+2];
          const u=D[k],v=D[k+1],w=D[k+2],q=D[k+3];
          const bend=angle(x,y,z,d*(1-2*(v*v+w*w)),2*d*(u*v+w*q),2*d*(u*w-v*q));
          const elbow=angle(x,y,z,P[i]-P[i-3],P[i+1]-P[i-2],P[i+2]-P[i-1]);
          if(bend>r.wrist){r.what=[n,c.amb,j,h];r.wrist=bend}
          r.elbow=Math.max(r.elbow,elbow);
        }
        if(n==='cClap' && c.amb===n && j>hz*.35){
          const l=c.A.palm(0,[]),m=c.A.palm(1,[]);
          const gap=Math.hypot(...l.map((x,i)=>x-m[i]));
          r.clap=Math.min(r.clap,gap);r.spread=Math.max(r.spread,gap);
        }
        r.frames++;
      }
    }
  }
  S.phase='live';S.poss=0;S.screen=[{screener:{}},null];S.shotClock=16;
  g.ball.state='held';
  advance(.23,'screen');
  if(coaches[0].read!=='screen'||coaches[1].read!=='switch')throw Error('missed screen');
  S.shotClock=3;
  advance(1.65,'late');
  if(coaches[0].read!=='hurry'||coaches[1].read!=='hold')throw Error('late clock');
  for(const n of ['cClap','cArms','cHips','gRotate','gTellD','cCrouch','cFist','cAngry']){
    if(!g.db.by[n])throw Error('clip '+n);
    for(const c of coaches)c.react={t:0,n};
    advance(n==='cClap'?1.6:.95,n);
  }
  S.phase='timeout';
  advance(4.2,'timeout');
  if(coaches.some(c=>c.amb!=='cBoard'))throw Error('no board');
  return rows;
}"""


async def main():
    os.environ['INIT']=SEED
    async with G(9158,size=(844,390),q='manual&fast&botinput&norender&seed=7') as game:
        await game.pg.wait_for_function('()=>__g.side.coaches.every(c=>c.A)', timeout=135000)
        assert (await game.ev(START))[0]=='live'
        identity={}
        # Switch both existing staff rigs, then move each club to the other bench.
        for a,b,hz in [(0,1,30),(2,3,60),(4,5,120),(3,2,120),(1,0,60),(5,4,30)]:
            rows=await game.ev(RUN,[a,b,hz])
            for r in rows:
                print(r['id'],hz,r['frames'],r['what'],*[round(r[k],3) for k in
                      ('wrist','elbow','clap','spread')],flush=True)
                look=(tuple(r['look']),tuple(r['kit']))
                assert identity.setdefault(r['id'],look)==look
                assert r['frames']>hz*12 and r['wrist']<=22 and r['elbow']<=148,r
                assert .016<r['clap']<.095 and r['spread']>r['clap']+.1,r
        for k in range(2):
            assert len({v[k] for v in identity.values()})==6
        assert not game.err,game.err
    print('OK 6 clubs, both benches, live and timeout')


if __name__=='__main__':
    asyncio.run(main())
