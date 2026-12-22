# 操控反應：推搖桿後多久開始移動、多久到全速、反向轉身多久、放開多久停
from play import *
async def main():
    async with G(q='manual&fast&pr=.5&botinput&norender', size=(600, 300)) as g:
        await g.ev('__g.startPractice(false)')
        for ball in (True, False):
            for sp in (False, True):
                r = await g.ev('''([ball,sp])=>{const g=__g,p=g.ctrl,I=g.inp;g.setPos(p,0,0,Math.PI/2);if(ball){g.ball.state='held';g.ball.holder=p;p.A.take(p.pos.x+.3,1.1,p.pos.z,'hold');}else{g.ball.holder=null;g.ball.state='dead';g.ball.pos.set(0,-5,0);p.A.drop();g.S.pr.idle=-999;}
                 I.mag=0;I.sprintHeld=false;for(let i=0;i<60;i++)g.tick(1);const out={};const run=(x,z,n,m=1)=>{const L=[];I.x=x;I.z=z;I.mag=m;I.sprintHeld=sp;for(let i=0;i<n;i++){g.tick(1);const v=[p.A.an.vx,p.A.an.vz];L.push([p.pos.x,p.pos.z,v[0],v[1],p.facing]);}return L;};
                 let L=run(1,0,90);const full=Math.max(...L.map(a=>a[2]));out.full=+full.toFixed(1);out.t1=L.findIndex(a=>a[2]>1)/60;out.t80=L.findIndex(a=>a[2]>.8*full)/60;out.d05=+(L[29][0]-L[0][0]).toFixed(2);
                 L=run(-1,0,90);out.rev0=L.findIndex(a=>a[2]<=0)/60;out.rev80=L.findIndex(a=>a[2]<-.8*full)/60;out.over=+(Math.max(...L.map(a=>a[0]))-L[0][0]).toFixed(2);
                 L=run(0,1,60);out.t90=L.findIndex(a=>a[3]>.8*full)/60;
                 L=run(0,0,60,0);out.stop=L.findIndex(a=>Math.hypot(a[2],a[3])<.4)/60;out.stopd=+Math.hypot(L[59][0]-L[0][0],L[59][1]-L[0][1]).toFixed(2);return out}''', [ball, sp]); print('持球' if ball else '無球', '加速' if sp else '一般', r)
asyncio.run(main())
