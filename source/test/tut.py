# 自動玩完整個教學，確認每一步都做得到、字幕看得到
from play import *
BOT = '''(maxT)=>{const g=__g,S=g.S,I=g.inp,p=g.ctrl;const W=window;W.B=W.B||{i:-1,t:0,f:0};const go=(x,z,sp)=>{const dx=x-p.pos.x,dz=z-p.pos.z,d=Math.hypot(dx,dz);I.x=dx/(d||1);I.z=dz/(d||1);I.mag=d<.3?0:(sp?1:.8);I.sprintHeld=!!sp;return d;};
 const rel=()=>{if(p.sh&&!p.released&&I.b1&&p.sh.t>=p.sh.T-.008){I.b1=false;I.b1Up=true;}};const press=()=>{I.b1=true;I.b1Down=true;};const L=[];const st0=S.tut?S.tut.i:-1;let k=0;
 for(;k<maxT*60;k++){const t=S.tut;if(!t)return{done:true,k};if(t.i!==st0)return{next:t.i,sec:+(k/60).toFixed(1)};const hold=g.ball.holder===p&&!p.action,bx=12.725;I.mag=0;I.sprintHeld=false;const wait=t.wait>0;if(I.b1&&!p.sh&&!p.action)I.b1=false;rel();
  if(!wait)switch([0,1,2,3,4,5,'f',6,7,8,9,10][t.i]){case 'f':{const d=go(bx-6.6,0);if(d<.4){I.mag=0;if(I.b1&&p.sh){I.b1=false;I.b1Up=true}else if(hold&&p.vel.length()<.3&&!I.b1)press();}break;}case 0:go(bx-6,3.5);break;case 1:go(bx-9.5,-4,true);break;case 2:if(hold&&k%90===30){I.b4Down=true;}break;case 3:if(hold&&k%90===30){I.x=-1;I.z=0;I.mag=1;I.b4Down=true;}break;
   case 4:{const d=go(bx-4.6,0);if(d<.4){I.mag=0;if(hold&&p.vel.length()<.3&&!I.b1)press();}break;}
   case 5:{const d=go(bx-8,0);if(d<.4){I.mag=0;if(hold&&p.vel.length()<.3&&!I.b1)press();}break;}
   case 6:{const d=Math.hypot(p.pos.x-bx,p.pos.z);W.B.far=W.B.far||d>6;if(!W.B.far)go(bx-7.5,-3);else{go(bx,0);if(d<4.6&&hold){press();W.B.far=false;}}break;}
   case 7:{const d=Math.hypot(p.pos.x-bx,p.pos.z);if(!W.B.far)go(bx-8.4,2.5,true);else{go(bx,0,true);if(d<4.6&&hold){press();W.B.far=false;}}W.B.far=W.B.far||d>7;break;}
   case 8:{const d=Math.hypot(p.pos.x-bx,p.pos.z);if(p.action==='layup'){const e=p.act&&p.act.ev;if(e&&p.A.an.f>e.off+3)I.b4Down=true;}else if(!W.B.far)go(bx-7.5,-3);else{go(bx,0);if(d<4.6&&hold){press();W.B.far=false;}}W.B.far=W.B.far||d>6;break;}
   case 9:{const d=Math.hypot(p.pos.x-(bx-1.2),p.pos.z-6);if(d<1)W.B.cor=true;if(!W.B.cor)go(bx-1.2,6);else{go(bx+.3,0);if(p.pos.z<3.4&&hold){I.x=0;I.z=-1;I.mag=1;press();W.B.cor=false;}}break;}}
  g.tick(1);}return{stuck:st0,ev:S.tut&&S.tut.ev,pos:[+p.pos.x.toFixed(1),+p.pos.z.toFixed(1)],act:p.action,hold:g.ball.holder===p,st:g.ball.state}}'''
async def main():
    async with G(q='manual&fast&pr=1&botinput', size=(844, 390)) as g:
        await g.ev('__g.startPractice(true)'); ims = []
        for i in range(12):
            await g.ev('__g.tick(20);__g.CAM.cut=true;__g.render(1);__g.hud()'); await g.pg.wait_for_timeout(150); ims.append(await g.shot(q=88)); r = await g.ev(BOT, 45); print(i, r)
            if r.get('stuck') is not None or r.get('done'): break
        await g.ev('__g.render(1)'); await g.pg.wait_for_timeout(300); ims.append(await g.shot(q=88)); grid(ims, 3, '/tmp/tut.jpg', 86)
if __name__ == "__main__": asyncio.run(main())
