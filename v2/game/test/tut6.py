from play import *; from tut import BOT
async def main():
    step = int(sys.argv[1])
    async with G(q='manual&fast&pr=.5&botinput&norender', size=(844, 390)) as g:
        await g.ev('(i)=>{__g.startPractice(true);__g.S.tut.i=i;__g.S.tut.ev={};__g.S.tut.t=0}', step); 
        await g.ev('''()=>{const g=__g;const o=g.tick;let last='';window.LG=[];const T=g.tick.bind(g);g.tick=(n)=>{T(n);const p=g.ctrl,k=p.action+'|'+g.ball.state;window.kk=(window.kk||0)+1;if(k!==last||kk%30===0){last=k;LG.push([kk,g.S.tut&&g.S.tut.wait||0,B.far?1:0,+g.inp.mag.toFixed(1),k,+Math.hypot(p.pos.x-12.725,p.pos.z).toFixed(1),+p.vel.length().toFixed(1),g.inp.b1?1:0,p.queue?1:0,p.appr?1:0,p.drib?1:0]);}}}''')
        print(await g.ev(BOT, 20)); print(await g.ev('LG.slice(0,50)')); print(await g.ev('window.__shots'))
asyncio.run(main())
