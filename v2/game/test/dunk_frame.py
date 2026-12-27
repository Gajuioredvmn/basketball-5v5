"""Require a visible made basket before freezing, including hand contact before release."""
import asyncio
from play import G

CLIPS = [7, 23, 34, 109, 42, 15, 20, 121, 133, 114, 125, 150]

RUN = r'''n => {
 const g=__g, I=g.inp, C=g.CIN, dt=1/60;
 if(C.p){ C.skip=true; g.cineStep(dt); }
 // Run the animation on its own player, using the practice slot and basket.
 const t=+(n>=100), team=g.roster[t], j=team.findIndex(q=>q.num===n%100);
 const old=g.roster[0][2], who=team[j];
 g.roster[0][2]=who; team[j]=old; who.team=0;
 g.startPractice(false);
 const p=g.ctrl;
 p.sid=n; p.A.hand=p.lefty?0:1;
 p.sta=1; p.forceMake=true; p.forceDK='dD';
 const s=g.S.attack[0], z=p.lefty?-2.4:2.4;
 g.setPos(p,s*5.4,z,Math.atan2(s*7.2,-z));
 const aim=()=>{
   const x=s*12.6-p.pos.x, z=-p.pos.z, d=Math.hypot(x,z);
   I.x=x/d; I.z=z/d;
   return d;
 };
 Object.assign(I,{mag:1,sprintHeld:true,b1:false,b1Down:false,b1Up:false});
 for(let i=0;i<200 && aim()>5;i++)g.tick(1);
 I.b1=I.b1Down=true;
 for(let i=0;i<90 && !p.action;i++){
   aim(); g.tick(1);
   if(p.queue||p.appr||p.action)I.b1Down=false;
 }
 I.b1=I.b1Down=false;
 if(!p.dunk)throw Error('No dunk for '+n);
 const rim=p.dunk.rim, ball=g.ball, b=ball.pos, B=p.A.body.P;
 const offset=()=>Math.hypot(b.x-rim.x,b.z-rim.z);
 const point=k=>new g.THREE.Vector3().fromArray(B,k*3);
 const elbow=k=>{
   const e=point(k+1);
   return Math.round(point(k).sub(e).angleTo(point(k+2).sub(e))*180/Math.PI);
 };
 const skinGap=h=>{
   const A=p.A,M=A.body.sk.data, att=A.body.c.geo0.attributes, pos=att.position.array, J=att.skinIndex.array, W=att.skinWeight.array;
   let gap=Infinity;
   for (const i of A.S.hand[h].surface) {
     let x=0,y=0,z=0,w=0;
     for (let j=4*i; j<4*i+4; j++) {
       const q=W[j], m=16*J[j];
       if(!q)continue;
       for(let d=0;d<4;d++){
         const s=q*(d===3 ? 1 : pos[i*3+d]);
         x+=M[m+4*d]*s; y+=M[m+4*d+1]*s; z+=M[m+4*d+2]*s;
       }
       w+=q;
     }
     if(w)gap=Math.min(gap, Math.hypot(x/w-b.x,y/w-b.y,z/w-b.z)-.12);
   }
   return Math.round(gap*1000);
 };
 // Check live joints leading up to the ink frame. A rigid reach can still
 // touch the ball and satisfy a single-frame extension test.
 const drive=new Set(), curl=[1,-1];
 let frame=null, portrait=null, hang=false, through=false,driveFrame=null;
 let scoredAt=-1,clearFrames=0,armMin=0;
 const clip=p.A.an.act.name,two=p.dunk.two,hand=p.dunk.hand;
 const elbows=()=>(two?[7,11]:[hand?11:7]).map(elbow);
 for(let i=0;i<400 && (C.p || !through);i++){
   const d=g.cineStep(dt);
   if(d)g.tick(1,d);
   if(p.dunk && ball.holder===p && p.A.fixU>=.34 && p.A.fixU<=.79) {
     const h=p.dunk.hand, tip=p.A.body.fp[h][11];
     drive.add(elbow(h?11:7));
     curl[0]=Math.min(curl[0],tip);
     curl[1]=Math.max(curl[1],tip);
   }
   // Preserve the original elbow and hand contact checks, now on the
   // driving arm before release instead of demanding a premature freeze.
   if(ball.holder===p && p.A.fixU>=.75 && b.y>=rim.y+.12 && offset()<.194){
     const angles=elbows(),angle=Math.min(...angles);
     if(angle>armMin){
       armMin=angle;
       driveFrame={mm:(two?[0,1]:[hand]).map(skinGap),angles};
     }
   }
   if(C.through && scoredAt<0)scoredAt=i;
   if(C.st==='rise' && b.y<rim.y-.12 && C.through)clearFrames++;
   if(C.st==='ink1' && !frame){

     C.full=!new URLSearchParams(location.search).has('norender');
     frame={...driveFrame,clip,two,height:b.y-rim.y,
            offset:offset(),held:!!ball.holder,vy:ball.vel.y,clearFrames,
            counted:g.S.pr.counted===ball.shot && !!ball.shot,after:scoredAt<0?-1:(i-scoredAt)*dt};
   }
   if(C.st==='ink2' && !portrait){
     // Actually draw the close-up. A finite yaw alone cannot catch a
     // NaN camera distance, an empty portrait or a hand across the eyes.
     const body=p.A.body,pose=body.D.slice();
     g.cineFrame(dt);
     const sight=g.portraitSight(body.sk.data,point,body.c.build.headScale||1,b);
     const lens=g.camera.position,view=lens.clone().sub(sight.center).normalize();
     portrait={
       center:sight.center.clone().project(g.camera).toArray(),
       facing:view.dot(sight.forward),gap:sight.gap(lens),
       frozen:pose.every((x,j)=>x===body.D[j])
     };
   }
   if(p.action==='hang')hang=true;
   if(hang && b.y<rim.y && offset()<.10 && ball.vel.y<0)through=true;
 }
 g.roster[0][2]=old; team[j]=who; who.team=t; delete p.sid;
 return {name:who.name,frame,portrait,hang,through,drive:drive.size,curl:curl[1]-curl[0],nan:window.__nanIK||0};
}'''


async def main():
    async with G(q='manual&fast&pr=.5&botinput&seed=7', size=(480, 240)) as game:
        await game.pg.wait_for_function('__g.INKER', timeout=30000)
        for n in CLIPS:
            r = await game.ev(RUN, n)
            print(n, r)
            f = r['frame']
            assert f and f['clip'] == f'dD{n}' and not f['held'], r
            assert f['counted'] and f['after']>=.16 and f['clearFrames']>=3, f
            assert f['height'] <= -.24 and f['offset'] < .225 and f['vy']<0, f
            assert min(f['angles']) >= 145, f
            assert r['drive']>=4 and r['curl']>.055, r
            assert all(abs(gap) <= 5 for gap in f["mm"]), f
            shot = r['portrait']
            assert shot and shot['frozen'] and shot['facing'] > .72, shot
            x, y, z = shot['center']
            assert abs(x) < .4 and abs(y) < .45 and -1 < z < 1, shot
            assert shot['gap'] > 0, shot
            assert r['hang'] and r['through'] and not r['nan'], r
        assert not game.err


if __name__ == '__main__':
    asyncio.run(main())
