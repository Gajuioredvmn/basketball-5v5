# 使用者放開搖桿 0.8 秒後，角色還會不會自己飄走（真實比賽中）
from play import *
async def main():
    async with G(q='manual&fast&pr=.5&botinput&norender', size=(600, 300)) as g:
        r = await g.ev('''()=>{document.getElementById('start').click();const g=__g,S=g.S,I=g.inp;S.introT=99;let idle=0,on=false,t=0;const R={n:0,bad:0,cl:{},ex:[]};let p0=null,st=null;
          for(let k=0;k<60*400;k++){ if(k%90===0){on=!on;const a=Math.random()*6.28;I.x=Math.cos(a);I.z=Math.sin(a);I.mag=on?1:0;I.sprintHeld=Math.random()<.4;} g.tick(1); if(S.phase==='break')document.getElementById('brkBtn').click(); if(S.phase==='timeout'){document.getElementById('subGo').click();} if(S.phase==='over')break; const p=g.ctrl; if(!p)continue; if(p!==p0){p0=p;idle=0;}
            if(I.mag===0&&!p.action&&!p.scripted&&S.phase==='live')idle++;else idle=0; if(idle>48){R.n++;const an=p.A.an,v=Math.hypot(an.vx,an.vz),c=an.db.clips[an.db.cid[an.f|0]].n;if(v>.45){R.bad++;const key=(g.ball.holder===p?'持球 ':g.ball.holder&&g.ball.holder.team===0?'進攻 ':'防守 ')+c;R.cl[key]=(R.cl[key]||0)+1;if(R.ex.length<14&&k%7===0)R.ex.push([key,+v.toFixed(2),+Math.hypot(an.sim.vx,an.sim.vz).toFixed(2),+Math.hypot(p.vel.x,p.vel.z).toFixed(2)]);}} }
          return R}'''); print(r['n'], '格靜止，仍移動', r['bad'], round(r['bad'] / max(1, r['n']), 3)); print(sorted(r['cl'].items(), key=lambda x: -x[1])[:20]); print(r['ex'])
asyncio.run(main())
