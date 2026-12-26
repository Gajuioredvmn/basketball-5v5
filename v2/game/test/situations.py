"""Practice mode, all actions initiated by joystick/button input."""
import asyncio
import sys

from play import G

JS=r'''kind=>{
 const g=__g,I=g.inp;g.startPractice(false);const p=g.ctrl;
 const drive=['pull','float','lay','tom','two','spin','reverse','clutch','euro'].includes(kind), z=kind==='reverse'?5:0;
 Object.assign(I,{x:0,z:0,mag:0,sprintHeld:false,b1:false,b1Up:false,b1Down:false,b4Down:false});

 const bx=12.725,dist=()=>Math.hypot(bx-p.pos.x,p.pos.z);
 g.setPos(p,bx-(kind==='reverse'?1.7:drive?9:kind==='post'?3.3:6.3),z,kind==='reverse'?Math.PI-.28:Math.PI/2);
 for(let i=0;i<40;i++)g.tick(1);
 if(drive){
  I.mag=1;I.x=z?.3:1;I.z=z?-.954:0;I.sprintHeld=['tom','two'].includes(kind);
  for(let i=0;i<180&&dist()>(kind==='pull'?5.8:kind==='two'?3.4:kind==='float'?5.6:kind==='reverse'?3.9:4.8);i++)g.tick(1);
 }
 if(['post','behind','xover','hesi','cross','spin','stepback'].includes(kind)){
   if(kind!=='post'){[I.x,I.z]={behind:[0,1],xover:[1,0],hesi:[0,-1],cross:[.71,.71],stepback:[.71,-.71],spin:[1,0]}[kind];I.mag=1}
   if(kind==='post') I.footHold=true;else I.b4Down=true;
   g.tick(1);I.b4Down=false;
   if(kind==='spin'){for(let i=0;i<6;i++)g.tick(1);I.b4Down=true;g.tick(1);I.b4Down=false}
   for(let i=0;i<135;i++){g.tick(1);if(kind==='post'&&p.A.an.act?.post)return p.A.an.act.name;
    if(kind!=='post'&&kind!=='spin'&&p.action==='move')return p.lastMove;
    if(kind==='spin' && p.lastMove==='spin' && !p.action)break;}
   if(kind!=='spin'||p.lastMove!=='spin')return ['miss',p.action,p.lastMove,p.post,p.drib,p.A.an.act?.name,p.facing,p.pos,p.A.bl.fly,p.A.an.goal.yaw,p.queue?.t];
 }
 if(kind==='fade'){I.mag=1;I.x=-1}
 if(kind==='pull')I.mag=I.x=0;
 if(kind==='float')I.mag=I.x=.58;
 if(kind==='euro'){I.x=.55;I.z=.835}
 const d=dist();I.b1Down=I.b1=true;g.tick(1);I.b1Down=false;
 let name='',release=false,hang=false,clutch=false,peak=0,gap=0;
 for(let i=0;i<140;i++){
   if(p.action==='layup'&&kind==='clutch'&&p.A.an.act.air&&!p.clutched)I.b4Down=true;
   if(i===16){I.b1=false;I.b1Up=true}
   g.tick(1); I.b1Up=I.b4Down=false;
   if(['layup','shoot','dunk'].includes(p.action)){name=p.A.an.act?.name;peak=Math.max(peak,p.A.an.airH||0);clutch||=!!p.clutched;
    // A wrist-relative palm marker lifts off as the ball rolls onto the fingers.
    // Measure the actual skin on each required hand, including penetration.
    if(p.action==='dunk'&&p.dunk&&p.A.fixU>.4&&p.A.bl.on){
      for(const h of p.dunk.two?[0,1]:[p.dunk.hand])
        gap=Math.max(gap,Math.abs(p.A.handContact(h,[])-.12));
    }
   }
   if(p.released)release=true;if(p.action==='hang'){hang=true;break}
 }
 return [name,+d.toFixed(2),release,clutch,hang,+peak.toFixed(2),+gap.toFixed(3),window.__nanIK||0]
}'''

SHOTS = {
    'set': ('j',), 'fade': ('f',), 'pull': ('p',), 'float': ('lF',),
    'lay': ('l', 'gl'), 'reverse': ('lR', 'gl3'), 'clutch': ('l', 'gl'),
    'euro': ('gl2', 'lB'), 'spin': ('l', 'gl'), 'tom': ('dD7',), 'two': ('gd6',),
}


async def main():
    async with G(q='manual&fast&pr=.4&norender&botinput&seed=35', size=(400, 240)) as game:
        for kind in (sys.argv[1:] or [*SHOTS, 'behind', 'xover', 'hesi', 'cross', 'stepback', 'post']):
            result = await game.ev(JS, kind)
            print(kind, result)
            if kind in SHOTS:
                name, dist, release, clutch, hang, peak, gap, nan = result
                assert name.startswith(SHOTS[kind]) and release and not nan, (kind, result)
                if kind == 'clutch':
                    assert clutch
                if kind in ('tom', 'two'):
                    assert 0 < peak < 1.1 and gap < .012
            elif kind == 'post':
                assert result == 'poI'
            elif kind == 'xover':
                assert result in ('xover', 'dbl')
            else:
                assert result == kind
        assert not game.err


if __name__ == '__main__':
    asyncio.run(main())
