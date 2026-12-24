# 空中接力特寫：每個人各拍一次   oop.py out.jpg nums...（高雄 +100）  env N 張數 DT 每張幾格 CZ 鏡頭距離
from play import *
import os
async def main():
    A = sys.argv; ims = []; N = int(os.environ.get('N', 12)); DT = int(os.environ.get('DT', 4)); CZ = float(os.environ.get('CZ', 6.5)); W, H = 250, 330
    async with G(q='manual&fast&pr=1.4&botinput&norender&q=300', size=(W, H)) as g:
        await g.ev('document.querySelectorAll("#hud,#sub,.btns,#joy,#meter,#tbtn,#letterbox,#intro").forEach(e=>e.style.visibility="hidden")')
        await g.ev('''()=>{const g=__g,S=g.S;g.newGame();for(let i=0;i<20;i++)g.tick(1);S.introT=99;for(let i=0;i<3000&&!(S.phase==='live'&&g.ball.state==='held');i++)g.tick(1);}''')
        await g.ev(os.environ.get('CAMJS', '()=>{}'))
        for n in [int(x) for x in A[2:]]:
            r = await g.ev('''n=>{const g=__g,S=g.S,t=n>=100?1:0,q=g.roster[t].find(p=>p.num===n%100);if(!q.onCourt){const o=g.teams[t][q.role];o.onCourt=false;q.onCourt=true;q.idx=o.idx;o.idx=-1;g.players.length=0;for(const T of g.roster)for(const p of T)if(p.onCourt)g.players.push(p);for(const T of [0,1]){g.teams[T].length=0;for(const p of g.roster[T])if(p.onCourt)g.teams[T].push(p);g.teams[T].sort((a,b)=>a.idx-b.idx);}q.hidden=false;q.amb=null;}
              S.phase='live';S.poss=t;S.fc=true;S.shotClock=20;S.clock=200;const s=S.attack[t],h=g.teams[t].find(p=>p!==q);for(const p of g.players){if(p.A.an.act)p.A.an.endAct();p.action=null;p.oop=null;p.post=null;p.mv=null;p.keyT=0;}let k=0;for(const p of g.players){if(p===q||p===h)continue;k++;g.setPos(p,-s*(4+k),-6+k*1.4,0);}
              g.setPos(h,s*4.4,-2.6,s*1.57);g.setPos(q,s*8.1,1.7,s*1.57+.3);q.sta=1;q.vel.set(s*3,0,-.5);g.giveBall(h,'pass');window.Q=q;window.HH=h;for(let i=0;i<14;i++){q.scripted=null;g.tick(1);}g.lobPass(h,q);window.PO=q.oop;return [q.name,q.oop&&q.oop.o.n,q.oop.T.toFixed(2)];}''', n); L = []; st = []
            for i in range(260):
                e = await g.ev('''()=>{const g=__g,q=Q;g.tick(1);const h=g.ball.holder===q;return [q.action,h,q.A.an.act?+(q.A.an.f-q.A.an.act.c.s).toFixed(1):-1,g.ball.state,+g.ball.pos.y.toFixed(2),q.A.an.act&&q.A.an.act.ev?+(q.A.an.act.ev.top-q.A.an.act.c.s).toFixed(1):0,q.dunk?1:0]}''')
                st.append(e)
                if e[0] == 'dunkcatch' and not L: L = [i]
                if L and e[2] >= e[5] > 0 and not globals().get('T%d' % n): globals()['T%d' % n] = 1; print('  top', e, await g.ev('()=>{const a=[0,0,0],b=[0,0,0],q=Q;q.A.palm(0,a);q.A.palm(1,b);const p=__g.ball.pos,h=[0,1,2].map(i=>+((a[i]+b[i])/2).toFixed(2)),o=PO.o;return {hand:h,ball:p.toArray().map(x=>+x.toFixed(2)),at:o.at.toArray().map(x=>+x.toFixed(2)),T:[+o.T.x.toFixed(2),+o.T.z.toFixed(2)],root:[+q.A.an.root.x.toFixed(2),+q.A.an.root.z.toFixed(2)],hips:[+q.A.body.P[0].toFixed(2),+q.A.body.P[2].toFixed(2)],left:(PO.T-PO.t).toFixed(3)}}'))
                if L and e[1] and len(L) == 1: L.append(i); d = await g.ev('()=>{const a=[0,0,0],b=[0,0,0];Q.A.palm(0,a);Q.A.palm(1,b);const p=__g.ball.pos;return [0,1,2].map(i=>+((a[i]+b[i])/2-[p.x,p.y,p.z][i]).toFixed(2))}'); print('  接到', e, '手-球', d)
                if L and (i - L[0]) % DT == 0 and (i - L[0]) // DT < N:
                    await g.ev('''([cz])=>{const g=__g;g.render();const p=Q,c=g.camera,s=Math.sign(p.pos.x);for(const o of g.players)o.A.body.group.visible=o===p||o===HH;p.A.body.lod(0);c.position.set(s*(window.CX||8.4),window.CYY||2.0,cz);c.fov=window.CF||36;c.aspect=innerWidth/innerHeight;c.updateProjectionMatrix();c.lookAt(window.CX?s*12.0:(p.pos.x+s*12.2)/2,window.CLY||1.95,0);c.updateMatrixWorld();g.stage.render(c);}''', [CZ]); ims.append(await g.shot(q=88))
                if L and i - L[0] >= max(60, DT * N): break
            print(n, r, '起跳', L, '結果', st[-1])
            while len(ims) % N: ims.append(Image.new('RGB', (W, H)))
        grid(ims, N, A[1], 86)
asyncio.run(main())
