# 膝蓋一格跳開的原因：每一步（IK、膝蓋互斥、關節限制）之後膝蓋和腳踝的位置    kneeflip.py [秒數=150] [門檻公尺=.12] [種子=27] [最多=5]
from play import *
JS = r'''([T,TH,seed,MX])=>{const g=__g,S=g.S;let s=seed*7919+1;Math.random=()=>{s=(s+0x6D2B79F5)|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};
 const out=[],f2=x=>+x.toFixed(3),H=new Map(),V=(P,k)=>[P[k*3],P[k*3+1],P[k*3+2]];
 for(const p of g.players){const an=p.A.an,b=an.b,L=an._L=[];const ik=an.legIK.bind(an),kn=an.knees.bind(an),jt=an.joints.bind(an),lg=an.legs.bind(an);let W='';
  an.legs=(dt,st)=>{L.length=0;const P=b.P;L.push(['FK','L',V(P,15),V(P,16),'R',V(P,19),V(P,20)]);W='';lg(dt,st);};
  an.legIK=(h,t)=>{ik(h,t);const P=b.P,i=h?19:15;L.push([W+'IK'+'LR'[h],V(P,i),V(P,i+1),'目標',[t[0],t[1],t[2]]]);};
  an.knees=dt=>{kn(dt);const P=b.P;L.push(['knees',an.kn,V(P,15),V(P,19)]);};
  an.joints=h=>{W='jt ';const D=b.D,q=(i,j)=>{const a=[-D[i*4],-D[i*4+1],-D[i*4+2],D[i*4+3]],c=[D[j*4],D[j*4+1],D[j*4+2],D[j*4+3]];return [a[3]*c[0]+a[0]*c[3]+a[1]*c[2]-a[2]*c[1],a[3]*c[1]-a[0]*c[2]+a[1]*c[3]+a[2]*c[0],a[3]*c[2]+a[0]*c[1]-a[1]*c[0]+a[2]*c[3],a[3]*c[3]-a[0]*c[0]-a[1]*c[1]-a[2]*c[2]];},rt=(q,v)=>{const[x,y,z,w]=q,t=[2*(y*v[2]-z*v[1]),2*(z*v[0]-x*v[2]),2*(x*v[1]-y*v[0])];return [v[0]+w*t[0]+y*t[2]-z*t[1],v[1]+w*t[1]+z*t[0]-x*t[2],v[2]+w*t[2]+x*t[1]-y*t[0]];},Q=q(h?19:15,h?20:16),Y=rt(Q,[0,1,0]),Z=rt(Q,[0,0,1]),u=Math.max(.05,Y[1]);L.push(['joints'+'LR'[h],'勾',f2(Math.atan2(Y[2],u)),'側',f2(Math.atan2(Y[0],u)),'轉',f2(Math.atan2(Z[0],Z[2]))]);jt(h);};}
 for(let i=0;i<T*60&&out.length<MX;i++){g.tick(1);if(S.phase==='over')g.newGame();if(S.phase==='intro')S.introT=99;if(!['live','inbound','dead','ft'].includes(S.phase)){H.clear();continue;}
  for(const p of g.players){const an=p.A.an,P=p.A.body.P,c=g.db.clips[g.db.cid[an.f|0]],st={t:f2(S.gameT),w:c.n+' '+(an.f-c.s).toFixed(1)+' '+(p.action||p.A.mode),k:[V(P,15),V(P,19)],h:V(P,0),L:JSON.parse(JSON.stringify(an._L))},h=H.get(p);
   if(h){for(const j of [0,1]){const d=[0,1,2].map(i=>(st.k[j][i]-st.h[i])-(h.k[j][i]-h.h[i])),l=Math.hypot(...d);if(l>TH&&out.length<MX){out.push([p.name,'LR'[j],f2(l),h,st]);break;}}}H.set(p,st);}}
 return out;}'''
async def main():
    a = sys.argv; T, TH, sd, mx = int(a[1]) if len(a) > 1 else 150, float(a[2]) if len(a) > 2 else .12, int(a[3]) if len(a) > 3 else 27, int(a[4]) if len(a) > 4 else 5; r3 = lambda x: [r3(y) for y in x] if isinstance(x, list) else round(x, 3) if isinstance(x, float) else x
    async with G(port=8264, q='auto&manual&fast&pr=.5&norender&q=300', size=(400, 240)) as g:
        for n, j, l, A, B in await g.ev(JS, [T, TH, sd, mx]):
            print('###', n, j, '膝蓋一格跳', l)
            for x in (A, B):
                print('  ', x['t'], x['w'], '骨盆', r3(x['h'])); [print('      ', *r3(y)) for y in x['L'] if y[0] in ('FK', 'knees') or j in y[0]]
asyncio.run(main())
