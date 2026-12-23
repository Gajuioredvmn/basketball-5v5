from play import *
JS = r'''([T,seed])=>{const g=__g,S=g.S;let s=seed*7919+1;Math.random=()=>{s=(s+0x6D2B79F5)|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};
 const SEG=[...g.LEGS_,...g.TORSO_],out=[];let n=0;
 for(let i=0;i<T*60;i++){g.tick(1);if(S.phase==='over')g.newGame();if(S.phase==='intro')S.introT=99;if(S.phase==='timeout'){S.showT=0;const b=document.getElementById('subGo');b&&b.click();}if(S.phase==='break'){const b=document.getElementById('brkBtn');b&&b.click();}
  const B=g.ball,st=B.state;if(!(st==='dead'||st==='loose')||(S.rb&&S.rb.st!=='loose')||B.holder||B.pos.y<0)continue;
  for(const p of g.players){const d=g.depth(p.A.S,p.A.body,B.pos.x,B.pos.y,B.pos.z,.12,SEG);if(d>.08){const q=[B.pos.x,B.pos.y,B.pos.z],pen=g.pushOut(p.A.S,p.A.body,q,.12,SEG,false,2);out.push({t:+S.gameT.toFixed(2),ph:S.phase,st,rb:S.rb?S.rb.st:null,rbf:S.rb&&S.rb.f?S.rb.f.name:null,w:p.name,a:p.action,ng:+(p.noGrabT||0).toFixed(2),vis:p.A.body.group.visible,hid:!!p.hidden,d:+d.toFixed(2),pen:+pen.toFixed(2),after:+g.depth(p.A.S,p.A.body,q[0],q[1],q[2],.12,SEG).toFixed(2),by:+B.pos.y.toFixed(2),v:[B.vel.x,B.vel.y,B.vel.z].map(x=>+x.toFixed(1)),dxz:+Math.hypot(B.pos.x-p.pos.x,B.pos.z-p.pos.z).toFixed(2),pr:!!(S.pr&&S.pr.ret),prx:S.pr?1:0});if(++n>14)return out;}}}
 return out;}'''
async def main():
    async with G(port=8392, q='auto&manual&fast&pr=.3&norender&q=300', size=(400, 240)) as g:
        r = await g.ev(JS, [300, 3])
        for x in r: print(x)
asyncio.run(main())
