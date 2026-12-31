"""俯視戰術圖：連續比賽裡某一隊的每個進攻回合，每隔 0.8 秒畫一格（人的位置、走過的路、球在哪），用眼睛看打得像不像真的籃球。
tact.py out.png 亂數 回合數 [隊=1] [從第幾回合開始=0]　CL=隊伍"""
from play import *
from PIL import Image,ImageDraw,ImageFont
JS=r'''([seed,N,T,skip])=>{const g=__g,S=g.S,b=g.ball;let r=seed;Math.random=()=>{r=(r+0x6D2B79F5)>>>0;let t=Math.imul(r^r>>>15,1|r);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};S.qlen=720;g.newGame();const R=[];let cur=null,n=0;
 for(let i=0;i<60*60*14&&R.length<N;i++){g.tick(1,1/60);if(S.phase==='intro')S.introT=99;if(g.CIN.p){g.CIN.skip=true;g.cineStep(1/60)}
  const on=S.phase==='live'&&S.poss===T;if(on&&!cur){cur={F:[],ev:[],s0:S.score[T]};n++}
  if(cur&&(on||S.phase==='live'&&b.state==='shot')){if(cur.F.length<60*26&&i%6===0){const s=S.attack[T];cur.F.push({t:+(S.shotClock??0).toFixed(1),p:g.players.map(q=>[q.team,q.role,+(q.pos.x*s).toFixed(2),+(q.pos.z*s).toFixed(2),q===b.holder?1:0,q.action||'']),b:[+(b.pos.x*s).toFixed(2),+(b.pos.z*s).toFixed(2),b.state],pl:(S.off&&S.off[T]&&S.off[T].k||'')+'|'+(S.screen&&S.screen[T]?S.screen[T].stage:'')+'|'+(S.playName&&S.playName[T]||'')})}}
  else if(cur){cur.end=S.phase+' '+(S.score[T]>cur.s0?'+'+(S.score[T]-cur.s0):'0');if(cur.F.length>12&&n>skip)R.push(cur);cur=null}}
 return R}'''
def draw(R,out):
    W,H=210,196; f=ImageFont.truetype('/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc',11); cols=12; im=Image.new('RGB',(W*cols,H*len(R)),'#222'); d=ImageDraw.Draw(im)
    for r,P in enumerate(R):
        F=P['F']; F0=next((i for i,x in enumerate(F) if x['b'][0]>1.0),0); F=F[max(0,F0-4):]; step=max(8,(len(F)-1)/(cols-1)) if len(F)/8>cols else 8
        for c in range(cols):
            k=int(round(c*step))
            if k>=len(F): break
            X=c*W; Y=r*H; q=F[k]; S=12.4; px=lambda x:X+6+(14.4-x)*0+ (z(x)); 
            def P2(x,y): return (X+105+y*S, Y+14+(14.3-x)*S)
            d.rectangle([X+1,Y+1,X+W-2,Y+H-2],fill='#c9a26b'); d.rectangle([P2(14.3,-2.45),P2(8.5,2.45)],outline='white'); bx=P2(12.725,0); d.ellipse([bx[0]-3,bx[1]-3,bx[0]+3,bx[1]+3],outline='red'); R3=7.24*S; d.arc([bx[0]-R3,bx[1]-R3,bx[0]+R3,bx[1]+R3],22,158,fill='white'); d.line([P2(14.3,-6.7),P2(10.0,-6.7)],fill='white'); d.line([P2(14.3,6.7),P2(10,6.7)],fill='white')
            for i in range(10):
                tm,ro,x,y,h,a=q['p'][i]; col='#1238c8' if tm==P.get('T',1) else '#c81818'
                tr=[P2(F[j]['p'][i][2],F[j]['p'][i][3]) for j in range(max(0,k-int(step)),k+1)]
                if len(tr)>1: d.line(tr,fill=col,width=1)
                p=P2(x,y); 
                if p[1]<Y or p[1]>Y+H: continue
                if tm==P.get('T',1): d.ellipse([p[0]-7,p[1]-7,p[0]+7,p[1]+7],fill=col); d.text((p[0]-3,p[1]-8),str(ro),font=f,fill='white')
                else: d.rectangle([p[0]-4,p[1]-4,p[0]+4,p[1]+4],fill=col); d.text((p[0]+5,p[1]-8),str(ro),font=f,fill=col)
                if a: d.text((p[0]-10,p[1]+5),a[:8],font=f,fill='black')
            p=P2(q['b'][0],q['b'][1]); d.ellipse([p[0]-4,p[1]-4,p[0]+4,p[1]+4],fill='#ff8a00',outline='black')
            d.text((X+4,Y+H-28),f"{k*.1:.1f}s 進攻{q['t']} {q['b'][2]}",font=f,fill='black'); d.text((X+4,Y+H-15),q['pl'][:34],font=f,fill='black')
            if c==0: d.text((X+4,Y+H-42),P['end'],font=f,fill='#700')
    im.save(out)
z=lambda x:x
async def main():
    a=sys.argv; N=int(a[3]); T=int(a[4]) if len(a)>4 else 1; sk=int(a[5]) if len(a)>5 else 0
    async with G(9500+os.getpid()%200,(300,200),'auto&manual&fast&pr=.3&norender&clubs='+os.environ.get('CL','0,1')) as g:
        R=await g.ev(JS,[int(a[2]),N,T,sk]); assert not g.err,g.err[:2]
    for x in R: x['T']=T
    draw(R,a[1])
asyncio.run(main())
