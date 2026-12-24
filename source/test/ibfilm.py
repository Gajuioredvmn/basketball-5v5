# 邊線發球→接球→開始運球 的連續畫面（看球有沒有馬上放到地上、有沒有突然跳）：ibfilm.py out.jpg [team=0] [第幾次=0] [每幾格一張=3] [張數=18]
from play import *; import base64, os
async def main():
    a = sys.argv; out = a[1]; tm = int(a[2]) if len(a) > 2 else 0; k = int(a[3]) if len(a) > 3 else 0; ev = int(a[4]) if len(a) > 4 else 3; N = int(a[5]) if len(a) > 5 else 18
    async with G(port=8461, q='manual&fast&pr=1&botinput&q=600&noblur', size=(420, 380)) as g:
        await g.ev('()=>{const g=__g;g.newGame();g.S.introT=99;document.querySelectorAll("#hud,#sub,.btns,#joy,#meter,#tbtn,.ib,#pad,#msg,#score,#ui,#chud").forEach(e=>e.style.visibility="hidden");}')
        await g.ev('()=>{const g=__g,S=g.S;for(let i=0;i<900&&S.phase!=="live";i++){if(S.phase==="intro")S.introT=99;g.tick(1);}for(let i=0;i<200;i++)g.tick(1);}')
        r = await g.ev('''([tm,k,ev,N])=>{const g=__g,S=g.S,I=g.inp,B=g.ball,T=g.THREE;const z=(k%2?-1:1)*(g.HZ+0.6),x=[-6,3,-2,7][k%4];
 g.deadBall({team:tm,kind:"side",x,z},0.8);const out=[],info=[];let catchT=-1,rec=null,pre=[];const cam=g.camera.clone();cam.fov=32;cam.aspect=420/380;cam.updateProjectionMatrix();
 const shot=()=>{const p=rec||(S.ib&&S.ib.receiver);if(!p)return null;g.render(1/60);const f=p.facing;cam.position.set(p.pos.x+Math.cos(f)*4.2,1.5,p.pos.z-Math.sin(f)*4.2);cam.up.set(0,1,0);cam.lookAt(p.pos.x,1.0,p.pos.z);cam.updateMatrixWorld();g.stage.render(cam);return g.renderer.domElement.toDataURL("image/jpeg",.88);};
 for(let i=0;i<1500;i++){I.mag=0;I.b2=I.b2Down=I.b1=I.b1Down=false;const c=g.ctrl;
  if(S.phase==="inbound"&&S.ib&&S.ib.team===0&&S.ib.step==="wait"&&S.ib.t>0.9){I.b2Down=true;I.b2=true;}
  if(tm===0&&c){const bx=g.basketX(0),dx=bx-c.pos.x,dz=-c.pos.z,l=Math.hypot(dx,dz)||1;I.x=dx/l;I.z=dz/l;I.mag=1;}
  const ph0=S.phase;g.tick(1);const h=B.holder;
  if(catchT<0&&ph0==="inbound"&&S.phase==="live"&&h){catchT=i;rec=h;}
  if(catchT<0&&B.state==="pass"&&i%ev===0){pre.push(shot());if(pre.length>2)pre.shift();}
  if(catchT>=0&&(i-catchT)%ev===0){out.push(shot());const p=rec;info.push([i-catchT,p.drib?1:0,+p.A.bl.y.toFixed(2),p.A.bl.fly?1:0]);if(out.length>=N)break;}}
 return {rec:rec&&rec.num,out:pre.concat(out),info};}''', [tm, k, ev, N])
        print('接球者', r['rec'], r['info']); ims = [Image.open(io.BytesIO(base64.b64decode(d.split(',')[1]))).convert('RGB') for d in r['out'] if d]
        grid(ims, int(os.environ.get('COLS', '10')), out, 88)
asyncio.run(main())
