"""Project the real shot, rim and net through the broadcast camera, including the change of possession."""
import asyncio
from aishot import RESET
from play import G

INIT = """()=>{const g=__g,S=g.S;for(let i=0;i<900&&S.phase!=='live';i++){
 if(S.phase==='intro')S.introT=99;g.tick(1);
}return S.phase}"""

SHOT = """([sign,u,z,pull,make,hz,kind='jump'])=>{__g.S.attack=[-sign,sign];""" + RESET + """
 const p=off[1],b=g.ball,c=g.camera,dt=1/hz;
 at(p,u,z,Math.atan2(u*a,-z));
 off.forEach((q,i)=>{if(i!==1)at(q,3+i,-4+i*2)});
 def.forEach((q,i)=>at(q,11+i,-4+i*1.7));
 g.giveBall(p,'pass'); p.forceMake=make;
 p.vel.x=pull?3*a:0;
 g.CAM.cut=true;
 const step=()=>{g.updateCamera(dt); c.updateMatrixWorld()};
 step();
 if(kind==='hook'){
   // Make the CPU post up and choose the hook, then restore the normal
   // random stream before the actual release and the scoring decision.
   const random=Math.random;
   p.post={};p.fakeT=-9;
   try{Math.random=()=>.25;g.startShot(p,'jump')}finally{Math.random=random}
 }else if(kind==='layup'){
   p.vel.set(a*u,0,-z).normalize().multiplyScalar(4);
   g.startShot(p,'float');
 }else g.startShot(p,pull?'pull':'jump');
 const project=y=>new g.THREE.Vector3(bx,y,0).project(c);
 const stats={clip:p.A.an.act?.name,flight:0,net:0,edge:0,arc:0,finish:0,post:0,points:0};
 const score=S.score[1];
 let released=false;
 for(let i=0;i<hz*4;i++){
   g.tick(1,dt);step();
   if(b.shot?.kind===kind)released=true;
   if(!released)continue;
   if(S.phase==='inbound'||b.holder)break;
   if(S.score[1]===score && S.goal)throw Error('score before confirmation');
   const rim=project(3.048), net=project(2.55), back=project(3.96);
   const ball=b.pos.clone().project(c);
   stats.edge=Math.max(stats.edge,Math.abs(rim.x),Math.abs(net.y),Math.abs(back.y));
   if(b.state==='shot' && !b.missed){
     stats.flight+=dt;
     stats.arc=Math.max(stats.arc,Math.abs(ball.x),Math.abs(ball.y));
   }
   if(b.pos.y<3.36 && b.vel.y<0 && Math.hypot(b.pos.x-bx,b.pos.z)<.7){
     stats.net++;
     stats.finish=Math.max(stats.finish,Math.abs(rim.x),Math.abs(rim.y));
   }
   if(S.score[1]>score){
     if(S.goal?.side!==sign || S.goal.pts!==S.score[1]-score)throw Error('incorrect points or side');
     stats.post+=dt;
     stats.points=S.score[1]-score;
     stats.finish=Math.max(stats.finish,Math.abs(rim.x),Math.abs(rim.y));
     if(stats.post>.65)break;
   }else if(b.missed && b.pos.y<2)break;
 }
 return stats;
}"""

async def main():
    async with G(q='auto&manual&fast&pr=.45&botinput&norender&seed=7&q=300', size=(1280,560)) as game:
        assert await game.ev(INIT)=='live'
        for sign in [1,-1]:
            for case in [(7.4,2,False,True,60),(5,-2,True,True,30),(4,.6,False,True,60),
                         (1,6.95,False,True,120),(1,-6.95,False,True,60),(7.5,0,False,False,60)]:
                u,z,pull,make,hz=case
                s=await game.ev(SHOT,[sign,*case])
                print(sign,case,s,flush=True)
                assert s['flight']>.4 and s['arc']<.95 and s['edge']<.96, s
                assert s['net'] and s['finish']<.51, s
                if make:
                    assert s['points']==(2 if u in (4,5) else 3) and s['post']>.6, s
                else:
                    assert not s['points'], s
            for kind in ('hook','layup'):
                for made in (True,False):
                    s=await game.ev(SHOT,[sign,3.2,1.25,False,made,60,kind])
                    print(sign,kind,made,s,flush=True)
                    assert s['flight']>0 and s['arc']<.95 and s['edge']<.96, s
                    if made:
                        assert s['net'] and s['finish']<.51 and s['points']==2 and s['post']>.6, s
                    else:
                        assert not s['points'], s
        assert not game.err

if __name__ == '__main__':
    asyncio.run(main())
