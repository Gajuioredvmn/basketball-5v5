"""Check replay history across a full wrap, substitution and roster reset."""
import asyncio
from play import G


CHECK = r"""()=>{
 const g=__g, S=g.S, ball=g.ball;
 g.renderer.render=()=>{};
 S.phase='live';
 const p=g.players[0],q=g.players[1],body=p.A.body;
 function record(first,count) {
   for(let i=first;i<first+count;i++){
     body.sk.data[5]=i;
     body.mat.userData.u.uHem.value.z=i/1024;
     body.mat.userData.u.uSweat.value=i/1024;
     body.mat.userData.u.uSweatTime.value=i/32;
     body.mat.userData.u.uBrowDry.value.set(i/1024,i/512);
     body.mat.userData.u.uClothWet.value.set(i/1024,i/512,i/256,i/2048);
     ball.pos.y=i/512;
     g.render(1/30);
   }
 }
 function start() {
   S.highlight={kind:'jump',side:1,who:p};
   return g.startReplay();
 }
 function check(last) {
   if(!start())throw Error('Missing frames');
   const list=S.replay.F;
   if(new Set(list).size!==list.length)throw Error('Aliased replay slots');
   for(let j=0;j<list.length;j++){
     const f=list[j],i=f.L.indexOf(p),id=last-list.length+j+1;
     if(f.m[i*896+5]!==id || f.b[1]!==id/512 || f.kit[i*5+3]!==id/1024 || f.sweat[i]!==id/1024 ||
        f.sweatTime[i]!==id/32 || f.browDry[2*i]!==id/1024 || f.browDry[2*i+1]!==id/512 ||
        f.clothWet[4*i]!==id/1024 || f.clothWet[4*i+1]!==id/512 ||
        f.clothWet[4*i+2]!==id/256 || f.clothWet[4*i+3]!==id/2048 ||
        f.L.includes(q)===!!q.hidden || !Number.isFinite(f.q[3]+f.sq[0]+f.e[i*24]))
       throw Error('Mismatched pose '+id);
   }
   const n=list.length;
   g.tick(1);
   const pose=body.sk.data[5],u=body.mat.userData.u;
   if(!Number.isFinite(pose) || Math.abs(u.uSweat.value*1024-pose)>1e-4 ||
      Math.abs(u.uSweatTime.value*32-pose)>1e-4 ||
      Math.abs(u.uBrowDry.value.x*1024-pose)>1e-4 || Math.abs(u.uBrowDry.value.y*512-pose)>1e-4 ||
      u.uClothWet.value.toArray().some((v,j)=>Math.abs(v*[1024,512,256,2048][j]-pose)>1e-4))throw Error('Replay interpolation');
   S.replay.t=S.replay.T;
   g.tick(1);
   const r=p.A.an.reaction;
   if(S.replay || u.uSweat.value!==r.feel.wet || u.uSweatTime.value!==r.time+r.phase ||
      u.uBrowDry.value.x!==r.feel.responses.wipeLeft || u.uBrowDry.value.y!==r.feel.responses.wipeRight ||
      u.uClothWet.value.toArray().some((v,j)=>v!==r.feel.cloth[j]))
     throw Error('Live sweat clock was not restored');
   S.afterReplay=false;
   S.phase='live';
   return n;
 }
 record(0,230);
 const counts=[check(229)];
 for(const hidden of [true,false]){
   q.hidden=hidden;
   record(0,40);
   if(start())throw Error('Old roster in new recording');
   record(40,144);counts.push(check(183));
 }
 return counts;
}"""


async def main():
    async with G(port=8884, q='auto&manual&fast&pr=.4&norender', size=(844,390)) as game:
        counts = await game.ev(CHECK)
        print('Replay frames checked', counts)
        assert min(counts) >= 120 and not game.err, game.err


if __name__ == '__main__':
    asyncio.run(main())
