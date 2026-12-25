# 投籃舉手那一刻，近拍兩邊的袖口與腋下（背後左、背後右、正面左下、正面右下）   python3 pitshot.py 輸出.jpg [球員序號=目前操控的人] [FOV=9]
# ROOT=儲存庫根目錄 可以拍正式版來對照（不給＝本機建置 dist）
import sys, os, json
from play import *
SETUP = r'''(idx)=>{const g=__g,S=g.S,I=g.inp,b=g.ball;if(idx>=0)g.ctrl=g.players[idx];const p=g.ctrl;window.PV=p;
  for(const o of g.players)if(o!==p&&o.onCourt)g.setPos(o,o.pos.x,o.pos.z>0?o.pos.z+4:o.pos.z-4,0);
  g.setPos(p,(S.attack[p.team])*6.2,0,Math.atan2(S.attack[p.team],0));b.state='held';b.holder=p;b.pass=null;b.shot=null;p.A.take(p.pos.x+.3,1.1,p.pos.z,'hold');p.drib=false;p.usedDrib=false;p.action=null;if(p.A.an.act)p.A.an.endAct();S.phase='live';S.poss=p.team;S.shotClock=24;
  I.x=0;I.z=0;I.mag=0;for(let i=0;i<40;i++)g.tick(1);I.b1Down=true;I.b1=true;let n=0;
  for(;n<200;n++){g.tick(1);I.b1Down=false;S.shotClock=24;const a=p.A.an.act;if(n===26){I.b1=false;I.b1Up=true;}else I.b1Up=false;if(p.action==='shoot'&&a&&a.ev.rel!=null&&p.A.an.f>=a.ev.rel-1.5)break;}
  return [p.name,p.action,n,p.A.an.act?p.A.an.act.name:''];}'''
SHOT = r'''([view,fov])=>{const g=__g,p=window.PV,c=g.camera,q=p.A.body.P,y=p.A.an.root.yaw;g.render(1/60);for(const o of g.players){o.A.body.lod(0);o.A.body.group.visible=o===p;}
  const L=view%2===0,j=(L?7:11)*3,back=view<2,a=y+(back?Math.PI:0)+(L?1:-1)*(back?-.75:.85),d=2.6;c.position.set(q[j]+Math.sin(a)*d,q[j+1]+(back?.15:-.45),q[j+2]+Math.cos(a)*d);c.fov=fov;c.aspect=1;c.updateProjectionMatrix();c.lookAt(q[j],q[j+1]-.07,q[j+2]);c.updateMatrixWorld();g.stage.render(c);return 1;}'''
async def main():
    out = sys.argv[1]; idx = int(sys.argv[2]) if len(sys.argv) > 2 else -1; fov = float(sys.argv[3]) if len(sys.argv) > 3 else 9
    async with G(port=int(os.environ.get('PORT', 8535)), q='manual&fast&pr=2&botinput&q=240', size=(520, 520)) as g:
        await g.ev('document.querySelectorAll(".btns,#joy,#tbtn,.ib,#pad,#hud,#msg,#sub,#score,#brk,#subp,#intro").forEach(e=>e.style.visibility="hidden")')
        await g.ev('()=>{__g.newGame();}')
        await g.ev('''()=>{const g=__g,S=g.S;for(let i=0;i<600&&S.phase!=='live';i++){g.tick(1);if(S.phase==='intro')S.introT=99;}return S.phase;}''')
        print(await g.ev(SETUP, idx)); ims = []
        # 除錯：DBG=trim 把滾邊改成綠色、主色改成藍色；DBG=nosd 把頂點記的袖口距離清成 0（看沒有那個值時的樣子）；DBG=nopit 不上腋下陰影色
        dbg = os.environ.get('DBG', '')
        # DBG=flags（要配 INIT='globalThis.__shp={dbg:1}'）：紅＝布料旗標（亮＝布料、暗紅＝邊界附近照貼圖、沒有＝不是布料）、綠＝腋下權重、藍＝腋下補面
        if 'flags' in dbg: print(await g.ev('''()=>{const p=window.PV,b=p.A.body;let n=0;b.group.traverse(o=>{const ge=o.geometry;if(!ge||!ge.attributes.aDbg||!ge.attributes.aCl)return;const d=ge.attributes.aDbg,a=ge.attributes.aCl.array;for(let i=0;i<d.count;i++){const c=a[i*4];d.array[i*3]=c>250?1:c>150?.45:0;d.array[i*3+1]=a[i*4+1]/255;d.array[i*3+2]=a[i*4+2]>0?1:0;}d.needsUpdate=true;n++;});return n;}'''))
        if dbg: print(await g.ev('''(d)=>{const p=window.PV,b=p.A.body,ms=[];b.group.traverse(o=>{if(o.material&&o.material.userData&&o.material.userData.u)ms.push(o);});let n=0;
          for(const o of ms){const u=o.material.userData.u;if(d.includes('trim')){u.uTrim.value.set(0x00ff00);u.uPri.value.set(0x0040ff);}
            const a=o.geometry.attributes.aCl;if(a&&(d.includes('nosd')||d.includes('nopit'))){for(let i=0;i<a.count;i++){if(d.includes('nosd')&&a.array[i*4+2]){a.array[i*4+2]=0;n++;}if(d.includes('nopit'))a.array[i*4+1]=0;}a.needsUpdate=true;}}
          return [ms.length,n];}''', dbg))
        for v in range(4):
            await g.ev(SHOT, [v, fov]); ims.append(await g.shot(q=92))
        grid(ims, 4, out, 92)
asyncio.run(main())
