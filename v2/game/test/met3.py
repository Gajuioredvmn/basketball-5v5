# 力道條放開後的結果：完美／不錯／太早／太晚
from play import *
async def main():
    ims = []
    async with G(q='manual&fast&pr=2&botinput', size=(844, 390)) as g:
        await g.ev('__g.startPractice(false)')
        for off in (0, .075, -.2, .26):
            r = await g.ev('''([u,v,off])=>{const g=__g,p=g.ctrl;g.S.pr.ret=null;g.S.meterHold=0;if(p.A.an.act)p.A.an.endAct();p.action=null;p.sh=null;p.shotGrade=null;g.setPos(p,12.725-u,v,Math.PI/2);g.ball.pos.set(0,-5,0);g.ball.state="held";g.ball.holder=p;p.A.take(p.pos.x,1.1,p.pos.z,"hold");p.drib=false;p.usedDrib=false;g.inp.mag=0;for(let i=0;i<70;i++)g.tick(1);g.CAM.cut=true;g.render(1/60);g.inp.b1=true;g.inp.b1Down=true;for(let i=0;i<30&&!p.sh;i++)g.tick(1);let n=0;for(let i=0;i<140;i++){if(p.sh&&p.sh.up==null&&p.sh.t>=p.sh.T+off){g.inp.b1=false;g.inp.b1Up=true;}if(document.getElementById('meter').classList.contains('flash')&&g.S.meterHold>0){if(n++>1)break;}g.tick(1);if(i%2==0)g.render(1/30);}g.render(1/60);const m=document.getElementById('meter');document.head.insertAdjacentHTML('beforeend','<style>#meter,#meter *{animation-duration:9999s!important;animation-delay:-2400s!important}</style>');setInterval(()=>m.classList.add('flash'),5);return [m.dataset.r,m.className,+g.S.meterHold.toFixed(2),p.shotGrade]}''', [7.6, 1.5, off]); print(off, r); await g.pg.wait_for_timeout(120); ims.append((await g.shot(q=93)))
    a = [im.crop((120, 60, 480, 330)).resize((900, 675), Image.LANCZOS) for im in ims]; grid(a, 2, '/tmp/met.jpg', 90)
asyncio.run(main())
