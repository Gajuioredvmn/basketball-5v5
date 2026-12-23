# 資料庫裡每一拍運球：球落地點離腳多遠（片段原始座標，不含執行時的變形）
from play import *
JS = r'''()=>{const g=__g,db=g.db,W=db.W,BR=.12,out=[];const seg=(ax,az,bx,bz,x,z)=>{const dx=bx-ax,dz=bz-az,l=dx*dx+dz*dz||1e-9,t=Math.max(0,Math.min(1,((x-ax)*dx+(z-az)*dz)/l));return Math.hypot(x-ax-dx*t,z-az-dz*t);};
 for(const c of db.clips){if(c.t!=='D'||!c.ev)continue;c.ev.forEach((v,k)=>{const a=Math.round(c.s+v[0]),b=Math.min(Math.round(c.s+v[2]),c.e-1),h0=v[1]==='R'?18:15,h1=v[3]==='R'?18:15,m=Math.round(a+(b-a)*.47);const x=W[a*21+h0]+(W[b*21+h1]-W[a*21+h0])*.47,z=W[a*21+h0+2]+(W[b*21+h1+2]-W[a*21+h0+2])*.47;let d=9,dmin=9;
   for(const [an,to] of [[3,9],[6,12]]){d=Math.min(d,seg(W[m*21+an],W[m*21+an+2],W[m*21+to],W[m*21+to+2],x,z));for(let f=a;f<=b;f++){const u=(f-a)/Math.max(1,b-a),px=W[a*21+h0]+(W[b*21+h1]-W[a*21+h0])*u,pz=W[a*21+h0+2]+(W[b*21+h1+2]-W[a*21+h0+2])*u,py=Math.abs(u-.47)<.2?0:.3;if(py<.2)dmin=Math.min(dmin,seg(W[f*21+an],W[f*21+an+2],W[f*21+to],W[f*21+to+2],px,pz));}}
   out.push([c.n,k,v[1]+v[3]+(v[4]||''),+d.toFixed(2),+dmin.toFixed(2),+((v[2]-v[0])/30).toFixed(2)]);});}
 return out;}'''
async def main():
    async with G(port=8341, q='manual&fast&pr=.3&norender&botinput', size=(400, 240)) as g:
        r = await g.ev(JS); import numpy as np; d = np.array([x[3] for x in r]); dm = np.array([x[4] for x in r])
        print('落地點離腳（腳踝到腳尖的線）公尺 分位', np.percentile(d, [2, 10, 25, 50, 75, 90]).round(2), ' <0.20 的比例', f'{np.mean(d < .2):.0%}', ' <0.15', f'{np.mean(d < .15):.0%}'); print('球貼地那段離腳最近 分位', np.percentile(dm, [2, 10, 25, 50, 75, 90]).round(2), ' <0.20', f'{np.mean(dm < .2):.0%}', ' <0.15', f'{np.mean(dm < .15):.0%}')
        same = [x for x in r if x[2][0] == x[2][1] and len(x[2]) == 2]; print('同手', len(same), f'{np.mean([x[4] < .2 for x in same]):.0%}', ' 換手', len(r) - len(same), f'{np.mean([x[4] < .2 for x in r if x not in same]):.0%}')
        [print('  ', x) for x in sorted(r, key=lambda x: x[4])[:16]]
asyncio.run(main())
