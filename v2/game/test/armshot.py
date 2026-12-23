# 找出手臂插進身體的瞬間拍下來  armshot.py out.jpg 種子 模式字串(例 ~ready) 最小公分 最大公分 張數 [user]
from play import *
JS = r'''([want,lo,hi,skip])=>{const g=__g,S=g.S,p3=[0,0,0];const pts=[['肘',0,0,.043],['前臂後',1,.28,.040],['前臂中',1,.55,.036],['前臂前',1,.82,.030],['上臂下',2,.72,.047]];
 for(let i=0;i<200;i++)g.tick(1);
 for(let i=0;i<9000;i++){g.tick(1);if(S.phase==='over')g.newGame();if(!['live','inbound','dead','ft'].includes(S.phase))continue;
  for(const p of g.players){const A=p.A,b=A.body,P=b.P,k=A.k;const nm=(A.an.ov&&A.an.ov.w>.4?'ov:'+A.an.ov.name:A.an.act?A.an.act.name:'~'+A.mode)+(A.bl.on?'*':'');if(want!=='any'&&!nm.startsWith(want))continue;if(window.LP===p.num)continue;let worst=0,wn='',wx=null;
   for(const h of [0,1]){const w=h?13:9,e=w-1,s=w-2;for(const [n,m,t,r] of pts){const a=m===2?s:e,c=m===2?e:w,u=m===0?0:t;const x=P[a*3]+(P[c*3]-P[a*3])*u,y=P[a*3+1]+(P[c*3+1]-P[a*3+1])*u,z=P[a*3+2]+(P[c*3+2]-P[a*3+2])*u;p3[0]=x;p3[1]=y;p3[2]=z;const d=g.depth(A.S,b,x,y,z,r*k,m===2?[0,1,2]:[0,1,2,3,4,5,6,7,10,11]);if(d>worst){worst=d;wn=(h?'右':'左')+n;wx=[x,y,z];}}}
   if(worst>lo&&worst<hi){window.LP=p.num;window.Q=p;window.QX=wx;return [nm,wn,+(worst*100).toFixed(1),p.num,A.an.db.clips[A.an.db.cid[Math.round(A.an.f)]].name];}}}
 return null;}'''
async def main():
    a = sys.argv; ims = []; n = int(a[6]) if len(a) > 6 else 6
    async with G(q='auto&manual&fast&pr=2&norender&q=180&seed=' + a[2], size=(360, 420)) as g:
        await g.ev('document.querySelectorAll("#hud,#sub,.btns,#joy,#meter,#tbtn,#letterbox,#intro,#tac").forEach(e=>e.style.visibility="hidden")'); T = []
        for i in range(n):
            r = await g.ev(JS, [a[3], float(a[4]) / 100, float(a[5]) / 100, i]); T.append(r)
            if not r: break
            for v in (0, 1):
                await g.ev('''(v)=>{const g=__g;g.render(1/60);const c=g.camera,p=Q,P=p.A.body.P;for(const o of [...g.players,...g.refs])o.A.body.group.visible=o===p;p.A.body.lod(0);const f=p.facing,s=QX,cx=P[0],cz=P[2],nx=s[0]-cx,nz=s[2]-cz,l=Math.hypot(nx,nz)||1,ux=nx/l,uz=nz/l,a=v?.9:-.5,dx=ux*Math.cos(a)-uz*Math.sin(a),dz=ux*Math.sin(a)+uz*Math.cos(a);c.position.set(s[0]+dx*1.7,s[1]+.25,s[2]+dz*1.7);c.fov=34;c.aspect=360/420;c.updateProjectionMatrix();c.lookAt(s[0],s[1],s[2]);c.updateMatrixWorld();g.stage.render(c);for(const o of [...g.players,...g.refs])o.A.body.group.visible=true;}''', v); ims.append(await g.shot(q=90))
        for t in T: print(t)
        grid([i.resize((300, 350), Image.LANCZOS) for i in ims], 8, a[1], 90)
asyncio.run(main())
