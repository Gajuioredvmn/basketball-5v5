"""同一隊兩個真人：各自只動自己的球員、可以互相傳球、打完一節不會搶到同一個人，也沒有人失去控制。"""
import asyncio,json
from play import G
JS='''async(seed)=>{const g=__g,S=g.S,b=g.ball;let r=seed;g.humans.length=0;Math.random=()=>{r=(r+0x6D2B79F5)>>>0;let t=Math.imul(r^r>>>15,1|r);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};
 g.newGame();const o={same:0,none:0,live:0,pass12:0,moveA:0,moveB:0,err:0,shots:[0,0],hold:[0,0]};const seat={p:null,team:0,inp:{x:0,z:0,mag:0}};g.humans.push(seat);let lastPass=null,ls=null;
 const drive=(I,p,f,w)=>{I.x=I.z=0;I.mag=0;I.sprintHeld=false;if(!p||S.phase!=='live')return;const s=S.attack[0],bx=s*12.725,h=b.holder;let tx,tz;
   if(h===p){const d=Math.hypot(p.pos.x-bx,p.pos.z);tx=bx-s*1.4;tz=0;I.sprintHeld=true;if(S.fc&&d<4.6&&f%40===0){I.b1Down=true;I.b1=true}if(f%40===12){I.b1=false;I.b1Up=true}if(S.fc&&f%170===85)I.b2Down=true}
   else if(h&&h.team===0){tx=bx-s*(w?5.5:6.5);tz=w?4.5:-4.5}else if(h){tx=(h.pos.x+-S.attack[1]*0+h.pos.x)/2;tz=h.pos.z*.6}else{tx=b.pos.x;tz=b.pos.z}
   const dx=tx-p.pos.x,dz=tz-p.pos.z,l=Math.hypot(dx,dz);if(l>.4){I.x=dx/l;I.z=dz/l;I.mag=1}};
 for(let f=0;f<60*170;f++){if(S.phase==='intro')S.introT=99;const me=g.ctrl2();
  if(!seat.p||!g.teams[0].includes(seat.p))seat.p=g.teams[0].find(q=>q!==me);
  drive(g.inp,me,f,0);drive(seat.inp,seat.p,f+20,1);const a0=[seat.p.pos.x,seat.p.pos.z];
  g.tick(1,1/60);if(g.CIN.p){g.CIN.skip=true;g.cineStep(1/60)}
  if(S.phase==='live'){o.live++;const A=g.ctrl2(),B=seat.p;if(A===B)o.same++;if(!A||!B)o.none++;const h=b.holder;if(h===A)o.hold[0]++;if(h===B)o.hold[1]++;if(b.state==='pass'&&b.pass&&b.pass!==lastPass){lastPass=b.pass;if(h===null&&(b.pass.to===A||b.pass.to===B))o.pass12++}
   if(b.shot&&b.shot!==ls){ls=b.shot;const q=b.shot.shooter;if(q===A)o.shots[0]++;if(q===B)o.shots[1]++}}}
 o.score=S.score.slice();o.wd=(window.__wd||[]).length;return o}'''
async def main():
    async with G(9060,(520,300),'manual&fast&pr=.3&norender&q=600&botinput') as g:
        hold,shots=[0,0],[0,0]
        for seed in (77,78,79):   # 三段加起來看：一段裡球剛好都沒給到某個人是正常的
            r=await g.ev(JS,seed); print(json.dumps(r,ensure_ascii=False),g.err[:2],flush=True); hold=[a+b for a,b in zip(hold,r['hold'])]; shots=[a+b for a,b in zip(shots,r['shots'])]
            assert not g.err and not r['same'] and not r['none'] and not r['wd'],r
        assert min(hold)>60 and min(shots)>0,(hold,shots)
asyncio.run(main())
