# 投籃的關節曲線：每一格記各關節位置，畫出重心、膝、肩、肘、腕、球的時間曲線，檢查動作順不順（有沒有停頓、突然加速）
# shotcurve.py out.png [背號代號 11] [離框距離 6] [v=0] [提早或延後放開（秒，0＝剛好）] [片段代號 j]
import os, json; from play import *
async def main():
    a = sys.argv; out = a[1]; who = int(a[2]) if len(a) > 2 else 11; u = float(a[3]) if len(a) > 3 else 6; v = float(a[4]) if len(a) > 4 else 0; late = float(a[5]) if len(a) > 5 else 0; tag = a[6] if len(a) > 6 else 'j'
    async with G(port=8456, q='manual&fast&pr=1&botinput&noblur', size=(320, 240)) as g:
        await g.ev('__g.startPractice(false)')
        info = await g.ev('''([u,v,who,tag])=>{const g=__g;const p=g.ctrl,I=g.inp;if(who>=0)p.sid=who;window.P=p;const tx=12.725-u;p.facing=Math.atan2(u,-v);g.setPos(p,tx,v,p.facing);g.ball.state='held';g.ball.holder=p;p.A.take(p.pos.x+.2,1.1,p.pos.z,'hold');p.drib=false;p.usedDrib=false;I.mag=0;for(let i=0;i<60;i++)g.tick(1);if(tag!=='j')p.forceJS=tag+who;I.b1=true;I.b1Down=true;let k=0;for(;k<40&&!p.sh;k++)g.tick(1);const A=p.A.an.act;return [p.name,p.sid,A&&A.name,A&&A.ev,A&&A.c.s,p.sh&&p.sh.T,p.facing,k]}''', [u, v, who, tag]); print(info)
        rec = await g.ev('''([late])=>{const g=__g,p=P,R=[];for(let i=0;i<150;i++){if(p.sh&&p.sh.up==null&&p.sh.t>=p.sh.T+late&&g.inp.b1){g.inp.b1=false;g.inp.b1Up=true;}g.tick(1);const b=p.A.body,an=p.A.an;const pm=new Float32Array(6);p.A.palm(1,pm,0);p.A.palm(0,pm,3);R.push({D:Array.from(b.D.slice(0,22*4)).map(x=>+x.toFixed(5)),P:Array.from(b.P.slice(0,22*3)).map(x=>+x.toFixed(4)),pm:Array.from(pm).map(x=>+x.toFixed(4)),ball:[g.ball.pos.x,g.ball.pos.y,g.ball.pos.z].map(x=>+x.toFixed(4)),f:an.act?+(an.f-an.act.c.s).toFixed(2):null,act:p.action,rel:p.released?1:0,jy:+p.jy.toFixed(3),st:g.ball.state,pos:[p.pos.x,p.pos.z],ov:an.ov?1:0});if(!p.action&&i>100)break;}return R;}''', [late])
    json.dump({'info': info, 'rec': rec}, open(out.replace('.png', '.json'), 'w'))
asyncio.run(main())
