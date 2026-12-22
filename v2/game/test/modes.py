from play import *
async def main():
    async with G(q='manual&fast&pr=1&botinput', size=(844, 390)) as g:
        ims = []
        async def snap(n): await g.ev('__g.hud()'); im = await g.shot(q=88); ims.append(im)
        # 三分大賽
        await g.ev('__g.S.mode="three";__g.startThree()'); await g.ev('__g.tick(160);__g.CAM.cut=true;__g.render(1)'); await snap('t1')
        err = await g.ev('''()=>{const g=__g,S=g.S;try{for(let k=0;k<3000&&S.phase==='contest3';k++){const p=g.ctrl;if(p.sh&&p.sh.t>=p.sh.T-.01&&g.inp.b1){g.inp.b1=false;g.inp.b1Up=true;}else if(!p.sh&&!g.inp.b1&&g.ball.holder===p&&!p.action&&k%7===0){g.inp.b1=true;g.inp.b1Down=true;}else if(g.inp.b1&&!p.sh&&!p.action)g.inp.b1=false;g.tick(1);if(k===420||k===700||k===1500)window.__k=k;if(k===430)break;}}catch(e){return e.stack}return JSON.stringify({c:S.c3,ph:S.phase})}'''); print('三分', err); await g.ev('__g.render(1)'); await snap('t2')
        r = await g.ev('''()=>{const g=__g,S=g.S;try{for(let k=0;k<4200&&S.phase==='contest3';k++){const p=g.ctrl;if(p.sh&&p.sh.t>=p.sh.T-.01&&g.inp.b1){g.inp.b1=false;g.inp.b1Up=true;}else if(!p.sh&&!g.inp.b1&&g.ball.holder===p&&!p.action&&k%7===0){g.inp.b1=true;g.inp.b1Down=true;}else if(g.inp.b1&&!p.sh&&!p.action)g.inp.b1=false;g.tick(1);}}catch(e){return e.stack}return JSON.stringify({c:S.c3,ph:S.phase})}'''); print(r); await g.ev('__g.render(1)'); await g.pg.wait_for_timeout(200); await snap('t3')
        # 灌籃大賽
        await g.ev('document.getElementById("brk").classList.remove("show");__g.S.mode="dunk";__g.S.contestOver=false;__g.inp.b1=false;__g.startDunk()'); print(await g.ev('''()=>{const g=__g,S=g.S,I=g.inp;const L=[];try{for(let n=0;n<3;n++){let k=0;for(;k<900;k++){const p=g.ctrl,c=S.cd;if(!c||S.phase!=='contestD')break;const d=Math.hypot(p.pos.x-12.725,p.pos.z);if(c.state==='ready'){I.x=(12.725-p.pos.x)/d;I.z=-p.pos.z/d;I.mag=1;I.sprintHeld=true;if(n===1&&c.style!=='windmill'&&k%5===0)I.b4Down=true;if(d<4.4&&g.ball.holder===p)I.b1Down=true;}else I.mag=0;const s0=c.state;g.tick(1);if(s0==='judge'&&c.state!=='judge')break;if(c.state==='judge'&&c.t<.05){L.push([c.style,c.results.at(-1),k]);if(n===1)break;}}if(n===1)break;}}catch(e){return e.stack}return JSON.stringify({L,ph:S.phase,cd:S.cd})}''')); await g.ev('__g.tick(20);__g.render(1);'); await g.pg.wait_for_timeout(400); await snap('d1')
        for i in range(4): ims[i] = ims[i]
        grid(ims, 2, '/tmp/md.jpg', 88)
asyncio.run(main())
