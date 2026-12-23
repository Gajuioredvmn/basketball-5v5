# 死球畫面：從吹哨開始每隔幾秒拍一張（用比賽鏡頭，含特寫）  deadfilm.py out.jpg 種類(foul|viol|score|end) [間隔秒] [張數] [種子] [第幾次] [0=比賽鏡頭 1=近景環繞]
from play import *
async def main():
    a = sys.argv; kind = a[2]; dt = float(a[3]) if len(a) > 3 else .4; n = int(a[4]) if len(a) > 4 else 16; sd = int(a[5]) if len(a) > 5 else 1; K = int(a[6]) if len(a) > 6 else 1; near = int(a[7]) if len(a) > 7 else 0; ims = []
    async with G(q='manual&fast&pr=1.5&q=300&botinput', size=(844, 390)) as g:
        await g.ev('(seed)=>{let s=seed*7919+1;Math.random=()=>{s=(s+0x6D2B79F5)|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};const g=__g;g.newGame();g.S.introT=99;document.querySelectorAll(".btns,#joy,#pad").forEach(e=>e.style.visibility="hidden");}', sd)
        r = await g.ev('''([kind,K])=>{const g=__g,S=g.S;let c=0,pf=0,ph="";const fk=()=>Object.values(S.fk||{}).reduce((a,b)=>a+b,0);pf=fk();let sc=S.score[0]+S.score[1];for(let i=0;i<90000;i++){g.tick(1);g.ctrl=null;if(S.phase==="intro")S.introT=99;if(S.phase==="replay")S.replay.t=99;if(S.phase==="timeout")S.showT=0;if(S.phase==="break")document.getElementById("brkBtn").click();if(S.phase==="over"){if(kind==="end")return "end";g.newGame();S.introT=99;}
          let hit=false;if(kind==="foul"&&S.phase==="dead"&&ph!=="dead"&&S.next&&S.next.ft)hit=true;if(kind==="viol"&&S.phase==="dead"&&ph!=="dead"&&fk()===pf&&S.next&&!S.next.live)hit=true;if(kind==="score"&&S.score[0]+S.score[1]!==sc)hit=true;pf=fk();sc=S.score[0]+S.score[1];ph=S.phase;if(hit&&++c>=K)return JSON.stringify(S.next&&{ft:S.next.ft,kind:S.next.kind});if(i%2===0){g.updateCamera(1/30);}}return null;}''', [kind, K]); print(r)
        for i in range(n):
            await g.ev('([n,near])=>{const g=__g;for(let i=0;i<n;i++){g.tick(1);if(g.S.phase==="replay")g.S.replay.t=99;g.updateCamera(1/60);g.updateFaces(1/60);}g.step(1);if(near&&!g.CU.p){const c=g.camera,b=g.players;let x=0,z=0;for(const p of b){x+=p.pos.x/10;z+=p.pos.z/10;}if(near===2){window._bx=window._bx==null?g.ball.pos.x:window._bx+(g.ball.pos.x-window._bx)*.5;window._bz=window._bz==null?g.ball.pos.z:window._bz+(g.ball.pos.z-window._bz)*.5;x=window._bx;z=window._bz;c.position.set(x*.86,2.4,z+6.2);}else c.position.set(x,2.6,z+8.5);c.fov=34;c.aspect=844/390;c.updateProjectionMatrix();c.lookAt(x,1.0,z);c.updateMatrixWorld();g.stage.render(c);}}', [int(dt * 60) - 1, near]); ims.append(await g.shot(q=90))
        s = await g.ev('()=>__g.players.map(p=>p.num+":"+(p.blh||[]).slice(-3).join("/")).join("  ")'); print(s, g.err[:2])
    grid(ims, 3, a[1], 88)
asyncio.run(main())
