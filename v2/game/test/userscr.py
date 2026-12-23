# 玩家持球站在弧頂時，隊友多久會來擋人；繞過去之後給滾下去的人傳球會不會變成高球   userscr.py [次數]
from play import *
JS = '''(seed)=>{const g=__g,S=g.S,I=g.inp;let s=seed*7919;Math.random=()=>{s=(s+0x6D2B79F5)|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};
 g.newGame();S.introT=99;const out=[];let t0=-1,set=0,hold=0,used=0,roll=0,lob=0,oop=0,pass=0,poss=0,offr=0,n=0,last=null,ls='',go=null,wasOff=null,made=0;
 for(let i=0;i<60*400;i++){const p=g.ctrl,c=S.screen[0],h=g.ball.holder;I.mag=0;I.sprintHeld=false;I.b1=false;
  if(S.phase==='break'){document.getElementById('brkBtn').click();}if(S.phase==='over')break;if(S.phase==='timeout'){S.showT=0;document.getElementById('subGo').click();}
  if(S.phase==='inbound'&&S.ib&&S.ib.thrower.team===0&&i%40===0){const r=S.ib.receiver;r&&g.doPass(S.ib.thrower,r);}
  if(S.phase==='live'&&h&&h.team===0&&h===p){const at=S.attack[0];if(t0<0&&S.fc){t0=i;poss++;go=null;}
    if(!S.fc){I.mag=1;I.x=at;I.z=(.5-p.pos.z)*.1;}
    else if(c&&(c.stage==='hold'||c.stage==='roll')&&c.t>.15&&c.handler===p){const q=c.screener,dx=q.pos.x+at*.5-p.pos.x,dz=q.pos.z+(q.pos.z-p.pos.z)*.9-p.pos.z,l=Math.hypot(dx,dz)||1;I.mag=1;I.x=dx/l;I.z=dz/l;I.sprintHeld=true;
      if(c.stage==='roll'&&c.t>.35&&!go){go=1;pass++;g.doPass(p,q);}}
    else {const tx=at*(12.6-8),dx=tx-p.pos.x,dz=.4-p.pos.z,l=Math.hypot(dx,dz);if(l>.7){I.mag=.8;I.x=dx/l;I.z=dz/l;}if(t0>0&&i-t0>600&&!p.action){const m=g.teams[0].filter(q=>q!==p)[i%4];g.doPass(p,m);}}
  }else if(!h||h.team!==0)t0=-1;
  if(c!==last){if(c){set++;if(t0>0)out.push(((i-t0)/60).toFixed(1));}last=c;ls='';}if(c&&c.stage!==ls){if(c.stage==='hold')hold++;if(c.stage==='roll')roll++;ls=c.stage;}
  const o=S.off&&S.off[0];if(o&&o!==wasOff){offr++;}wasOff=o;if(g.ball.pass&&g.ball.pass.lob&&!g.ball.pass._c){g.ball.pass._c=1;lob++;}
  g.tick(1);}
 return {poss,set,hold,roll,passToRoller:pass,lob,offscreens:offr,wait:out.slice(0,14).join(' '),score:S.score.join(':')};}'''
async def main():
    async with G(q='manual&fast&pr=.5&botinput&norender&q=180', size=(400, 240)) as g:
        for s in range(1, 1 + (int(sys.argv[1]) if len(sys.argv) > 1 else 2)): print(await g.ev(JS, s))
asyncio.run(main())
