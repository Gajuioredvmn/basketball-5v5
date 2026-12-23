# 自然比賽中的事件特寫：python3 evfilm.py 種類 out.jpg [第幾次起=0] [張數=3] [前tick=36] [後tick=42] [每張格數=8] [距離=5.2] [種子=1]
# 種類：pass catch steal block reb inbound tip out3(空檔三分手接球) guard(貼身防守) post screen move:<clip前綴> act:<action>
from play import *
import os; DBG = os.environ.get('DBG')
JS = r'''([kind,skip,count,pre,post,maxT])=>{
 const g=__g,S=g.S,ball=g.ball,N=44*16,buf=[],out=[];let seen=0,wait=-1,sub=null,lab='',prevSt=ball.state,prevH=ball.holder,ph0=S.phase;const st0=()=>g.players.map(p=>[p,{...p.st}]);let st=st0();
 const near=(p,f)=>g.players.filter(f).sort((a,b)=>Math.hypot(a.pos.x-p.pos.x,a.pos.z-p.pos.z)-Math.hypot(b.pos.x-p.pos.x,b.pos.z-p.pos.z))[0];
 const acts=new Map();
 for(let t=0;t<maxT;t++){
  g.tick(1);if(S.phase==='intro')S.introT=99;if(S.phase==='replay'){S.replay.t=99;}
  const L=[...g.players,...g.refs].filter(p=>p.A&&!p.hidden);const f={L,d:L.map(p=>{const A=p.A,a=A.an,c=g.db.clips[g.db.cid[Math.max(0,Math.min(g.db.N-1,Math.round(a.f)))]];return [A.mode,c&&c.n,Math.round(a.f-(c?c.s:0)),a.act?'A:'+a.act.name:'',a.ov?'O:'+(a.ov.c&&a.ov.c.n):'',A.rw[0].toFixed(1)+'/'+A.rw[1].toFixed(1),Math.hypot(p.vel.x,p.vel.z).toFixed(1),p.action||'',p.guard?'g':''].join(' ')}),b:ball.pos.toArray(),p:L.map(p=>[p.A.body.P[0],p.A.body.P[1],p.A.body.P[2]]),m:new Float32Array(L.length*N),ph:S.phase};L.forEach((p,i)=>f.m.set(p.A.body.sk.data.subarray(0,N),i*N));buf.push(f);if(buf.length>pre+post+4)buf.shift();
  if(wait>=0){wait--;if(wait<0){out.push({fr:buf.slice(-(pre+post)),sub,lab});buf.length=0;if(out.length>=count)break;}prevSt=ball.state;prevH=ball.holder;ph0=S.phase;st=st0();for(const p of g.players)acts.set(p,p.A.an.act&&p.A.an.act.name||p.action);continue;}
  let hit=null;const h=ball.holder;
  if(kind==='pass'&&ball.state==='pass'&&prevSt==='held'&&prevH)hit=[[prevH],prevH.name+' '+(prevH.passKind||'')];
  else if(kind==='catch'&&ball.state==='held'&&prevSt==='pass'&&h)hit=[[h],h.name];
  else if(kind==='out3'&&ball.state==='held'&&prevSt==='pass'&&h&&S.phase==='live'&&S.fc){const d=near(h,q=>q.team!==h.team);const D=Math.hypot(d.pos.x-h.pos.x,d.pos.z-h.pos.z);if(D>2.6&&D<6)hit=[[h,d],h.name+' closeout '+D.toFixed(1)];}
  else if(kind==='guard'&&S.phase==='live'&&S.fc&&h&&h.drib&&t%90===0){const d=near(h,q=>q.team!==h.team);if(Math.hypot(d.pos.x-h.pos.x,d.pos.z-h.pos.z)<1.8&&Math.hypot(h.vel.x,h.vel.z)>1.2)hit=[[h,d],h.name+' v '+d.name];}
  else if(kind==='inbound'&&S.phase==='inbound'&&ph0!=='inbound'&&S.ib)hit=[[S.ib.thrower],S.ib.thrower.name];
  else if(kind.startsWith('follow:')&&S.phase==='live'&&(kind.endsWith('x')||S.fc)&&t%60===0&&!g.ball.shot){const [,a,b]=kind.match(/follow:(\d)(\d)/);const p=g.teams[+a][+b];hit=[[p],p.name];}
  else if(kind==='tip'&&S.phase==='live'&&ph0==='tipoff')hit=[[near({pos:{x:0,z:0}},q=>q.team===0),near({pos:{x:0,z:0}},q=>q.team===1)],'tip'];
  else if(kind==='pnr'){const c=S.screen.find(c=>c&&c.stage==='hold'&&!c._f);if(c){c._f=1;hit=[[c.screener,c.handler],c.screener.name+' screen for '+c.handler.name+(c.pop?' pop':' roll')];}}
  else if(kind==='offscr'){const c=S.off&&S.off.find(c=>c&&c.stage==='run'&&!c._f);if(c){c._f=1;hit=[[c.big,c.run],c.big.name+' off screen '+c.run.name];}}
  else if(kind==='lob'){if(ball.state==='pass'&&ball.pass&&ball.pass.lob&&!ball.pass._f){ball.pass._f=1;hit=[[ball.pass.to,ball.pass.from],'lob '+ball.pass.from.name+' to '+ball.pass.to.name];}}
  else if(kind==='post'){const p=g.players.find(p=>p.post&&acts.get(p)!=='post!');if(p)hit=[[p],p.name+' post'];}
  else if(kind==='screen'){const p=g.players.find(p=>p.screen&&p.screen.set);if(p&&t%60===0)hit=[[p],p.name+' screen'];}
  else for(const [p,o] of st){if(p.st!==o){for(const k of ['stl','blk','reb'])if(p.st[k]>o[k]){if((kind==='steal'&&k==='stl')||(kind==='block'&&k==='blk')||(kind==='reb'&&k==='reb'))hit=[kind==='block'&&prevSt?[p]:[p],p.name+' '+k+' '+(p.action||'')];}}}
  if(!hit&&(kind.startsWith('move:')||kind.startsWith('act:'))){const w=kind.split(':')[1];for(const p of g.players){const a=kind[0]==='m'?(p.A.an.act&&p.A.an.act.name||''):(p.action||'');if(a&&a.startsWith(w)&&acts.get(p)!==(p.A.an.act&&p.A.an.act.name||p.action)){hit=[[p],p.name+' '+a];break;}}}
  if(!hit&&kind.startsWith('ov:')){const w=kind.split(':')[1];for(const p of g.players){const o=p.A.an.ov&&p.A.an.ov.c&&p.A.an.ov.c.n||'';if(o.startsWith(w)&&p._ovs!==p.A.an.ov){hit=[[p],p.name+' '+o];p._ovs=p.A.an.ov;break;}}}
  if(hit){if(seen++<skip){}else if(buf.length>=pre-2){sub=hit[0];lab=hit[1];wait=post;}}
  prevSt=ball.state;prevH=ball.holder;ph0=S.phase;st=st0();for(const p of g.players)acts.set(p,p.A.an.act&&p.A.an.act.name||p.action);
 }
 window.EV=out;return out.map(o=>o.lab+' '+o.fr.length+' '+o.fr[0].ph);}'''
SHOW = r'''([e,i,dist,ang,h])=>{const g=__g,E=EV[e],f=E.fr[Math.min(i,E.fr.length-1)],N=44*16;f.L.forEach((p,k)=>{p.A.body.sk.data.set(f.m.subarray(k*N,(k+1)*N));p.A.body.sk.boneTexture.needsUpdate=true;p.A.body.lod(0);p.A.body.group.visible=true;});for(const p of [...g.roster[0],...g.roster[1],...g.refs])if(p.A&&!f.L.includes(p)&&(p.onCourt||p.staff||Math.abs(p.pos.z)<8.5))p.A.body.group.visible=false;
 g.ball.pos.set(...f.b);g.ballMesh.position.set(...f.b);
 const c=g.camera;let x=0,z=0;for(const p of E.sub){const k=f.L.indexOf(p),j=Math.max(0,Math.min(i,E.fr.length-1)),A=E.fr[Math.max(0,j-12)],B=E.fr[Math.min(E.fr.length-1,j+12)],ka=A.L.indexOf(p),kb=B.L.indexOf(p);const P=[A,f,B].map((F,q)=>F.p[[ka,k,kb][q]]||f.p[k]);x+=(P[0][0]+P[1][0]+P[2][0])/3;z+=(P[0][2]+P[1][2]+P[2][2])/3;}x/=E.sub.length;z/=E.sub.length;
 const s=Math.sign(x)||1,a=ang*Math.PI/180;const cx=x+Math.sin(a)*dist*-s,cz=z+Math.cos(a)*dist;c.position.set(cx,h,cz);c.fov=FOV;c.aspect=innerWidth/innerHeight;c.lookAt(x,LY,z);c.updateProjectionMatrix();c.updateMatrixWorld();g.stage.render(c);return 1;}'''
async def main():
    a = sys.argv; kind, out = a[1], a[2]; G_ = lambda i, d, f=float: f(a[i]) if len(a) > i else d
    skip, count, pre, post, n, dist, seed, ang = G_(3, 0, int), G_(4, 3, int), G_(5, 36, int), G_(6, 42, int), G_(7, 8, int), G_(8, 5.2), G_(9, 1, int), G_(10, 28)
    async with G(port=8140 + seed % 40, q='auto&manual&fast&pr=1.5&q=300', size=(480, 420)) as g:
        await g.ev('document.querySelectorAll(".btns,#joy,#tbtn,.ib,#pad,#hud,#msg,#sub,#score,#meter,#brk,#subp,#intro,#letterbox").forEach(e=>e.style.visibility="hidden")')
        await g.ev(f'()=>{{let s={seed}*7919;Math.random=()=>{{s=(s+0x6D2B79F5)|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;}};}}')
        L = await g.ev(JS, [kind, skip, count, pre, post, 90000]); print(L); ims = []
        await g.ev('()=>{window.LY='+os.environ.get('LY','1.12')+';window.FOV='+os.environ.get('FOV','36')+';__g.S.paused=true;__g.render(1/60);}')
        for e in range(len(L)):
            if DBG: print(e, *(await g.ev('([e,n])=>{const E=EV[e];return E.sub.map(p=>Array.from({length:n},(_,i)=>{const f=E.fr[Math.round(i*(E.fr.length-1)/(n-1))];return f.d[f.L.indexOf(p)]}).join(" | "))}', [e, n])), sep='\n   ')
            for i in range(n):
                await g.ev(SHOW, [e, round(i * (pre + post - 1) / (n - 1)), dist, ang, float(os.environ.get('CY', '1.75'))]); ims.append(await g.shot(q=92))
                if os.environ.get('SAVE'): os.makedirs(os.environ['SAVE'], exist_ok=True); ims[-1].save(f"{os.environ['SAVE']}/{e}_{i:02d}.jpg", quality=93)
        grid(ims, n, out, 86); print(g.err[:3])
asyncio.run(main())
