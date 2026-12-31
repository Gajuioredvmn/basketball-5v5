"""運球時球的高度曲線：在手上的時候球有沒有停住不動（黏手）、接住和推出去那一刻速度有沒有跳一下。ball_curve.py 秒數 [輸出.png]
真人（比賽影片一格一格量）：在手上約 0.4 秒、離手到回來約 0.3 秒；在手上的時候球一直在動：先跟著手往上緩衝、到頂馬上往下推，不會停在同一個高度"""
from play import *
JS=r'''([sec,mode,seed])=>{const g=__g,S=g.S,I=g.inp;let s=seed*7919+1;const R=()=>{s=(s+0x6D2B79F5)|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};Math.random=R;const o=[];let tx=6,tz=0,n=0;const Q=[0,0,0];
 for(let i=0;i<60*(sec+1.5);i++){const p=g.ctrl;if(n--<=0||Math.hypot(tx-p.pos.x,tz-p.pos.z)<.8){n=60+R()*60|0;tx=1.5+R()*10;tz=(R()*2-1)*6}const dx=tx-p.pos.x,dz=tz-p.pos.z,d=Math.hypot(dx,dz)||1,m=mode==='stand'?0:mode==='walk'?.5:1;I.x=dx/d;I.z=dz/d;I.mag=m;I.sprintHeld=mode==='sprint';
  if(mode==='stand'&&i<10){I.mag=.6}g.tick(1,1/60);const A=p.A,bl=A.bl;if(i<90||g.ball.holder!==p||bl.m!=='drib'||p.action){o.push(null);continue}A.palm(bl.h,Q);o.push({t:i/60,y:bl.y/p.scale,fly:!!bl.fly,up:!!bl.up,h:bl.h,rx:bl.x-p.pos.x,rz:bl.z-p.pos.z,py:Q[1]/p.scale,gap:Math.hypot(Q[0]-bl.x,Q[1]-bl.y,Q[2]-bl.z)-.12,v:Math.hypot(p.vel.x,p.vel.z)})}
 return o}'''
async def main():
    sec=float(sys.argv[1]) if len(sys.argv)>1 else 12; out=sys.argv[2] if len(sys.argv)>2 else None; import statistics as st
    async with G(9700+os.getpid()%90,(300,200),'manual&fast&pr=.3&norender&botinput') as g:
        await g.ev('__g.startPractice(false)'); await g.ev('__g.tick(30)'); D={}
        for m in ('stand','walk','run','sprint'):
            o=await g.ev(JS,[sec,m,5]); D[m]=o; hold=[];cur=[];fl=[];f=0;jc=[];jr=[]
            for a,b in zip(o,o[1:]):
                if not a or not b: cur=[]; f=0; continue
                if not b['fly']: cur.append(b)
                if b['fly']: f+=1
                if a['fly'] and not b['fly']: fl.append(f/60); f=0; cur=[b]
                if not a['fly'] and b['fly'] and len(cur)>3: hold.append(cur); cur=[]
            H=[len(c)/60 for c in hold]; still=[]; amp=[]
            for c in hold:
                vy=[(c[i+1]['y']-c[i]['y'])*60 for i in range(len(c)-1)]; still.append(sum(abs(v)<.35 for v in vy)/max(1,len(vy))); amp.append(max(x['y'] for x in c)-min(x['y'] for x in c))
            for i in range(2,len(o)-2):
                q=o[i-2:i+3]
                if any(x is None for x in q): continue
                v=[(q[k+1]['y']-q[k]['y'])*60 for k in range(4)]
                if q[1]['fly'] and not q[2]['fly']: jc.append((round(v[0],1),round(v[2],1)))
                if not q[1]['fly'] and q[2]['fly']: jr.append((round(v[0],1),round(v[2],1)))
            med=lambda L: round(st.median(L),2) if L else None
            print(m,'在手',med(H),'s 離手',med(fl),'s｜在手時球幾乎不動的比例',med(still),'｜在手時高低差',med(amp),'｜接住前後速度',jc[:7],'｜推出前後速度',jr[:7])
        assert not g.err,g.err[:2]
    if out:
        W,Hh=1500,240; im=Image.new('RGB',(W,Hh*4),'white'); d=ImageDraw.Draw(im)
        for r,m in enumerate(D):
            for i,x in enumerate(D[m][90:90+300]):
                if x: X=i*5; Y=lambda y:Hh*(r+1)-10-y*170; d.ellipse([X-2,Y(x['y'])-2,X+2,Y(x['y'])+2],fill=(230,120,0) if x['fly'] else (200,0,0)); d.point((X,Y(x['py'])),fill=(0,0,255)); d.point((X,Y(x['py'])+1),fill=(0,0,255))
            d.text((4,Hh*r+4),m,fill=0)
        im.save(out)
from PIL import ImageDraw
asyncio.run(main())
