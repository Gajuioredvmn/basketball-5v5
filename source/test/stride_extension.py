"""Test the rendered hip/knee/ankle positions for all 20 players."""
import asyncio
from statistics import median
from play import G

# Angles measure flexion, so a straight knee is zero. Wait for the
# transition and acceleration before sampling, then follow two seconds.
CHECK=r"""()=>{
 const g=__g,dt=1/60;
 let state=17;
 Math.random=()=>((state=Math.imul(state,1664525)+1013904223>>>0)/4294967296);
 g.newGame();g.S.introT=99;g.tick(40);
 const all=[];
 for(const p of g.roster.flat()){
   const A=p.A,an=A.an,B=A.body.P;
   A.drop();p.action=p.cel=p.follow=p.fallen=p.dunk=p.post=p.unhook=null;
   if(an.act)an.endAct();
   an.ov=an.pin=an.pinFn=null;an.pvOn=false;
   const row={id:p.num+100*p.team};all.push(row);
   for(const [mode,sp] of [['rest',0],['ready',0],['low',0],['free',5.6],['ready',6.7],['drib',5.5]]){
     const result=row[mode+sp]={stand:[],push:[],both:[180,180],jump:0,slip:0};
     g.setPos(p,-9,1,Math.PI/2);A.setMode(mode);
     Object.assign(an.goal,{vx:sp,vz:0,tx:null,tz:null,yaw:Math.PI/2});
     const before=[null,null],prior=[null,null],leg=k=>new g.THREE.Vector3().fromArray(B,k*3);
     for(let i=0;i<180;i++){
       g.stepActor(p,dt);
       if(i<60)continue;
       let extended=180;
       for(let h=0;h<2;h++){
         const j=h?18:14,ankle=leg(j+2),knee=leg(j+1),foot=an.feet[h];
         const angle=knee.clone().sub(leg(j)).angleTo(ankle.clone().sub(knee))*180/Math.PI;
         if(!Number.isFinite(angle))throw Error('invalid leg pose '+row.id);
         extended=Math.min(extended,angle);
         result.both[h]=Math.min(result.both[h],angle);
         if(before[h]!=null)result.jump=Math.max(result.jump,Math.abs(angle-before[h]));
         before[h]=angle;
         if(foot.con && ankle.x-B[0]<-.18*A.k)result.push.push(angle);
         const toe=leg(j+3);
         if(foot.lock && prior[h] && !sp){
           const travel=toe.clone().sub(prior[h]);travel.y=0;
           result.slip=Math.max(result.slip,travel.length());
         }
         prior[h]=foot.lock?toe:null;
       }
       result.stand.push(extended);
     }
   }
 }
 return all;
}"""

async def main():
    async with G(port=8941, q='auto&manual&fast&pr=.3&norender&botinput&seed=7',size=(480,240)) as game:
        await game.pg.wait_for_function('__g.roster.flat().every(p=>p.A)',timeout=120000)
        players=await game.ev(CHECK)
        assert not game.err,game.err
    assert len(players)==20
    for key in ['rest0','ready0','low0','free5.6','ready6.7','drib5.5']:
        rows=[p[key] for p in players]
        angles=[v for r in rows for v in r['stand']]
        push=[v for r in rows for v in r['push']]
        print(key,'median flexion',round(median(angles),1),'trailing support',round(median(push),1) if push else '-',
              'max change',round(max(r['jump'] for r in rows),1),'peak stationary drift',round(max(r['slip'] for r in rows),4))
    for p in players:
        rest,ready,low=[median(p[key]['stand']) for key in ('rest0','ready0','low0')]
        assert 5<rest<20 and rest<ready<low, (p['id'],rest,ready,low)
        for key in ('free5.6','ready6.7'):
            r=p[key]
            assert min(r['both'])>4 and max(r['both'])<30,(p['id'],key,r['both'])
            assert r['jump']<16,(p['id'],key,r['jump'])
        for key in ('rest0','ready0'):
            assert p[key]['slip']<.015,(p['id'],key,p[key]['slip'])

if __name__=='__main__':
    asyncio.run(main())
