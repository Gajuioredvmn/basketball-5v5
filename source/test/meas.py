# 量轉播台三人坐姿時的身體尺寸（做西裝用）
from play import *
JS = r'''()=>{const g=__g;g.newGame();for(let i=0;i<60;i++)g.tick(1);const out={};for(const v of 'ACD'){const p=g.staff.find(p=>p.v===v),b=p.A.body,P=b.P,M=b.sk.data,c=b.c,G=c.geo0,X=G.attributes.position.array,J=G.attributes.skinIndex.array,W=G.attributes.skinWeight.array,n=X.length/3,hx=p.home.x,hz=p.home.z;
 const j={};for(const [n_,i] of Object.entries({Hips:0,Spine:1,Chest:2,UpperChest:3,Neck:4,Head:5,LShoulder:6,LArm:7,LForeArm:8,LHand:9,RShoulder:10,RArm:11,RForeArm:12,RHand:13}))j[n_]=[P[i*3]-hx,P[i*3+1],P[i*3+2]-hz].map(x=>+x.toFixed(3));
 const sl={},ar={};for(let i=0;i<n;i++){let x=0,y=0,z=0,t=0,a=0,h=0;for(let q=0;q<4;q++){const w=W[i*4+q]/255;if(!w)continue;const k=J[i*4+q],o=k*16;x+=w*(M[o]*X[i*3]+M[o+4]*X[i*3+1]+M[o+8]*X[i*3+2]+M[o+12]);y+=w*(M[o+1]*X[i*3]+M[o+5]*X[i*3+1]+M[o+9]*X[i*3+2]+M[o+13]);z+=w*(M[o+2]*X[i*3]+M[o+6]*X[i*3+1]+M[o+10]*X[i*3+2]+M[o+14]);if(k<=3)t+=w;else if([7,8,11,12,22,23].includes(k))a+=w;else if(k===4||k===5)h+=w;}x-=hx;z-=hz;
  if(t+h>.75){const s=Math.round(y/.04)*4;const q=sl[s]=sl[s]||{w:0,f:-9,b:9,n:0,fs:-9};q.n++;q.w=Math.max(q.w,Math.abs(x));if(Math.abs(x)<.035){q.f=Math.max(q.f,z);q.b=Math.min(q.b,z);}if(Math.abs(Math.abs(x)-.09)<.02)q.fs=Math.max(q.fs,z);}}
 out[v]={m:p.model,H:c.H,k:+c.k.toFixed(3),hem:c.hem,j,sl:Object.entries(sl).map(([y,q])=>[+y,+q.w.toFixed(3),+q.b.toFixed(3),+q.f.toFixed(3),+q.fs.toFixed(3)]).sort((a,b)=>b[0]-a[0])};}
 return out;}'''
async def main():
    async with G(q='manual&fast&pr=.5&q=180', size=(400, 240)) as g:
        r = await g.ev(JS)
        for v, x in r.items():
            print(v, x['m'], 'H', x['H'], 'k', x['k']); print('  ', x['j'])
            for s in x['sl']: print('    y', s)
asyncio.run(main())
