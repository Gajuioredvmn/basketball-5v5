# 新動作測試：每一招從固定位置按按鍵做一次，印出有沒有做出來，並拍連續畫面   newmoves.py out.jpg [招式,…]   環境變數 CAM=side|game
from play import *
import os
SET = r'''([mv,seed])=>{const g=__g,S=g.S,I=g.inp;let s0=seed*7919+1;Math.random=()=>{s0=(s0+0x6D2B79F5)|0;let t=Math.imul(s0^s0>>>15,1|s0);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};g.newGame();for(let i=0;i<60*30&&S.phase!=='live';i++){g.tick(1);if(S.phase==='intro')S.introT=99;}
 for(let i=0;i<30;i++)g.tick(1);const s=S.attack[0],p=g.players.find(q=>q.team===0&&q.num===(mv==='drop'||mv==='tip'?34:7)),B=g.ball;g.setCtrl?g.setCtrl(p):0;S.phase='live';S.poss=0;S.fc=true;S.shotClock=20;S.clock=100;S.pendingFT=null;S.next=null;
 for(const q of g.players){q.action=null;q.noGrabT=0;q.post=null;q.queue=null;q.appr=null;if(q.A.an.act)q.A.an.endAct();q.A.an.ov=null;}
 const pos={step:[3.0,.9],jab:[7.2,.5],euro:[7.5,1.2],drop:[3.0,.6],tip:[1.9,.7],hand:[7.0,1.0],stepnear:[1.7,.6]}[mv];const X=d=>s*(12.725-d);g.setPos(p,X(pos[0]),pos[1],Math.atan2(s*12.725-X(pos[0]),-pos[1]));
 const oth=g.players.filter(q=>q!==p),mates=oth.filter(q=>q.team===0),opps=oth.filter(q=>q.team===1),gd=opps.sort((a,b)=>(a.idx===p.idx?-1:0)-(b.idx===p.idx?-1:0))[0];const far=[[7,6],[7.5,-5.5],[2,6.5],[3,-6.3]];mates.forEach((q,i)=>g.setPos(q,X(far[i][0]),far[i][1],0));opps.slice(1).forEach((q,i)=>g.setPos(q,X(far[i][0]-1.2),far[i][1]*.92,0));
 const dx=s*12.725-p.pos.x,dz=-p.pos.z,l=Math.hypot(dx,dz),gap=mv==='euro'?3.6:mv==='tip'?-3.2:1.0;g.setPos(gd,p.pos.x+dx/l*gap,p.pos.z+dz/l*gap,Math.atan2(-dx,-dz));
 if(mv==='hand'){g.setPos(mates[0],p.pos.x+s*.15,p.pos.z+1.25,Math.PI);}
 I.x=I.z=I.mag=0;I.b1=I.b1Down=I.b1Up=I.b2Down=I.b4Down=false;I.sprintHeld=false;
 if(mv!=='tip'){B.state='held';B.holder=p;B.shot=null;B.pass=null;p.A.take(p.pos.x+dx/l*.35,1.2,p.pos.z+dz/l*.35,'hold');p.drib=false;p.usedDrib=false;}
 else{B.state='shot';B.holder=null;p.A.drop();B.pos.set(s*12.62,3.75,.12);B.vel.set(-s*.55,1.2,.35);B.missed=true;B.rimTouched=true;B.lastTeam=0;B.shot={team:0,shooter:mates[0],three:false,t:1,tried:new Set(),kind:'jump',make:false,cd:2};}
 window.P=p;window.M=mates[0];window.GD=gd;return [p.num,g.ctrl.num,s];}'''
STEP = r'''([mv,k,DT])=>{const g=__g,I=g.inp,p=P,s=g.S.attack[0];const L=[];for(let i=0;i<DT;i++){const t=k*DT+i;const dx=s*12.725-p.pos.x,dz=-p.pos.z,l=Math.hypot(dx,dz)||1,ux=dx/l,uz=dz/l;I.b1Down=I.b1Up=I.b4Down=I.b2Down=false;
  if(mv==='step'||mv==='stepnear'){if(t===20)I.b1Down=I.b1=true;if(t===24){I.b1=false;I.b1Up=true;}if(t===30&&g.canAct)0;if(t>=44){I.x=ux;I.z=uz;I.mag=1;}if(t===50){I.b1Down=I.b1=true;}if(t===56){I.b1=false;I.b1Up=true;}}
  if(mv==='jab'){if(t===15)I.footHold=true;}
  if(mv==='euro'){if(t===5){I.x=ux;I.z=uz;I.mag=1;}if(t>5&&t<70&&!p.action){I.x=ux;I.z=uz;I.mag=1;}if(Math.hypot(dx,dz)<5.2&&!p.appr&&!p.action&&!window._e){window._e=1;const lx=uz,lz=-ux;I.x=lx*.8+ux*.4;I.z=lz*.8+uz*.4;I.mag=1;I.b1Down=I.b1=true;}}
  if(mv==='drop'){if(t===10)I.b4Down=true;if(t>16){I.x=ux;I.z=uz;I.mag=1;}if(t===75){I.b1Down=I.b1=true;}if(t===80){I.b1=false;I.b1Up=true;}}
  if(mv==='tip'){if(t===2)I.b1Down=I.b1=true;if(t===5){I.b1=false;I.b1Up=true;}if(t===22){I.b1Down=I.b1=true;}if(t===26){I.b1=false;I.b1Up=true;}}
  if(mv==='hand'){if(t===15){I.x=0;I.z=1;I.mag=1;I.b2Down=true;}if(t===18)I.mag=0;}
  if(window.DBG&&t<30)L.push('t'+t+' ctrl'+g.ctrl.num+' act'+(p.action||'-')+' noGrab'+p.noGrabT.toFixed(2)+' '+g.ball.state+' miss'+g.ball.missed+' y'+g.ball.pos.y.toFixed(2)+' ph'+g.S.phase+' b1'+I.b1Down);g.tick(1);g.stageStep(1/60);const a=p.action||'-',c=p.A.an.act?p.A.an.act.name:p.A.an.ov?'ov:'+p.A.an.ov.name:'';const key=a+':'+c+':'+g.ball.state+(g.ball.shot?':'+g.ball.shot.kind:'')+(g.ball.holder?'@'+g.ball.holder.num:'');if(window._k!==key){window._k=key;L.push(t+' '+key+' d'+Math.hypot(s*12.725-p.pos.x,p.pos.z).toFixed(1));}}return L;}'''
VIEW = '''(cam)=>{const g=__g;g.updateFaces(1/60);g.render(1/60);const c=g.camera,p=P,s=g.S.attack[0];if(cam==='side'){p.A.body.lod(0);const cx=p.pos.x-s*1.3,cz=p.pos.z+4.3,H=[];for(const o of [...g.players,...g.refs,...g.side.dancers]){if(o===p||!o.A||!o.A.body.group.visible)continue;const t=((o.pos.x-cx)*(p.pos.x-cx)+(o.pos.z-cz)*(p.pos.z-cz))/20.2;if(t<.82&&t>-.2){o.A.body.group.visible=false;H.push(o);}}c.position.set(cx,2.0,cz);c.fov=46;c.aspect=1.2;c.updateProjectionMatrix();c.lookAt(p.pos.x+s*.5,1.55+p.jy*.4,p.pos.z);c.updateMatrixWorld();g.stage.render(c);for(const o of H)o.A.body.group.visible=true;}}'''
async def main():
    mvs = (sys.argv[2] if len(sys.argv) > 2 else 'step,stepnear,jab,euro,drop,tip,hand').split(','); N = int(os.environ.get('N', '12')); ims = []
    async with G(q='manual&fast&pr=1.2&botinput', size=(480, 400)) as g:
        await g.ev('document.querySelectorAll("#hud,#sub,.btns,#joy,#meter,#tbtn").forEach(e=>e.style.visibility="hidden")')
        for mv in mvs:
            print('==', mv, await g.ev(SET, [mv, int(os.environ.get('SEED', '3'))])); DT = {'jab': 5, 'hand': 5, 'tip': 6, 'euro': 12, 'drop': 14}.get(mv, 9)
            for k in range(N):
                L = await g.ev(STEP, [mv, k, DT]); L and print('  ', L); await g.ev(VIEW, os.environ.get('CAM', 'side')); ims.append(await g.shot(q=88))
        print(g.err[:3]); grid(ims, N, sys.argv[1], 86)
asyncio.run(main())
