# 找出「手或手指插進球裡」的瞬間拍下來  ballshot.py out.jpg 種子 正規式(動作或模式:片段) 最小公分 張數
from play import *
JS = r'''([re,mn])=>{const g=__g,S=g.S,db=g.db,W=window,RE=new RegExp(re);const G=W.__clg=W.__clg||new Map();
 const geo=b=>{const ge=b.m0.geometry;let o=G.get(ge);if(o)return o;const P=ge.attributes.position.array,J=ge.attributes.skinIndex.array,Wt=ge.attributes.skinWeight.array,n=ge.attributes.position.count,L=[];for(let i=0;i<n;i++){let m=0,k=0;for(let j=0;j<4;j++)if(Wt[i*4+j]>m){m=Wt[i*4+j];k=J[i*4+j];}if(k===9||k===13||(k>21&&k<44))L.push(i);}o={P,J,Wt,L};G.set(ge,o);return o;};
 for(let i=0;i<60000;i++){g.tick(1);if(S.phase==='over')g.newGame();if(S.phase==='intro')S.introT=99;if(S.phase==='replay')S.replay.t=99;for(const p of g.players){if(!p.A.bl.on)continue;const a=p.A.an,cl=a.act?a.act.name:db.clips[db.cid[a.f|0]].n,key=(p.action||p.A.mode)+':'+cl;if(!RE.test(key))continue;if(W.__lt&&g.S.gameT-W.__lt<1.2&&W.__lp===p)continue;const B=p.A.body,o=geo(B),M=B.sk.data,bx=g.ball.pos.x,by=g.ball.pos.y,bz=g.ball.pos.z;let mx=0;for(const v of o.L){let x=0,y=0,z=0,w=0;const A=o.P[v*3],b=o.P[v*3+1],c=o.P[v*3+2];for(let j=0;j<4;j++){const q=o.Wt[v*4+j];if(!q)continue;const m=o.J[v*4+j]*16;x+=q*(M[m]*A+M[m+4]*b+M[m+8]*c+M[m+12]);y+=q*(M[m+1]*A+M[m+5]*b+M[m+9]*c+M[m+13]);z+=q*(M[m+2]*A+M[m+6]*b+M[m+10]*c+M[m+14]);w+=q;}const d=.1205-Math.hypot(x/w-bx,y/w-by,z/w-bz);if(d>mx)mx=d;}if(mx>mn/100){W.Q=p;W.__lt=g.S.gameT;W.__lp=p;const L=p.A.last,b=p.A.bl;return [p.num,key,Math.round(a.f-(a.act?a.act.c.s:db.clips[db.cid[a.f|0]].s)),+(mx*100).toFixed(1),S.phase,'m='+b.m,'fly='+b.fly,'w='+L[0][6].toFixed(2)+'/'+L[1][6].toFixed(2),'rw='+p.A.rw.map(x=>x.toFixed(2)),'fresh='+(b.fresh||0),'fold='+!!p.A.fold,'bm='+(p.A.bm||0).toFixed(3),'amb='+(p.amb||'')];}}}return null}'''
async def main():
    ims = []
    async with G(q='auto&manual&fast&pr=2&norender&q=180&seed=' + sys.argv[2], size=(330, 330)) as g:
        await g.ev('document.querySelectorAll("#hud,#sub,.btns,#joy,#meter,#tbtn,#letterbox,#intro,#tac,#pad").forEach(e=>e.style.visibility="hidden")')
        for i in range(int(sys.argv[5])):
            r = await g.ev(JS, [sys.argv[3], float(sys.argv[4])]); print(r)
            if not r: break
            for v in (.5, -.9):
                await g.ev('''(v)=>{const g=__g;g.render(1/60);const c=g.camera,p=Q,b=g.ball.pos;p.A.body.lod(0);const f=p.A.an.root.yaw+v,R=1.0;const near=[];for(const o of [...g.players,...g.refs,...g.side.coaches])if(o!==p&&o.A&&o.A.body.group.visible){o.A.body.group.visible=false;near.push(o);}c.position.set(b.x+Math.sin(f)*R,b.y+.3,b.z+Math.cos(f)*R);c.fov=44;c.aspect=1;c.updateProjectionMatrix();c.lookAt(b.x,b.y,b.z);c.updateMatrixWorld();g.stage.render(c);for(const o of near)o.A.body.group.visible=true;}''', v); ims.append(await g.shot(q=90))
    if ims: grid(ims, 8, sys.argv[1], 90)
asyncio.run(main())
