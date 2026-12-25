# 自動比賽裡等某種事件發生，從那一格開始逐格拍那個球員   python3 evfilm.py 事件 輸出.jpg [張數=18] [每幾格一張=1] [第幾次事件=1] [種子=22]
# 事件：catch（接到傳球）、dstart（持球→開始運球）、drib（跑動運球）、prel（傳球出手）、reb（搶到籃板）、shoot（投籃起手）、move（指定接球點的運球招式）、dunk、layup
# 環境變數：SOLO=1 只畫那個人、FOV、LY（鏡頭看的高度）、LJ（改成看某個關節，例如 7＝左肩 11＝右肩）、SKIP（事件後先跑幾格再拍）、CAM（0 前側 1 後側 2 正後 3 俯視）、COLS、SZ、PORT；PAGE=/basketball-5v5/index.html 可以拍上一個發佈版來對照
import sys, os, json
from play import *
WAIT = r'''([kind,nth,seed])=>{const g=__g,S=g.S;if(!window.__ef){let s=seed*7919+1;Math.random=()=>{s=(s+0x6D2B79F5)|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};
  const pr=Object.getPrototypeOf(g.players[0].A),tk=pr.take,dr=pr.drop;window.__ef={tk:null,dr:null,n:0};pr.take=function(x,y,z,m){const r=tk.call(this,x,y,z,m);window.__ef.tk={A:this,m,st:g.ball.pass?1:0,rw:Math.max(this.gw[0],this.gw[1])};return r;};pr.drop=function(a,b){if(this.bl.on)window.__ef.dr={A:this,shot:a};return dr.call(this,a,b);};}
 const E=window.__ef;let prevM=new Map();
 for(let i=0;i<60*400;i++){E.tk=E.dr=null;const h0=g.ball.holder,m0=h0?h0.A.bl.m:'';g.tick(1);if(S.phase==='over')g.newGame();if(S.phase==='intro')S.introT=99;if(S.phase==='replay'&&S.replay)S.replay.t=99;if(S.phase==='break'){const b=document.getElementById('brkBtn');b&&b.click();}if(S.phase!=='live')continue;
  let p=null;const h=g.ball.holder;
  if(kind==='catch'&&E.tk&&E.tk.m==='hold'&&E.tk.rw>.5)p=g.players.find(q=>q.A===E.tk.A);
  else if(kind==='reb'&&E.tk&&E.tk.m==='act'&&g.players.find(q=>q.A===E.tk.A&&q.action==='rebound'))p=g.players.find(q=>q.A===E.tk.A);
  else if(kind==='dstart'&&h&&h===h0&&m0==='hold'&&h.A.bl.m==='drib')p=h;
  else if(kind==='drib'&&h&&h.drib&&!h.action&&Math.hypot(h.vel.x,h.vel.z)>2.5&&h.A.bl.fly&&!h.A.bl.up)p=h;
  else if(kind==='prel'&&E.dr&&!E.dr.shot&&g.ball.state==='pass')p=g.players.find(q=>q.A===E.dr.A);
  else if(kind==='shoot'&&h&&h.action==='shoot'&&h.actT<.03)p=h;
  else if(kind==='move'&&h&&h.action==='move'&&h.actT<.03&&h.A.an.act&&h.A.an.act.via)p=h;
  else if(kind==='dunk'&&h&&h.action==='dunk'&&h.actT<.03)p=h;
  else if(kind==='layup'&&h&&h.action==='layup'&&h.actT<.03)p=h;
  if(p&&p.onCourt&&++E.n>=nth){window.EP=p;return [p.name,i,+S.gameT.toFixed(1),p.action||'',p.A.mode];}}
 return null;}'''
STEP = r'''([n,cam,solo])=>{const g=__g,p=window.EP,S=g.S;for(let i=0;i<n;i++){g.tick(1);if(S.phase==='replay'&&S.replay)S.replay.t=99;}g.render(1/60);const c=g.camera,q=p.A.body.P;if(window.EY==null)window.EY=p.A.an.root.yaw;const y=window.EY;for(const o of g.players){o.A.body.lod(0);o.A.body.group.visible=!solo||o===p;}
  const a=cam===1?y+2.3:cam===2?y+Math.PI:y+.75,d=cam===2?2.9:3.1;c.position.set(q[0]+Math.sin(a)*d,cam===3?3.4:1.45,q[2]+Math.cos(a)*d);c.fov=cam===3?30:(window.EFOV||27);c.aspect=1;c.updateProjectionMatrix();if(window.ELJ>=0){const j=window.ELJ*3;c.position.y+=q[j+1]-1.45;c.lookAt(q[j],q[j+1],q[j+2]);}else c.lookAt(q[0],window.ELY||1.12,q[2]);c.updateMatrixWorld();g.stage.render(c);
  const A=p.A;return [A.bl.on?A.bl.m:'-',A.bl.fly?1:0,+A.gw[0].toFixed(2),+A.gw[1].toFixed(2),A.ho?+Math.hypot(A.ho[0][0],A.ho[0][1],A.ho[0][2]).toFixed(2):0,A.ho?+Math.hypot(A.ho[1][0],A.ho[1][1],A.ho[1][2]).toFixed(2):0,p.action||''];}'''
async def main():
    kind, out = sys.argv[1], sys.argv[2]; N = int(sys.argv[3]) if len(sys.argv) > 3 else 18; ev = int(sys.argv[4]) if len(sys.argv) > 4 else 1; nth = int(sys.argv[5]) if len(sys.argv) > 5 else 1; seed = int(sys.argv[6]) if len(sys.argv) > 6 else 22
    cam = int(os.environ.get('CAM', 0)); solo = int(os.environ.get('SOLO', 0)); sz = int(os.environ.get('SZ', 300))
    async with G(port=int(os.environ.get('PORT', 8534)), q='auto&manual&fast&pr=2&q=240', size=(sz, sz)) as g:
        await g.ev('document.querySelectorAll(".btns,#joy,#tbtn,.ib,#pad,#hud,#msg,#sub,#score,#brk,#subp,#intro").forEach(e=>e.style.visibility="hidden")')
        await g.ev('()=>{window.EFOV=%s;window.ELY=%s;window.ELJ=%s;}' % (os.environ.get('FOV', '27'), os.environ.get('LY', '1.12'), os.environ.get('LJ', '-1')))
        r = await g.ev(WAIT, [kind, nth, seed]); print(r)
        if not r: return
        ims = []; L = []; skip = int(os.environ.get('SKIP', 0))
        for i in range(N):
            L.append(await g.ev(STEP, [skip if i == 0 else ev, cam, solo])); ims.append(await g.shot(q=90))
        print(L)
        grid(ims, int(os.environ.get('COLS', 9)), out, 90)
asyncio.run(main())
