# 上籃的球路：有沒有從下面穿過籃網或籃框   laypath.py [tags]
from play import *
JS = '''([n,tag,LAT])=>{const g=__g,I=g.inp;g.startPractice(false);const p=window.P=g.ctrl;p.sid=n;p.lefty=[0,109,125].includes(n);p.A.hand=p.lefty?0:1;const s=g.S.attack[0],lt=LAT;const st=tag==='lP';g.setPos(p,s*(12.6-(st?1.5:6.2)),lt*(st?.45:1),s*1.57);p.forceLay=null;
 I.mag=st?0:.85;const go=()=>{const dx=s*12.6-p.pos.x,dz=(tag==='lR'?-Math.sign(lt)*.6:0)-p.pos.z,l=Math.hypot(dx,dz);I.x=dx/l;I.z=dz/l;};go();I.sprintHeld=false;I.b1=I.b1Down=I.b1Up=false;let i=0;const D=()=>Math.hypot(s*12.6-p.pos.x,p.pos.z);
 if(!st)for(;i<200&&D()>4.2;i++){go();g.tick(1);}else for(;i<20;i++)g.tick(1);
 I.b1=true;I.b1Down=true;for(let k=0;k<90&&!p.action;k++){go();g.tick(1);if(p.queue||p.appr||p.action)I.b1Down=false;}I.b1Down=false;I.b1=false;const A=p.A.an.act,nm=A&&A.name;let prev=null,cross=null,net=0,rel=null;
 for(let k=0;k<200;k++){g.tick(1);const b=g.ball;if(b.state==='shot'){const r=Math.hypot(b.pos.x-s*12.725,b.pos.z);if(!rel)rel=[+(s*b.pos.x-12.725).toFixed(2),+b.pos.y.toFixed(2),+b.pos.z.toFixed(2)];if(b.vel.y>0&&b.pos.y>2.62&&b.pos.y<3.0&&r<.24)net++;if(prev&&prev.y<3.05&&b.pos.y>=3.05&&b.vel.y>0)cross=+r.toFixed(2);prev={y:b.pos.y};}else if(prev)break;}
 return [nm,rel,cross,net,p.action];}'''
async def main():
    tags = sys.argv[1].split(',') if len(sys.argv) > 1 else ['lA', 'lP', 'lR']; bad = 0; N = 0
    async with G(q='manual&fast&pr=.5&botinput&norender', size=(300, 200)) as g:
        for tag in tags:
            for n in [3, 11, 7, 23, 34, 0, 8, 15, 20, 42, 101, 105, 109, 121, 133, 102, 110, 114, 125, 150]:
                for lat in (2.4, .6, -.6, -2.4):
                    r = await g.ev(JS, [n, tag, lat]); N += 1
                    if r[3] or (r[2] is not None and r[2] < .33): bad += 1; print(tag, n, lat, r)
    print('總共', N, '有問題', bad)
asyncio.run(main())
