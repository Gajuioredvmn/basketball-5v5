"""Foul-line broadcast. Test the live camera and controls over a moving foreground."""
import asyncio
import json
import os
from ft_return import G, SEED, START, SWAP, RETURN

setup, sep, _ = RETURN.partition(' const feed={')
assert sep
SHOT = setup + r"""
 const block=g.teams[1][3],cam=g.camera;
 g.CU.q.length=0;
 g.CU.q.push([q,2.1,.12]);
 g.renderer.render=()=>{};
 const project=p=>p.clone().project(cam);
 const head=p=>b.pos.clone().fromArray(p.A.body.P,15);
 const people=[...g.players,...g.refs].filter(p=>p!==q && p.A && !p.hidden);
 let yaw,first,last,got=false,passed=false;
 let moved=0,wait=0;
 let scale=0,off=0,edge=0,load=0,flight=0,bounce=false,miss=0,portrait=0;
 for(let i=0;i<4.5*hz;i++){
   if(i===Math.round(1.28/dt))ft.t=4.55;
   if(g.CIN.p){g.CIN.skip=true;g.cineStep(dt)}
   if(second && g.CU.p){
     yaw??=g.CU.yaw;
     const z=1.9-i*dt*2.4;
     const x=q.pos.x+.95*Math.sin(yaw)+z*Math.cos(yaw),y=q.pos.z+.95*Math.cos(yaw)-z*Math.sin(yaw);
     g.setPos(block,x,y,yaw);block.A.an.place(x,y,yaw);
   }
   g.tick(1,dt);
   const aiming=ft.stage==='aim',serve=!!ft.b?.serve;
   if(serve!==passed || aiming || !i){
     g.render(dt);
     const visible=id=>document.getElementById(id).getClientRects().length>0;
     if(visible('b1')!==aiming || visible('b2') || visible('b3'))miss++;
   }else g.camStep(dt);
   if(!passed && serve)wait=i;
   // A foreground crossing should not shove a waiting rebounder
   // into the next space or reset the ten-second free throw clock.
   if(!serve && !aiming)for(const p of g.players){
     if(p===block || p===q || !p.onCourt || !p.ftSpot)continue;
     moved=Math.max(moved,Math.hypot(p.pos.x-p.ftSpot.x,p.pos.z-p.ftSpot.z));
   }
   passed=serve;
   if(g.CU.p){
     const pos=head(q),d=pos.distanceTo(cam.position),c=project(pos);
     if(g.CU.p!==q || serve || aiming)throw Error('portrait over a live ball');
     first??=i;
     if(last!==undefined && last!==i-1)throw Error('second cut');
     last=i;
     portrait++;
     off=Math.max(off,Math.abs(c.x),Math.abs(c.y));
     for(const o of people){
       const h=head(o),c=project(h);
       if(c.z< -1||c.z>1||Math.abs(c.x)>1.10||Math.abs(c.y)>1.18)continue;
       scale=Math.max(scale,d/h.distanceTo(cam.position));
     }
   }
   if(serve){
     if(ft.b?.to)flight++;
     else load++;
     for(const p of [head(q),head(r),b.pos,...[0,1].map(j=>b.pos.clone().fromArray(r.A.palm(j,[])))]){
       const c=project(p);
       edge=Math.max(edge,Math.abs(c.x),Math.abs(c.y));
     }
     if(b.pos.y<.22)bounce=true;
   }
   if(aiming){got=b.holder===q;break}
 }
 const pct=x=>Math.round(x*100);
 return {model:q.model,hz,side,walk:second,portrait,first,last,scale:pct(scale),
   moved:pct(moved),wait:Math.round(1000*wait/hz),off:pct(off),edge:pct(edge),load,flight,bounce,miss,got};
}"""

async def main():
    os.environ['INIT']=SEED
    view=tuple(map(int,os.getenv('FT_VIEW','844,390').split(',')))
    async with G(8042,view,'manual&fast&botinput&norender&seed=7&pr=.35') as g:
        assert (await g.ev(START))[0]=='live'
        await g.pg.wait_for_function('()=>__g.roster.flat().every(p=>p.A)',timeout=120000)
        for slot in map(int,os.getenv('FT_SLOTS','4,6').split(',')):
            await g.ev(SWAP,slot)
            try:
                for hz in map(int,os.getenv('FT_HZ','30,120').split(',')):
                    for side in (1,-1):
                        for walk in (False,True):
                            await g.ev("n=>{resetRandom(n);__g.newGame();__g.S.introT=99}",7+slot)
                            row=await g.ev(SHOT,[hz,side,walk])
                            print(json.dumps(row),flush=True)
                            assert row['miss']==0 and row['got'] and row['bounce'],row
                            assert row['load']>.25*hz and row['flight']>.48*hz,row
                            assert row['edge']<=92 and row['off']<=45,row
                            # A lens crossing should interrupt the portrait
                            # before an extra face gets as big as the shooter.
                            assert row['scale']<=72,row
                            if walk:
                                assert 0<row['portrait']<.85*hz,row
                            else:
                                assert row['portrait']>.70*hz,row
            finally:
                await g.ev(SWAP,slot)
        assert not g.err,g.err

if __name__=='__main__':
    asyncio.run(main())
