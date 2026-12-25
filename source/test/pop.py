# 手臂突跳追蹤：python3 pop.py [秒數] [門檻度數] [種子] → 每次突跳前後的狀態
from play import *
JS = r'''([T,TH,seed])=>{const g=__g,S=g.S;let s=seed*7919+1;Math.random=()=>{s=(s+0x6D2B79F5)|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};
 const D2=180/Math.PI,H=new Map(),out=[];const BN={7:'LArm',8:'LFore',11:'RArm',12:'RFore',14:'LUp',15:'LKnee',18:'RUp',19:'RKnee'};
 for(let i=0;i<T*60;i++){g.tick(1);if(S.phase==='over')g.newGame();if(S.phase==='intro')S.introT=99;if(!['live','inbound','dead','ft'].includes(S.phase)){H.clear();continue;}
  for(const p of g.players){const A=p.A,a=A.an,D=A.body.D;let h=H.get(p);const c=g.db.clips[a.db.cid[a.f|0]];const st={t:+S.gameT.toFixed(2),cl:c.n,f:+(a.f-c.s).toFixed(1),m:A.mode,act:p.action||'',ac:a.act?a.act.name:'',ov:a.ov&&a.ov.c?a.ov.c.n:'',r:[0,1].map(k=>A.rw?+A.rw[k].toFixed(2):0),rr:[0,1].map(k=>A.reach[k]?+(A.reach[k].w??1).toFixed(2):0),v:+Math.hypot(p.vel.x,p.vel.z).toFixed(1),hold:g.ball.holder===p?1:0,bl:A.bl?A.bl.m:'',an:{},ft:[0,1].map(h=>{const F=a.feet[h],P=A.body.P,k=h?21:17,u=h?18:14,q=k-1;return {c:F.con?1:0,l:F.lock?1:0,oy:+F.oy.toFixed(3),o:+Math.hypot(F.ox,F.oz).toFixed(3),ty:+P[k*3+1].toFixed(3),d:+Math.hypot(P[u*3]-P[q*3],P[u*3+1]-P[q*3+1],P[u*3+2]-P[q*3+2]).toFixed(3),hy:+P[u*3+1].toFixed(3),ax:+(P[q*3]-P[u*3]).toFixed(3),az:+(P[q*3+2]-P[u*3+2]).toFixed(3),ay:+P[q*3+1].toFixed(3)};}),dr:+(a.drop||0).toFixed(3),lf:+(a.lift||0).toFixed(3),st:+(a.st||0).toFixed(2),rt:+(a.rate||0).toFixed(2)};
   if(h&&h.ph===S.phase){for(const k of [7,8,11,12,14,15,18,19]){const d=Math.abs(D[k*4]*h.D[k*4]+D[k*4+1]*h.D[k*4+1]+D[k*4+2]*h.D[k*4+2]+D[k*4+3]*h.D[k*4+3]);st.an[k]=+(2*Math.acos(Math.min(1,d))*D2).toFixed(0);}h.L.push(st);if(h.L.length>7)h.L.shift();
    if(h.L.length===7){const m=h.L[3];for(const k in m.an)if(m.an[k]>TH&&m.an[k]>=h.L[2].an[k]&&m.an[k]>h.L[4].an[k]){out.push({b:BN[k],n:p.name,seq:h.L.map(x=>x.an[k]),st:m,pre:h.L[2],aft:h.L[4],all:h.L.slice()});}}}
   else{h={D:new Float32Array(176),L:[]};H.set(p,h);}h.D.set(D.subarray(0,176));h.ph=S.phase;}}
 return out;}'''
async def main():
    T = int(sys.argv[1]) if len(sys.argv) > 1 else 200; TH = float(sys.argv[2]) if len(sys.argv) > 2 else 32; sd = int(sys.argv[3]) if len(sys.argv) > 3 else 1
    async with G(port=8260, q='auto&manual&fast&pr=.5&norender&q=300', size=(400, 240)) as g:
        R = await g.ev(JS, [T, TH, sd]); print(len(R)); json.dump(R, open(os.environ.get('POPOUT', '/tmp/pop.json'), 'w'), ensure_ascii=False)
asyncio.run(main())
