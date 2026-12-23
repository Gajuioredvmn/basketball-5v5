# 穿模檢查（用真正的模型表面，不是概略的圓柱）：球有沒有插進自己的腿、身體、手；手有沒有插進自己的身體；手指有沒有插進籃框
# clip.py 分鐘 種子 [user=0] [門檻公分=1.0]
from play import *
JS = r'''([N,user,TH])=>{const g=__g,S=g.S,W=window,I=g.inp,db=g.db;const R=W.__cl=W.__cl||{t:0,tb:0,by:{},ev:[],hang:{n:0,in:0,m:0},hb:{},thb:0};const G=W.__clg=W.__clg||new Map();const st=W.__cls=W.__cls||new Map();
 const NAMES=['骨盆','腰','胸','上胸','脖子','頭','左肩','左上臂','左前臂','左手','右肩','右上臂','右前臂','右手','左大腿','左小腿','左腳','左腳尖','右大腿','右小腿','右腳','右腳尖'];
 const geo=b=>{const ge=b.m0.geometry;let o=G.get(ge);if(o)return o;const P=ge.attributes.position.array,J=ge.attributes.skinIndex.array,Wt=ge.attributes.skinWeight.array,n=ge.attributes.position.count,L=[];for(let i=0;i<64;i++)L.push([]);const J0=b.c.J0||J,W0=b.c.W0||Wt;for(let i=0;i<n;i++){let m=0,k=0;for(let j=0;j<4;j++)if(W0[i*4+j]>m){m=W0[i*4+j];k=J0[i*4+j];}L[k].push(i);}o={P,J,Wt,L};G.set(ge,o);return o;};
 const O=[0,0,0];const sk=(o,M,i)=>{let x=0,y=0,z=0,w=0;const a=o.P[i*3],b=o.P[i*3+1],c=o.P[i*3+2];for(let j=0;j<4;j++){const q=o.Wt[i*4+j];if(!q)continue;const m=o.J[i*4+j]*16;x+=q*(M[m]*a+M[m+4]*b+M[m+8]*c+M[m+12]);y+=q*(M[m+1]*a+M[m+5]*b+M[m+9]*c+M[m+13]);z+=q*(M[m+2]*a+M[m+6]*b+M[m+10]*c+M[m+14]);w+=q;}O[0]=x/w;O[1]=y/w;O[2]=z/w;};
 const XP=W.__xp||(W.__xp=(()=>{const a=[];for(let i=0;i<44;i++)a.push(i);return a;})());
 for(let i=0;i<N;i++){ if(user&&i%36===0){const a=Math.random()*6.283,on=Math.random()<.8;I.x=on?Math.cos(a):0;I.z=on?Math.sin(a):0;I.mag=on?1:0;I.sprintHeld=Math.random()<.3;if(Math.random()<.4)I.b4Down=true;if(Math.random()<.05)I.b2Down=true;if(Math.random()<.08){I.b1Down=true;I.b1=true;}else if(I.b1){I.b1=false;I.b1Up=true;}}
  g.tick(1);R.t++;if(S.phase==='intro')S.introT=99;if(S.phase==='replay')S.replay.t=99;if(S.phase==='break'&&user){const b=document.getElementById('brkBtn');b&&b.click();}if(S.phase==='timeout'&&user){const b=document.getElementById('subGo');b&&b.click();}
  if(!['live','inbound','ft','dead'].includes(S.phase))continue;
  for(const p of g.players){if(!p.A.bl.on)continue;const B=p.A.body,o=geo(B),M=B.sk.data,P=B.P,bx=g.ball.pos.x,by=g.ball.pos.y,bz=g.ball.pos.z,r=.1205;R.tb++;const a=p.A.an,cl=a.act?a.act.name:db.clips[db.cid[a.f|0]].n,fr=Math.round(a.f-(a.act?a.act.c.s:db.clips[db.cid[a.f|0]].s));const key=(p.action||p.A.mode)+':'+cl;
   for(let b=0;b<44;b++){const L=o.L[b];if(!L.length)continue;const main=b<22?b:-1;let near=true;if(main>=0){const d=Math.hypot(P[main*3]-bx,P[main*3+1]-by,P[main*3+2]-bz);if(d>.75)near=false;}if(!near)continue;let mx=0;for(const v of L){sk(o,M,v);const d=Math.hypot(O[0]-bx,O[1]-by,O[2]-bz);if(d<r&&r-d>mx)mx=r-d;}
    if(mx>.003){const part=main>=0?NAMES[main]:'手指'+b;const k=part;const q=R.by[k]=R.by[k]||{n:0,n1:0,n2:0,m:0,c:{}};q.n++;if(mx>TH/100){q.n1++;q.c[key]=q.c[key]||[0,0,0];q.c[key][0]++;if(mx>q.c[key][1]){q.c[key][1]=+mx.toFixed(3);q.c[key][2]=fr;}}if(mx>.03)q.n2++;q.m=Math.max(q.m,mx);}}
  }}return 1;}'''
async def main():
    mins = float(sys.argv[1]); seed = int(sys.argv[2]); user = int(sys.argv[3]) if len(sys.argv) > 3 else 0; th = float(sys.argv[4]) if len(sys.argv) > 4 else 1.0
    async with G(port=8180 + seed % 20, q=('manual&fast&pr=.3&norender&botinput' if user else 'auto&manual&fast&pr=.3&norender&q=300'), size=(300, 200)) as g:
        await g.ev(f'()=>{{let s={seed}*7919;Math.random=()=>{{s=(s+0x6D2B79F5)|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;}};}}')
        if user: await g.ev('()=>{__g.newGame();}')
        for i in range(round(mins*12)): await g.ev(JS, [300, user, th])
        r = await g.ev('()=>__cl'); tb = r['tb']; print('有人拿球的格數', tb)
        for k, q in sorted(r['by'].items(), key=lambda x: -x[1]['n1']):
            if q['n1'] == 0: continue
            print(f"{k:6s} 插進球裡 >{th}公分 {100*q['n1']/tb:5.2f}%  >3公分 {100*q['n2']/tb:5.2f}%  最深 {q['m']*100:.1f} 公分 ", sorted([(a, *b) for a, b in q['c'].items()], key=lambda x: -x[1])[:7])
        print(g.err[:1])
asyncio.run(main())
