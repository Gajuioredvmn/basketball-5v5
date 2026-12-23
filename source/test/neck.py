# 量脖子截面
from play import *
JS = r'''()=>{const g=__g;g.newGame();for(let i=0;i<60;i++)g.tick(1);const out={};for(const v of 'ACD'){const p=g.staff.find(p=>p.v===v),b=p.A.body,P=b.P,M=b.sk.data,c=b.c,G=c.geo0,X=G.attributes.position.array,J=G.attributes.skinIndex.array,W=G.attributes.skinWeight.array,n=X.length/3;
 const V=(i)=>[P[i*3],P[i*3+1],P[i*3+2]],sub=(a,b)=>a.map((x,i)=>x-b[i]),dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],un=a=>{const l=Math.hypot(...a);return a.map(x=>x/l)};const SL=V(7),SR=V(11),UC=V(3),CH=V(2),NK=V(4),HD=V(5);const Xa=un(sub(SL,SR));let u=sub(NK,CH);const d=dot(u,Xa);const U=un(u.map((x,i)=>x-Xa[i]*d)),F=[Xa[1]*U[2]-Xa[2]*U[1],Xa[2]*U[0]-Xa[0]*U[2],Xa[0]*U[1]-Xa[1]*U[0]];const kh=Math.hypot(...sub(NK,UC))/.088,C0=UC.map((x,i)=>x+U[i]*.037*kh);const L=q=>{const e=sub(q,C0);return [dot(e,Xa),dot(e,U)/kh,dot(e,F)]};
 const sl={};for(let i=0;i<n;i++){let x=0,y=0,z=0,nw=0;for(let q=0;q<4;q++){const w=W[i*4+q]/255;if(!w)continue;const o=J[i*4+q]*16;if(J[i*4+q]===4||J[i*4+q]===5)nw+=w;x+=w*(M[o]*X[i*3]+M[o+4]*X[i*3+1]+M[o+8]*X[i*3+2]+M[o+12]);y+=w*(M[o+1]*X[i*3]+M[o+5]*X[i*3+1]+M[o+9]*X[i*3+2]+M[o+13]);z+=w*(M[o+2]*X[i*3]+M[o+6]*X[i*3+1]+M[o+10]*X[i*3+2]+M[o+14]);}const q=L([x,y,z]);if(q[1]<.045||q[1]>.165||Math.abs(q[0])>.11||nw<.3)continue;const s=Math.floor(q[1]/.015);const a=sl[s]=sl[s]||{f:[],b:[],s:[]};if(Math.abs(q[0])<.012)(q[2]>.0?a.f:a.b).push(q[2]);if(Math.abs(q[2]-.0)<.012)a.s.push(Math.abs(q[0]));}
 const fmt=l=>{l.sort((x,y)=>x-y);return l.length?[l.length,+l[0].toFixed(3),+l[l.length>>1].toFixed(3),+l[l.length-1].toFixed(3)]:[0]};
 out[v]={k:kh.toFixed(3),NK:L(NK).map(x=>+x.toFixed(3)),HD:L(HD).map(x=>+x.toFixed(3)),sl:Object.entries(sl).map(([s,a])=>[(s*.015).toFixed(3),'前',fmt(a.f),'後',fmt(a.b),'側',fmt(a.s)])};}
 return out;}'''
async def main():
    async with G(q='manual&fast&pr=.5&q=180', size=(400, 240)) as g:
        r = await g.ev(JS)
        for v, x in r.items():
            print(v, x['k'], x['NK'], x['HD'])
            for s in x['sl']: print('   ', s)
asyncio.run(main())
